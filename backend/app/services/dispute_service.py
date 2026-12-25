"""Formal dispute filing, 7-day clean-evidence submission, and Admin resolution service (G7)."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.integrations.razorpay_client import RazorpayClient
from app.models.contracts import Contract, Dispute, Milestone
from app.models.finance import Payment, Payout
from app.models.identity import User
from app.models.marketplace import DocumentAttachment
from app.models.profiles import ClientProfile, FreelancerProfile
from app.schemas.finance import (
    DisputeCreateRequest,
    DisputeEvidenceRequest,
    DisputeResolveRequest,
    DisputeResponse,
    RefundCreateRequest,
)
from app.schemas.profiles import AttachmentSummaryResponse
from app.services.audit_service import record_audit_log
from app.services.notification_service import record_notification
from app.services.profile_service import set_actor_rls
from app.services.refund_payout_service import RefundPayoutService

_refund_payout_svc = RefundPayoutService()


class DisputeService:
    """Manages disputes, 7-day evidence uploads, and atomic split/refund/release resolutions."""

    async def _build_dispute_out(
        self,
        session: AsyncSession,
        d: Dispute,
        *,
        include_financials: bool = False,
    ) -> DisputeResponse:
        raw_ids = [uuid.UUID(str(raw)) for raw in (d.evidence_attachment_ids or [])]
        attachments: list[AttachmentSummaryResponse] = []
        if raw_ids:
            att_rows = (
                (
                    await session.execute(
                        select(DocumentAttachment).where(
                            DocumentAttachment.id.in_(raw_ids),
                            DocumentAttachment.deleted_at.is_(None),
                        )
                    )
                )
                .scalars()
                .all()
            )
            att_map = {att.id: att for att in att_rows}
            for uid in raw_ids:
                att = att_map.get(uid)
                if att is not None:
                    attachments.append(
                        AttachmentSummaryResponse(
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
                    )
        return DisputeResponse(
            id=d.id,
            contract_id=d.contract_id,
            milestone_id=d.milestone_id,
            opened_by_user_id=d.opened_by_user_id,
            assigned_admin_id=d.assigned_admin_id,
            reason_code=d.reason_code,
            description=d.description,
            status=d.status,
            evidence_deadline_at=d.evidence_deadline_at,
            evidence_attachments=attachments,
            resolution_notes=d.resolution_notes,
            resolution_split_client_minor=(
                d.resolution_split_client_minor if include_financials else None
            ),
            resolution_split_freelancer_minor=(
                d.resolution_split_freelancer_minor if include_financials else None
            ),
            resolved_at=d.resolved_at,
            created_at=d.created_at,
        )

    async def _validate_clean_dispute_evidence(
        self,
        session: AsyncSession,
        *,
        attachment_ids: list[uuid.UUID],
        uploader_user_id: uuid.UUID,
        dispute_id: uuid.UUID | None = None,
    ) -> list[DocumentAttachment]:
        unique_ids = list(dict.fromkeys(attachment_ids))
        if not unique_ids:
            return []
        rows = list(
            (
                await session.execute(
                    select(DocumentAttachment).where(
                        DocumentAttachment.id.in_(unique_ids),
                        DocumentAttachment.deleted_at.is_(None),
                    )
                )
            )
            .scalars()
            .all()
        )
        if len(rows) != len(unique_ids):
            raise ValidationError(
                "One or more dispute evidence files were not found.", code="EVIDENCE_NOT_FOUND"
            )
        for att in rows:
            if att.uploader_user_id != uploader_user_id:
                raise ForbiddenError(
                    "You can only submit your own uploaded evidence.", code="FORBIDDEN"
                )
            if att.entity_type != "dispute":
                raise ValidationError(
                    "Dispute evidence uploads must use entity_type='dispute'.",
                    code="INVALID_EVIDENCE_TYPE",
                )
            if att.scan_status != "clean":
                raise ValidationError(
                    f"Evidence file '{att.original_filename}' ({att.scan_status}) "
                    "cannot be attached.",
                    code="EVIDENCE_NOT_CLEAN",
                )
            if dispute_id is not None:
                att.entity_id = dispute_id
        return rows

    async def open_dispute(
        self,
        session: AsyncSession,
        *,
        payload: DisputeCreateRequest,
        actor: User,
        settings: Settings,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> DisputeResponse:
        """Open a dispute on a contract/milestone with a 7-day evidence submission deadline (G7)."""
        await set_actor_rls(session, user_id=actor.id, role=actor.account_type)

        contract = (
            await session.execute(
                select(Contract).where(Contract.id == payload.contract_id).with_for_update()
            )
        ).scalar_one_or_none()
        if contract is None:
            raise NotFoundError("Contract not found.", code="CONTRACT_NOT_FOUND")

        cp = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == contract.client_id)
            )
        ).scalar_one()
        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.id == contract.freelancer_id)
            )
        ).scalar_one()
        if actor.id not in {cp.user_id, fp.user_id}:
            raise ForbiddenError("Only contract parties may open a dispute.", code="FORBIDDEN")

        milestone: Milestone | None = None
        if payload.milestone_id is not None:
            milestone = (
                await session.execute(
                    select(Milestone)
                    .where(
                        Milestone.id == payload.milestone_id,
                        Milestone.contract_id == contract.id,
                    )
                    .with_for_update()
                )
            ).scalar_one_or_none()
            if milestone is None:
                raise NotFoundError(
                    "Milestone not found on this contract.", code="MILESTONE_NOT_FOUND"
                )
            if milestone.status in {"released", "refunded", "cancelled"}:
                raise ConflictError(
                    f"Cannot open dispute on milestone in '{milestone.status}' state.",
                    code="INVALID_DISPUTE_TARGET",
                )
            settled_payout = (
                await session.execute(
                    select(Payout.id).where(
                        Payout.milestone_id == milestone.id,
                        Payout.status == "settled",
                    )
                )
            ).scalar_one_or_none()
            if settled_payout is not None:
                raise ConflictError(
                    "Cannot open dispute after milestone payout has been settled.",
                    code="MILESTONE_ALREADY_RELEASED",
                )

        existing_open = (
            await session.execute(
                select(Dispute.id).where(
                    Dispute.contract_id == contract.id,
                    Dispute.milestone_id == payload.milestone_id,
                    Dispute.status.in_(("open", "under_review", "awaiting_evidence")),
                )
            )
        ).scalar_one_or_none()
        if existing_open is not None:
            raise ConflictError(
                "An active dispute is already open for this item.", code="DUPLICATE_DISPUTE"
            )

        matched = await self._validate_clean_dispute_evidence(
            session,
            attachment_ids=payload.evidence_attachment_ids,
            uploader_user_id=actor.id,
        )
        now = datetime.now(UTC)
        dispute = Dispute(
            contract_id=contract.id,
            milestone_id=payload.milestone_id,
            opened_by_user_id=actor.id,
            reason_code=payload.reason_code,
            description=payload.description,
            status="awaiting_evidence",
            evidence_attachment_ids=[str(att.id) for att in matched],
            evidence_deadline_at=now + timedelta(days=settings.dispute_evidence_window_days),
        )
        session.add(dispute)
        await session.flush()
        for att in matched:
            att.entity_id = dispute.id

        contract.status = "disputed"
        if milestone is not None:
            milestone.status = "disputed"
        await session.flush()

        counterparty_user_id = fp.user_id if actor.id == cp.user_id else cp.user_id
        dest_url = (
            "/client/dashboard"
            if counterparty_user_id == cp.user_id
            else "/freelancer/dashboard"
        )
        await record_notification(
            session,
            user_id=counterparty_user_id,
            category="dispute",
            title=f"Dispute opened on {contract.contract_number}",
            body="You have 7 days to upload supporting evidence.",
            action_url=dest_url,
            idempotency_key=f"dispute-opened-{dispute.id}",
        )
        await record_audit_log(
            session,
            actor_user_id=actor.id,
            actor_role=actor.account_type,
            action="dispute.opened",
            entity_type="dispute",
            entity_id=dispute.id,
            after_state={"reason_code": dispute.reason_code, "status": dispute.status},
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.refresh(dispute)
        out = await self._build_dispute_out(session, dispute, include_financials=True)
        await session.commit()
        return out

    async def attach_evidence(
        self,
        session: AsyncSession,
        *,
        dispute_id: uuid.UUID,
        payload: DisputeEvidenceRequest,
        actor: User,
    ) -> DisputeResponse:
        """Attach clean scanned evidence to an active dispute within the 7-day window."""
        await set_actor_rls(session, user_id=actor.id, role=actor.account_type)
        dispute = (
            await session.execute(select(Dispute).where(Dispute.id == dispute_id).with_for_update())
        ).scalar_one_or_none()
        if dispute is None:
            raise NotFoundError("Dispute not found.", code="DISPUTE_NOT_FOUND")
        if dispute.status not in {"open", "under_review", "awaiting_evidence"}:
            raise ConflictError(
                "Closed disputes cannot accept additional evidence.", code="DISPUTE_CLOSED"
            )
        if dispute.evidence_deadline_at and datetime.now(UTC) > dispute.evidence_deadline_at:
            raise ConflictError(
                "The 7-day evidence submission window has expired.",
                code="EVIDENCE_WINDOW_EXPIRED",
            )

        matched = await self._validate_clean_dispute_evidence(
            session,
            attachment_ids=payload.attachment_ids,
            uploader_user_id=actor.id,
            dispute_id=dispute.id,
        )
        merged_ids = list(
            dict.fromkeys([*(dispute.evidence_attachment_ids or []), *[str(a.id) for a in matched]])
        )
        dispute.evidence_attachment_ids = merged_ids
        dispute.status = "under_review"
        await session.flush()

        contract = (
            await session.execute(select(Contract).where(Contract.id == dispute.contract_id))
        ).scalar_one()
        cp = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == contract.client_id)
            )
        ).scalar_one()
        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.id == contract.freelancer_id)
            )
        ).scalar_one()
        counterparty_user_id = fp.user_id if actor.id == cp.user_id else cp.user_id
        await record_notification(
            session,
            user_id=counterparty_user_id,
            category="dispute",
            title=f"New dispute evidence submitted ({contract.contract_number})",
            body=f"Counterparty uploaded {len(matched)} clean evidence file(s).",
            action_url="/admin/disputes",
            idempotency_key=f"dispute-ev-{dispute.id}-{len(merged_ids)}",
        )
        await session.refresh(dispute)
        out = await self._build_dispute_out(session, dispute, include_financials=True)
        await session.commit()
        return out

    async def list_disputes(
        self, session: AsyncSession, *, actor: User, is_admin: bool = False
    ) -> list[DisputeResponse]:
        """List disputes visible to the party or admin."""
        rls_role = "admin" if is_admin else actor.account_type
        await set_actor_rls(session, user_id=actor.id, role=rls_role)
        rows = (
            (await session.execute(select(Dispute).order_by(Dispute.created_at.desc()).limit(100)))
            .scalars()
            .all()
        )
        return [
            await self._build_dispute_out(session, row, include_financials=is_admin)
            for row in rows
        ]

    async def resolve_dispute(
        self,
        session: AsyncSession,
        *,
        dispute_id: uuid.UUID,
        payload: DisputeResolveRequest,
        admin_user: User,
        razorpay_client: RazorpayClient,
        settings: Settings,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> DisputeResponse:
        """Admin resolves dispute with full client refund, freelancer release, or split (G7)."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        dispute = (
            await session.execute(select(Dispute).where(Dispute.id == dispute_id).with_for_update())
        ).scalar_one_or_none()
        if dispute is None:
            raise NotFoundError("Dispute not found.", code="DISPUTE_NOT_FOUND")
        if dispute.status in {"resolved_client", "resolved_freelancer", "resolved_split", "closed"}:
            raise ConflictError(
                "Dispute has already been resolved.", code="DISPUTE_ALREADY_RESOLVED"
            )

        contract = (
            await session.execute(
                select(Contract).where(Contract.id == dispute.contract_id).with_for_update()
            )
        ).scalar_one()
        cp = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == contract.client_id)
            )
        ).scalar_one()
        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.id == contract.freelancer_id)
            )
        ).scalar_one()

        milestone: Milestone | None = None
        captured_payment: Payment | None = None
        if dispute.milestone_id is not None:
            milestone = (
                await session.execute(
                    select(Milestone).where(Milestone.id == dispute.milestone_id).with_for_update()
                )
            ).scalar_one()
            captured_payment = (
                await session.execute(
                    select(Payment)
                    .where(
                        Payment.milestone_id == milestone.id,
                        Payment.status.in_(("captured", "partially_refunded")),
                    )
                    .with_for_update()
                )
            ).scalar_one_or_none()

        if payload.resolution == "resolved_client":
            if captured_payment is not None:
                await _refund_payout_svc.execute_refund(
                    session,
                    payload=RefundCreateRequest(
                        payment_id=captured_payment.id,
                        amount_minor=captured_payment.net_escrow_minor,
                        reason=payload.resolution_notes,
                        dispute_id=dispute.id,
                    ),
                    actor=admin_user,
                    is_admin=True,
                    razorpay_client=razorpay_client,
                    request_id=request_id,
                    ip_address=ip_address,
                    skip_commit=True,
                )
            if milestone is not None:
                milestone.status = "refunded"
        elif payload.resolution == "resolved_freelancer":
            if milestone is not None:
                await _refund_payout_svc.queue_payout_for_milestone(
                    session,
                    milestone=milestone,
                    contract=contract,
                    settings=settings,
                    actor_user_id=admin_user.id,
                    actor_role="admin",
                )
                milestone.status = "approved"
                milestone.approved_at = datetime.now(UTC)
        elif payload.resolution == "resolved_split":
            c_minor = payload.split_client_minor
            f_minor = payload.split_freelancer_minor
            if c_minor is None or f_minor is None or (c_minor + f_minor) <= 0:
                raise ValidationError(
                    "Split resolution requires split_client_minor and split_freelancer_minor.",
                    code="INVALID_SPLIT_AMOUNTS",
                )
            if (
                captured_payment is not None
                and (c_minor + f_minor) > captured_payment.net_escrow_minor
            ):
                raise ValidationError(
                    f"Split ({c_minor + f_minor}) exceeds escrow "
                    f"({captured_payment.net_escrow_minor}).",
                    code="SPLIT_EXCEEDS_ESCROW",
                )
            if captured_payment is not None and c_minor > 0:
                await _refund_payout_svc.execute_refund(
                    session,
                    payload=RefundCreateRequest(
                        payment_id=captured_payment.id,
                        amount_minor=c_minor,
                        reason=f"Dispute split refund: {payload.resolution_notes}",
                        dispute_id=dispute.id,
                    ),
                    actor=admin_user,
                    is_admin=True,
                    razorpay_client=razorpay_client,
                    request_id=request_id,
                    ip_address=ip_address,
                    skip_commit=True,
                )
            if milestone is not None and f_minor > 0:
                await _refund_payout_svc.queue_payout_for_milestone(
                    session,
                    milestone=milestone,
                    contract=contract,
                    settings=settings,
                    actor_user_id=admin_user.id,
                    actor_role="admin",
                    override_gross_minor=f_minor,
                )
                milestone.status = "approved"
            dispute.resolution_split_client_minor = c_minor
            dispute.resolution_split_freelancer_minor = f_minor
        elif milestone is not None:
            milestone.status = "cancelled"

        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        now = datetime.now(UTC)
        dispute.assigned_admin_id = admin_user.id
        dispute.status = payload.resolution
        dispute.resolution_notes = payload.resolution_notes
        dispute.resolved_at = now
        contract.status = "active"
        await session.flush()

        for uid in (cp.user_id, fp.user_id):
            await record_notification(
                session,
                user_id=uid,
                category="dispute",
                title=f"Dispute resolved ({payload.resolution})",
                body=payload.resolution_notes[:240],
                action_url=f"/client/projects/{contract.project_id}/execution",
                idempotency_key=f"dispute-resolved-{dispute.id}-{uid}",
            )
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role=admin_user.account_type,
            action=f"dispute.{payload.resolution}",
            entity_type="dispute",
            entity_id=dispute.id,
            after_state={
                "status": dispute.status,
                "split_client_minor": dispute.resolution_split_client_minor,
                "split_freelancer_minor": dispute.resolution_split_freelancer_minor,
            },
            reason=payload.resolution_notes,
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.refresh(dispute)
        out = await self._build_dispute_out(session, dispute, include_financials=True)
        await session.commit()
        return out
