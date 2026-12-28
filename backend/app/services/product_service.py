"""Business logic for Admin Featured Product Management and public showcase."""

import re
import uuid
from datetime import UTC, datetime, timedelta
from io import BytesIO
from pathlib import Path

import nh3
from PIL import Image, UnidentifiedImageError
from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.models.identity import User
from app.models.products import Product, ProductCategory, ProductImage
from app.models.watermark_configs import WatermarkConfig
from app.schemas.products import (
    ProductCategoryCreate,
    ProductCategoryResponse,
    ProductCreate,
    ProductDashboardStatsResponse,
    ProductImageCreate,
    ProductImageResponse,
    ProductListResponse,
    ProductPublicResponse,
    ProductResponse,
    ProductUpdate,
)
from app.services.audit_service import record_audit_log
from app.services.profile_service import set_actor_rls
from app.services.storage_service import ObjectStorageBackend
from app.services.watermark_service import apply_configured_watermark, apply_project_watermarks

ALLOWED_PRODUCT_IMAGE_MIMES = {"image/jpeg", "image/png", "image/webp"}
MAX_PRODUCT_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB


def _clean_text(val: str | None) -> str | None:
    if val is None:
        return None
    cleaned = nh3.clean(val, tags=set()).strip()
    return cleaned or None


def _slugify(title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:160]
    return base or "product"


def _safe_filename(name: str) -> str:
    leaf = Path(name or "image.png").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", leaf).strip("_")
    return cleaned[:120] or "image.png"


def _image_to_out(img: ProductImage) -> ProductImageResponse:
    return ProductImageResponse(
        id=str(img.id),
        product_id=str(img.product_id),
        original_filename=img.original_filename,
        mime_type=img.mime_type,
        size_bytes=int(img.size_bytes),
        alt_text=img.alt_text,
        caption=img.caption,
        is_primary=img.is_primary,
        watermark_applied=img.watermark_applied,
        sponsor_co_branded=img.sponsor_co_branded,
        watermark_config_id=str(img.watermark_config_id) if img.watermark_config_id else None,
        watermark_version=int(img.watermark_version),
        processing_status=img.processing_status,
        processing_error=img.processing_error,
        width=img.width,
        height=img.height,
        display_order=img.display_order,
        processed_url=f"/api/v1/products/{img.product_id}/images/{img.id}/processed",
        created_at=img.created_at,
    )


