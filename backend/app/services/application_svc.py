"""Freelancer application submission and transactional multi-worker hiring service."""

import uuid
from datetime import UTC, datetime
from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.rate_limit import RateLimiter
from app.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.models.contracts import Contract, Milestone
from app.models.identity import User
from app.models.marketplace import Application, Assignment, Category, Project
from app.models.profiles import (
    ClientProfile,
    FreelancerProfile,
    FreelancerServiceLocation,
    FreelancerSkill,
    Skill,
)
from app.schemas.application import (
    AcceptApplicationRequest,
    ApplicationCreateRequest,
    ApplicationDecisionResponse,
    ApplicationResponse,
    AssignmentSummaryOut,
    ClientProjectApplicantsResponse,
    ContractSummaryOut,
    RejectApplicationRequest,
)
from app.services.audit_service import record_audit_log
from app.services.auth_service import SPECIALIZATION_TO_CATEGORY_SLUG
from app.services.notification_service import record_notification
from app.services.profile_service import set_actor_rls
from app.services.state_machines import (
    ProjectLifecycleStatus,
    get_lifecycle_status,
    transition_project_state,
)

APPLICATION_DAILY_LIMIT = 15
APPLICATION_DAILY_WINDOW_SECONDS = 86400


def _staffing_tuple(
    project: Project,
) -> tuple[int, Literal["OPEN", "PARTIALLY_FILLED", "FULLY_STAFFED"]]:
    available = max(0, project.required_workers - project.filled_workers)
    if project.filled_workers >= project.required_workers:
        return 0, "FULLY_STAFFED"
    if project.filled_workers > 0:
        return available, "PARTIALLY_FILLED"
    return available, "OPEN"


