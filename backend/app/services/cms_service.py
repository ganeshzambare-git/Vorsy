"""Service layer for Admin-controlled Homepage CMS with Draft/Publish/Revision History."""

import uuid
from datetime import UTC, datetime
from typing import Any

import nh3
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.exceptions import NotFoundError
from app.models.cms import HomepageCmsContent, HomepageCmsRevision
from app.models.identity import User
from app.models.service_review import ServiceReview
from app.schemas.cms import (
    HomepageCmsAdminResponse,
    HomepageCmsPublicResponse,
    HomepageCmsRevisionResponse,
    HomepageCmsUpdateRequest,
    ServiceReviewCreateRequest,
    ServiceReviewResponse,
)
from app.services.audit_service import record_audit_log
from app.services.profile_service import set_actor_rls

DEFAULT_CMS_VALUES: dict[str, Any] = {
    "hero_headline": "YOUR IDEAS. OUR TALENT. LIMITLESS POSSIBILITIES.",
    "hero_subheadline": (
        "From electrical projects and photography to AI development and enterprise IT solutions, "
        "VORKSY connects you with the right professionals to turn your ideas into reality."
    ),
    "hero_primary_cta_label": "Post Your Project",
    "hero_secondary_cta_label": "Become a Freelancer",
    "hero_image_url": "/images/media/model-photography-editorial.jpg",
    "fee_announcement_title": "10% COMMISSION ON SITE OR PROJECT REFERRALS",
    "fee_announcement_description": (
        "Provide working sites, electrical sites, photography shoots, or AI & IT projects "
        "to VORKSY and earn a 10% site or project referral commission."
    ),
    "referral_title": "REFER TALENT. EARN REWARDS.",
    "referral_description": (
        "Know someone who can bring customers, electrical projects, photography assignments, "
        "AI projects, or IT freelancing opportunities to VORKSY? Refer them and join our community."
    ),
    "referral_badge_text": "COMING SOON",
    "offers_banner_title": "EXCITING OFFERS ARE COMING SOON!",
    "offers_banner_description": (
        "New opportunities, special launch offers, and exciting rewards are on the way. "
        "Stay connected with VORKSY."
    ),
    "offers_badge_text": "COMING SOON",
    "extra_sections": {
        "referral_reward_disclosure": "Referral Reward: Amount Disclosed Soon",
        "project_card_title": "BRING YOUR PROJECTS TO VORKSY",
    },
}


def _clean(val: str) -> str:
    return nh3.clean(val, tags=set()).strip()


def _snapshot(row: HomepageCmsContent) -> dict[str, Any]:
    return {
        "hero_headline": row.hero_headline,
        "hero_subheadline": row.hero_subheadline,
        "hero_primary_cta_label": row.hero_primary_cta_label,
        "hero_secondary_cta_label": row.hero_secondary_cta_label,
        "hero_image_url": row.hero_image_url,
        "fee_announcement_title": row.fee_announcement_title,
        "fee_announcement_description": row.fee_announcement_description,
        "referral_title": row.referral_title,
        "referral_description": row.referral_description,
        "referral_badge_text": row.referral_badge_text,
        "offers_banner_title": row.offers_banner_title,
        "offers_banner_description": row.offers_banner_description,
        "offers_badge_text": row.offers_badge_text,
        "extra_sections": row.extra_sections or {},
    }


