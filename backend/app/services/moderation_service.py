"""Admin project moderation service enforcing state machine, scan gates, and audit."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import ColumnElement, func, select, text, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.models.identity import User
from app.models.marketplace import Category, DocumentAttachment, Project
from app.models.profiles import ClientProfile, FreelancerProfile
from app.models.rbac_audit import (
    AdminPermission,
    AdminRole,
    AdminRolePermission,
    AuditLog,
    ProjectModerationAction,
    UserAdminRole,
)
from app.schemas.moderation import (
    AdminApproveProjectRequest,
    AdminAssignReviewerRequest,
    AdminAuditEventResponse,
    AdminAuditLogItemResponse,
    AdminAuditLogListResponse,
    AdminOverviewResponse,
    AdminProjectHistoryResponse,
    AdminProjectResponse,
    AdminRejectProjectRequest,
    AdminRequestChangesRequest,
    ModerationActionRecordResponse,
    ModerationQueueItemResponse,
    ModerationQueueListResponse,
)
from app.services.audit_service import record_audit_log
from app.services.profile_service import set_actor_rls
from app.services.project_service import ProjectService
from app.services.state_machines import (
    ProjectLifecycleStatus,
    get_lifecycle_status,
    transition_project_state,
)

SLA_THRESHOLD_HOURS = 24

AUDIT_SCOPE_ENTITY_TYPES: dict[str, frozenset[str]] = {
    "audit:read_projects": frozenset({"project", "document_attachment", "category"}),
    "audit:read_users": frozenset(
        {
            "user",
            "client_profile",
            "freelancer_profile",
            "user_session",
            "admin_role",
            "portfolio_item",
        }
    ),
    "audit:read_finance": frozenset(
        {"payment", "payout", "transaction_ledger", "refund", "contract", "milestone"}
    ),
    "audit:read_support": frozenset({"dispute", "support_ticket", "contact_access_request"}),
}


def _resolve_allowed_audit_scope(
    permissions: frozenset[str],
) -> tuple[bool, frozenset[str], list[str]]:
    if "audit:read_all" in permissions:
        return True, frozenset(), ["all"]
    allowed_entities: set[str] = set()
    scopes: list[str] = []
    for perm_code, entities in sorted(AUDIT_SCOPE_ENTITY_TYPES.items()):
        if perm_code in permissions:
            allowed_entities.update(entities)
            scopes.append(perm_code)
    return False, frozenset(allowed_entities), scopes


def _actor_type_for_roles(admin_roles: tuple[str, ...]) -> str:
    return "super_admin" if "super_admin" in admin_roles else "reviewer"


class ModerationService:
    """Implements admin project moderation queues, 8-step inspection, decisions, and history."""

    def __init__(self) -> None:
        self._projects = ProjectService()

    async def list_projects(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        status_filter: str = "UNDER_REVIEW",
        search: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> ModerationQueueListResponse:
        """List projects matching moderation status ordered oldest-pending-first for SLA."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")

        rows = (
            await session.execute(
                select(Project, ClientProfile.display_name, Category.name)
                .join(ClientProfile, ClientProfile.id == Project.client_id)
                .join(Category, Category.id == Project.category_id)
                .where(Project.deleted_at.is_(None))
                .order_by(Project.submitted_at.asc().nulls_last(), Project.created_at.desc())
            )
        ).all()

        counts: dict[str, int] = {}
        filtered: list[tuple[Project, str, str, str]] = []
        filter_upper = status_filter.strip().upper()
        search_lower = search.strip().lower() if search else None

        for proj, client_name, cat_name in rows:
            lc = get_lifecycle_status(proj).value
            counts[lc] = counts.get(lc, 0) + 1
            if filter_upper != "ALL" and lc != filter_upper:
                continue
            if search_lower and (
                search_lower not in proj.title.lower()
                and search_lower not in proj.project_ref.lower()
                and search_lower not in client_name.lower()
            ):
                continue
            filtered.append((proj, client_name, cat_name, lc))

        total = len(filtered)
        start = max(0, (page - 1) * page_size)
        page_rows = filtered[start : start + page_size]

        now = datetime.now(UTC)
        items: list[ModerationQueueItemResponse] = []
        for proj, client_name, cat_name, lc in page_rows:
            att_statuses = (
                (
                    await session.execute(
                        select(DocumentAttachment.scan_status).where(
                            DocumentAttachment.entity_type == "project",
                            DocumentAttachment.entity_id == proj.id,
                            DocumentAttachment.deleted_at.is_(None),
                        )
                    )
                )
                .scalars()
                .all()
            )
            sla_hours = (
                max(0, int((now - proj.submitted_at).total_seconds() // 3600))
                if proj.submitted_at is not None
                else 0
            )
            reviewer_name: str | None = None
            if proj.assigned_reviewer_id is not None:
                reviewer_name = (
                    await session.execute(
                        text("SELECT fn_user_display_name(:rid)"),
                        {"rid": proj.assigned_reviewer_id},
                    )
                ).scalar_one_or_none()
            items.append(
                ModerationQueueItemResponse(
                    id=proj.id,
                    project_ref=proj.project_ref,
                    title=proj.title,
                    category_id=proj.category_id,
                    category_name=cat_name,
                    client_name=client_name,
                    lifecycle_status=lc,
                    status=proj.status,
                    moderation_status=proj.moderation_status,
                    submitted_at=proj.submitted_at,
                    sla_hours_elapsed=sla_hours,
                    sla_breached=(lc == "UNDER_REVIEW" and sla_hours >= SLA_THRESHOLD_HOURS),
                    attachment_count=len(att_statuses),
                    all_attachments_clean=all(s == "clean" for s in att_statuses),
                    assigned_reviewer_id=proj.assigned_reviewer_id,
                    assigned_reviewer_name=str(reviewer_name) if reviewer_name else None,
                    assigned_at=proj.assigned_at,
                    version=proj.version,
                )
            )

        return ModerationQueueListResponse(
            items=items,
            total=total,
            page=page,
            page_size=page_size,
            counts_by_status=counts,
        )

    async def get_project_for_review(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        admin_user: User,
        ip_address: str | None = None,
    ) -> AdminProjectResponse:
        """Retrieve complete 8-step project payload + attachments for reviewer inspection."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        proj = (
            await session.execute(
                select(Project).where(Project.id == project_id, Project.deleted_at.is_(None))
            )
        ).scalar_one_or_none()
        if proj is None:
            raise NotFoundError("Project not found.", code="PROJECT_NOT_FOUND")
        return await self._projects.build_admin_project_response(
            session,
            project=proj,
            viewer_user_id=admin_user.id,
            viewer_role="admin",
            ip_address=ip_address,
        )

    async def _lock_project(
        self, session: AsyncSession, project_id: uuid.UUID, expected_version: int | None
    ) -> Project:
        proj = (
            await session.execute(
                select(Project)
                .where(Project.id == project_id, Project.deleted_at.is_(None))
                .with_for_update()
            )
        ).scalar_one_or_none()
        if proj is None:
            raise NotFoundError("Project not found.", code="PROJECT_NOT_FOUND")
        if expected_version is not None and proj.version != expected_version:
            raise ConflictError(
                "Project was modified concurrently. Refresh the queue before acting.",
                code="VERSION_CONFLICT",
            )
        return proj

    async def approve_project(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        admin_user: User,
        admin_roles: tuple[str, ...],
        payload: AdminApproveProjectRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> AdminProjectResponse:
        """Verify completeness & clean attachments, record approval, and transition to PUBLISHED."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        proj = await self._lock_project(session, project_id, payload.expected_version)

        att_rows = (
            (
                await session.execute(
                    select(DocumentAttachment).where(
                        DocumentAttachment.entity_type == "project",
                        DocumentAttachment.entity_id == proj.id,
                        DocumentAttachment.deleted_at.is_(None),
                    )
                )
            )
            .scalars()
            .all()
        )
        unclean = [a for a in att_rows if a.scan_status != "clean"]
        if unclean:
            raise ValidationError(
                "Cannot approve project while any attachment is unscanned or infected.",
                code="ATTACHMENTS_NOT_CLEAN",
                details={"unclean_ids": [str(a.id) for a in unclean]},
            )

        await transition_project_state(
            session,
            project=proj,
            target_state=ProjectLifecycleStatus.PUBLISHED,
            actor_type=_actor_type_for_roles(admin_roles),
            actor_user_id=admin_user.id,
            actor_role="admin",
            reason=payload.notes,
            request_id=request_id,
            ip_address=ip_address,
            extra_after={"project_ref": proj.project_ref},
        )
        for att in att_rows:
            att.is_public = True
        session.add(
            ProjectModerationAction(
                project_id=proj.id,
                moderator_id=admin_user.id,
                decision="approved",
                reason_code="APPROVED",
                notes=payload.notes or "Approved for marketplace publication.",
            )
        )
        await session.flush()
        await session.refresh(proj)
        resp = await self._projects.build_admin_project_response(
            session,
            project=proj,
            viewer_user_id=admin_user.id,
            viewer_role="admin",
            ip_address=ip_address,
        )
        await session.commit()
        return resp

    async def request_changes(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        admin_user: User,
        admin_roles: tuple[str, ...],
        payload: AdminRequestChangesRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> AdminProjectResponse:
        """Return UNDER_REVIEW project to client with mandatory change guidance."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        proj = await self._lock_project(session, project_id, payload.expected_version)

        formatted_notes = payload.notes
        if payload.change_items:
            formatted_notes = f"{payload.notes}\n- " + "\n- ".join(payload.change_items)

        await transition_project_state(
            session,
            project=proj,
            target_state=ProjectLifecycleStatus.CHANGES_REQUESTED,
            actor_type=_actor_type_for_roles(admin_roles),
            actor_user_id=admin_user.id,
            actor_role="admin",
            reason=formatted_notes,
            request_id=request_id,
            ip_address=ip_address,
            extra_after={"reason_code": payload.reason_code},
        )
        await session.execute(
            update(DocumentAttachment)
            .where(
                DocumentAttachment.entity_type == "project",
                DocumentAttachment.entity_id == proj.id,
            )
            .values(is_public=False)
        )
        session.add(
            ProjectModerationAction(
                project_id=proj.id,
                moderator_id=admin_user.id,
                decision="changes_requested",
                reason_code=payload.reason_code,
                notes=formatted_notes,
            )
        )
        await session.flush()
        await session.refresh(proj)
        resp = await self._projects.build_admin_project_response(
            session,
            project=proj,
            viewer_user_id=admin_user.id,
            viewer_role="admin",
            ip_address=ip_address,
        )
        await session.commit()
        return resp

    async def reject_project(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        admin_user: User,
        admin_roles: tuple[str, ...],
        payload: AdminRejectProjectRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> AdminProjectResponse:
        """Reject project via state machine and preserve permanent moderation action history."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        proj = await self._lock_project(session, project_id, payload.expected_version)

        await transition_project_state(
            session,
            project=proj,
            target_state=ProjectLifecycleStatus.REJECTED,
            actor_type=_actor_type_for_roles(admin_roles),
            actor_user_id=admin_user.id,
            actor_role="admin",
            reason=payload.notes,
            request_id=request_id,
            ip_address=ip_address,
            extra_after={"reason_code": payload.reason_code},
        )
        await session.execute(
            update(DocumentAttachment)
            .where(
                DocumentAttachment.entity_type == "project",
                DocumentAttachment.entity_id == proj.id,
            )
            .values(is_public=False)
        )
        session.add(
            ProjectModerationAction(
                project_id=proj.id,
                moderator_id=admin_user.id,
                decision="rejected",
                reason_code=payload.reason_code,
                notes=payload.notes,
            )
        )
        await session.flush()
        await session.refresh(proj)
        resp = await self._projects.build_admin_project_response(
            session,
            project=proj,
            viewer_user_id=admin_user.id,
            viewer_role="admin",
            ip_address=ip_address,
        )
        await session.commit()
        return resp

    async def assign_reviewer(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        admin_user: User,
        payload: AdminAssignReviewerRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> AdminProjectResponse:
        """Assign an authorized project reviewer to a submitted project with audit trail."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        proj = await self._lock_project(session, project_id, payload.expected_version)

        target_reviewer_id = payload.reviewer_user_id or admin_user.id
        target_admin = (
            await session.execute(
                select(User).where(
                    User.id == target_reviewer_id,
                    User.account_type == "admin",
                    User.status == "active",
                    User.deleted_at.is_(None),
                )
            )
        ).scalar_one_or_none()
        if target_admin is None:
            raise NotFoundError("Target admin reviewer not found.", code="REVIEWER_NOT_FOUND")

        perm_row = (
            await session.execute(
                select(AdminPermission.code)
                .join(AdminRolePermission, AdminRolePermission.permission_id == AdminPermission.id)
                .join(AdminRole, AdminRole.id == AdminRolePermission.role_id)
                .join(UserAdminRole, UserAdminRole.role_id == AdminRole.id)
                .where(
                    UserAdminRole.user_id == target_reviewer_id,
                    UserAdminRole.revoked_at.is_(None),
                    AdminPermission.code == "projects:moderate",
                )
                .limit(1)
            )
        ).first()
        if perm_row is None:
            raise ForbiddenError(
                "Target administrator lacks projects:moderate permission.",
                code="REVIEWER_PERMISSION_REQUIRED",
            )

        before_reviewer = str(proj.assigned_reviewer_id) if proj.assigned_reviewer_id else None
        now = datetime.now(UTC)
        proj.assigned_reviewer_id = target_reviewer_id
        proj.assigned_at = now
        proj.version += 1

        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="project.reviewer_assigned",
            entity_type="project",
            entity_id=proj.id,
            request_id=request_id,
            ip_address=ip_address,
            before_state={"assigned_reviewer_id": before_reviewer},
            after_state={
                "assigned_reviewer_id": str(target_reviewer_id),
                "assigned_at": now.isoformat(),
            },
        )
        await session.flush()
        await session.refresh(proj)
        resp = await self._projects.build_admin_project_response(
            session,
            project=proj,
            viewer_user_id=admin_user.id,
            viewer_role="admin",
            ip_address=ip_address,
        )
        await session.commit()
        return resp

    async def get_history(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        admin_user: User,
    ) -> AdminProjectHistoryResponse:
        """Return moderation decisions and immutable audit history for a project."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        proj = (
            await session.execute(
                select(Project).where(Project.id == project_id, Project.deleted_at.is_(None))
            )
        ).scalar_one_or_none()
        if proj is None:
            raise NotFoundError("Project not found.", code="PROJECT_NOT_FOUND")

        mod_rows = (
            await session.execute(
                select(ProjectModerationAction, User.full_name)
                .join(User, User.id == ProjectModerationAction.moderator_id)
                .where(ProjectModerationAction.project_id == project_id)
                .order_by(ProjectModerationAction.created_at.desc())
            )
        ).all()

        audit_rows = (
            (
                await session.execute(
                    select(AuditLog)
                    .where(AuditLog.entity_type == "project", AuditLog.entity_id == project_id)
                    .order_by(AuditLog.created_at.desc())
                )
            )
            .scalars()
            .all()
        )

        return AdminProjectHistoryResponse(
            project_id=proj.id,
            project_ref=proj.project_ref,
            moderation_actions=[
                ModerationActionRecordResponse(
                    id=act.id,
                    moderator_id=act.moderator_id,
                    moderator_name=mod_name,
                    decision=act.decision,
                    reason_code=act.reason_code,
                    notes=act.notes,
                    created_at=act.created_at,
                )
                for act, mod_name in mod_rows
            ],
            audit_events=[
                AdminAuditEventResponse(
                    id=ev.id,
                    actor_user_id=ev.actor_user_id,
                    actor_role=ev.actor_role,
                    action=ev.action,
                    reason=ev.reason,
                    before_state=ev.before_state,
                    after_state=ev.after_state,
                    created_at=ev.created_at,
                )
                for ev in audit_rows
            ],
        )

    async def get_overview(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        permissions: frozenset[str],
    ) -> AdminOverviewResponse:
        """Return RBAC-scoped operational overview metrics and oldest SLA items."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")

        counts_by_status: dict[str, int] = {}
        sla_breached_count = 0
        oldest_pending: list[ModerationQueueItemResponse] = []

        if "projects:moderate" in permissions or "platform:configure" in permissions:
            queue = await self.list_projects(
                session,
                admin_user=admin_user,
                status_filter="UNDER_REVIEW",
                page=1,
                page_size=50,
            )
            counts_by_status = queue.counts_by_status
            sla_breached_count = sum(1 for item in queue.items if item.sla_breached)
            oldest_pending = queue.items[:5]

        pending_kyc = 0
        if "users:manage" in permissions or "platform:configure" in permissions:
            pending_kyc = int(
                (
                    await session.execute(
                        select(func.count(FreelancerProfile.id)).where(
                            FreelancerProfile.kyc_status == "pending"
                        )
                    )
                ).scalar_one()
                or 0
            )

        is_all, allowed_entities, _scopes = _resolve_allowed_audit_scope(permissions)
        total_audit_24h = 0
        if is_all or allowed_entities:
            since = datetime.now(UTC) - timedelta(hours=24)
            stmt = select(func.count(AuditLog.id)).where(AuditLog.created_at >= since)
            if not is_all:
                stmt = stmt.where(AuditLog.entity_type.in_(allowed_entities))
            total_audit_24h = int((await session.execute(stmt)).scalar_one() or 0)

        return AdminOverviewResponse(
            counts_by_status=counts_by_status,
            sla_breached_count=sla_breached_count,
            pending_user_kyc_count=pending_kyc,
            total_audit_events_24h=total_audit_24h,
            oldest_pending_projects=oldest_pending,
        )

    async def list_audit_logs(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        permissions: frozenset[str],
        entity_type: str | None = None,
        entity_id: uuid.UUID | None = None,
        action: str | None = None,
        page: int = 1,
        page_size: int = 20,
    ) -> AdminAuditLogListResponse:
        """Query immutable audit logs filtered strictly by the caller's RBAC audit scopes."""
        is_all, allowed_entities, scopes = _resolve_allowed_audit_scope(permissions)
        if not is_all and not allowed_entities:
            raise ForbiddenError(
                "No audit read scope is granted to your administrative role.",
                code="AUDIT_SCOPE_FORBIDDEN",
            )

        normalized_entity = entity_type.strip() if entity_type else None
        if normalized_entity and not is_all and normalized_entity not in allowed_entities:
            raise ForbiddenError(
                f"Audit scope does not permit entity_type '{normalized_entity}'.",
                code="AUDIT_SCOPE_FORBIDDEN",
            )

        await set_actor_rls(session, user_id=admin_user.id, role="admin")

        filters: list[ColumnElement[bool]] = []
        if not is_all:
            filters.append(AuditLog.entity_type.in_(allowed_entities))
        if normalized_entity:
            filters.append(AuditLog.entity_type == normalized_entity)
        if entity_id is not None:
            filters.append(AuditLog.entity_id == entity_id)
        if action and action.strip():
            filters.append(AuditLog.action.ilike(f"%{action.strip()}%"))

        total = int(
            (await session.execute(select(func.count(AuditLog.id)).where(*filters))).scalar_one()
            or 0
        )
        rows = (
            (
                await session.execute(
                    select(AuditLog)
                    .where(*filters)
                    .order_by(AuditLog.created_at.desc())
                    .offset((page - 1) * page_size)
                    .limit(page_size)
                )
            )
            .scalars()
            .all()
        )

        return AdminAuditLogListResponse(
            items=[
                AdminAuditLogItemResponse(
                    id=row.id,
                    actor_user_id=row.actor_user_id,
                    actor_role=row.actor_role,
                    action=row.action,
                    entity_type=row.entity_type,
                    entity_id=row.entity_id,
                    request_id=row.request_id,
                    reason=row.reason,
                    before_state=row.before_state,
                    after_state=row.after_state,
                    created_at=row.created_at,
                )
                for row in rows
            ],
            total=total,
            page=page,
            page_size=page_size,
            allowed_scopes=scopes,
        )