class ProductService:
    """Service layer for product showcase CRUD, media watermarking, and public listing."""

    async def list_categories(self, session: AsyncSession) -> list[ProductCategoryResponse]:
        rows = (
            (
                await session.execute(
                    select(ProductCategory)
                    .where(ProductCategory.is_active.is_(True))
                    .order_by(ProductCategory.sort_order.asc(), ProductCategory.name.asc())
                )
            )
            .scalars()
            .all()
        )
        return [
            ProductCategoryResponse(
                id=str(c.id),
                parent_id=str(c.parent_id) if c.parent_id else None,
                slug=c.slug,
                name=c.name,
                description=c.description,
                service_mode=c.service_mode,
                is_active=c.is_active,
                sort_order=c.sort_order,
                created_at=c.created_at,
                updated_at=c.updated_at,
            )
            for c in rows
        ]

    async def create_category(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        payload: ProductCategoryCreate,
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> ProductCategoryResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        existing = (
            await session.execute(
                select(ProductCategory).where(ProductCategory.slug == payload.slug)
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise ConflictError(
                f"Product category slug '{payload.slug}' already exists.",
                code="CATEGORY_SLUG_EXISTS",
            )
        cat = ProductCategory(
            parent_id=uuid.UUID(payload.parent_id) if payload.parent_id else None,
            slug=payload.slug,
            name=_clean_text(payload.name) or payload.name,
            description=_clean_text(payload.description),
            service_mode=payload.service_mode,
            sort_order=payload.sort_order,
            is_active=payload.is_active,
        )
        session.add(cat)
        await session.flush()
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="product_category.created",
            entity_type="product_category",
            entity_id=cat.id,
            after_state={"slug": cat.slug, "name": cat.name},
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.commit()
        return ProductCategoryResponse(
            id=str(cat.id),
            parent_id=str(cat.parent_id) if cat.parent_id else None,
            slug=cat.slug,
            name=cat.name,
            description=cat.description,
            service_mode=cat.service_mode,
            is_active=cat.is_active,
            sort_order=cat.sort_order,
            created_at=cat.created_at,
            updated_at=cat.updated_at,
        )

    async def get_dashboard_stats(
        self, session: AsyncSession, *, admin_user: User
    ) -> ProductDashboardStatsResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        total = int((await session.execute(select(func.count(Product.id)))).scalar_one() or 0)
        published = int(
            (
                await session.execute(
                    select(func.count(Product.id)).where(Product.status == "published")
                )
            ).scalar_one()
            or 0
        )
        draft = int(
            (
                await session.execute(
                    select(func.count(Product.id)).where(Product.status == "draft")
                )
            ).scalar_one()
            or 0
        )
        archived = int(
            (
                await session.execute(
                    select(func.count(Product.id)).where(Product.status == "archived")
                )
            ).scalar_one()
            or 0
        )
        featured = int(
            (
                await session.execute(
                    select(func.count(Product.id)).where(Product.featured.is_(True))
                )
            ).scalar_one()
            or 0
        )
        with_images = select(ProductImage.product_id).distinct()
        missing_images = int(
            (
                await session.execute(
                    select(func.count(Product.id)).where(Product.id.notin_(with_images))
                )
            ).scalar_one()
            or 0
        )
        watermark_errors = int(
            (
                await session.execute(
                    select(func.count(func.distinct(ProductImage.product_id))).where(
                        ProductImage.processing_status == "failed"
                    )
                )
            ).scalar_one()
            or 0
        )
        cutoff = datetime.now(UTC) - timedelta(days=7)
        recently_updated = int(
            (
                await session.execute(
                    select(func.count(Product.id)).where(Product.updated_at >= cutoff)
                )
            ).scalar_one()
            or 0
        )
        return ProductDashboardStatsResponse(
            total_products=total,
            published_products=published,
            draft_products=draft,
            archived_products=archived,
            featured_products=featured,
            unpublished_products=max(0, total - published),
            missing_images_count=missing_images,
            watermark_errors_count=watermark_errors,
            recently_updated_count=recently_updated,
        )

    async def _build_admin_product_out(
        self, session: AsyncSession, product: Product
    ) -> ProductResponse:
        cat = (
            await session.execute(
                select(ProductCategory).where(ProductCategory.id == product.category_id)
            )
        ).scalar_one()
        imgs = (
            (
                await session.execute(
                    select(ProductImage)
                    .where(ProductImage.product_id == product.id)
                    .order_by(ProductImage.is_primary.desc(), ProductImage.display_order.asc())
                )
            )
            .scalars()
            .all()
        )
        img_outs = [_image_to_out(i) for i in imgs]
        main_url = img_outs[0].processed_url if img_outs else None
        return ProductResponse(
            id=str(product.id),
            slug=product.slug,
            sku=product.sku,
            brand=product.brand,
            title=product.title,
            description=product.description,
            short_description=product.short_description,
            full_description=product.full_description,
            highlights=product.highlights,
            technical_specifications=product.technical_specifications,
            features=product.features,
            admin_notes=product.admin_notes,
            category_id=str(product.category_id),
            category_slug=cat.slug,
            category_name=cat.name,
            subcategory_id=str(product.subcategory_id) if product.subcategory_id else None,
            watermark_config_id=(
                str(product.watermark_config_id) if product.watermark_config_id else None
            ),
            display_order=product.display_order,
            featured=product.featured,
            featured_order=product.featured_order,
            featured_heading=product.featured_heading,
            featured_description=product.featured_description,
            is_public=product.is_public,
            status=product.status,
            created_by=str(product.created_by),
            last_updated_by=str(product.last_updated_by) if product.last_updated_by else None,
            created_at=product.created_at,
            updated_at=product.updated_at,
            published_at=product.published_at,
            image_count=len(img_outs),
            main_image_url=main_url,
            images=img_outs,
        )

    async def list_admin_products(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        search: str | None = None,
        category_id: uuid.UUID | None = None,
        status_filter: str | None = None,
        featured_filter: bool | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
        sort_by: str = "updated_desc",
        page: int = 1,
        page_size: int = 20,
    ) -> ProductListResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        stmt = select(Product)
        if search and search.strip():
            term = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    Product.title.ilike(term),
                    Product.description.ilike(term),
                    Product.sku.ilike(term),
                    Product.brand.ilike(term),
                )
            )
        if category_id:
            stmt = stmt.where(Product.category_id == category_id)
        if status_filter:
            stmt = stmt.where(Product.status == status_filter)
        if featured_filter is not None:
            stmt = stmt.where(Product.featured.is_(featured_filter))
        if date_from:
            stmt = stmt.where(Product.updated_at >= date_from)
        if date_to:
            stmt = stmt.where(Product.updated_at <= date_to)

        total = int(
            (await session.execute(select(func.count()).select_from(stmt.subquery()))).scalar_one()
            or 0
        )
        if sort_by == "featured_order":
            stmt = stmt.order_by(Product.featured.desc(), Product.featured_order.asc())
        elif sort_by == "title_asc":
            stmt = stmt.order_by(Product.title.asc())
        elif sort_by == "created_desc":
            stmt = stmt.order_by(Product.created_at.desc())
        else:
            stmt = stmt.order_by(Product.updated_at.desc())

        offset = (page - 1) * page_size
        rows = (await session.execute(stmt.offset(offset).limit(page_size))).scalars().all()
        items = [await self._build_admin_product_out(session, row) for row in rows]
        return ProductListResponse(items=items, total=total, page=page, page_size=page_size)

    async def get_admin_product(
        self, session: AsyncSession, *, admin_user: User, product_id: uuid.UUID
    ) -> ProductResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        row = (
            await session.execute(select(Product).where(Product.id == product_id))
        ).scalar_one_or_none()
        if row is None:
            raise NotFoundError("Product not found.", code="PRODUCT_NOT_FOUND")
        return await self._build_admin_product_out(session, row)

    async def create_product(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        payload: ProductCreate,
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> ProductResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        cat_uuid = uuid.UUID(payload.category_id)
        cat = (
            await session.execute(select(ProductCategory).where(ProductCategory.id == cat_uuid))
        ).scalar_one_or_none()
        if cat is None:
            raise NotFoundError("Product category not found.", code="CATEGORY_NOT_FOUND")

        title = _clean_text(payload.title) or payload.title
        slug = f"{_slugify(title)}-{uuid.uuid4().hex[:6]}"
        now = datetime.now(UTC)
        product = Product(
            category_id=cat_uuid,
            subcategory_id=uuid.UUID(payload.subcategory_id) if payload.subcategory_id else None,
            watermark_config_id=(
                uuid.UUID(payload.watermark_config_id) if payload.watermark_config_id else None
            ),
            sku=_clean_text(payload.sku),
            brand=_clean_text(payload.brand),
            slug=slug,
            title=title,
            description=_clean_text(payload.description) or payload.description,
            short_description=_clean_text(payload.short_description),
            full_description=_clean_text(payload.full_description),
            highlights=_clean_text(payload.highlights),
            technical_specifications=_clean_text(payload.technical_specifications),
            features=_clean_text(payload.features),
            admin_notes=_clean_text(payload.admin_notes),
            display_order=payload.display_order,
            is_public=payload.is_public,
            status=payload.status,
            featured=payload.featured,
            featured_order=payload.featured_order,
            featured_heading=_clean_text(payload.featured_heading),
            featured_description=_clean_text(payload.featured_description),
            published_at=now if payload.status == "published" else None,
            created_by=admin_user.id,
            last_updated_by=admin_user.id,
        )
        session.add(product)
        await session.flush()
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="product.created",
            entity_type="product",
            entity_id=product.id,
            after_state={
                "title": product.title,
                "status": product.status,
                "featured": product.featured,
            },
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.commit()
        return await self.get_admin_product(session, admin_user=admin_user, product_id=product.id)

    async def update_product(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        product_id: uuid.UUID,
        payload: ProductUpdate,
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> ProductResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        product = (
            await session.execute(select(Product).where(Product.id == product_id))
        ).scalar_one_or_none()
        if product is None:
            raise NotFoundError("Product not found.", code="PRODUCT_NOT_FOUND")

        before = {"status": product.status, "featured": product.featured, "title": product.title}
        data = payload.model_dump(exclude_unset=True)
        for field in (
            "title",
            "description",
            "short_description",
            "full_description",
            "highlights",
            "technical_specifications",
            "features",
            "admin_notes",
            "sku",
            "brand",
            "featured_heading",
            "featured_description",
        ):
            if field in data:
                setattr(product, field, _clean_text(data[field]))
        for field in ("display_order", "featured_order", "featured", "is_public"):
            if field in data:
                setattr(product, field, data[field])
        if data.get("category_id"):
            product.category_id = uuid.UUID(data["category_id"])
        if "subcategory_id" in data:
            product.subcategory_id = (
                uuid.UUID(data["subcategory_id"]) if data["subcategory_id"] else None
            )
        if "watermark_config_id" in data:
            product.watermark_config_id = (
                uuid.UUID(data["watermark_config_id"]) if data["watermark_config_id"] else None
            )
        if data.get("status"):
            product.status = data["status"]
            if data["status"] == "published" and product.published_at is None:
                product.published_at = datetime.now(UTC)

        product.last_updated_by = admin_user.id
        await session.flush()
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="product.updated",
            entity_type="product",
            entity_id=product.id,
            before_state=before,
            after_state={
                "status": product.status,
                "featured": product.featured,
                "title": product.title,
            },
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.commit()
        return await self.get_admin_product(session, admin_user=admin_user, product_id=product.id)

    async def set_publish_state(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        product_id: uuid.UUID,
        target_status: str,
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> ProductResponse:
        return await self.update_product(
            session,
            admin_user=admin_user,
            product_id=product_id,
            payload=ProductUpdate(status=target_status),
            request_id=request_id,
            ip_address=ip_address,
        )

    async def set_featured_state(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        product_id: uuid.UUID,
        featured: bool,
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> ProductResponse:
        return await self.update_product(
            session,
            admin_user=admin_user,
            product_id=product_id,
            payload=ProductUpdate(featured=featured),
            request_id=request_id,
            ip_address=ip_address,
        )

    async def upload_product_image(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        product_id: uuid.UUID,
        file_bytes: bytes,
        filename: str,
        content_type: str,
        metadata: ProductImageCreate,
        storage: ObjectStorageBackend,
        bucket: str = "vorksy-uploads",
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> ProductImageResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        product = (
            await session.execute(select(Product).where(Product.id == product_id))
        ).scalar_one_or_none()
        if product is None:
            raise NotFoundError("Product not found.", code="PRODUCT_NOT_FOUND")
        cat = (
            await session.execute(
                select(ProductCategory).where(ProductCategory.id == product.category_id)
            )
        ).scalar_one()

        if content_type not in ALLOWED_PRODUCT_IMAGE_MIMES:
            raise ValidationError(
                "Only JPEG, PNG, and WebP product images are allowed.",
                code="UNSUPPORTED_IMAGE_MIME",
            )
        if not file_bytes or len(file_bytes) > MAX_PRODUCT_IMAGE_BYTES:
            raise ValidationError(
                "Product image must be between 1 byte and 10 MB.",
                code="INVALID_IMAGE_SIZE",
            )

        try:
            with Image.open(BytesIO(file_bytes)) as img_obj:
                img_obj.verify()
            with Image.open(BytesIO(file_bytes)) as img_dims:
                width, height = img_dims.size
                img_fmt = (img_dims.format or "").upper()
        except (UnidentifiedImageError, OSError, ValueError) as exc:
            raise ValidationError("Invalid or corrupted image file.", code="INVALID_IMAGE") from exc

        expected_fmt = {
            "image/jpeg": "JPEG",
            "image/png": "PNG",
            "image/webp": "WEBP",
        }[content_type]
        if img_fmt != expected_fmt:
            raise ValidationError(
                "Image content format does not match declared MIME type.",
                code="MIME_CONTENT_MISMATCH",
            )

        image_id = uuid.uuid4()
        safe_name = _safe_filename(filename)
        original_key = f"products/{product_id}/originals/{image_id}_{safe_name}"
        processed_key = f"products/{product_id}/processed/{image_id}_{safe_name}"
        await storage.put_object_bytes(
            bucket=bucket, key=original_key, data=file_bytes, content_type=content_type
        )

        # Resolve applicable WatermarkConfig (product override -> active service/product rule)
        cfg = None
        if product.watermark_config_id:
            cfg = (
                await session.execute(
                    select(WatermarkConfig).where(
                        WatermarkConfig.id == product.watermark_config_id
                    )
                )
            ).scalar_one_or_none()
        if cfg is None:
            cfg = (
                await session.execute(
                    select(WatermarkConfig)
                    .where(
                        WatermarkConfig.publication_status == "active",
                        WatermarkConfig.is_enabled.is_(True),
                        or_(
                            WatermarkConfig.service_slug == cat.slug,
                            WatermarkConfig.application_scope == "product",
                        ),
                    )
                    .order_by(WatermarkConfig.service_slug.is_not(None).desc())
                    .limit(1)
                )
            ).scalar_one_or_none()

        wm_applied = False
        sponsor_branded = False
        wm_cfg_id = cfg.id if cfg else None
        wm_version = cfg.version if cfg else 1
        proc_status = "processed"
        proc_error: str | None = None

        try:
            if cfg is not None:
                res = apply_configured_watermark(
                    file_bytes,
                    mime_type=content_type,
                    watermark_type=cfg.watermark_type,
                    position=cfg.position,
                    opacity=cfg.opacity,
                    width_ratio=cfg.width_ratio,
                    margin_x=cfg.margin_x,
                    margin_y=cfg.margin_y,
                    rotation=cfg.rotation,
                    is_enabled=cfg.is_enabled,
                    service_slug=cat.slug,
                    layers=cfg.layers,
                )
            else:
                res = apply_project_watermarks(
                    file_bytes, mime_type=content_type, category_slug=cat.slug
                )
            await storage.put_object_bytes(
                bucket=bucket, key=processed_key, data=res.data, content_type=content_type
            )
            wm_applied = res.watermark_applied
            sponsor_branded = res.sponsor_co_branded
        except Exception as exc:
            proc_status = "failed"
            proc_error = f"Watermark processing failed: {type(exc).__name__}"
            processed_key = None  # type: ignore[assignment]

        existing_count = int(
            (
                await session.execute(
                    select(func.count(ProductImage.id)).where(ProductImage.product_id == product_id)
                )
            ).scalar_one()
            or 0
        )
        make_primary = metadata.is_primary or existing_count == 0
        if make_primary and existing_count > 0:
            await session.execute(
                update(ProductImage)
                .where(ProductImage.product_id == product_id)
                .values(is_primary=False)
            )

        rec = ProductImage(
            id=image_id,
            product_id=product_id,
            original_key=original_key,
            processed_key=processed_key,
            display_order=metadata.display_order,
            is_primary=make_primary,
            watermark_applied=wm_applied,
            sponsor_co_branded=sponsor_branded,
            watermark_config_id=wm_cfg_id,
            watermark_version=wm_version,
            processing_status=proc_status,
            processing_error=proc_error,
            width=width,
            height=height,
            mime_type=content_type,
            size_bytes=len(file_bytes),
            original_filename=safe_name,
            alt_text=_clean_text(metadata.alt_text),
            caption=_clean_text(metadata.caption),
        )
        session.add(rec)
        await session.flush()
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="product.image_uploaded",
            entity_type="product_image",
            entity_id=rec.id,
            after_state={
                "product_id": str(product_id),
                "processing_status": proc_status,
                "watermark_applied": wm_applied,
                "sponsor_co_branded": sponsor_branded,
            },
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.commit()
        return _image_to_out(rec)

    async def set_primary_image(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        product_id: uuid.UUID,
        image_id: uuid.UUID,
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> ProductImageResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        img = (
            await session.execute(
                select(ProductImage).where(
                    ProductImage.id == image_id, ProductImage.product_id == product_id
                )
            )
        ).scalar_one_or_none()
        if img is None:
            raise NotFoundError("Product image not found.", code="PRODUCT_IMAGE_NOT_FOUND")
        await session.execute(
            update(ProductImage)
            .where(ProductImage.product_id == product_id)
            .values(is_primary=False)
        )
        img.is_primary = True
        await session.flush()
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="product.image_primary_changed",
            entity_type="product_image",
            entity_id=img.id,
            after_state={"product_id": str(product_id)},
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.commit()
        return _image_to_out(img)

    async def delete_product_image(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        product_id: uuid.UUID,
        image_id: uuid.UUID,
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> None:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        img = (
            await session.execute(
                select(ProductImage).where(
                    ProductImage.id == image_id, ProductImage.product_id == product_id
                )
            )
        ).scalar_one_or_none()
        if img is None:
            raise NotFoundError("Product image not found.", code="PRODUCT_IMAGE_NOT_FOUND")
        await session.delete(img)
        await session.flush()
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="product.image_deleted",
            entity_type="product_image",
            entity_id=image_id,
            after_state={"product_id": str(product_id)},
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.commit()

    async def get_processed_image_bytes(
        self,
        session: AsyncSession,
        *,
        product_id: uuid.UUID,
        image_id: uuid.UUID,
        storage: ObjectStorageBackend,
        bucket: str = "vorksy-uploads",
        is_admin: bool = False,
        admin_user_id: uuid.UUID | None = None,
    ) -> tuple[bytes, str]:
        if is_admin and admin_user_id is not None:
            await set_actor_rls(session, user_id=admin_user_id, role="admin")
        product = (
            await session.execute(select(Product).where(Product.id == product_id))
        ).scalar_one_or_none()
        if product is None:
            raise NotFoundError("Product not found.", code="PRODUCT_NOT_FOUND")
        if not is_admin and (product.status != "published" or not product.is_public):
            raise NotFoundError("Product not found.", code="PRODUCT_NOT_FOUND")
        img = (
            await session.execute(
                select(ProductImage).where(
                    ProductImage.id == image_id, ProductImage.product_id == product_id
                )
            )
        ).scalar_one_or_none()
        if img is None or img.processing_status != "processed" or not img.processed_key:
            raise NotFoundError("Processed product image not available.", code="IMAGE_NOT_READY")
        return await storage.get_object_bytes(bucket=bucket, key=img.processed_key), img.mime_type

    async def get_original_image_bytes(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        product_id: uuid.UUID,
        image_id: uuid.UUID,
        storage: ObjectStorageBackend,
        bucket: str = "vorksy-uploads",
    ) -> tuple[bytes, str]:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        img = (
            await session.execute(
                select(ProductImage).where(
                    ProductImage.id == image_id, ProductImage.product_id == product_id
                )
            )
        ).scalar_one_or_none()
        if img is None:
            raise NotFoundError("Product image not found.", code="PRODUCT_IMAGE_NOT_FOUND")
        if img.product_id != product_id:
            raise ForbiddenError("Forbidden.", code="FORBIDDEN")
        return await storage.get_object_bytes(bucket=bucket, key=img.original_key), img.mime_type

    async def list_public_products(
        self,
        session: AsyncSession,
        *,
        category_slug: str | None = None,
        featured_only: bool = False,
        search: str | None = None,
        limit: int = 24,
    ) -> list[ProductPublicResponse]:
        stmt = select(Product).where(Product.status == "published", Product.is_public.is_(True))
        if category_slug:
            cat = (
                await session.execute(
                    select(ProductCategory).where(ProductCategory.slug == category_slug)
                )
            ).scalar_one_or_none()
            if cat is None:
                return []
            stmt = stmt.where(Product.category_id == cat.id)
        if featured_only:
            stmt = stmt.where(Product.featured.is_(True))
        if search and search.strip():
            term = f"%{search.strip()}%"
            stmt = stmt.where(or_(Product.title.ilike(term), Product.description.ilike(term)))

        stmt = stmt.order_by(
            Product.featured.desc(),
            Product.featured_order.asc(),
            Product.display_order.asc(),
            Product.published_at.desc(),
        ).limit(max(1, min(100, limit)))
        rows = (await session.execute(stmt)).scalars().all()
        out: list[ProductPublicResponse] = []
        for row in rows:
            adm = await self._build_admin_product_out(session, row)
            out.append(
                ProductPublicResponse(
                    id=adm.id,
                    slug=adm.slug,
                    brand=adm.brand,
                    title=adm.title,
                    description=adm.description,
                    short_description=adm.short_description,
                    full_description=adm.full_description,
                    highlights=adm.highlights,
                    technical_specifications=adm.technical_specifications,
                    features=adm.features,
                    category_slug=adm.category_slug,
                    category_name=adm.category_name,
                    featured=adm.featured,
                    featured_order=adm.featured_order,
                    featured_heading=adm.featured_heading,
                    featured_description=adm.featured_description,
                    published_at=adm.published_at,
                    main_image_url=adm.main_image_url,
                    images=adm.images,
                )
            )
        return out

    async def get_public_product(
        self, session: AsyncSession, *, id_or_slug: str
    ) -> ProductPublicResponse:
        stmt = select(Product).where(Product.status == "published", Product.is_public.is_(True))
        try:
            pid = uuid.UUID(id_or_slug)
            stmt = stmt.where(Product.id == pid)
        except ValueError:
            stmt = stmt.where(Product.slug == id_or_slug)
        row = (await session.execute(stmt)).scalar_one_or_none()
        if row is None:
            raise NotFoundError("Product not found.", code="PRODUCT_NOT_FOUND")
        adm = await self._build_admin_product_out(session, row)
        return ProductPublicResponse(
            id=adm.id,
            slug=adm.slug,
            brand=adm.brand,
            title=adm.title,
            description=adm.description,
            short_description=adm.short_description,
            full_description=adm.full_description,
            highlights=adm.highlights,
            technical_specifications=adm.technical_specifications,
            features=adm.features,
            category_slug=adm.category_slug,
            category_name=adm.category_name,
            featured=adm.featured,
            featured_order=adm.featured_order,
            featured_heading=adm.featured_heading,
            featured_description=adm.featured_description,
            published_at=adm.published_at,
            main_image_url=adm.main_image_url,
            images=adm.images,
        )
