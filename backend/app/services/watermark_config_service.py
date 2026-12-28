"""Business logic for centralized Watermark Configuration, preview, and reprocessing."""

import base64
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import ConflictError, NotFoundError
from app.models.identity import User
from app.models.products import Product, ProductCategory, ProductImage
from app.models.watermark_configs import WatermarkConfig
from app.schemas.products import (
    ReprocessRequest,
    ReprocessResponse,
    WatermarkConfigCreate,
    WatermarkConfigResponse,
    WatermarkConfigUpdate,
    WatermarkPreviewRequest,
    WatermarkPreviewResponse,
)
from app.services.audit_service import record_audit_log
from app.services.profile_service import set_actor_rls
from app.services.storage_service import ObjectStorageBackend
from app.services.watermark_service import (
    apply_configured_watermark,
    generate_sample_preview_image,
)


def _to_config_out(cfg: WatermarkConfig) -> WatermarkConfigResponse:
    return WatermarkConfigResponse(
        id=str(cfg.id),
        name=cfg.name,
        watermark_type=cfg.watermark_type,
        position=cfg.position,
        opacity=float(cfg.opacity),
        width_ratio=float(cfg.width_ratio),
        height_ratio=float(cfg.height_ratio),
        margin_x=int(cfg.margin_x),
        margin_y=int(cfg.margin_y),
        rotation=float(cfg.rotation),
        is_enabled=cfg.is_enabled,
        application_scope=cfg.application_scope,
        service_slug=cfg.service_slug,
        publication_status=cfg.publication_status,
        version=int(cfg.version),
        layers=cfg.layers or {},
        created_by=str(cfg.created_by),
        updated_by=str(cfg.updated_by) if cfg.updated_by else None,
        created_at=cfg.created_at,
        updated_at=cfg.updated_at,
    )