class CmsService:
    """Manages homepage announcement drafts, publishing, and revisions."""

    async def get_public_homepage_config(
        self, session: AsyncSession, *, settings: Settings, slug: str = "default"
    ) -> HomepageCmsPublicResponse:
        row = (
            await session.execute(
                select(HomepageCmsContent).where(
                    HomepageCmsContent.slug == slug,
                    HomepageCmsContent.status == "published",
                )
            )
        ).scalar_one_or_none()
        fee_bps = int(settings.platform_fee_bps)
        fee_pct = round(fee_bps / 100.0, 2)
        if row is None:
            return HomepageCmsPublicResponse(
                status="published",
                version=1,
                platform_fee_percent=fee_pct,
                platform_fee_bps=fee_bps,
                published_at=None,
                **DEFAULT_CMS_VALUES,
            )
        return HomepageCmsPublicResponse(
            status=row.status,
            version=row.version,
            platform_fee_percent=fee_pct,
            platform_fee_bps=fee_bps,
            hero_headline=row.hero_headline,
            hero_subheadline=row.hero_subheadline,
            hero_primary_cta_label=row.hero_primary_cta_label,
            hero_secondary_cta_label=row.hero_secondary_cta_label,
            hero_image_url=row.hero_image_url,
            fee_announcement_title=row.fee_announcement_title,
            fee_announcement_description=row.fee_announcement_description,
            referral_title=row.referral_title,
            referral_description=row.referral_description,
            referral_badge_text=row.referral_badge_text,
            offers_banner_title=row.offers_banner_title,
            offers_banner_description=row.offers_banner_description,
            offers_badge_text=row.offers_badge_text,
            extra_sections=row.extra_sections or {},
            published_at=row.published_at,
        )

    async def _get_or_init_default(
        self, session: AsyncSession, *, admin_user: User, slug: str = "default"
    ) -> HomepageCmsContent:
        row = (
            await session.execute(
                select(HomepageCmsContent).where(HomepageCmsContent.slug == slug)
            )
        ).scalar_one_or_none()
        if row is not None:
            return row
        row = HomepageCmsContent(
            slug=slug,
            status="draft",
            version=1,
            updated_by=admin_user.id,
            **DEFAULT_CMS_VALUES,
        )
        session.add(row)
        await session.flush()
        return row

    def _to_admin_out(
        self, row: HomepageCmsContent, *, settings: Settings
    ) -> HomepageCmsAdminResponse:
        fee_bps = int(settings.platform_fee_bps)
        return HomepageCmsAdminResponse(
            id=str(row.id),
            slug=row.slug,
            status=row.status,
            version=row.version,
            platform_fee_percent=round(fee_bps / 100.0, 2),
            platform_fee_bps=fee_bps,
            hero_headline=row.hero_headline,
            hero_subheadline=row.hero_subheadline,
            hero_primary_cta_label=row.hero_primary_cta_label,
            hero_secondary_cta_label=row.hero_secondary_cta_label,
            hero_image_url=row.hero_image_url,
            fee_announcement_title=row.fee_announcement_title,
            fee_announcement_description=row.fee_announcement_description,
            referral_title=row.referral_title,
            referral_description=row.referral_description,
            referral_badge_text=row.referral_badge_text,
            offers_banner_title=row.offers_banner_title,
            offers_banner_description=row.offers_banner_description,
            offers_badge_text=row.offers_badge_text,
            extra_sections=row.extra_sections or {},
            updated_by=str(row.updated_by) if row.updated_by else None,
            published_by=str(row.published_by) if row.published_by else None,
            published_at=row.published_at,
            updated_at=row.updated_at,
        )

    async def get_admin_homepage(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        settings: Settings,
        slug: str = "default",
    ) -> HomepageCmsAdminResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        row = await self._get_or_init_default(session, admin_user=admin_user, slug=slug)
        await session.refresh(row)
        out = self._to_admin_out(row, settings=settings)
        await session.commit()
        return out

    async def save_draft(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        payload: HomepageCmsUpdateRequest,
        settings: Settings,
        slug: str = "default",
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> HomepageCmsAdminResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        row = await self._get_or_init_default(session, admin_user=admin_user, slug=slug)
        row.hero_headline = _clean(payload.hero_headline)
        row.hero_subheadline = _clean(payload.hero_subheadline)
        row.hero_primary_cta_label = _clean(payload.hero_primary_cta_label)
        row.hero_secondary_cta_label = _clean(payload.hero_secondary_cta_label)
        row.hero_image_url = _clean(payload.hero_image_url) if payload.hero_image_url else None
        row.fee_announcement_title = _clean(payload.fee_announcement_title)
        row.fee_announcement_description = _clean(payload.fee_announcement_description)
        row.referral_title = _clean(payload.referral_title)
        row.referral_description = _clean(payload.referral_description)
        row.referral_badge_text = _clean(payload.referral_badge_text)
        row.offers_banner_title = _clean(payload.offers_banner_title)
        row.offers_banner_description = _clean(payload.offers_banner_description)
        row.offers_badge_text = _clean(payload.offers_badge_text)
        row.extra_sections = payload.extra_sections
        row.status = "draft"
        row.version = int(row.version) + 1
        row.updated_by = admin_user.id
        await session.flush()

        session.add(
            HomepageCmsRevision(
                cms_id=row.id,
                version=row.version,
                action="draft_saved",
                snapshot=_snapshot(row),
                actor_user_id=admin_user.id,
            )
        )
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="cms.homepage_draft_saved",
            entity_type="homepage_cms",
            entity_id=row.id,
            after_state={"version": row.version},
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.refresh(row)
        out = self._to_admin_out(row, settings=settings)
        await session.commit()
        return out

    async def publish(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        settings: Settings,
        slug: str = "default",
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> HomepageCmsAdminResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        row = await self._get_or_init_default(session, admin_user=admin_user, slug=slug)
        row.status = "published"
        row.published_by = admin_user.id
        row.published_at = datetime.now(UTC)
        await session.flush()
        session.add(
            HomepageCmsRevision(
                cms_id=row.id,
                version=row.version,
                action="published",
                snapshot=_snapshot(row),
                actor_user_id=admin_user.id,
            )
        )
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="cms.homepage_published",
            entity_type="homepage_cms",
            entity_id=row.id,
            after_state={"version": row.version},
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.refresh(row)
        out = self._to_admin_out(row, settings=settings)
        await session.commit()
        return out

    async def list_revisions(
        self, session: AsyncSession, *, admin_user: User, slug: str = "default"
    ) -> list[HomepageCmsRevisionResponse]:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        row = (
            await session.execute(
                select(HomepageCmsContent).where(HomepageCmsContent.slug == slug)
            )
        ).scalar_one_or_none()
        if row is None:
            return []
        rows = (
            (
                await session.execute(
                    select(HomepageCmsRevision)
                    .where(HomepageCmsRevision.cms_id == row.id)
                    .order_by(HomepageCmsRevision.version.desc())
                    .limit(25)
                )
            )
            .scalars()
            .all()
        )
        return [
            HomepageCmsRevisionResponse(
                id=str(r.id),
                version=r.version,
                action=r.action,
                snapshot=r.snapshot,
                actor_user_id=str(r.actor_user_id),
                created_at=r.created_at,
            )
            for r in rows
        ]

    async def rollback(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        revision_id: uuid.UUID,
        settings: Settings,
        request_id: str | None = None,
        ip_address: str = "127.0.0.1",
    ) -> HomepageCmsAdminResponse:
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        rev = (
            await session.execute(
                select(HomepageCmsRevision).where(HomepageCmsRevision.id == revision_id)
            )
        ).scalar_one_or_none()
        if rev is None:
            raise NotFoundError("CMS revision not found.", code="CMS_REVISION_NOT_FOUND")
        row = (
            await session.execute(
                select(HomepageCmsContent).where(HomepageCmsContent.id == rev.cms_id)
            )
        ).scalar_one_or_none()
        if row is None:
            row = await self._get_or_init_default(session, admin_user=admin_user)
        snap = rev.snapshot
        for key in (
            "hero_headline",
            "hero_subheadline",
            "hero_primary_cta_label",
            "hero_secondary_cta_label",
            "hero_image_url",
            "fee_announcement_title",
            "fee_announcement_description",
            "referral_title",
            "referral_description",
            "referral_badge_text",
            "offers_banner_title",
            "offers_banner_description",
            "offers_badge_text",
            "extra_sections",
        ):
            if key in snap:
                setattr(row, key, snap[key])
        row.version = int(row.version) + 1
        row.status = "published"
        row.updated_by = admin_user.id
        row.published_by = admin_user.id
        row.published_at = datetime.now(UTC)
        await session.flush()
        session.add(
            HomepageCmsRevision(
                cms_id=row.id,
                version=row.version,
                action="rolled_back",
                snapshot=_snapshot(row),
                actor_user_id=admin_user.id,
            )
        )
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="cms.homepage_rolled_back",
            entity_type="homepage_cms",
            entity_id=row.id,
            after_state={"restored_from_version": rev.version, "new_version": row.version},
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.refresh(row)
        out = self._to_admin_out(row, settings=settings)
        await session.commit()
        return out

    async def list_public_reviews(self, session: AsyncSession) -> list[ServiceReviewResponse]:
        rows = (
            (
                await session.execute(
                    select(ServiceReview)
                    .where(ServiceReview.is_published.is_(True))
                    .order_by(ServiceReview.created_at.desc())
                    .limit(24)
                )
            )
            .scalars()
            .all()
        )
        return [
            ServiceReviewResponse(
                id=str(r.id),
                reviewer_name=r.reviewer_name,
                role_label=r.role_label,
                service_vertical=r.service_vertical,
                rating=r.rating,
                quote=r.quote,
                created_at=r.created_at,
            )
            for r in rows
        ]

    async def create_public_review(
        self, session: AsyncSession, *, payload: ServiceReviewCreateRequest
    ) -> ServiceReviewResponse:
        row = ServiceReview(
            reviewer_name=_clean(payload.reviewer_name),
            role_label=_clean(payload.role_label),
            service_vertical=payload.service_vertical,
            rating=payload.rating,
            quote=_clean(payload.quote),
            is_published=True,
        )
        session.add(row)
        await session.flush()
        await session.refresh(row)
        out = ServiceReviewResponse(
            id=str(row.id),
            reviewer_name=row.reviewer_name,
            role_label=row.role_label,
            service_vertical=row.service_vertical,
            rating=row.rating,
            quote=row.quote,
            created_at=row.created_at,
        )
        await session.commit()
        return out
