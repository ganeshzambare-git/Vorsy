"""Service layer for Project creation, 8-step wizard persistence, BR-001, and submission."""

import uuid
from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel
from pydantic import ValidationError as PydanticValidationError
from sqlalchemy import select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.models.identity import User
from app.models.marketplace import Category, DocumentAttachment, Project
from app.models.profiles import ClientProfile, FreelancerProfile
from app.models.rbac_audit import ProjectModerationAction
from app.schemas.moderation import AdminProjectResponse
from app.schemas.profiles import AttachmentSummaryResponse
from app.schemas.projects import (
    ProjectClientContactResponse,
    ProjectCreateDraftRequest,
    ProjectFullUpdateRequest,
    ProjectListResponse,
    ProjectResponse,
    ProjectStatusResponse,
    ProjectSubmitRequest,
    Step1BasicsPayload,
    Step2DescriptionPayload,
    Step3LocationPayload,
    Step4BudgetTimelinePayload,
    Step5SkillsPayload,
    Step6MilestonesPayload,
    Step7AttachmentsPayload,
    Step8ReviewSubmitPayload,
)
from app.services.audit_service import record_audit_log
from app.services.auth_service import SPECIALIZATION_TO_CATEGORY_SLUG
from app.services.profile_service import resolve_visible_client_contact, set_actor_rls
from app.services.state_machines import (
    ProjectLifecycleStatus,
    detect_material_changes,
    get_lifecycle_status,
    snapshot_project_fields,
    transition_project_state,
)


def _sanitize_non_financial_milestones(raw: list[dict[str, Any]] | None) -> list[dict[str, object]]:
    """Strip amount_minor from draft milestones returned to non-admin users."""
    out: list[dict[str, object]] = []
    for item in raw or []:
        if isinstance(item, dict):
            cleaned = dict(item)
            cleaned.pop("amount_minor", None)
            out.append(cleaned)
    return out

STEP_MODELS: dict[int, type[BaseModel]] = {
    1: Step1BasicsPayload,
    2: Step2DescriptionPayload,
    3: Step3LocationPayload,
    4: Step4BudgetTimelinePayload,
    5: Step5SkillsPayload,
    6: Step6MilestonesPayload,
    7: Step7AttachmentsPayload,
    8: Step8ReviewSubmitPayload,
}

EDITABLE_LIFECYCLE_STATES = {
    ProjectLifecycleStatus.DRAFT,
    ProjectLifecycleStatus.UNDER_REVIEW,
    ProjectLifecycleStatus.CHANGES_REQUESTED,
    ProjectLifecycleStatus.PUBLISHED,
}