class WatermarkConfigService:
    """Service layer for managing watermark rules, previews, and bulk reprocessing."""

    async def list_configs(
        self, session: AsyncSession, *, admin_user: User
    ) -> list[WatermarkConfigResponse]:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        rows = (
            (
                await session.execute(
                    select(WatermarkConfig).order_by(WatermarkConfig.created_at.desc())
                )
            )
            .scalars()
            .all()
        )
        return [_to_config_out(r) for r in rows]

    async def create_config(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        payload: WatermarkConfigCreate,
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> WatermarkConfigResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        existing = (
            await session.execute(
                select(WatermarkConfig).where(WatermarkConfig.name == payload.name.strip())
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise ConflictError(
                f"Watermark config '{payload.name}' already exists.",
                code="WATERMARK_NAME_EXISTS",
            )
        cfg = WatermarkConfig(
            name=payload.name.strip(),
            watermark_type=payload.watermark_type,
            position=payload.position,
            opacity=payload.opacity,
            width_ratio=payload.width_ratio,
            height_ratio=payload.height_ratio,
            margin_x=payload.margin_x,
            margin_y=payload.margin_y,
            rotation=payload.rotation,
            is_enabled=payload.is_enabled,
            application_scope=payload.application_scope,
            service_slug=payload.service_slug,
            publication_status=payload.publication_status,
            version=1,
            layers=payload.layers.model_dump(),
            created_by=admin_user.id,
            updated_by=admin_user.id,
        )
        session.add(cfg)
        await session.flush()
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="watermark.config_created",
            entity_type="watermark_config",
            entity_id=cfg.id,
            after_state={"name": cfg.name, "service_slug": cfg.service_slug},
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.commit()
        return _to_config_out(cfg)

    async def update_config(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        config_id: uuid.UUID,
        payload: WatermarkConfigUpdate,
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> WatermarkConfigResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        cfg = (
            await session.execute(select(WatermarkConfig).where(WatermarkConfig.id == config_id))
        ).scalar_one_or_none()
        if cfg is None:
            raise NotFoundError("Watermark configuration not found.", code="WATERMARK_NOT_FOUND")

        data = payload.model_dump(exclude_unset=True)
        for field in (
            "name",
            "watermark_type",
            "position",
            "opacity",
            "width_ratio",
            "height_ratio",
            "margin_x",
            "margin_y",
            "rotation",
            "is_enabled",
            "application_scope",
            "service_slug",
            "publication_status",
        ):
            if field in data:
                setattr(cfg, field, data[field])
        if "layers" in data and data["layers"] is not None:
            cfg.layers = data["layers"]
        cfg.version = int(cfg.version) + 1
        cfg.updated_by = admin_user.id
        await session.flush()
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="watermark.config_updated",
            entity_type="watermark_config",
            entity_id=cfg.id,
            after_state={"version": cfg.version, "publication_status": cfg.publication_status},
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.commit()
        return _to_config_out(cfg)

    async def set_activation(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        config_id: uuid.UUID,
        active: bool,
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> WatermarkConfigResponse:
        return await self.update_config(
            session,
            admin_user=admin_user,
            config_id=config_id,
            payload=WatermarkConfigUpdate(
                publication_status="active" if active else "inactive",
                is_enabled=active,
            ),
            request_id=request_id,
            ip_address=ip_address,
        )

    async def preview_watermark(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        payload: WatermarkPreviewRequest,
        storage: ObjectStorageBackend,
        bucket: str = "vorksy-uploads",
    ) -> WatermarkPreviewResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        mime_type = "image/png"
        sample_bytes: bytes | None = None
        if payload.sample_image_id:
            img = (
                await session.execute(
                    select(ProductImage).where(
                        ProductImage.id == uuid.UUID(payload.sample_image_id)
                    )
                )
            ).scalar_one_or_none()
            if img is not None:
                sample_bytes = await storage.get_object_bytes(
                    bucket=bucket, key=img.original_key
                )
                mime_type = img.mime_type

        if sample_bytes is None:
            sample_bytes = generate_sample_preview_image()

        result = apply_configured_watermark(
            sample_bytes,
            mime_type=mime_type,
            watermark_type=payload.watermark_type,
            position=payload.position,
            opacity=payload.opacity,
            width_ratio=payload.width_ratio,
            margin_x=payload.margin_x,
            margin_y=payload.margin_y,
            rotation=payload.rotation,
            is_enabled=payload.is_enabled,
            service_slug=payload.service_slug,
            layers=payload.layers.model_dump(),
        )
        orig_b64 = base64.b64encode(sample_bytes).decode("ascii")
        wm_b64 = base64.b64encode(result.data).decode("ascii")
        return WatermarkPreviewResponse(
            original_data_url=f"data:{mime_type};base64,{orig_b64}",
            watermarked_data_url=f"data:{mime_type};base64,{wm_b64}",
            watermark_applied=result.watermark_applied,
            sponsor_co_branded=result.sponsor_co_branded,
            sponsor_asset_missing=result.sponsor_asset_missing,
        )

    async def reprocess_images(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        payload: ReprocessRequest,
        storage: ObjectStorageBackend,
        bucket: str = "vorksy-uploads",
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> ReprocessResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        cfg_id = uuid.UUID(payload.config_id)
        cfg = (
            await session.execute(select(WatermarkConfig).where(WatermarkConfig.id == cfg_id))
        ).scalar_one_or_none()
        if cfg is None:
            raise NotFoundError("Watermark configuration not found.", code="WATERMARK_NOT_FOUND")

        stmt = select(ProductImage, ProductCategory.slug).join(
            Product, Product.id == ProductImage.product_id
        ).join(ProductCategory, ProductCategory.id == Product.category_id)
        if payload.product_ids:
            stmt = stmt.where(
                ProductImage.product_id.in_([uuid.UUID(pid) for pid in payload.product_ids])
            )
        elif cfg.service_slug:
            stmt = stmt.where(ProductCategory.slug == cfg.service_slug)

        rows = (await session.execute(stmt)).all()
        affected = len(rows)
        if not payload.confirm:
            return ReprocessResponse(
                affected_count=affected,
                processed_count=0,
                failed_count=0,
                config_version=int(cfg.version),
                confirmed=False,
            )

        processed_cnt = 0
        failed_cnt = 0
        for img, cat_slug in rows:
            try:
                orig = await storage.get_object_bytes(bucket=bucket, key=img.original_key)
                res = apply_configured_watermark(
                    orig,
                    mime_type=img.mime_type,
                    watermark_type=cfg.watermark_type,
                    position=cfg.position,
                    opacity=cfg.opacity,
                    width_ratio=cfg.width_ratio,
                    margin_x=cfg.margin_x,
                    margin_y=cfg.margin_y,
                    rotation=cfg.rotation,
                    is_enabled=cfg.is_enabled,
                    service_slug=cat_slug,
                    layers=cfg.layers,
                )
                versioned_key = (
                    f"products/{img.product_id}/processed/v{cfg.version}_{img.id}_{img.original_filename}"
                )
                await storage.put_object_bytes(
                    bucket=bucket, key=versioned_key, data=res.data, content_type=img.mime_type
                )
                img.processed_key = versioned_key
                img.watermark_applied = res.watermark_applied
                img.sponsor_co_branded = res.sponsor_co_branded
                img.watermark_config_id = cfg.id
                img.watermark_version = int(cfg.version)
                img.processing_status = "processed"
                img.processing_error = None
                processed_cnt += 1
            except Exception as exc:
                img.processing_status = "failed"
                img.processing_error = f"Reprocess failed: {type(exc).__name__}"
                failed_cnt += 1

        await session.flush()
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="watermark.bulk_reprocessed",
            entity_type="watermark_config",
            entity_id=cfg.id,
            after_state={
                "affected_count": affected,
                "processed_count": processed_cnt,
                "failed_count": failed_cnt,
                "config_version": cfg.version,
            },
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.commit()
        return ReprocessResponse(
            affected_count=affected,
            processed_count=processed_cnt,
            failed_count=failed_cnt,
            config_version=int(cfg.version),
            confirmed=True,
        )
