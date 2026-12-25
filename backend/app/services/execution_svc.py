"""Assignment execution, immutable contract inspection, and milestone lifecycle service."""

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.models.contracts import Contract, Milestone, MilestoneSubmission
from app.models.identity import User
from app.models.marketplace import Assignment, Category, DocumentAttachment, Project
from app.models.profiles import ClientProfile, FreelancerProfile
from app.schemas.execution import (
    ContractExecutionDetailOut,
    MilestoneApproveRequest,
    MilestoneOut,
    MilestoneReworkRequest,
    MilestoneSubmissionOut,
    MilestoneSubmitRequest,
)
from app.schemas.profiles import AttachmentSummaryResponse
from app.services.audit_service import record_audit_log
from app.services.auth_service import SPECIALIZATION_TO_CATEGORY_SLUG
from app.services.notification_service import record_notification
from app.services.profile_service import set_actor_rls
from app.services.refund_payout_service import RefundPayoutService


def _sanitize_non_financial_terms(snapshot: dict[str, Any] | None) -> dict[str, Any]:
    """Strip all financial keys/amounts from contract snapshots shown to customers/workers."""
    if not snapshot:
        return {}
    cleaned: dict[str, Any] = dict(snapshot)
    cleaned.pop("agreed_amount_minor", None)
    cleaned.pop("currency_code", None)
    raw_milestones = cleaned.get("planned_milestones")
    if isinstance(raw_milestones, list):
        safe_ms: list[dict[str, Any]] = []
        for item in raw_milestones:
            if isinstance(item, dict):
                copy_item = dict(item)
                copy_item.pop("amount_minor", None)
                safe_ms.append(copy_item)
        cleaned["planned_milestones"] = safe_ms
    return cleaned

_refund_payout_svc = RefundPayoutService()

SUBMITTABLE_MILESTONE_STATES = frozenset(
    {"planned", "funded", "in_progress", "changes_requested"}
)