class ApplicationService:
    """Freelancer applications, client shortlisting/rejection, and atomic multi-worker hiring."""

    async def _build_application_response(
        self,
        session: AsyncSession,
        *,
        application: Application,
        project: Project,
        freelancer: FreelancerProfile,
    ) -> ApplicationResponse:
        freelancer_name = (
            await session.execute(
                select(func.fn_user_display_name(freelancer.user_id))
            )
        ).scalar_one_or_none() or "VORKSY Freelancer"
        freelancer_city = (
            await session.execute(
                select(FreelancerServiceLocation.city)
                .where(FreelancerServiceLocation.freelancer_id == freelancer.id)
                .order_by(FreelancerServiceLocation.created_at.asc())
                .limit(1)
            )
        ).scalar_one_or_none()
        skill_rows = (
            await session.execute(
                select(Skill.name)
                .join(FreelancerSkill, FreelancerSkill.skill_id == Skill.id)
                .where(FreelancerSkill.freelancer_id == freelancer.id)
                .order_by(Skill.name.asc())
            )
        ).scalars().all()
        assignment = (
            await session.execute(
                select(Assignment).where(Assignment.application_id == application.id)
            )
        ).scalar_one_or_none()
        contract_id: uuid.UUID | None = None
        if assignment is not None:
            contract_id = (
                await session.execute(
                    select(Contract.id).where(Contract.assignment_id == assignment.id)
                )
            ).scalar_one_or_none()

        return ApplicationResponse(
            id=application.id,
            project_id=project.id,
            project_ref=project.project_ref,
            project_title=project.title,
            freelancer_id=freelancer.id,
            freelancer_name=freelancer_name,
            freelancer_headline=freelancer.headline,
            freelancer_city=freelancer_city,
            freelancer_experience_years=freelancer.experience_years,
            freelancer_rating=str(freelancer.avg_rating),
            freelancer_skills=list(skill_rows),
            cover_letter=application.cover_letter,
            estimated_days=application.estimated_days,
            availability_note=application.availability_note,
            status=application.status,
            submitted_at=application.submitted_at,
            reviewed_at=application.reviewed_at,
            assignment_id=assignment.id if assignment else None,
            contract_id=contract_id,
        )

    async def apply_to_project(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        freelancer_user: User,
        payload: ApplicationCreateRequest,
        rate_limiter: RateLimiter,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ApplicationResponse:
        """Submit a unique, rate-limited application for a published open project."""
        if freelancer_user.account_type != "freelancer":
            raise ForbiddenError(
                "Only freelancers can submit project applications.",
                code="FREELANCER_ROLE_REQUIRED",
            )

        await set_actor_rls(
            session, user_id=freelancer_user.id, role=freelancer_user.account_type
        )
        freelancer = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.user_id == freelancer_user.id)
            )
        ).scalar_one_or_none()
        if freelancer is None:
            raise ValidationError(
                "Complete your freelancer profile before applying to projects.",
                code="FREELANCER_PROFILE_REQUIRED",
            )

        project = (
            await session.execute(
                select(Project).where(Project.id == project_id, Project.deleted_at.is_(None))
            )
        ).scalar_one_or_none()
        if project is None:
            raise NotFoundError("Project not found.", code="PROJECT_NOT_FOUND")
        if freelancer.worker_specialization:
            await set_actor_rls(
                session,
                user_id=freelancer_user.id,
                role=freelancer_user.account_type,
                worker_specialization=freelancer.worker_specialization,
            )
            cat_slug = (
                await session.execute(
                    select(Category.slug).where(Category.id == project.category_id)
                )
            ).scalar_one_or_none()
            expected_slug = SPECIALIZATION_TO_CATEGORY_SLUG.get(freelancer.worker_specialization)
            if expected_slug and cat_slug != expected_slug:
                await record_audit_log(
                    session,
                    actor_user_id=freelancer_user.id,
                    actor_role=freelancer_user.account_type,
                    action="application.specialization_mismatch_blocked",
                    entity_type="project",
                    entity_id=project.id,
                    request_id=request_id,
                    ip_address=ip_address,
                    after_state={
                        "worker_specialization": freelancer.worker_specialization,
                        "project_category_slug": cat_slug,
                    },
                )
                await session.commit()
                raise ForbiddenError(
                    "Workers can only apply to projects matching their registered specialization.",
                    code="SPECIALIZATION_MISMATCH",
                )
        if project.status != "open" or project.moderation_status != "approved":
            raise ConflictError(
                "This project is not currently open for applications.",
                code="PROJECT_NOT_OPEN",
            )
        if project.filled_workers >= project.required_workers:
            raise ConflictError(
                "All worker slots for this project have been filled.",
                code="PROJECT_CAPACITY_FULL",
            )
        if (
            project.application_deadline_at is not None
            and project.application_deadline_at <= datetime.now(UTC)
        ):
            raise ConflictError(
                "The application deadline for this project has passed.",
                code="APPLICATION_DEADLINE_PASSED",
            )

        client_profile = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == project.client_id)
            )
        ).scalar_one()
        if client_profile.user_id == freelancer_user.id:
            raise ForbiddenError(
                "You cannot apply to your own project.",
                code="SELF_APPLICATION_FORBIDDEN",
            )

        existing = (
            await session.execute(
                select(Application.id).where(
                    Application.project_id == project.id,
                    Application.freelancer_id == freelancer.id,
                    Application.status != "withdrawn",
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise ConflictError(
                "You have already applied to this project.",
                code="DUPLICATE_APPLICATION",
            )

        await rate_limiter.enforce(
            f"ratelimit:applications:daily:user:{freelancer_user.id}",
            limit=APPLICATION_DAILY_LIMIT,
            window_seconds=APPLICATION_DAILY_WINDOW_SECONDS,
            message="Daily application limit reached (15 applications per 24 hours).",
        )

        application = Application(
            project_id=project.id,
            freelancer_id=freelancer.id,
            cover_letter=payload.cover_letter,
            proposed_amount_minor=1,
            currency_code="INR",
            estimated_days=payload.estimated_days,
            availability_note=payload.availability_note,
            status="submitted",
        )
        session.add(application)
        try:
            await session.flush()
        except IntegrityError as exc:
            await session.rollback()
            raise ConflictError(
                "You have already applied to this project.",
                code="DUPLICATE_APPLICATION",
            ) from exc

        await session.refresh(application)

        await record_notification(
            session,
            user_id=client_profile.user_id,
            category="application",
            title=f"New application for {project.project_ref}",
            body=f"{freelancer_user.full_name} submitted a proposal for '{project.title}'.",
            action_url=f"/client/projects/{project.id}/applicants",
            metadata={
                "project_id": str(project.id),
                "application_id": str(application.id),
            },
        )

        await record_audit_log(
            session,
            actor_user_id=freelancer_user.id,
            actor_role=freelancer_user.account_type,
            action="application.submitted",
            entity_type="application",
            entity_id=application.id,
            request_id=request_id,
            ip_address=ip_address,
            after_state={"project_id": str(project.id), "status": "submitted"},
        )

        resp = await self._build_application_response(
            session, application=application, project=project, freelancer=freelancer
        )
        await session.commit()
        return resp

    async def list_my_applications(
        self,
        session: AsyncSession,
        *,
        freelancer_user: User,
    ) -> list[ApplicationResponse]:
        """List applications submitted by the authenticated freelancer."""
        if freelancer_user.account_type != "freelancer":
            raise ForbiddenError("Freelancer role required.", code="FREELANCER_ROLE_REQUIRED")
        await set_actor_rls(
            session, user_id=freelancer_user.id, role=freelancer_user.account_type
        )
        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.user_id == freelancer_user.id)
            )
        ).scalar_one_or_none()
        if fp is None:
            return []

        rows = (
            await session.execute(
                select(Application, Project)
                .join(Project, Project.id == Application.project_id)
                .where(Application.freelancer_id == fp.id)
                .order_by(Application.submitted_at.desc())
            )
        ).all()
        return [
            await self._build_application_response(
                session, application=app_row, project=proj_row, freelancer=fp
            )
            for app_row, proj_row in rows
        ]

    async def list_project_applicants(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        client_user: User,
    ) -> ClientProjectApplicantsResponse:
        """List project applicants + authoritative capacity for owning client (Screen 09)."""
        await set_actor_rls(session, user_id=client_user.id, role=client_user.account_type)
        proj = (
            await session.execute(
                select(Project).where(Project.id == project_id, Project.deleted_at.is_(None))
            )
        ).scalar_one_or_none()
        if proj is None:
            raise NotFoundError("Project not found.", code="PROJECT_NOT_FOUND")
        cp = (
            await session.execute(select(ClientProfile).where(ClientProfile.id == proj.client_id))
        ).scalar_one()
        if cp.user_id != client_user.id and client_user.account_type != "admin":
            raise ForbiddenError("You do not own this project.", code="PROJECT_FORBIDDEN")

        rows = (
            await session.execute(
                select(Application, FreelancerProfile)
                .join(FreelancerProfile, FreelancerProfile.id == Application.freelancer_id)
                .where(Application.project_id == proj.id)
                .order_by(Application.submitted_at.desc())
            )
        ).all()
        items = [
            await self._build_application_response(
                session, application=app_row, project=proj, freelancer=fp
            )
            for app_row, fp in rows
        ]
        avail, staffing = _staffing_tuple(proj)
        return ClientProjectApplicantsResponse(
            project_id=proj.id,
            project_ref=proj.project_ref,
            project_title=proj.title,
            required_workers=proj.required_workers,
            filled_workers=proj.filled_workers,
            available_workers=avail,
            staffing_status=staffing,
            project_version=proj.version,
            items=items,
        )

    async def _lock_client_application(
        self,
        session: AsyncSession,
        *,
        application_id: uuid.UUID,
        client_user: User,
    ) -> tuple[Application, Project, ClientProfile, FreelancerProfile]:
        app_row = (
            await session.execute(
                select(Application).where(Application.id == application_id).with_for_update()
            )
        ).scalar_one_or_none()
        if app_row is None:
            raise NotFoundError("Application not found.", code="APPLICATION_NOT_FOUND")

        project = (
            await session.execute(
                select(Project)
                .where(Project.id == app_row.project_id, Project.deleted_at.is_(None))
                .with_for_update()
            )
        ).scalar_one_or_none()
        if project is None:
            raise NotFoundError("Project not found.", code="PROJECT_NOT_FOUND")

        cp = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == project.client_id)
            )
        ).scalar_one()
        if cp.user_id != client_user.id and client_user.account_type != "admin":
            raise ForbiddenError("You do not own this project.", code="PROJECT_FORBIDDEN")

        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.id == app_row.freelancer_id)
            )
        ).scalar_one()
        return app_row, project, cp, fp

    async def shortlist_application(
        self,
        session: AsyncSession,
        *,
        application_id: uuid.UUID,
        client_user: User,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ApplicationDecisionResponse:
        """Move an eligible application from submitted -> shortlisted."""
        await set_actor_rls(session, user_id=client_user.id, role=client_user.account_type)
        app_row, proj, _cp, fp = await self._lock_client_application(
            session, application_id=application_id, client_user=client_user
        )
        if app_row.status != "submitted":
            raise ConflictError(
                f"Cannot shortlist application in '{app_row.status}' state.",
                code="INVALID_APPLICATION_TRANSITION",
            )
        now = datetime.now(UTC)
        app_row.status = "shortlisted"
        app_row.reviewed_at = now
        await session.flush()

        await record_notification(
            session,
            user_id=fp.user_id,
            category="application",
            title=f"Shortlisted for {proj.project_ref}",
            body=f"Your application for '{proj.title}' was shortlisted.",
            action_url=f"/projects/{proj.id}",
            metadata={"project_id": str(proj.id), "application_id": str(app_row.id)},
        )
        await record_audit_log(
            session,
            actor_user_id=client_user.id,
            actor_role=client_user.account_type,
            action="application.shortlisted",
            entity_type="application",
            entity_id=app_row.id,
            request_id=request_id,
            ip_address=ip_address,
            before_state={"status": "submitted"},
            after_state={"status": "shortlisted"},
        )
        await session.refresh(app_row)
        resp_app = await self._build_application_response(
            session, application=app_row, project=proj, freelancer=fp
        )
        avail, staffing = _staffing_tuple(proj)
        lc = get_lifecycle_status(proj).value
        await session.commit()
        return ApplicationDecisionResponse(
            application=resp_app,
            project_required_workers=proj.required_workers,
            project_filled_workers=proj.filled_workers,
            project_available_workers=avail,
            project_staffing_status=staffing,
            project_lifecycle_status=lc,
            project_version=proj.version,
        )

    async def reject_application(
        self,
        session: AsyncSession,
        *,
        application_id: uuid.UUID,
        client_user: User,
        payload: RejectApplicationRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ApplicationDecisionResponse:
        """Reject a submitted or shortlisted application."""
        await set_actor_rls(session, user_id=client_user.id, role=client_user.account_type)
        app_row, proj, _cp, fp = await self._lock_client_application(
            session, application_id=application_id, client_user=client_user
        )
        if app_row.status not in {"submitted", "shortlisted"}:
            raise ConflictError(
                f"Cannot reject application in '{app_row.status}' state.",
                code="INVALID_APPLICATION_TRANSITION",
            )
        old_status = app_row.status
        app_row.status = "rejected"
        app_row.reviewed_at = datetime.now(UTC)
        await session.flush()

        await record_notification(
            session,
            user_id=fp.user_id,
            category="application",
            title=f"Application update for {proj.project_ref}",
            body=f"Your application for '{proj.title}' was not selected.",
            action_url=f"/projects/{proj.id}",
            metadata={"project_id": str(proj.id), "application_id": str(app_row.id)},
        )
        await record_audit_log(
            session,
            actor_user_id=client_user.id,
            actor_role=client_user.account_type,
            action="application.rejected",
            entity_type="application",
            entity_id=app_row.id,
            request_id=request_id,
            ip_address=ip_address,
            before_state={"status": old_status},
            after_state={"status": "rejected"},
            reason=payload.reason,
        )
        await session.refresh(app_row)
        resp_app = await self._build_application_response(
            session, application=app_row, project=proj, freelancer=fp
        )
        avail, staffing = _staffing_tuple(proj)
        lc = get_lifecycle_status(proj).value
        await session.commit()
        return ApplicationDecisionResponse(
            application=resp_app,
            project_required_workers=proj.required_workers,
            project_filled_workers=proj.filled_workers,
            project_available_workers=avail,
            project_staffing_status=staffing,
            project_lifecycle_status=lc,
            project_version=proj.version,
        )

    async def accept_application(
        self,
        session: AsyncSession,
        *,
        application_id: uuid.UUID,
        client_user: User,
        payload: AcceptApplicationRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ApplicationDecisionResponse:
        """Atomically hire an applicant, enforce worker capacity, and freeze a Contract."""
        await set_actor_rls(session, user_id=client_user.id, role=client_user.account_type)
        app_row, proj, cp, fp = await self._lock_client_application(
            session, application_id=application_id, client_user=client_user
        )

        if (
            payload.expected_project_version is not None
            and proj.version != payload.expected_project_version
        ):
            raise ConflictError(
                "Project state changed concurrently. Refresh applicant list and retry.",
                code="VERSION_CONFLICT",
            )
        if proj.status != "open" or proj.moderation_status != "approved":
            raise ConflictError(
                "Project is not open for hiring.",
                code="PROJECT_NOT_OPEN",
            )
        if app_row.status not in {"submitted", "shortlisted"}:
            raise ConflictError(
                f"Cannot accept application in '{app_row.status}' state.",
                code="INVALID_APPLICATION_TRANSITION",
            )
        if proj.filled_workers >= proj.required_workers:
            raise ConflictError(
                "Project worker capacity is already full.",
                code="PROJECT_CAPACITY_FULL",
            )

        dup_assignment = (
            await session.execute(
                select(Assignment.id).where(
                    Assignment.project_id == proj.id,
                    Assignment.freelancer_id == fp.id,
                    Assignment.status.in_(("offered", "accepted", "active")),
                )
            )
        ).scalar_one_or_none()
        if dup_assignment is not None:
            raise ConflictError(
                "Freelancer already holds an active assignment on this project.",
                code="DUPLICATE_ASSIGNMENT",
            )

        now = datetime.now(UTC)
        old_app_status = app_row.status
        app_row.status = "accepted"
        app_row.reviewed_at = now

        assignment = Assignment(
            project_id=proj.id,
            application_id=app_row.id,
            freelancer_id=fp.id,
            assigned_by_user_id=client_user.id,
            status="active",
            accepted_at=now,
        )
        session.add(assignment)
        await session.flush()

        contract_number = f"CTR-{now.year}-{uuid.uuid4().hex[:8].upper()}"
        frozen_terms = {
            "project_ref": proj.project_ref,
            "project_title": proj.title,
            "scope_of_work": proj.scope_of_work or proj.description,
            "objectives": proj.objectives,
            "service_mode": proj.service_mode,
            "location": {
                "city": proj.city,
                "region_state": proj.region_state,
                "country_code": proj.country_code,
            },
            "agreed_amount_minor": app_row.proposed_amount_minor,
            "currency_code": app_row.currency_code,
            "estimated_days": app_row.estimated_days,
            "planned_milestones": list(proj.draft_milestones or []),
            "client_terms_notes": payload.terms_notes,
        }
        contract = Contract(
            contract_number=contract_number,
            project_id=proj.id,
            assignment_id=assignment.id,
            client_id=cp.id,
            freelancer_id=fp.id,
            title=proj.title,
            terms_snapshot=frozen_terms,
            total_amount_minor=app_row.proposed_amount_minor,
            currency_code=app_row.currency_code,
            platform_fee_bps=get_settings().platform_fee_bps,
            status="active",
            client_accepted_at=now,
            freelancer_accepted_at=now,
        )
        session.add(contract)
        await session.flush()

        draft_ms = list(proj.draft_milestones or [])
        if draft_ms:
            for idx, raw_ms in enumerate(draft_ms, start=1):
                amount_val = int(raw_ms.get("amount_minor") or app_row.proposed_amount_minor)
                session.add(
                    Milestone(
                        contract_id=contract.id,
                        sequence_no=int(raw_ms.get("sequence_no") or idx),
                        title=str(raw_ms.get("title") or f"Milestone {idx}"),
                        description=(
                            str(raw_ms["description"]) if raw_ms.get("description") else None
                        ),
                        amount_minor=max(1, amount_val),
                        currency_code=app_row.currency_code,
                        status="in_progress",
                    )
                )
        else:
            session.add(
                Milestone(
                    contract_id=contract.id,
                    sequence_no=1,
                    title="Project Delivery & Acceptance",
                    description=proj.scope_of_work or proj.description,
                    amount_minor=max(1, app_row.proposed_amount_minor),
                    currency_code=app_row.currency_code,
                    status="in_progress",
                )
            )
        await session.flush()

        prev_filled = proj.filled_workers
        proj.filled_workers = prev_filled + 1
        if proj.filled_workers >= proj.required_workers:
            await transition_project_state(
                session,
                project=proj,
                target_state=ProjectLifecycleStatus.IN_PROGRESS,
                actor_type="client",
                actor_user_id=client_user.id,
                actor_role=client_user.account_type,
                request_id=request_id,
                ip_address=ip_address,
                extra_before={"filled_workers": prev_filled},
                extra_after={
                    "filled_workers": proj.filled_workers,
                    "staffing_status": "FULLY_STAFFED",
                },
            )
        else:
            proj.version += 1
            await record_audit_log(
                session,
                actor_user_id=client_user.id,
                actor_role=client_user.account_type,
                action="project.worker_assigned",
                entity_type="project",
                entity_id=proj.id,
                request_id=request_id,
                ip_address=ip_address,
                before_state={"filled_workers": prev_filled},
                after_state={
                    "filled_workers": proj.filled_workers,
                    "staffing_status": "PARTIALLY_FILLED",
                },
            )

        await record_audit_log(
            session,
            actor_user_id=client_user.id,
            actor_role=client_user.account_type,
            action="application.accepted_contract_created",
            entity_type="application",
            entity_id=app_row.id,
            request_id=request_id,
            ip_address=ip_address,
            before_state={"status": old_app_status},
            after_state={
                "status": "accepted",
                "assignment_id": str(assignment.id),
                "contract_id": str(contract.id),
            },
        )
        await record_notification(
            session,
            user_id=fp.user_id,
            category="contract",
            title=f"Hired on {proj.project_ref}",
            body=f"Your proposal for '{proj.title}' was accepted ({contract.contract_number}).",
            action_url=f"/freelancer/assignments/{assignment.id}",
            metadata={
                "assignment_id": str(assignment.id),
                "contract_id": str(contract.id),
            },
        )

        await session.refresh(app_row)
        await session.refresh(assignment)
        await session.refresh(contract)
        await session.refresh(proj)

        resp_app = await self._build_application_response(
            session, application=app_row, project=proj, freelancer=fp
        )
        avail, staffing = _staffing_tuple(proj)
        lc = get_lifecycle_status(proj).value
        await session.commit()

        return ApplicationDecisionResponse(
            application=resp_app,
            assignment=AssignmentSummaryOut(
                id=assignment.id,
                project_id=assignment.project_id,
                application_id=assignment.application_id,
                freelancer_id=assignment.freelancer_id,
                status=assignment.status,
                accepted_at=assignment.accepted_at,
            ),
            contract=ContractSummaryOut(
                id=contract.id,
                contract_number=contract.contract_number,
                project_id=contract.project_id,
                assignment_id=contract.assignment_id,
                title=contract.title,
                total_amount_minor=contract.total_amount_minor,
                currency_code=contract.currency_code,
                platform_fee_bps=contract.platform_fee_bps,
                status=contract.status,
                terms_snapshot=dict(contract.terms_snapshot),
                created_at=contract.created_at,
            ),
            project_required_workers=proj.required_workers,
            project_filled_workers=proj.filled_workers,
            project_available_workers=avail,
            project_staffing_status=staffing,
            project_lifecycle_status=lc,
            project_version=proj.version,
        )
