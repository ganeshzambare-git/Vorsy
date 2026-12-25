"""Immediate privacy-enforced client contact reveal service (BR-004)."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import insert, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rate_limit import RateLimiter
from app.exceptions import ForbiddenError, NotFoundError
from app.models.identity import User
from app.models.marketplace import Application, Project
from app.models.privacy_notifications import ContactAccessLog
from app.models.profiles import ClientProfile, FreelancerProfile
from app.schemas.application import ContactRevealResponse
from app.services.notification_service import record_notification
from app.services.profile_service import resolve_visible_client_contact, set_actor_rls

CONTACT_REVEAL_LIMIT_PER_HOUR = 10
CONTACT_REVEAL_WINDOW_SECONDS = 3600


class ContactRevealService:
    """Authorizes, rate-limits, filters, and logs application-stage client contact reveals."""

    async def reveal_client_contact(
        self,
        session: AsyncSession,
        *,
        application_id: uuid.UUID,
        freelancer_user: User,
        rate_limiter: RateLimiter,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> ContactRevealResponse:
        """Return only explicitly permitted contact fields and log reveal immutably."""
        if freelancer_user.account_type != "freelancer":
            raise ForbiddenError(
                "Only authenticated freelancers can access application contact details.",
                code="FREELANCER_ROLE_REQUIRED",
            )

        await set_actor_rls(
            session, user_id=freelancer_user.id, role=freelancer_user.account_type
        )
        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.user_id == freelancer_user.id)
            )
        ).scalar_one_or_none()
        if fp is None:
            raise ForbiddenError(
                "Freelancer profile is required to access application contact details.",
                code="FREELANCER_PROFILE_REQUIRED",
            )

        app_row = (
            await session.execute(select(Application).where(Application.id == application_id))
        ).scalar_one_or_none()
        if app_row is None:
            raise NotFoundError("Application not found.", code="APPLICATION_NOT_FOUND")
        if app_row.freelancer_id != fp.id:
            raise ForbiddenError(
                "You can only inspect contact details for your own applications.",
                code="APPLICATION_FORBIDDEN",
            )
        if app_row.status == "withdrawn":
            raise ForbiddenError(
                "Contact details are unavailable for withdrawn applications.",
                code="APPLICATION_WITHDRAWN",
            )

        await rate_limiter.enforce(
            f"ratelimit:contact_reveal:user:{freelancer_user.id}",
            limit=CONTACT_REVEAL_LIMIT_PER_HOUR,
            window_seconds=CONTACT_REVEAL_WINDOW_SECONDS,
            message="Hourly contact reveal limit reached (10 per hour). Please try again later.",
        )

        proj = (
            await session.execute(
                select(Project).where(
                    Project.id == app_row.project_id, Project.deleted_at.is_(None)
                )
            )
        ).scalar_one_or_none()
        if proj is None:
            raise NotFoundError("Associated project not found.", code="PROJECT_NOT_FOUND")

        client_profile = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == proj.client_id)
            )
        ).scalar_one()
        client_user = (
            await session.execute(select(User).where(User.id == client_profile.user_id))
        ).scalar_one_or_none()

        email, phone_e164, business_address = await resolve_visible_client_contact(
            session,
            client_profile=client_profile,
            client_user=client_user,
            viewer_user_id=freelancer_user.id,
            viewer_role=freelancer_user.account_type,
            project_id=proj.id,
            ip_address=ip_address,
            log_reveal=False,
        )

        revealed_fields: list[str] = []
        if email:
            revealed_fields.append("email")
        if phone_e164:
            revealed_fields.append("phone")
        if business_address:
            revealed_fields.append("address")
        if not revealed_fields:
            revealed_fields.append("metadata_only")

        logged_at = datetime.now(UTC)
        # Direct insert without RETURNING works cleanly with contact_access_logs RLS & triggers.
        await session.execute(
            insert(ContactAccessLog).values(
                access_request_id=None,
                viewer_user_id=freelancer_user.id,
                subject_user_id=client_profile.user_id,
                fields_revealed=revealed_fields,
                ip_address=ip_address,
                user_agent=user_agent[:512] if user_agent else None,
            )
        )
        await record_notification(
            session,
            user_id=client_profile.user_id,
            category="privacy",
            title=f"Contact details accessed for {proj.project_ref}",
            body=(
                f"Applicant viewed authorized contact fields ({', '.join(revealed_fields)}) "
                "under BR-004 privacy policy."
            ),
            action_url=f"/client/projects/{proj.id}/applicants",
            idempotency_key=f"contact-reveal-{app_row.id}-{freelancer_user.id}",
        )
        await session.commit()

        return ContactRevealResponse(
            application_id=app_row.id,
            project_id=proj.id,
            project_ref=proj.project_ref,
            client_display_name=client_profile.display_name,
            company_name=client_profile.company_name,
            city=client_profile.city or proj.city,
            region_state=client_profile.region_state or proj.region_state,
            country_code=client_profile.country_code,
            share_phone_on_apply=client_profile.share_phone_on_apply,
            share_address_on_apply=client_profile.share_address_on_apply,
            email=email,
            phone_e164=phone_e164,
            business_address=business_address,
            revealed_fields=revealed_fields,
            logged_at=logged_at,
        )