class ExecutionService:
    """Implements assignment execution inspection and milestone submit/approve/rework workflows."""

    async def _build_milestone_out(
        self, session: AsyncSession, milestone: Milestone
    ) -> MilestoneOut:
        submissions = (
            (
                await session.execute(
                    select(MilestoneSubmission)
                    .where(MilestoneSubmission.milestone_id == milestone.id)
                    .order_by(MilestoneSubmission.submission_no.desc())
                )
            )
            .scalars()
            .all()
        )
        all_att_ids: list[uuid.UUID] = []
        for sub in submissions:
            for raw_id in sub.evidence_attachment_ids or []:
                try:
                    all_att_ids.append(uuid.UUID(str(raw_id)))
                except ValueError:
                    continue

        att_map: dict[uuid.UUID, AttachmentSummaryResponse] = {}
        if all_att_ids:
            att_rows = (
                (
                    await session.execute(
                        select(DocumentAttachment).where(
                            DocumentAttachment.id.in_(all_att_ids),
                            DocumentAttachment.deleted_at.is_(None),
                        )
                    )
                )
                .scalars()
                .all()
            )
            for att in att_rows:
                att_map[att.id] = AttachmentSummaryResponse(
                    id=att.id,
                    original_filename=att.original_filename,
                    mime_type=att.mime_type,
                    size_bytes=att.size_bytes,
                    scan_status=att.scan_status,
                    is_downloadable=att.scan_status == "clean",
                    width=att.width,
                    height=att.height,
                    scanned_at=att.scanned_at,
                )

        sub_outs = []
        for sub in submissions:
            ev_list = []
            for raw_id in sub.evidence_attachment_ids or []:
                try:
                    uid = uuid.UUID(str(raw_id))
                    if uid in att_map:
                        ev_list.append(att_map[uid])
                except ValueError:
                    continue
            sub_outs.append(
                MilestoneSubmissionOut(
                    id=sub.id,
                    milestone_id=sub.milestone_id,
                    submission_no=sub.submission_no,
                    summary=sub.summary,
                    status=sub.status,
                    review_notes=sub.review_notes,
                    reviewed_at=sub.reviewed_at,
                    evidence_attachments=ev_list,
                    created_at=sub.created_at,
                )
            )

        return MilestoneOut(
            id=milestone.id,
            contract_id=milestone.contract_id,
            sequence_no=milestone.sequence_no,
            title=milestone.title,
            description=milestone.description,
            due_at=milestone.due_at,
            status=milestone.status,
            funded_at=milestone.funded_at,
            approved_at=milestone.approved_at,
            released_at=milestone.released_at,
            submissions=sub_outs,
        )

    async def _build_execution_bundle(
        self,
        session: AsyncSession,
        *,
        assignment: Assignment,
        contract: Contract,
        project: Project,
        client_profile: ClientProfile,
        freelancer_profile: FreelancerProfile,
    ) -> ContractExecutionDetailOut:
        milestones = (
            (
                await session.execute(
                    select(Milestone)
                    .where(Milestone.contract_id == contract.id)
                    .order_by(Milestone.sequence_no.asc())
                )
            )
            .scalars()
            .all()
        )
        freelancer_name = (
            await session.execute(
                select(func.fn_user_display_name(freelancer_profile.user_id))
            )
        ).scalar_one_or_none() or "VORKSY Freelancer"
        ms_outs = [await self._build_milestone_out(session, ms) for ms in milestones]
        return ContractExecutionDetailOut(
            assignment_id=assignment.id,
            assignment_status=assignment.status,
            project_id=project.id,
            project_ref=project.project_ref,
            project_title=project.title,
            freelancer_id=freelancer_profile.id,
            freelancer_name=freelancer_name,
            freelancer_headline=freelancer_profile.headline,
            client_id=client_profile.id,
            client_name=client_profile.display_name,
            contract_id=contract.id,
            contract_number=contract.contract_number,
            contract_status=contract.status,
            terms_snapshot=_sanitize_non_financial_terms(dict(contract.terms_snapshot)),
            contract_created_at=contract.created_at,
            milestones=ms_outs,
        )

    async def submit_milestone(
        self,
        session: AsyncSession,
        *,
        milestone_id: uuid.UUID,
        freelancer_user: User,
        payload: MilestoneSubmitRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> MilestoneOut:
        """Freelancer submits milestone deliverables with clean malware-scanned evidence."""
        if freelancer_user.account_type != "freelancer":
            raise ForbiddenError(
                "Only assigned freelancers can submit milestone deliverables.",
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
            raise ForbiddenError("Freelancer profile required.", code="FREELANCER_PROFILE_REQUIRED")

        milestone = (
            await session.execute(
                select(Milestone).where(Milestone.id == milestone_id).with_for_update()
            )
        ).scalar_one_or_none()
        if milestone is None:
            raise NotFoundError("Milestone not found.", code="MILESTONE_NOT_FOUND")

        contract = (
            await session.execute(select(Contract).where(Contract.id == milestone.contract_id))
        ).scalar_one()
        if contract.freelancer_id != fp.id:
            raise ForbiddenError(
                "You are not the assigned freelancer for this milestone.",
                code="MILESTONE_FORBIDDEN",
            )

        assignment = (
            await session.execute(
                select(Assignment).where(Assignment.id == contract.assignment_id)
            )
        ).scalar_one()
        if assignment.status not in {"accepted", "active"}:
            raise ConflictError(
                "Assignment is not active for milestone submissions.",
                code="ASSIGNMENT_INACTIVE",
            )

        if milestone.status not in SUBMITTABLE_MILESTONE_STATES:
            raise ConflictError(
                f"Milestone in '{milestone.status}' state cannot be submitted.",
                code="INVALID_MILESTONE_STATE",
            )

        unique_att_ids = list(dict.fromkeys(payload.evidence_attachment_ids))
        matched_attachments: list[DocumentAttachment] = []
        if unique_att_ids:
            matched_attachments = list(
                (
                    await session.execute(
                        select(DocumentAttachment).where(
                            DocumentAttachment.id.in_(unique_att_ids),
                            DocumentAttachment.deleted_at.is_(None),
                        )
                    )
                )
                .scalars()
                .all()
            )
            if len(matched_attachments) != len(unique_att_ids):
                raise ValidationError(
                    "One or more evidence attachment IDs were not found.",
                    code="EVIDENCE_NOT_FOUND",
                )
            for att in matched_attachments:
                if att.uploader_user_id != freelancer_user.id:
                    raise ForbiddenError(
                        "You can only attach your own uploaded evidence files.",
                        code="EVIDENCE_OWNERSHIP_FORBIDDEN",
                    )
                if att.entity_type != "milestone_submission":
                    raise ValidationError(
                        "Evidence uploads must have entity_type='milestone_submission'.",
                        code="INVALID_EVIDENCE_TYPE",
                    )
                if att.scan_status != "clean":
                    raise ValidationError(
                        f"Evidence file '{att.original_filename}' cannot be attached "
                        f"while scan status is '{att.scan_status}'.",
                        code="EVIDENCE_NOT_CLEAN",
                    )

        max_sub_no = int(
            (
                await session.execute(
                    select(func.coalesce(func.max(MilestoneSubmission.submission_no), 0)).where(
                        MilestoneSubmission.milestone_id == milestone.id
                    )
                )
            ).scalar_one()
        )
        submission = MilestoneSubmission(
            milestone_id=milestone.id,
            submitted_by_user_id=freelancer_user.id,
            submission_no=max_sub_no + 1,
            summary=payload.summary,
            evidence_attachment_ids=[str(uid) for uid in unique_att_ids],
            status="submitted",
        )
        session.add(submission)
        await session.flush()

        for att in matched_attachments:
            att.entity_id = submission.id

        old_status = milestone.status
        milestone.status = "submitted"
        await session.flush()

        cp = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == contract.client_id)
            )
        ).scalar_one()
        await record_notification(
            session,
            user_id=cp.user_id,
            category="milestone",
            title=f"Deliverable submitted: {milestone.title}",
            body=(
                f"{freelancer_user.full_name} submitted work for '{milestone.title}' "
                f"({contract.contract_number})."
            ),
            action_url=f"/client/projects/{contract.project_id}/execution",
            metadata={
                "milestone_id": str(milestone.id),
                "submission_id": str(submission.id),
            },
        )
        await record_audit_log(
            session,
            actor_user_id=freelancer_user.id,
            actor_role=freelancer_user.account_type,
            action="milestone.submitted",
            entity_type="milestone",
            entity_id=milestone.id,
            request_id=request_id,
            ip_address=ip_address,
            before_state={"status": old_status},
            after_state={"status": "submitted", "submission_no": submission.submission_no},
        )
        await session.refresh(milestone)
        out = await self._build_milestone_out(session, milestone)
        await session.commit()
        return out

    async def approve_milestone(
        self,
        session: AsyncSession,
        *,
        milestone_id: uuid.UUID,
        client_user: User,
        payload: MilestoneApproveRequest,
        settings: Settings | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> MilestoneOut:
        """Client approves a submitted milestone deliverable."""
        await set_actor_rls(session, user_id=client_user.id, role=client_user.account_type)
        milestone = (
            await session.execute(
                select(Milestone).where(Milestone.id == milestone_id).with_for_update()
            )
        ).scalar_one_or_none()
        if milestone is None:
            raise NotFoundError("Milestone not found.", code="MILESTONE_NOT_FOUND")

        contract = (
            await session.execute(select(Contract).where(Contract.id == milestone.contract_id))
        ).scalar_one()
        cp = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == contract.client_id)
            )
        ).scalar_one()
        if cp.user_id != client_user.id and client_user.account_type != "admin":
            raise ForbiddenError(
                "You do not own the project for this milestone.",
                code="MILESTONE_FORBIDDEN",
            )
        if milestone.status != "submitted":
            raise ConflictError(
                f"Only 'submitted' milestones can be approved (current: '{milestone.status}').",
                code="INVALID_MILESTONE_STATE",
            )

        now = datetime.now(UTC)
        latest_sub = (
            await session.execute(
                select(MilestoneSubmission)
                .where(MilestoneSubmission.milestone_id == milestone.id)
                .order_by(MilestoneSubmission.submission_no.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if latest_sub is not None:
            latest_sub.status = "approved"
            latest_sub.reviewed_by_user_id = client_user.id
            latest_sub.review_notes = payload.notes
            latest_sub.reviewed_at = now

        milestone.status = "approved"
        milestone.approved_at = now
        await session.flush()

        # Queue freelancer payout automatically when approved milestone was funded in escrow.
        await _refund_payout_svc.queue_payout_for_milestone(
            session,
            milestone=milestone,
            contract=contract,
            settings=settings or get_settings(),
            actor_user_id=client_user.id,
            actor_role=client_user.account_type,
        )

        remaining_open = (
            await session.execute(
                select(Milestone.id).where(
                    Milestone.contract_id == contract.id,
                    Milestone.status.not_in(("approved", "released", "refunded", "cancelled")),
                )
            )
        ).first()
        if remaining_open is None and contract.status == "active":
            contract.status = "completed"
            contract.completed_at = now
            await session.flush()

        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.id == contract.freelancer_id)
            )
        ).scalar_one()
        await record_notification(
            session,
            user_id=fp.user_id,
            category="milestone",
            title=f"Milestone approved: {milestone.title}",
            body=f"Your submission on {contract.contract_number} was approved.",
            action_url=f"/freelancer/assignments/{contract.assignment_id}",
            metadata={"milestone_id": str(milestone.id)},
        )
        await record_audit_log(
            session,
            actor_user_id=client_user.id,
            actor_role=client_user.account_type,
            action="milestone.approved",
            entity_type="milestone",
            entity_id=milestone.id,
            request_id=request_id,
            ip_address=ip_address,
            before_state={"status": "submitted"},
            after_state={"status": "approved"},
            reason=payload.notes,
        )
        await session.refresh(milestone)
        out = await self._build_milestone_out(session, milestone)
        await session.commit()
        return out

    async def request_milestone_rework(
        self,
        session: AsyncSession,
        *,
        milestone_id: uuid.UUID,
        client_user: User,
        payload: MilestoneReworkRequest,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> MilestoneOut:
        """Client requests rework with mandatory reason, preserving prior submission history."""
        await set_actor_rls(session, user_id=client_user.id, role=client_user.account_type)
        milestone = (
            await session.execute(
                select(Milestone).where(Milestone.id == milestone_id).with_for_update()
            )
        ).scalar_one_or_none()
        if milestone is None:
            raise NotFoundError("Milestone not found.", code="MILESTONE_NOT_FOUND")

        contract = (
            await session.execute(select(Contract).where(Contract.id == milestone.contract_id))
        ).scalar_one()
        cp = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == contract.client_id)
            )
        ).scalar_one()
        if cp.user_id != client_user.id and client_user.account_type != "admin":
            raise ForbiddenError(
                "You do not own the project for this milestone.",
                code="MILESTONE_FORBIDDEN",
            )
        if milestone.status != "submitted":
            raise ConflictError(
                "Rework can only be requested on 'submitted' milestones "
                f"(current: '{milestone.status}').",
                code="INVALID_MILESTONE_STATE",
            )

        now = datetime.now(UTC)
        latest_sub = (
            await session.execute(
                select(MilestoneSubmission)
                .where(MilestoneSubmission.milestone_id == milestone.id)
                .order_by(MilestoneSubmission.submission_no.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if latest_sub is not None:
            latest_sub.status = "changes_requested"
            latest_sub.reviewed_by_user_id = client_user.id
            latest_sub.review_notes = payload.reason
            latest_sub.reviewed_at = now

        milestone.status = "changes_requested"
        await session.flush()

        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.id == contract.freelancer_id)
            )
        ).scalar_one()
        await record_notification(
            session,
            user_id=fp.user_id,
            category="milestone",
            title=f"Rework requested: {milestone.title}",
            body=f"Client requested updates on '{milestone.title}': {payload.reason}",
            action_url=f"/freelancer/assignments/{contract.assignment_id}",
            metadata={"milestone_id": str(milestone.id)},
        )
        await record_audit_log(
            session,
            actor_user_id=client_user.id,
            actor_role=client_user.account_type,
            action="milestone.rework_requested",
            entity_type="milestone",
            entity_id=milestone.id,
            request_id=request_id,
            ip_address=ip_address,
            before_state={"status": "submitted"},
            after_state={"status": "changes_requested"},
            reason=payload.reason,
        )
        await session.refresh(milestone)
        out = await self._build_milestone_out(session, milestone)
        await session.commit()
        return out

    async def get_client_project_execution(
        self,
        session: AsyncSession,
        *,
        project_id: uuid.UUID,
        client_user: User,
    ) -> list[ContractExecutionDetailOut]:
        """List all active assignments/contracts/milestones on a client's project (Screen 10)."""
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
                select(Assignment, Contract, FreelancerProfile)
                .join(Contract, Contract.assignment_id == Assignment.id)
                .join(FreelancerProfile, FreelancerProfile.id == Assignment.freelancer_id)
                .where(Assignment.project_id == proj.id)
                .order_by(Assignment.created_at.asc())
            )
        ).all()
        return [
            await self._build_execution_bundle(
                session,
                assignment=asn,
                contract=ctr,
                project=proj,
                client_profile=cp,
                freelancer_profile=fp,
            )
            for asn, ctr, fp in rows
        ]

    async def list_freelancer_assignments(
        self,
        session: AsyncSession,
        *,
        freelancer_user: User,
    ) -> list[ContractExecutionDetailOut]:
        """List assignments, contracts, and milestones for the authenticated freelancer."""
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
                select(Assignment, Contract, Project, ClientProfile, Category.slug)
                .join(Contract, Contract.assignment_id == Assignment.id)
                .join(Project, Project.id == Assignment.project_id)
                .join(Category, Category.id == Project.category_id)
                .join(ClientProfile, ClientProfile.id == Project.client_id)
                .where(Assignment.freelancer_id == fp.id)
                .order_by(Assignment.created_at.desc())
            )
        ).all()
        expected_slug = (
            SPECIALIZATION_TO_CATEGORY_SLUG.get(fp.worker_specialization)
            if fp.worker_specialization
            else None
        )
        return [
            await self._build_execution_bundle(
                session,
                assignment=asn,
                contract=ctr,
                project=proj,
                client_profile=cp,
                freelancer_profile=fp,
            )
            for asn, ctr, proj, cp, cat_slug in rows
            if expected_slug is None or cat_slug == expected_slug
        ]

    async def get_freelancer_assignment(
        self,
        session: AsyncSession,
        *,
        assignment_id: uuid.UUID,
        freelancer_user: User,
    ) -> ContractExecutionDetailOut:
        """Retrieve a single assignment execution bundle for Screen 10."""
        await set_actor_rls(
            session, user_id=freelancer_user.id, role=freelancer_user.account_type
        )
        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.user_id == freelancer_user.id)
            )
        ).scalar_one_or_none()
        if fp is None:
            raise ForbiddenError("Freelancer profile required.", code="FREELANCER_PROFILE_REQUIRED")

        row = (
            await session.execute(
                select(Assignment, Contract, Project, ClientProfile)
                .join(Contract, Contract.assignment_id == Assignment.id)
                .join(Project, Project.id == Assignment.project_id)
                .join(ClientProfile, ClientProfile.id == Project.client_id)
                .where(Assignment.id == assignment_id)
            )
        ).one_or_none()
        if row is None:
            raise NotFoundError("Assignment not found.", code="ASSIGNMENT_NOT_FOUND")
        asn, ctr, proj, cp = row
        if asn.freelancer_id != fp.id and freelancer_user.account_type != "admin":
            raise ForbiddenError("You do not own this assignment.", code="ASSIGNMENT_FORBIDDEN")
        if fp.worker_specialization:
            cat_slug = (
                await session.execute(select(Category.slug).where(Category.id == proj.category_id))
            ).scalar_one_or_none()
            expected_slug = SPECIALIZATION_TO_CATEGORY_SLUG.get(fp.worker_specialization)
            if expected_slug and cat_slug != expected_slug:
                raise ForbiddenError(
                    "Assignment is outside your registered worker specialization.",
                    code="SPECIALIZATION_MISMATCH",
                )

        return await self._build_execution_bundle(
            session,
            assignment=asn,
            contract=ctr,
            project=proj,
            client_profile=cp,
            freelancer_profile=fp,
        )
