"""Service layer for Client/Freelancer profiles, privacy governance, skills, and portfolio."""

import re
import uuid
from datetime import UTC, datetime

from sqlalchemy import delete, func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.models.identity import User
from app.models.marketplace import Application, Assignment, Category, DocumentAttachment
from app.models.privacy_notifications import ContactAccessLog, ContactAccessRequest
from app.models.profiles import (
    ClientProfile,
    FreelancerPortfolioItem,
    FreelancerProfile,
    FreelancerServiceLocation,
    FreelancerSkill,
    Skill,
)
from app.schemas.profiles import (
    AttachmentSummaryResponse,
    ClientPrivacyUpdateRequest,
    ClientProfileResponse,
    ClientProfileWriteRequest,
    FreelancerProfileResponse,
    FreelancerProfileWriteRequest,
    FreelancerSkillResponse,
    FreelancerSkillsUpdateRequest,
    PortfolioItemResponse,
    PortfolioItemWriteRequest,
)
from app.services.audit_service import compute_jsonb_diff, record_audit_log


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return slug[:90] or "skill"


def _mask_gstin(gstin: str | None) -> str | None:
    if not gstin:
        return None
    if len(gstin) <= 4:
        return "****"
    return f"{gstin[:2]}*********{gstin[-4:]}"


async def set_actor_rls(
    session: AsyncSession,
    *,
    user_id: uuid.UUID,
    role: str,
    worker_specialization: str | None = None,
) -> None:
    """Bind transaction-scoped PostgreSQL RLS settings for the active principal."""
    await session.execute(
        text("SELECT set_config('app.current_user_id', :uid, true)"),
        {"uid": str(user_id)},
    )
    await session.execute(
        text("SELECT set_config('app.current_user_role', :role, true)"),
        {"role": role},
    )
    if worker_specialization is not None:
        await session.execute(
            text("SELECT set_config('app.current_worker_specialization', :spec, true)"),
            {"spec": worker_specialization},
        )


async def resolve_visible_client_contact(
    session: AsyncSession,
    *,
    client_profile: ClientProfile,
    client_user: User | None,
    viewer_user_id: uuid.UUID | None,
    viewer_role: str | None,
    project_id: uuid.UUID | None = None,
    ip_address: str | None = None,
    log_reveal: bool = False,
) -> tuple[str | None, str | None, str | None]:
    """Enforce backend contact-privacy rules; return (email, phone_e164, business_address)."""
    if viewer_user_id is None:
        return None, None, None

    if viewer_user_id == client_profile.user_id or viewer_role == "admin":
        return (
            client_user.email if client_user else None,
            client_user.phone_e164 if client_user else None,
            client_profile.business_address,
        )

    if viewer_role != "freelancer" or project_id is None:
        return None, None, None

    fp_id = (
        await session.execute(
            select(FreelancerProfile.id).where(FreelancerProfile.user_id == viewer_user_id)
        )
    ).scalar_one_or_none()
    if fp_id is None:
        return None, None, None

    has_active_application = (
        await session.execute(
            select(Application.id).where(
                Application.project_id == project_id,
                Application.freelancer_id == fp_id,
                Application.status.in_(("submitted", "shortlisted", "accepted")),
            )
        )
    ).scalar_one_or_none() is not None
    has_assignment = (
        await session.execute(
            select(Assignment.id).where(
                Assignment.project_id == project_id,
                Assignment.freelancer_id == fp_id,
                Assignment.status.in_(("offered", "accepted", "active", "completed")),
            )
        )
    ).scalar_one_or_none() is not None

    now = datetime.now(UTC)
    approved_req = (
        await session.execute(
            select(ContactAccessRequest).where(
                ContactAccessRequest.requester_user_id == viewer_user_id,
                ContactAccessRequest.target_user_id == client_profile.user_id,
                ContactAccessRequest.status == "approved",
                or_(
                    ContactAccessRequest.expires_at.is_(None),
                    ContactAccessRequest.expires_at > now,
                ),
            )
        )
    ).scalar_one_or_none()

    phone: str | None = None
    address: str | None = None
    email: str | None = None
    revealed_fields: list[str] = []

    raw_email = client_user.email if client_user else None
    raw_phone = client_user.phone_e164 if client_user else None
    if (
        client_user is None
        and project_id is not None
        and (approved_req is not None or has_active_application or has_assignment)
    ):
        db_contact = (
            await session.execute(
                text("SELECT email, phone_e164 FROM fn_authorized_client_contact(:cp_id, :pid)"),
                {"cp_id": str(client_profile.id), "pid": str(project_id)},
            )
        ).one_or_none()
        if db_contact is not None:
            raw_email, raw_phone = db_contact

    if approved_req is not None:
        email = raw_email
        phone = raw_phone
        address = client_profile.business_address
        revealed_fields.extend(["email", "phone", "address"])
    elif has_active_application or has_assignment:
        if client_profile.share_phone_on_apply and raw_phone:
            phone = raw_phone
            revealed_fields.append("phone")
        if client_profile.share_address_on_apply and client_profile.business_address:
            address = client_profile.business_address
            revealed_fields.append("address")

    if log_reveal and revealed_fields:
        session.add(
            ContactAccessLog(
                access_request_id=approved_req.id if approved_req else None,
                viewer_user_id=viewer_user_id,
                subject_user_id=client_profile.user_id,
                fields_revealed=revealed_fields,
                ip_address=ip_address,
            )
        )

    return email, phone, address