class ProjectService:
    """Implements Track A project draft, 8-step wizard, BR-001, and submission workflows."""

    async def next_project_reference(self, session: AsyncSession) -> str:
        """Generate collision-free VRK-YYYY-NNNNN reference backed by PostgreSQL sequence."""
        seq_val = (await session.execute(text("SELECT nextval('project_ref_seq')"))).scalar_one()
        year = datetime.now(UTC).year
        return f"VRK-{year}-{int(seq_val):05d}"

    async def _require_client_profile(
        self, session: AsyncSession, user_id: uuid.UUID
    ) -> ClientProfile:
        profile = (
            await session.execute(select(ClientProfile).where(ClientProfile.user_id == user_id))
        ).scalar_one_or_none()
        if profile is None:
            raise ValidationError(
                "Create your client profile before creating a project.",
                code="CLIENT_PROFILE_REQUIRED",
            )
        return profile

    async def _validate_categories(
        self,
        session: AsyncSession,
        *,
        category_id: uuid.UUID,
        subcategory_id: uuid.UUID | None,
    ) -> None:
        cat = (
            await session.execute(
                select(Category).where(Category.id == category_id, Category.is_active.is_(True))
            )
        ).scalar_one_or_none()
        if cat is None:
            raise ValidationError(
                "Selected service category is invalid or inactive.",
                code="CATEGORY_NOT_FOUND",
            )
        if subcategory_id is not None:
            sub = (
                await session.execute(
                    select(Category).where(
                        Category.id == subcategory_id,
                        Category.parent_id == category_id,
                        Category.is_active.is_(True),
                    )
                )
            ).scalar_one_or_none()
            if sub is None:
                raise ValidationError(
                    "Selected subcategory does not belong to this category.",
                    code="SUBCATEGORY_INVALID",
                )

    async def _load_attachments(
        self, session: AsyncSession, project_id: uuid.UUID
    ) -> list[AttachmentSummaryResponse]:
        rows = (
            (
                await session.execute(
                    select(DocumentAttachment)
                    .where(
                        DocumentAttachment.entity_type == "project",
                        DocumentAttachment.entity_id == project_id,
                        DocumentAttachment.deleted_at.is_(None),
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
                watermark_applied=att.watermark_applied,
                sponsor_co_branded=att.sponsor_co_branded,
                processed_preview_available=(
                    att.scan_status == "clean"
                    and att.watermark_applied
                    and bool(att.processed_key)
                ),
                width=att.width,
                height=att.height,
                scanned_at=att.scanned_at,
            )
            for att in rows
        ]

    async def _latest_moderation_note(
        self, session: AsyncSession, project_id: uuid.UUID
    ) -> str | None:
        row = (
            await session.execute(
                select(ProjectModerationAction.notes, ProjectModerationAction.reason_code)
                .where(ProjectModerationAction.project_id == project_id)
                .order_by(ProjectModerationAction.created_at.desc())
                .limit(1)
            )
        ).first()
        if row is None:
            return None
        notes, reason_code = row
        return str(notes or reason_code)

    async def build_project_response(
        self,
        session: AsyncSession,
        *,
        project: Project,
        viewer_user_id: uuid.UUID | None,
        viewer_role: str | None,
        ip_address: str | None = None,
        reverted_to_review: bool = False,
    ) -> ProjectResponse:
        """Assemble project response enforcing privacy and attachment scan status."""
        if viewer_user_id is not None and viewer_role is not None:
            await set_actor_rls(session, user_id=viewer_user_id, role=viewer_role)
        client_profile = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == project.client_id)
            )
        ).scalar_one()
        client_user = (
            await session.execute(select(User).where(User.id == client_profile.user_id))
        ).scalar_one_or_none()

        is_owner_or_admin = viewer_user_id == client_profile.user_id or viewer_role == "admin"
        email, phone_e164, biz_addr = await resolve_visible_client_contact(
            session,
            client_profile=client_profile,
            client_user=client_user,
            viewer_user_id=viewer_user_id,
            viewer_role=viewer_role,
            project_id=project.id,
            ip_address=ip_address,
            log_reveal=not is_owner_or_admin,
        )

        attachments = await self._load_attachments(session, project.id)
        latest_note = await self._latest_moderation_note(session, project.id)
        reviewer_name: str | None = None
        if project.assigned_reviewer_id is not None:
            reviewer_name = (
                await session.execute(
                    text("SELECT fn_user_display_name(:rid)"),
                    {"rid": project.assigned_reviewer_id},
                )
            ).scalar_one_or_none()
        lifecycle = get_lifecycle_status(project)
        available_workers = max(0, project.required_workers - project.filled_workers)
        if project.filled_workers >= project.required_workers:
            staffing_status = "FULLY_STAFFED"
        elif project.filled_workers > 0:
            staffing_status = "PARTIALLY_FILLED"
        else:
            staffing_status = "OPEN"

        return ProjectResponse(
            id=project.id,
            project_ref=project.project_ref,
            client_id=project.client_id,
            category_id=project.category_id,
            subcategory_id=project.subcategory_id,
            title=project.title,
            description=project.description,
            scope_of_work=project.scope_of_work,
            objectives=project.objectives,
            service_mode=project.service_mode,
            country_code=project.country_code,
            region_state=project.region_state,
            city=project.city,
            postal_code=project.postal_code if is_owner_or_admin else None,
            address_line=project.address_line if is_owner_or_admin else None,
            latitude=project.latitude,
            longitude=project.longitude,
            location_confirmed=project.location_confirmed,
            estimated_start_date=project.estimated_start_date,
            expected_completion_date=project.expected_completion_date,
            application_deadline_at=project.application_deadline_at,
            required_skills=list(project.required_skills or []),
            experience_level=project.experience_level,
            qualifications=project.qualifications,
            additional_requirements=project.additional_requirements,
            draft_milestones=_sanitize_non_financial_milestones(project.draft_milestones),
            completed_steps=sorted(set(project.completed_steps or [])),
            privacy_acknowledged=project.privacy_acknowledged,
            terms_acknowledged=project.terms_acknowledged,
            lifecycle_status=lifecycle.value,
            status=project.status,
            moderation_status=project.moderation_status,
            submitted_at=project.submitted_at,
            published_at=project.published_at,
            required_workers=project.required_workers,
            filled_workers=project.filled_workers,
            available_workers=available_workers,
            staffing_status=staffing_status,
            version=project.version,
            attachments=attachments,
            client_contact=ProjectClientContactResponse(
                display_name=client_profile.display_name,
                company_name=client_profile.company_name,
                city=client_profile.city,
                region_state=client_profile.region_state,
                country_code=client_profile.country_code,
                share_phone_on_apply=client_profile.share_phone_on_apply,
                share_address_on_apply=client_profile.share_address_on_apply,
                email=email,
                phone_e164=phone_e164,
                business_address=biz_addr,
            ),
            latest_moderation_note=latest_note,
            reverted_to_review=reverted_to_review,
            assigned_reviewer_id=project.assigned_reviewer_id,
            assigned_reviewer_name=str(reviewer_name) if reviewer_name else None,
            assigned_at=project.assigned_at,
            created_at=project.created_at,
            updated_at=project.updated_at,
        )

    async def build_admin_project_response(
        self,
        session: AsyncSession,
        *,
        project: Project,
        viewer_user_id: uuid.UUID | None,
        viewer_role: str | None,
        ip_address: str | None = None,
        reverted_to_review: bool = False,
    ) -> AdminProjectResponse:
        """Assemble full Admin project response including internal financial budgets."""
        base = await self.build_project_response(
            session,
            project=project,
            viewer_user_id=viewer_user_id,
            viewer_role=viewer_role,
            ip_address=ip_address,
            reverted_to_review=reverted_to_review,
        )
        data = base.model_dump()
        data["draft_milestones"] = list(project.draft_milestones or [])
        return AdminProjectResponse(
            **data,
            budget_type=project.budget_type,
            budget_min_minor=project.budget_min_minor,
            budget_max_minor=project.budget_max_minor,
            currency_code=project.currency_code,
        )

    async def create_draft(
        self,
        session: AsyncSession,
        *,
        user: User,
        payload: ProjectCreateDraftRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ProjectResponse:
        """Create a new DRAFT project with unique VRK-YYYY-NNNNN reference."""
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        client_profile = await self._require_client_profile(session, user.id)
        await self._validate_categories(
            session, category_id=payload.category_id, subcategory_id=payload.subcategory_id
        )

        project_ref = await self.next_project_reference(session)
        project = Project(
            client_id=client_profile.id,
            project_ref=project_ref,
            category_id=payload.category_id,
            subcategory_id=payload.subcategory_id,
            title=payload.title,
            description=payload.description or "Draft project scope pending Step 2 completion.",
            budget_type="fixed",
            budget_min_minor=0,
            budget_max_minor=0,
            currency_code="INR",
            service_mode=payload.service_mode,
            required_workers=payload.required_workers,
            filled_workers=0,
            country_code=client_profile.country_code,
            status="draft",
            moderation_status="pending",
            completed_steps=[1],
        )
        session.add(project)
        await session.flush()

        await record_audit_log(
            session,
            actor_user_id=user.id,
            actor_role=user.account_type,
            action="project.draft_created",
            entity_type="project",
            entity_id=project.id,
            request_id=request_id,
            ip_address=ip_address,
            after_state={
                "project_ref": project.project_ref,
                "lifecycle_status": ProjectLifecycleStatus.DRAFT.value,
            },
        )
        await session.flush()
        await session.refresh(project)
        await session.commit()
        return await self.build_project_response(
            session,
            project=project,
            viewer_user_id=user.id,
            viewer_role=user.account_type,
            ip_address=ip_address,
        )

    async def _lock_owned_project(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        user: User,
    ) -> tuple[Project, ClientProfile]:
        project = (
            await session.execute(
                select(Project)
                .where(Project.id == project_id, Project.deleted_at.is_(None))
                .with_for_update()
            )
        ).scalar_one_or_none()
        if project is None:
            raise NotFoundError("Project not found.", code="PROJECT_NOT_FOUND")

        client_profile = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == project.client_id)
            )
        ).scalar_one()
        if client_profile.user_id != user.id and user.account_type != "admin":
            raise ForbiddenError("You do not own this project.", code="PROJECT_FORBIDDEN")

        lifecycle = get_lifecycle_status(project)
        if lifecycle not in EDITABLE_LIFECYCLE_STATES:
            raise ConflictError(
                f"Projects in status {lifecycle.value} cannot be edited.",
                code="PROJECT_NOT_EDITABLE",
            )
        return project, client_profile

    async def get_project(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        viewer_user: User | None,
        ip_address: str | None = None,
    ) -> ProjectResponse:
        """Retrieve project respecting ownership, moderation visibility, and contact privacy."""
        if viewer_user is not None:
            await set_actor_rls(session, user_id=viewer_user.id, role=viewer_user.account_type)

        project = (
            await session.execute(
                select(Project).where(Project.id == project_id, Project.deleted_at.is_(None))
            )
        ).scalar_one_or_none()
        if project is None:
            raise NotFoundError("Project not found.", code="PROJECT_NOT_FOUND")

        client_profile = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == project.client_id)
            )
        ).scalar_one()

        is_owner = viewer_user is not None and viewer_user.id == client_profile.user_id
        is_admin = viewer_user is not None and viewer_user.account_type == "admin"
        is_public = project.status == "open" and project.moderation_status == "approved"
        if not (is_owner or is_admin or is_public):
            raise ForbiddenError(
                "You are not authorized to view this project.", code="PROJECT_FORBIDDEN"
            )

        if viewer_user is not None and viewer_user.account_type == "freelancer":
            fp_spec = (
                await session.execute(
                    select(FreelancerProfile.worker_specialization).where(
                        FreelancerProfile.user_id == viewer_user.id
                    )
                )
            ).scalar_one_or_none()
            if fp_spec:
                cat_slug = (
                    await session.execute(
                        select(Category.slug).where(Category.id == project.category_id)
                    )
                ).scalar_one_or_none()
                expected_slug = SPECIALIZATION_TO_CATEGORY_SLUG.get(fp_spec)
                if expected_slug and cat_slug != expected_slug:
                    raise ForbiddenError(
                        "Project is outside your registered worker specialization.",
                        code="SPECIALIZATION_MISMATCH",
                    )

        return await self.build_project_response(
            session,
            project=project,
            viewer_user_id=viewer_user.id if viewer_user else None,
            viewer_role=viewer_user.account_type if viewer_user else None,
            ip_address=ip_address,
        )

    async def get_project_status(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        user: User,
    ) -> ProjectStatusResponse:
        """Retrieve project lifecycle status and completed steps."""
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        project = (
            await session.execute(
                select(Project).where(Project.id == project_id, Project.deleted_at.is_(None))
            )
        ).scalar_one_or_none()
        if project is None:
            raise NotFoundError("Project not found.", code="PROJECT_NOT_FOUND")

        client_profile = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == project.client_id)
            )
        ).scalar_one()
        if client_profile.user_id != user.id and user.account_type != "admin":
            raise ForbiddenError("You do not own this project.", code="PROJECT_FORBIDDEN")

        latest_note = await self._latest_moderation_note(session, project.id)
        return ProjectStatusResponse(
            id=project.id,
            project_ref=project.project_ref,
            lifecycle_status=get_lifecycle_status(project).value,
            status=project.status,
            moderation_status=project.moderation_status,
            completed_steps=sorted(set(project.completed_steps or [])),
            submitted_at=project.submitted_at,
            published_at=project.published_at,
            version=project.version,
            latest_moderation_note=latest_note,
        )

    async def list_my_projects(
        self,
        session: AsyncSession,
        *,
        user: User,
        status_filter: str | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> ProjectListResponse:
        """List authenticated client's projects with dashboard status metrics."""
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        client_profile = (
            await session.execute(select(ClientProfile).where(ClientProfile.user_id == user.id))
        ).scalar_one_or_none()
        if client_profile is None:
            return ProjectListResponse(
                items=[], total=0, page=page, page_size=page_size, counts_by_status={}
            )

        all_owned = (
            (
                await session.execute(
                    select(Project)
                    .where(Project.client_id == client_profile.id, Project.deleted_at.is_(None))
                    .order_by(Project.updated_at.desc())
                )
            )
            .scalars()
            .all()
        )

        counts: dict[str, int] = {}
        filtered: list[Project] = []
        search_lower = search.strip().lower() if search else None
        status_upper = status_filter.strip().upper() if status_filter else None

        for proj in all_owned:
            lc = get_lifecycle_status(proj).value
            counts[lc] = counts.get(lc, 0) + 1
            if status_upper and lc != status_upper:
                continue
            if search_lower and (
                search_lower not in proj.title.lower()
                and search_lower not in proj.project_ref.lower()
            ):
                continue
            filtered.append(proj)

        total = len(filtered)
        start = max(0, (page - 1) * page_size)
        page_items = filtered[start : start + page_size]
        responses = [
            await self.build_project_response(
                session,
                project=p,
                viewer_user_id=user.id,
                viewer_role=user.account_type,
            )
            for p in page_items
        ]
        return ProjectListResponse(
            items=responses,
            total=total,
            page=page,
            page_size=page_size,
            counts_by_status=counts,
        )

    async def _finalize_mutation_and_br001(
        self,
        session: AsyncSession,
        *,
        project: Project,
        user: User,
        before_snap: dict[str, Any],
        extra_material_changed_fields: list[str] | None,
        action_name: str,
        request_id: str | None,
        ip_address: str | None,
    ) -> bool:
        """Apply BR-001 material-edit reversion if PUBLISHED; otherwise record diff."""
        after_snap = snapshot_project_fields(project)
        before_diff, after_diff, changed_material = detect_material_changes(before_snap, after_snap)
        if extra_material_changed_fields:
            for extra_field in extra_material_changed_fields:
                if extra_field not in changed_material:
                    changed_material.append(extra_field)

        lifecycle = get_lifecycle_status(project)
        reverted = False
        if lifecycle == ProjectLifecycleStatus.PUBLISHED and changed_material:
            await transition_project_state(
                session,
                project=project,
                target_state=ProjectLifecycleStatus.UNDER_REVIEW,
                actor_type="system",
                actor_user_id=user.id,
                actor_role=user.account_type,
                reason="BR-001 material field edit after publication",
                request_id=request_id,
                ip_address=ip_address,
                extra_before=before_diff,
                extra_after=after_diff,
                changed_fields=changed_material,
            )
            await session.execute(
                update(DocumentAttachment)
                .where(
                    DocumentAttachment.entity_type == "project",
                    DocumentAttachment.entity_id == project.id,
                )
                .values(is_public=False)
            )
            reverted = True
        else:
            project.version += 1
            await record_audit_log(
                session,
                actor_user_id=user.id,
                actor_role=user.account_type,
                action=action_name,
                entity_type="project",
                entity_id=project.id,
                request_id=request_id,
                ip_address=ip_address,
                before_state=before_diff or None,
                after_state=after_diff or {"version": project.version},
                changed_fields=changed_material or None,
            )

        await session.flush()
        await session.refresh(project)
        await session.commit()
        return reverted

    async def update_project(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        user: User,
        payload: ProjectFullUpdateRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ProjectResponse:
        """Update project fields with optimistic locking and BR-001 material-edit detection."""
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        project, _ = await self._lock_owned_project(session, project_id=project_id, user=user)

        if payload.expected_version is not None and project.version != payload.expected_version:
            raise ConflictError(
                "This project was updated concurrently. Refresh and try again.",
                code="VERSION_CONFLICT",
            )

        before_snap = snapshot_project_fields(project)
        data = payload.model_dump(exclude_unset=True, exclude={"expected_version"})

        if "category_id" in data or "subcategory_id" in data:
            await self._validate_categories(
                session,
                category_id=data.get("category_id", project.category_id),
                subcategory_id=data.get("subcategory_id", project.subcategory_id),
            )

        if "draft_milestones" in data and data["draft_milestones"] is not None:
            milestones_serialized = [
                {
                    "title": m["title"],
                    "description": m.get("description"),
                    "due_date": m["due_date"].isoformat() if m.get("due_date") else None,
                    "sequence_no": m["sequence_no"],
                }
                for m in data["draft_milestones"]
            ]
            data["draft_milestones"] = milestones_serialized

        for key, val in data.items():
            setattr(project, key, val)

        reverted = await self._finalize_mutation_and_br001(
            session,
            project=project,
            user=user,
            before_snap=before_snap,
            extra_material_changed_fields=None,
            action_name="project.updated",
            request_id=request_id,
            ip_address=ip_address,
        )
        return await self.build_project_response(
            session,
            project=project,
            viewer_user_id=user.id,
            viewer_role=user.account_type,
            ip_address=ip_address,
            reverted_to_review=reverted,
        )

    async def update_step(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        step: int,
        raw_payload: dict[str, Any],
        user: User,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ProjectResponse:
        """Validate and persist a single wizard step (1-8) with concurrency and BR-001 checks."""
        if step not in STEP_MODELS:
            raise ValidationError(
                "Wizard step must be between 1 and 8.", code="INVALID_STEP_NUMBER"
            )

        schema_cls = STEP_MODELS[step]
        try:
            parsed = schema_cls.model_validate(raw_payload)
        except PydanticValidationError as exc:
            first_msg = exc.errors()[0]["msg"] if exc.errors() else "Invalid step payload."
            raise ValidationError(
                str(first_msg),
                code="STEP_VALIDATION_ERROR",
                details={"errors": [{"loc": e["loc"], "msg": e["msg"]} for e in exc.errors()]},
            ) from exc

        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        project, _ = await self._lock_owned_project(session, project_id=project_id, user=user)

        expected_ver = getattr(parsed, "expected_version", None)
        if expected_ver is not None and project.version != expected_ver:
            raise ConflictError(
                "This project was updated concurrently. Refresh and try again.",
                code="VERSION_CONFLICT",
            )

        before_snap = snapshot_project_fields(project)
        extra_material_fields: list[str] = []

        if isinstance(parsed, Step1BasicsPayload):
            await self._validate_categories(
                session, category_id=parsed.category_id, subcategory_id=parsed.subcategory_id
            )
            project.title = parsed.title
            project.category_id = parsed.category_id
            project.subcategory_id = parsed.subcategory_id
            project.service_mode = parsed.service_mode
            if parsed.required_workers >= project.filled_workers:
                project.required_workers = parsed.required_workers
        elif isinstance(parsed, Step2DescriptionPayload):
            project.description = parsed.description
            project.scope_of_work = parsed.scope_of_work
            project.objectives = parsed.objectives
        elif isinstance(parsed, Step3LocationPayload):
            project.country_code = parsed.country_code
            project.address_line = parsed.address_line
            project.city = parsed.city
            project.region_state = parsed.region_state
            project.postal_code = parsed.postal_code
            project.latitude = parsed.latitude
            project.longitude = parsed.longitude
            project.location_confirmed = parsed.location_confirmed
        elif isinstance(parsed, Step4BudgetTimelinePayload):
            project.estimated_start_date = parsed.estimated_start_date
            project.expected_completion_date = parsed.expected_completion_date
            project.application_deadline_at = parsed.application_deadline_at
        elif isinstance(parsed, Step5SkillsPayload):
            project.required_skills = parsed.required_skills
            project.experience_level = parsed.experience_level
            project.qualifications = parsed.qualifications
            project.additional_requirements = parsed.additional_requirements
        elif isinstance(parsed, Step6MilestonesPayload):
            project.draft_milestones = [
                {
                    "title": m.title,
                    "description": m.description,
                    "due_date": m.due_date.isoformat() if m.due_date else None,
                    "sequence_no": m.sequence_no,
                }
                for m in parsed.milestones
            ]
        elif isinstance(parsed, Step7AttachmentsPayload):
            existing_ids = set(
                (
                    await session.execute(
                        select(DocumentAttachment.id).where(
                            DocumentAttachment.entity_type == "project",
                            DocumentAttachment.entity_id == project.id,
                            DocumentAttachment.deleted_at.is_(None),
                        )
                    )
                )
                .scalars()
                .all()
            )
            desired_ids = set(parsed.attachment_ids)
            for att_id in desired_ids:
                att = (
                    await session.execute(
                        select(DocumentAttachment).where(
                            DocumentAttachment.id == att_id,
                            DocumentAttachment.deleted_at.is_(None),
                        )
                    )
                ).scalar_one_or_none()
                if att is None:
                    raise ValidationError(
                        f"Attachment {att_id} does not exist.", code="ATTACHMENT_NOT_FOUND"
                    )
                if att.uploader_user_id != user.id:
                    raise ForbiddenError(
                        "You do not own this attachment.", code="ATTACHMENT_FORBIDDEN"
                    )
                if att.entity_type != "project":
                    raise ValidationError(
                        "Attachment belongs to a non-project entity.",
                        code="ATTACHMENT_WRONG_ENTITY",
                    )
                if att.scan_status == "infected":
                    raise ValidationError(
                        "Infected attachments cannot be linked to a project.",
                        code="ATTACHMENT_INFECTED",
                    )
                att.entity_id = project.id

            # Soft-detach removed project attachments
            for removed_id in existing_ids - desired_ids:
                rem = (
                    await session.execute(
                        select(DocumentAttachment).where(DocumentAttachment.id == removed_id)
                    )
                ).scalar_one_or_none()
                if rem is not None and rem.uploader_user_id == user.id:
                    rem.deleted_at = datetime.now(UTC)

            if existing_ids != desired_ids:
                extra_material_fields.append("attachments")
        elif isinstance(parsed, Step8ReviewSubmitPayload):
            project.privacy_acknowledged = parsed.privacy_acknowledged
            project.terms_acknowledged = parsed.terms_acknowledged

        steps = set(project.completed_steps or [])
        steps.add(step)
        project.completed_steps = sorted(steps)

        reverted = await self._finalize_mutation_and_br001(
            session,
            project=project,
            user=user,
            before_snap=before_snap,
            extra_material_changed_fields=extra_material_fields,
            action_name=f"project.step_{step}_saved",
            request_id=request_id,
            ip_address=ip_address,
        )
        return await self.build_project_response(
            session,
            project=project,
            viewer_user_id=user.id,
            viewer_role=user.account_type,
            ip_address=ip_address,
            reverted_to_review=reverted,
        )

    async def submit_project(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        user: User,
        payload: ProjectSubmitRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ProjectResponse:
        """Validate full 8-step completion + clean attachments and transition to UNDER_REVIEW."""
        await set_actor_rls(session, user_id=user.id, role=user.account_type)
        project, _ = await self._lock_owned_project(session, project_id=project_id, user=user)

        lifecycle = get_lifecycle_status(project)
        if lifecycle not in {
            ProjectLifecycleStatus.DRAFT,
            ProjectLifecycleStatus.CHANGES_REQUESTED,
        }:
            raise ConflictError(
                f"Project cannot be submitted from status {lifecycle.value}.",
                code="DUPLICATE_OR_INVALID_SUBMISSION",
            )

        if payload.privacy_acknowledged is not None:
            project.privacy_acknowledged = payload.privacy_acknowledged
        if payload.terms_acknowledged is not None:
            project.terms_acknowledged = payload.terms_acknowledged

        missing: list[str] = []
        if not project.title or len(project.title.strip()) < 5:
            missing.append("Step 1: Project title")
        if (
            not project.description
            or len(project.description.strip()) < 20
            or not project.scope_of_work
        ):
            missing.append("Step 2: Project description and scope")
        if (
            not project.city
            or not project.region_state
            or not project.postal_code
            or not project.location_confirmed
        ):
            missing.append("Step 3: Verified location & PIN code")
        if 4 not in (project.completed_steps or []):
            missing.append("Step 4: Project schedule & timeline")
        if not project.required_skills:
            missing.append("Step 5: Required skills")
        if not project.privacy_acknowledged or not project.terms_acknowledged:
            missing.append("Step 8: Privacy and terms acknowledgements")

        if missing:
            raise ValidationError(
                f"Complete mandatory steps before submitting: {', '.join(missing)}.",
                code="INCOMPLETE_PROJECT_SUBMISSION",
                details={"missing": missing},
            )

        attachments = (
            (
                await session.execute(
                    select(DocumentAttachment).where(
                        DocumentAttachment.entity_type == "project",
                        DocumentAttachment.entity_id == project.id,
                        DocumentAttachment.deleted_at.is_(None),
                    )
                )
            )
            .scalars()
            .all()
        )
        unclean = [a for a in attachments if a.scan_status != "clean"]
        if unclean:
            raise ValidationError(
                "All project attachments must pass malware scanning before submission.",
                code="ATTACHMENTS_NOT_CLEAN",
                details={"unclean_ids": [str(a.id) for a in unclean]},
            )

        steps = set(project.completed_steps or [])
        steps.update({1, 2, 3, 4, 5, 6, 7, 8})
        project.completed_steps = sorted(steps)

        await transition_project_state(
            session,
            project=project,
            target_state=ProjectLifecycleStatus.UNDER_REVIEW,
            actor_type="client",
            actor_user_id=user.id,
            actor_role=user.account_type,
            expected_version=payload.expected_version,
            request_id=request_id,
            ip_address=ip_address,
            extra_after={"project_ref": project.project_ref},
        )
        await session.flush()
        await session.refresh(project)
        await session.commit()
        return await self.build_project_response(
            session,
            project=project,
            viewer_user_id=user.id,
            viewer_role=user.account_type,
            ip_address=ip_address,
        )