class ProfileService:
    """Manages Client and Freelancer profile CRUD, privacy, skills, and portfolio."""

    def _to_client_response(
        self,
        profile: ClientProfile,
        user: User,
    ) -> ClientProfileResponse:
        return ClientProfileResponse(
            id=profile.id,
            user_id=profile.user_id,
            display_name=profile.display_name,
            company_name=profile.company_name,
            contact_person=profile.contact_person,
            email=user.email,
            phone_e164=user.phone_e164,
            client_type=profile.client_type,
            business_type=profile.business_type,
            bio=profile.bio,
            country_code=profile.country_code,
            region_state=profile.region_state,
            city=profile.city,
            postal_code=profile.postal_code,
            business_address=profile.business_address,
            website_url=profile.website_url,
            gstin_masked=_mask_gstin(profile.gstin),
            tax_id_type=profile.tax_id_type,
            tax_id_last4=profile.tax_id_last4,
            gstin_verification_status=(
                "format_validated_unverified" if profile.gstin else "not_provided"
            ),
            avatar_attachment_id=profile.avatar_attachment_id,
            verification_status=profile.verification_status,
            share_phone_on_apply=profile.share_phone_on_apply,
            share_address_on_apply=profile.share_address_on_apply,
            avg_rating=profile.avg_rating,
            total_reviews=profile.total_reviews,
            created_at=profile.created_at,
            updated_at=profile.updated_at,
        )

    async def get_client_profile(
        self,
        session: AsyncSession,
        *,
        user: User,
    ) -> ClientProfileResponse:
        """Retrieve or 404 client profile owned by user."""
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        profile = (
            await session.execute(select(ClientProfile).where(ClientProfile.user_id == user.id))
        ).scalar_one_or_none()
        if profile is None:
            raise NotFoundError("Client profile not found.", code="CLIENT_PROFILE_NOT_FOUND")
        return self._to_client_response(profile, user)

    async def create_client_profile(
        self,
        session: AsyncSession,
        *,
        user: User,
        payload: ClientProfileWriteRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ClientProfileResponse:
        """Create a client profile (fails with 409 if one already exists)."""
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        existing = (
            await session.execute(select(ClientProfile).where(ClientProfile.user_id == user.id))
        ).scalar_one_or_none()
        if existing is not None:
            raise ConflictError("Client profile already exists.", code="CLIENT_PROFILE_EXISTS")

        if payload.avatar_attachment_id is not None:
            await self._verify_owned_attachment(
                session, attachment_id=payload.avatar_attachment_id, user_id=user.id
            )

        profile = ClientProfile(
            user_id=user.id,
            display_name=payload.display_name,
            company_name=payload.company_name,
            contact_person=payload.contact_person or user.full_name,
            client_type=payload.client_type,
            business_type=payload.business_type,
            bio=payload.bio,
            country_code=payload.country_code,
            region_state=payload.region_state,
            city=payload.city,
            postal_code=payload.postal_code,
            business_address=payload.business_address,
            website_url=payload.website_url,
            gstin=payload.gstin,
            tax_id_type="GSTIN" if payload.gstin else None,
            tax_id_last4=payload.gstin[-4:] if payload.gstin else None,
            avatar_attachment_id=payload.avatar_attachment_id,
        )
        session.add(profile)
        await session.flush()

        await record_audit_log(
            session,
            actor_user_id=user.id,
            actor_role=user.account_type,
            action="client_profile.created",
            entity_type="client_profile",
            entity_id=profile.id,
            request_id=request_id,
            ip_address=ip_address,
            after_state={
                "client_type": profile.client_type,
                "country_code": profile.country_code,
                "has_gstin": bool(profile.gstin),
            },
        )
        await session.commit()
        await session.refresh(profile)
        return self._to_client_response(profile, user)

    async def update_client_profile(
        self,
        session: AsyncSession,
        *,
        user: User,
        payload: ClientProfileWriteRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ClientProfileResponse:
        """Update client profile with ownership enforcement and audit diff."""
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        profile = (
            await session.execute(select(ClientProfile).where(ClientProfile.user_id == user.id))
        ).scalar_one_or_none()
        if profile is None:
            return await self.create_client_profile(
                session, user=user, payload=payload, request_id=request_id, ip_address=ip_address
            )

        if payload.avatar_attachment_id is not None:
            await self._verify_owned_attachment(
                session, attachment_id=payload.avatar_attachment_id, user_id=user.id
            )

        tracked = (
            "display_name",
            "company_name",
            "contact_person",
            "client_type",
            "business_type",
            "country_code",
            "region_state",
            "city",
            "postal_code",
            "tax_id_last4",
        )
        before_state = {k: getattr(profile, k) for k in tracked}

        profile.display_name = payload.display_name
        profile.company_name = payload.company_name
        profile.contact_person = payload.contact_person
        profile.client_type = payload.client_type
        profile.business_type = payload.business_type
        profile.bio = payload.bio
        profile.country_code = payload.country_code
        profile.region_state = payload.region_state
        profile.city = payload.city
        profile.postal_code = payload.postal_code
        profile.business_address = payload.business_address
        profile.website_url = payload.website_url
        profile.gstin = payload.gstin
        profile.tax_id_type = "GSTIN" if payload.gstin else None
        profile.tax_id_last4 = payload.gstin[-4:] if payload.gstin else None
        profile.avatar_attachment_id = payload.avatar_attachment_id

        after_state = {k: getattr(profile, k) for k in tracked}
        before_diff, after_diff, changed = compute_jsonb_diff(before_state, after_state, tracked)
        await record_audit_log(
            session,
            actor_user_id=user.id,
            actor_role=user.account_type,
            action="client_profile.updated",
            entity_type="client_profile",
            entity_id=profile.id,
            request_id=request_id,
            ip_address=ip_address,
            before_state=before_diff,
            after_state=after_diff,
            changed_fields=changed,
        )
        await session.commit()
        await session.refresh(profile)
        return self._to_client_response(profile, user)

    async def update_client_privacy(
        self,
        session: AsyncSession,
        *,
        user: User,
        payload: ClientPrivacyUpdateRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ClientProfileResponse:
        """Persist application-stage phone and address visibility controls."""
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        profile = (
            await session.execute(select(ClientProfile).where(ClientProfile.user_id == user.id))
        ).scalar_one_or_none()
        if profile is None:
            raise NotFoundError("Client profile not found.", code="CLIENT_PROFILE_NOT_FOUND")

        before = {
            "share_phone_on_apply": profile.share_phone_on_apply,
            "share_address_on_apply": profile.share_address_on_apply,
        }
        profile.share_phone_on_apply = payload.share_phone_on_apply
        profile.share_address_on_apply = payload.share_address_on_apply
        after = {
            "share_phone_on_apply": profile.share_phone_on_apply,
            "share_address_on_apply": profile.share_address_on_apply,
        }
        before_diff, after_diff, changed = compute_jsonb_diff(
            before, after, ("share_phone_on_apply", "share_address_on_apply")
        )
        await record_audit_log(
            session,
            actor_user_id=user.id,
            actor_role=user.account_type,
            action="client_profile.privacy_updated",
            entity_type="client_profile",
            entity_id=profile.id,
            request_id=request_id,
            ip_address=ip_address,
            before_state=before_diff,
            after_state=after_diff,
            changed_fields=changed,
        )
        await session.commit()
        await session.refresh(profile)
        return self._to_client_response(profile, user)

    async def _get_or_404_freelancer(
        self, session: AsyncSession, user_id: uuid.UUID
    ) -> FreelancerProfile:
        profile = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.user_id == user_id)
            )
        ).scalar_one_or_none()
        if profile is None:
            raise NotFoundError(
                "Freelancer profile not found.", code="FREELANCER_PROFILE_NOT_FOUND"
            )
        return profile

    async def _primary_location(
        self, session: AsyncSession, freelancer_id: uuid.UUID
    ) -> FreelancerServiceLocation | None:
        return (
            await session.execute(
                select(FreelancerServiceLocation)
                .where(FreelancerServiceLocation.freelancer_id == freelancer_id)
                .order_by(
                    FreelancerServiceLocation.is_primary.desc(),
                    FreelancerServiceLocation.created_at,
                )
                .limit(1)
            )
        ).scalar_one_or_none()

    def _to_freelancer_response(
        self,
        profile: FreelancerProfile,
        user: User,
        location: FreelancerServiceLocation | None,
    ) -> FreelancerProfileResponse:
        return FreelancerProfileResponse(
            id=profile.id,
            user_id=profile.user_id,
            full_name=user.full_name,
            headline=profile.headline,
            bio=profile.bio,
            primary_category_id=profile.primary_category_id,
            worker_specialization=profile.worker_specialization,
            specialization_locked=profile.specialization_locked,
            experience_years=profile.experience_years,
            availability_status=profile.availability_status,
            kyc_status=profile.kyc_status,
            avatar_attachment_id=profile.avatar_attachment_id,
            country_code=location.country_code if location else "IN",
            region_state=location.region_state if location else None,
            city=location.city if location else None,
            postal_code=location.postal_code if location else None,
            service_radius_km=location.service_radius_km if location else None,
            is_remote=location.is_remote if location else True,
            avg_rating=profile.avg_rating,
            total_reviews=profile.total_reviews,
            completed_contracts_count=profile.completed_contracts_count,
            created_at=profile.created_at,
            updated_at=profile.updated_at,
        )

    async def get_freelancer_profile(
        self, session: AsyncSession, *, user: User
    ) -> FreelancerProfileResponse:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        profile = await self._get_or_404_freelancer(session, user.id)
        loc = await self._primary_location(session, profile.id)
        return self._to_freelancer_response(profile, user, loc)

    async def create_freelancer_profile(
        self,
        session: AsyncSession,
        *,
        user: User,
        payload: FreelancerProfileWriteRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> FreelancerProfileResponse:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        existing = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.user_id == user.id)
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise ConflictError(
                "Freelancer profile already exists.", code="FREELANCER_PROFILE_EXISTS"
            )

        resolved_spec: str | None = None
        if payload.primary_category_id is not None:
            cat_slug = (
                await session.execute(
                    select(Category.slug).where(Category.id == payload.primary_category_id)
                )
            ).scalar_one_or_none()
            if cat_slug is None:
                raise ValidationError("Invalid primary category.", code="CATEGORY_NOT_FOUND")
            resolved_spec = {
                "electrical": "electrical",
                "media-production": "media_production",
                "it-solutions": "it_solutions",
            }.get(str(cat_slug))

        if payload.avatar_attachment_id is not None:
            await self._verify_owned_attachment(
                session, attachment_id=payload.avatar_attachment_id, user_id=user.id
            )

        if payload.full_name:
            user.full_name = payload.full_name

        profile = FreelancerProfile(
            user_id=user.id,
            headline=payload.headline,
            bio=payload.bio,
            primary_category_id=payload.primary_category_id,
            worker_specialization=resolved_spec,
            specialization_locked=True,
            experience_years=payload.experience_years,
            availability_status=payload.availability_status,
            avatar_attachment_id=payload.avatar_attachment_id,
        )
        session.add(profile)
        await session.flush()

        loc = FreelancerServiceLocation(
            freelancer_id=profile.id,
            country_code=payload.country_code,
            region_state=payload.region_state,
            city=payload.city,
            postal_code=payload.postal_code,
            service_radius_km=payload.service_radius_km,
            is_remote=payload.is_remote,
            is_primary=True,
        )
        session.add(loc)
        await record_audit_log(
            session,
            actor_user_id=user.id,
            actor_role=user.account_type,
            action="freelancer_profile.created",
            entity_type="freelancer_profile",
            entity_id=profile.id,
            request_id=request_id,
            ip_address=ip_address,
            after_state={"availability_status": profile.availability_status},
        )
        await session.commit()
        await session.refresh(profile)
        await session.refresh(loc)
        return self._to_freelancer_response(profile, user, loc)

    async def update_freelancer_profile(
        self,
        session: AsyncSession,
        *,
        user: User,
        payload: FreelancerProfileWriteRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> FreelancerProfileResponse:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        profile = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.user_id == user.id)
            )
        ).scalar_one_or_none()
        if profile is None:
            return await self.create_freelancer_profile(
                session, user=user, payload=payload, request_id=request_id, ip_address=ip_address
            )

        if payload.primary_category_id is not None:
            cat = (
                await session.execute(
                    select(Category.id).where(Category.id == payload.primary_category_id)
                )
            ).scalar_one_or_none()
            if cat is None:
                raise ValidationError("Invalid primary category.", code="CATEGORY_NOT_FOUND")
            if (
                profile.specialization_locked
                and profile.primary_category_id is not None
                and payload.primary_category_id != profile.primary_category_id
            ):
                raise ForbiddenError(
                    "Worker specialization is locked and can only be changed by an administrator.",
                    code="SPECIALIZATION_LOCKED",
                )

        if payload.avatar_attachment_id is not None:
            await self._verify_owned_attachment(
                session, attachment_id=payload.avatar_attachment_id, user_id=user.id
            )

        if payload.full_name:
            user.full_name = payload.full_name

        profile.headline = payload.headline
        profile.bio = payload.bio
        if not (profile.specialization_locked and profile.primary_category_id is not None):
            profile.primary_category_id = payload.primary_category_id
        profile.experience_years = payload.experience_years
        profile.availability_status = payload.availability_status
        profile.avatar_attachment_id = payload.avatar_attachment_id

        loc = await self._primary_location(session, profile.id)
        if loc is None:
            loc = FreelancerServiceLocation(freelancer_id=profile.id, is_primary=True)
            session.add(loc)
        loc.country_code = payload.country_code
        loc.region_state = payload.region_state
        loc.city = payload.city
        loc.postal_code = payload.postal_code
        loc.service_radius_km = payload.service_radius_km
        loc.is_remote = payload.is_remote

        await record_audit_log(
            session,
            actor_user_id=user.id,
            actor_role=user.account_type,
            action="freelancer_profile.updated",
            entity_type="freelancer_profile",
            entity_id=profile.id,
            request_id=request_id,
            ip_address=ip_address,
            after_state={
                "availability_status": profile.availability_status,
                "experience_years": profile.experience_years,
            },
        )
        await session.commit()
        await session.refresh(profile)
        await session.refresh(loc)
        return self._to_freelancer_response(profile, user, loc)

    async def get_freelancer_skills(
        self, session: AsyncSession, *, user: User
    ) -> list[FreelancerSkillResponse]:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        profile = await self._get_or_404_freelancer(session, user.id)
        rows = (
            await session.execute(
                select(FreelancerSkill, Skill)
                .join(Skill, Skill.id == FreelancerSkill.skill_id)
                .where(FreelancerSkill.freelancer_id == profile.id)
                .order_by(Skill.name.asc())
            )
        ).all()
        return [
            FreelancerSkillResponse(
                skill_id=skill.id,
                slug=skill.slug,
                name=skill.name,
                category_id=skill.category_id,
                proficiency=fs.proficiency,
                years_experience=fs.years_experience,
            )
            for fs, skill in rows
        ]

    async def replace_freelancer_skills(
        self,
        session: AsyncSession,
        *,
        user: User,
        payload: FreelancerSkillsUpdateRequest,
    ) -> list[FreelancerSkillResponse]:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        profile = await self._get_or_404_freelancer(session, user.id)

        await session.execute(
            delete(FreelancerSkill).where(FreelancerSkill.freelancer_id == profile.id)
        )
        seen_skill_ids: set[uuid.UUID] = set()

        for item in payload.skills:
            skill: Skill | None = None
            if item.skill_id is not None:
                skill = (
                    await session.execute(select(Skill).where(Skill.id == item.skill_id))
                ).scalar_one_or_none()
                if skill is None:
                    raise ValidationError(
                        f"Unknown skill ID: {item.skill_id}", code="SKILL_NOT_FOUND"
                    )
            else:
                if not item.name:
                    raise ValidationError("Skill name is required.", code="SKILL_NAME_REQUIRED")
                slug = _slugify(item.name)
                skill = (
                    await session.execute(
                        select(Skill).where(
                            or_(
                                Skill.slug == slug,
                                func.lower(Skill.name) == item.name.strip().lower(),
                            )
                        )
                    )
                ).scalar_one_or_none()
                if skill is None:
                    skill = Skill(
                        slug=slug,
                        name=item.name.strip(),
                        category_id=item.category_id,
                        is_active=True,
                    )
                    session.add(skill)
                    await session.flush()

            if skill.id in seen_skill_ids:
                continue
            seen_skill_ids.add(skill.id)
            session.add(
                FreelancerSkill(
                    freelancer_id=profile.id,
                    skill_id=skill.id,
                    proficiency=item.proficiency,
                    years_experience=item.years_experience,
                )
            )

        await session.commit()
        return await self.get_freelancer_skills(session, user=user)

    async def _verify_owned_attachment(
        self,
        session: AsyncSession,
        *,
        attachment_id: uuid.UUID,
        user_id: uuid.UUID,
        expected_entity_type: str | None = None,
    ) -> DocumentAttachment:
        att = (
            await session.execute(
                select(DocumentAttachment).where(
                    DocumentAttachment.id == attachment_id,
                    DocumentAttachment.deleted_at.is_(None),
                )
            )
        ).scalar_one_or_none()
        if att is None:
            raise ValidationError(
                f"Attachment {attachment_id} does not exist.",
                code="ATTACHMENT_NOT_FOUND",
            )
        if att.uploader_user_id != user_id:
            raise ForbiddenError("You do not own this attachment.", code="ATTACHMENT_FORBIDDEN")
        if expected_entity_type and att.entity_type != expected_entity_type:
            raise ValidationError(
                f"Attachment {attachment_id} is not scoped for {expected_entity_type}.",
                code="ATTACHMENT_WRONG_ENTITY",
            )
        if att.scan_status == "infected":
            raise ValidationError(
                "Infected attachments cannot be linked.",
                code="ATTACHMENT_INFECTED",
            )
        return att

    async def _load_portfolio_attachments(
        self,
        session: AsyncSession,
        *,
        item: FreelancerPortfolioItem,
    ) -> list[AttachmentSummaryResponse]:
        rows = (
            (
                await session.execute(
                    select(DocumentAttachment)
                    .where(
                        DocumentAttachment.deleted_at.is_(None),
                        or_(
                            DocumentAttachment.id == item.cover_attachment_id,
                            (
                                (DocumentAttachment.entity_type == "portfolio")
                                & (DocumentAttachment.entity_id == item.id)
                            ),
                        ),
                    )
                    .order_by(DocumentAttachment.created_at.asc())
                )
            )
            .scalars()
            .all()
        )
        return [
            AttachmentSummaryResponse(
                id=att.id,
                original_filename=att.original_filename,
                mime_type=att.mime_type,
                size_bytes=att.size_bytes,
                scan_status=att.scan_status,
                is_downloadable=(att.scan_status == "clean"),
                width=att.width,
                height=att.height,
                scanned_at=att.scanned_at,
            )
            for att in rows
        ]

    async def _to_portfolio_response(
        self, session: AsyncSession, item: FreelancerPortfolioItem
    ) -> PortfolioItemResponse:
        attachments = await self._load_portfolio_attachments(session, item=item)
        unsafe = any(a.scan_status != "clean" for a in attachments)
        return PortfolioItemResponse(
            id=item.id,
            freelancer_id=item.freelancer_id,
            category_id=item.category_id,
            title=item.title,
            description=item.description,
            external_url=item.external_url,
            cover_attachment_id=item.cover_attachment_id,
            display_order=item.display_order,
            is_published=item.is_published and not unsafe,
            attachments=attachments,
            has_unscanned_or_unsafe_files=unsafe,
            created_at=item.created_at,
            updated_at=item.updated_at,
        )

    async def list_portfolio(
        self, session: AsyncSession, *, user: User
    ) -> list[PortfolioItemResponse]:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        profile = await self._get_or_404_freelancer(session, user.id)
        items = (
            (
                await session.execute(
                    select(FreelancerPortfolioItem)
                    .where(FreelancerPortfolioItem.freelancer_id == profile.id)
                    .order_by(
                        FreelancerPortfolioItem.display_order.asc(),
                        FreelancerPortfolioItem.created_at.desc(),
                    )
                )
            )
            .scalars()
            .all()
        )
        return [await self._to_portfolio_response(session, item) for item in items]

    async def create_portfolio_item(
        self,
        session: AsyncSession,
        *,
        user: User,
        payload: PortfolioItemWriteRequest,
    ) -> PortfolioItemResponse:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        profile = await self._get_or_404_freelancer(session, user.id)

        if payload.category_id is not None:
            cat = (
                await session.execute(select(Category.id).where(Category.id == payload.category_id))
            ).scalar_one_or_none()
            if cat is None:
                raise ValidationError("Invalid portfolio category.", code="CATEGORY_NOT_FOUND")

        if payload.cover_attachment_id is not None:
            await self._verify_owned_attachment(
                session,
                attachment_id=payload.cover_attachment_id,
                user_id=user.id,
                expected_entity_type="portfolio",
            )

        supporting: list[DocumentAttachment] = []
        for att_id in payload.supporting_attachment_ids:
            supporting.append(
                await self._verify_owned_attachment(
                    session,
                    attachment_id=att_id,
                    user_id=user.id,
                    expected_entity_type="portfolio",
                )
            )

        item = FreelancerPortfolioItem(
            freelancer_id=profile.id,
            category_id=payload.category_id,
            title=payload.title,
            description=payload.description,
            external_url=payload.external_url,
            cover_attachment_id=payload.cover_attachment_id,
            display_order=payload.display_order,
            is_published=payload.is_published,
        )
        session.add(item)
        await session.flush()

        for att in supporting:
            att.entity_id = item.id

        await session.commit()
        await session.refresh(item)
        return await self._to_portfolio_response(session, item)

    async def update_portfolio_item(
        self,
        session: AsyncSession,
        *,
        user: User,
        item_id: uuid.UUID,
        payload: PortfolioItemWriteRequest,
    ) -> PortfolioItemResponse:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        profile = await self._get_or_404_freelancer(session, user.id)
        item = (
            await session.execute(
                select(FreelancerPortfolioItem).where(FreelancerPortfolioItem.id == item_id)
            )
        ).scalar_one_or_none()
        if item is None:
            raise NotFoundError("Portfolio item not found.", code="PORTFOLIO_NOT_FOUND")
        if item.freelancer_id != profile.id:
            raise ForbiddenError("You do not own this portfolio item.", code="PORTFOLIO_FORBIDDEN")

        if payload.cover_attachment_id is not None:
            await self._verify_owned_attachment(
                session,
                attachment_id=payload.cover_attachment_id,
                user_id=user.id,
                expected_entity_type="portfolio",
            )

        supporting: list[DocumentAttachment] = []
        for att_id in payload.supporting_attachment_ids:
            supporting.append(
                await self._verify_owned_attachment(
                    session,
                    attachment_id=att_id,
                    user_id=user.id,
                    expected_entity_type="portfolio",
                )
            )

        item.title = payload.title
        item.description = payload.description
        item.category_id = payload.category_id
        item.external_url = payload.external_url
        item.cover_attachment_id = payload.cover_attachment_id
        item.display_order = payload.display_order
        item.is_published = payload.is_published
        for att in supporting:
            att.entity_id = item.id

        await session.commit()
        await session.refresh(item)
        return await self._to_portfolio_response(session, item)

    async def delete_portfolio_item(
        self,
        session: AsyncSession,
        *,
        user: User,
        item_id: uuid.UUID,
    ) -> None:
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        profile = await self._get_or_404_freelancer(session, user.id)
        item = (
            await session.execute(
                select(FreelancerPortfolioItem).where(FreelancerPortfolioItem.id == item_id)
            )
        ).scalar_one_or_none()
        if item is None:
            raise NotFoundError("Portfolio item not found.", code="PORTFOLIO_NOT_FOUND")
        if item.freelancer_id != profile.id:
            raise ForbiddenError("You do not own this portfolio item.", code="PORTFOLIO_FORBIDDEN")
        await session.delete(item)
        await session.commit()
