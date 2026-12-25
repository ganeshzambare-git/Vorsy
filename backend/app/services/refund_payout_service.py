"""Refund and freelancer payout orchestration with double-entry ledger reconciliation."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.integrations.payments import PaymentGatewayAdapter, get_payment_gateway
from app.integrations.razorpay_client import RazorpayClient
from app.models.contracts import Contract, Dispute, Milestone
from app.models.finance import Payment, Payout, Refund
from app.models.identity import User
from app.models.profiles import FreelancerProfile
from app.schemas.finance import (
    PayoutRequestCreate,
    PayoutResponse,
    RefundCreateRequest,
    RefundResponse,
)
from app.services.audit_service import record_audit_log
from app.services.ledger_service import LedgerLineInput, LedgerService, compute_tds_withholding
from app.services.notification_service import record_notification
from app.services.profile_service import set_actor_rls

_ledger_service = LedgerService()


def _to_payout_out(payout: Payout) -> PayoutResponse:
    return PayoutResponse(
        id=payout.id,
        freelancer_id=payout.freelancer_id,
        milestone_id=payout.milestone_id,
        gateway_name=payout.gateway_name,
        gateway_payout_id=payout.gateway_payout_id,
        gross_amount_minor=payout.gross_amount_minor,
        withholding_tax_minor=payout.withholding_tax_minor,
        net_payout_minor=payout.net_payout_minor,
        currency_code=payout.currency_code,
        status=payout.status,
        failure_reason=payout.failure_reason,
        settled_at=payout.settled_at,
        created_at=payout.created_at,
    )


class RefundPayoutService:
    """Handles eligible refunds (G7) and milestone payout queuing/settlement (G6, G7)."""

    async def _assert_no_active_dispute(
        self,
        session: AsyncSession,
        *,
        contract_id: uuid.UUID,
        milestone_id: uuid.UUID,
    ) -> None:
        """BR-010: Block payout queuing or settlement while an active dispute exists."""
        active_dispute = (
            await session.execute(
                select(Dispute.id)
                .where(
                    Dispute.contract_id == contract_id,
                    or_(Dispute.milestone_id.is_(None), Dispute.milestone_id == milestone_id),
                    Dispute.status.in_(("open", "under_review", "awaiting_evidence")),
                )
                .limit(1)
            )
        ).scalar_one_or_none()
        if active_dispute is not None:
            raise ConflictError(
                "Payout is locked by an active dispute on this contract or milestone (BR-010).",
                code="PAYOUT_BLOCKED_BY_DISPUTE",
            )

    async def queue_payout_for_milestone(
        self,
        session: AsyncSession,
        *,
        milestone: Milestone,
        contract: Contract,
        settings: Settings,
        actor_user_id: uuid.UUID,
        actor_role: str,
        override_gross_minor: int | None = None,
        idempotency_key: str | None = None,
        check_dispute: bool = False,
    ) -> Payout | None:
        """Create a queued Payout when a funded milestone is approved or won in dispute."""
        if check_dispute:
            await self._assert_no_active_dispute(
                session, contract_id=contract.id, milestone_id=milestone.id
            )

        # Internal system payout queuing inspects Payment/Payout under payment_webhook RLS,
        # without exposing financial rows to the caller, and always restores actor_role.
        await set_actor_rls(session, user_id=actor_user_id, role="payment_webhook")
        try:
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
            if captured_payment is None:
                return None

            existing_payout = (
                await session.execute(
                    select(Payout).where(
                        Payout.milestone_id == milestone.id,
                        Payout.status.in_(("queued", "processing", "settled")),
                    )
                )
            ).scalar_one_or_none()
            if existing_payout is not None:
                return existing_payout

            gross_payout_minor = (
                override_gross_minor
                if override_gross_minor is not None
                else captured_payment.net_escrow_minor
            )
            if gross_payout_minor <= 0:
                return None

            year_start = datetime(datetime.now(UTC).year, 1, 1, tzinfo=UTC)
            ytd_minor = int(
                (
                    await session.execute(
                        select(func.coalesce(func.sum(Payout.gross_amount_minor), 0)).where(
                            Payout.freelancer_id == contract.freelancer_id,
                            Payout.status.in_(("queued", "processing", "settled")),
                            Payout.created_at >= year_start,
                        )
                    )
                ).scalar_one()
            )
            tds_minor, net_payout_minor = compute_tds_withholding(
                gross_payout_minor=gross_payout_minor,
                ytd_payouts_minor=ytd_minor,
                threshold_minor=settings.tds_annual_threshold_minor,
                tds_bps=settings.tds_withholding_bps,
            )

            payout = Payout(
                freelancer_id=contract.freelancer_id,
                milestone_id=milestone.id,
                idempotency_key=idempotency_key or f"pout-{milestone.id}-{uuid.uuid4().hex[:10]}",
                gateway_name=captured_payment.gateway_name,
                gross_amount_minor=gross_payout_minor,
                withholding_tax_minor=tds_minor,
                net_payout_minor=net_payout_minor,
                currency_code=captured_payment.currency_code,
                status="queued",
            )
            session.add(payout)
            await session.flush()
            await session.refresh(payout)
            return payout
        finally:
            await set_actor_rls(session, user_id=actor_user_id, role=actor_role)

    async def request_freelancer_payout(
        self,
        session: AsyncSession,
        *,
        payload: PayoutRequestCreate,
        idempotency_key: str,
        freelancer_user: User,
        settings: Settings,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> PayoutResponse:
        """Explicitly request a payout for an approved, verified-KYC, undisputed milestone."""
        is_admin = freelancer_user.account_type in {"admin", "super_admin"}
        if freelancer_user.account_type not in {"freelancer", "admin", "super_admin"}:
            raise ForbiddenError(
                "Only Finance admins or verified freelancers can request milestone payouts.",
                code="FREELANCER_ROLE_REQUIRED",
            )
        rls_role = "admin" if is_admin else freelancer_user.account_type
        await set_actor_rls(
            session, user_id=freelancer_user.id, role=rls_role
        )

        idem = idempotency_key.strip()
        if len(idem) < 8 or len(idem) > 128:
            raise ValidationError(
                "Idempotency-Key header (8-128 characters) is required.",
                code="IDEMPOTENCY_KEY_REQUIRED",
            )

        fp: FreelancerProfile | None = None
        if not is_admin:
            fp = (
                await session.execute(
                    select(FreelancerProfile).where(FreelancerProfile.user_id == freelancer_user.id)
                )
            ).scalar_one_or_none()
            if fp is None:
                raise ForbiddenError(
                    "Freelancer profile required.", code="FREELANCER_PROFILE_REQUIRED"
                )

        existing_idem = (
            await session.execute(select(Payout).where(Payout.idempotency_key == idem))
        ).scalar_one_or_none()
        if existing_idem is not None:
            if not is_admin and fp is not None and existing_idem.freelancer_id != fp.id:
                raise ForbiddenError(
                    "Idempotency key belongs to another freelancer.", code="FORBIDDEN"
                )
            if existing_idem.milestone_id != payload.milestone_id:
                raise ConflictError(
                    "Idempotency-Key already used for a different milestone payout.",
                    code="IDEMPOTENCY_CONFLICT",
                )
            return _to_payout_out(existing_idem)

        milestone = (
            await session.execute(
                select(Milestone).where(Milestone.id == payload.milestone_id).with_for_update()
            )
        ).scalar_one_or_none()
        if milestone is None:
            raise NotFoundError("Milestone not found.", code="MILESTONE_NOT_FOUND")
        contract = (
            await session.execute(select(Contract).where(Contract.id == milestone.contract_id))
        ).scalar_one()
        if fp is None:
            fp = (
                await session.execute(
                    select(FreelancerProfile).where(
                        FreelancerProfile.id == contract.freelancer_id
                    )
                )
            ).scalar_one_or_none()
        if fp is None or (not is_admin and contract.freelancer_id != fp.id):
            raise ForbiddenError(
                "You can only request payouts for your own contract milestones.",
                code="PAYOUT_FORBIDDEN",
            )
        if fp.kyc_status != "verified":
            raise ForbiddenError(
                "KYC verification must be completed before requesting a payout.",
                code="PAYOUT_KYC_REQUIRED",
            )
        if not fp.payout_ready:
            raise ForbiddenError(
                "Payout bank/UPI onboarding must be completed before requesting a payout.",
                code="PAYOUT_ACCOUNT_NOT_READY",
            )
        if milestone.status != "approved":
            raise ConflictError(
                f"Milestone in '{milestone.status}' state is not eligible for payout release.",
                code="MILESTONE_NOT_APPROVED",
            )

        await self._assert_no_active_dispute(
            session, contract_id=contract.id, milestone_id=milestone.id
        )

        duplicate_active = (
            await session.execute(
                select(Payout.id).where(
                    Payout.milestone_id == milestone.id,
                    Payout.status.in_(("queued", "processing", "settled")),
                )
            )
        ).scalar_one_or_none()
        if duplicate_active is not None:
            raise ConflictError(
                "A payout request has already been created for this milestone.",
                code="PAYOUT_ALREADY_EXISTS",
            )

        payout = await self.queue_payout_for_milestone(
            session,
            milestone=milestone,
            contract=contract,
            settings=settings,
            actor_user_id=freelancer_user.id,
            actor_role=rls_role,
            idempotency_key=idem,
            check_dispute=True,
        )
        if payout is None:
            raise ConflictError(
                "Milestone does not have captured escrow funds eligible for payout.",
                code="PAYMENT_NOT_CAPTURED",
            )

        await record_audit_log(
            session,
            actor_user_id=freelancer_user.id,
            actor_role=rls_role,
            action="payout.requested",
            entity_type="payout",
            entity_id=payout.id,
            after_state={
                "milestone_id": str(milestone.id),
                "gross_amount_minor": payout.gross_amount_minor,
                "withholding_tax_minor": payout.withholding_tax_minor,
                "net_payout_minor": payout.net_payout_minor,
                "status": payout.status,
            },
            reason=payload.notes,
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.refresh(payout)
        await session.commit()
        return _to_payout_out(payout)

    async def settle_payout(
        self,
        session: AsyncSession,
        *,
        payout_id: uuid.UUID,
        admin_user: User,
        razorpay_client: RazorpayClient | None = None,
        gateway: PaymentGatewayAdapter | None = None,
        settings: Settings | None = None,
        notes: str | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> PayoutResponse:
        """Settle a queued freelancer payout via payment gateway and release ledger balances."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        payout = (
            await session.execute(select(Payout).where(Payout.id == payout_id).with_for_update())
        ).scalar_one_or_none()
        if payout is None:
            raise NotFoundError("Payout not found.", code="PAYOUT_NOT_FOUND")
        if payout.status == "settled":
            return _to_payout_out(payout)
        if payout.status not in {"queued", "processing"}:
            raise ConflictError(
                f"Cannot settle payout in '{payout.status}' status.",
                code="INVALID_PAYOUT_STATE",
            )

        milestone = (
            await session.execute(
                select(Milestone).where(Milestone.id == payout.milestone_id).with_for_update()
            )
        ).scalar_one()
        contract = (
            await session.execute(select(Contract).where(Contract.id == milestone.contract_id))
        ).scalar_one()
        await self._assert_no_active_dispute(
            session, contract_id=contract.id, milestone_id=milestone.id
        )
        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.id == payout.freelancer_id)
            )
        ).scalar_one()

        active_gw: PaymentGatewayAdapter | None = gateway
        if active_gw is None:
            if payout.gateway_name != "razorpay" and settings is not None:
                active_gw = get_payment_gateway(payout.gateway_name, settings)
            else:
                active_gw = razorpay_client
        if active_gw is None:
            raise ValidationError("Payment gateway adapter unavailable.", code="GATEWAY_REQUIRED")

        gw_res = await active_gw.create_payout(
            reference_id=str(payout.id),
            amount_minor=payout.net_payout_minor,
            currency=payout.currency_code,
            narration=f"{contract.contract_number}",
        )
        now = datetime.now(UTC)
        payout.gateway_payout_id = gw_res.payout_id
        payout.status = "settled"
        payout.settled_at = now
        milestone.status = "released"
        milestone.released_at = now
        await session.flush()

        ledger_lines = [
            LedgerLineInput(
                account_scope="platform_escrow",
                direction="debit",
                amount_minor=payout.gross_amount_minor,
                currency_code=payout.currency_code,
                owner_user_id=fp.user_id,
                payout_id=payout.id,
                description=f"Escrow released for payout {contract.contract_number}",
            ),
            LedgerLineInput(
                account_scope="freelancer_payable",
                direction="credit",
                amount_minor=payout.net_payout_minor,
                currency_code=payout.currency_code,
                owner_user_id=fp.user_id,
                payout_id=payout.id,
                description=f"Freelancer payout settled for {milestone.title}",
            ),
        ]
        if payout.withholding_tax_minor > 0:
            ledger_lines.append(
                LedgerLineInput(
                    account_scope="tax_payable",
                    direction="credit",
                    amount_minor=payout.withholding_tax_minor,
                    currency_code=payout.currency_code,
                    payout_id=payout.id,
                    description=f"TDS withholding on payout {contract.contract_number}",
                )
            )
        await _ledger_service.record_balanced_group(
            session, entries=ledger_lines, prevent_duplicate_source=True
        )

        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role=admin_user.account_type,
            action="payout.settled",
            entity_type="payout",
            entity_id=payout.id,
            after_state={
                "gateway_payout_id": payout.gateway_payout_id,
                "net_payout_minor": payout.net_payout_minor,
                "withholding_tax_minor": payout.withholding_tax_minor,
            },
            reason=notes,
            request_id=request_id,
            ip_address=ip_address,
        )
        await record_notification(
            session,
            user_id=fp.user_id,
            category="finance",
            title=f"Payout settled ({contract.contract_number})",
            body=f"Milestone payout for '{milestone.title}' has been settled.",
            action_url="/freelancer/earnings",
            idempotency_key=f"payout-settled-{payout.id}",
        )
        await session.refresh(payout)
        await session.commit()
        return _to_payout_out(payout)

    async def execute_refund(
        self,
        session: AsyncSession,
        *,
        payload: RefundCreateRequest,
        actor: User,
        is_admin: bool,
        razorpay_client: RazorpayClient | None = None,
        gateway: PaymentGatewayAdapter | None = None,
        settings: Settings | None = None,
        idempotency_key_header: str | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
        skip_commit: bool = False,
    ) -> RefundResponse:
        """Issue an eligible pre-work client refund or Admin/dispute full/partial refund (G7)."""
        rls_role = "admin" if is_admin else actor.account_type
        await set_actor_rls(session, user_id=actor.id, role=rls_role)

        if idempotency_key_header:
            idem_hdr = idempotency_key_header.strip()
            existing_refund = (
                await session.execute(select(Refund).where(Refund.idempotency_key == idem_hdr))
            ).scalar_one_or_none()
            if existing_refund is not None:
                if not is_admin and existing_refund.initiated_by_user_id != actor.id:
                    raise ForbiddenError(
                        "Idempotency key belongs to another user.", code="FORBIDDEN"
                    )
                if existing_refund.payment_id != payload.payment_id or (
                    payload.amount_minor is not None
                    and existing_refund.amount_minor != payload.amount_minor
                ):
                    raise ConflictError(
                        "Idempotency-Key already used for a different refund request.",
                        code="IDEMPOTENCY_CONFLICT",
                    )
                return RefundResponse(
                    id=existing_refund.id,
                    payment_id=existing_refund.payment_id,
                    dispute_id=existing_refund.dispute_id,
                    gateway_refund_id=existing_refund.gateway_refund_id,
                    amount_minor=existing_refund.amount_minor,
                    currency_code=existing_refund.currency_code,
                    reason=existing_refund.reason,
                    status=existing_refund.status,
                    processed_at=existing_refund.processed_at,
                    created_at=existing_refund.created_at,
                )

        payment = (
            await session.execute(
                select(Payment).where(Payment.id == payload.payment_id).with_for_update()
            )
        ).scalar_one_or_none()
        if payment is None:
            raise NotFoundError("Payment not found.", code="PAYMENT_NOT_FOUND")
        if not is_admin and payment.payer_user_id != actor.id:
            raise ForbiddenError(
                "You can only request refunds for your own payments.", code="FORBIDDEN"
            )
        if payment.status not in {"captured", "partially_refunded"}:
            raise ConflictError(
                f"Payment in '{payment.status}' state cannot be refunded.",
                code="PAYMENT_NOT_REFUNDABLE",
            )

        milestone: Milestone | None = None
        if payment.milestone_id is not None:
            milestone = (
                await session.execute(
                    select(Milestone).where(Milestone.id == payment.milestone_id).with_for_update()
                )
            ).scalar_one()
            if not is_admin and milestone.status != "funded":
                raise ConflictError(
                    "Self-serve refunds require pre-submission funded milestone state.",
                    code="REFUND_REQUIRES_DISPUTE_OR_ADMIN",
                )
            if milestone.status == "released":
                raise ConflictError(
                    "Cannot refund a milestone whose payout has already been released.",
                    code="MILESTONE_ALREADY_RELEASED",
                )

        prior_refunded_minor = int(
            (
                await session.execute(
                    select(func.coalesce(func.sum(Refund.amount_minor), 0)).where(
                        Refund.payment_id == payment.id,
                        Refund.status.in_(("requested", "processing", "succeeded")),
                    )
                )
            ).scalar_one()
        )
        max_refundable = payment.gross_amount_minor - prior_refunded_minor
        refund_amount = payload.amount_minor if payload.amount_minor is not None else max_refundable
        if refund_amount <= 0 or refund_amount > max_refundable:
            raise ValidationError(
                f"Refund amount exceeds remaining refundable balance ({max_refundable}).",
                code="REFUND_EXCEEDS_BALANCE",
            )

        active_gw: PaymentGatewayAdapter | None = gateway
        if active_gw is None:
            if payment.gateway_name != "razorpay" and settings is not None:
                active_gw = get_payment_gateway(payment.gateway_name, settings)
            else:
                active_gw = razorpay_client
        if active_gw is None:
            raise ValidationError("Payment gateway adapter unavailable.", code="GATEWAY_REQUIRED")

        idem_val = (
            idempotency_key_header.strip()
            if idempotency_key_header
            else f"rfnd-{payment.id}-{uuid.uuid4().hex[:10]}"
        )
        gw_refund = await active_gw.create_refund(
            gateway_payment_id=payment.gateway_payment_id or f"pay_sbx_{payment.id.hex[:10]}",
            amount_minor=refund_amount,
            order_id=payment.gateway_order_id,
            refund_idempotency_key=idem_val,
            notes={"reason": payload.reason[:100]},
        )
        now = datetime.now(UTC)
        refund_status = (
            "processing" if gw_refund.status.lower() == "processing" else "succeeded"
        )
        refund = Refund(
            payment_id=payment.id,
            dispute_id=payload.dispute_id,
            initiated_by_user_id=actor.id,
            idempotency_key=idem_val,
            gateway_refund_id=gw_refund.refund_id,
            amount_minor=refund_amount,
            currency_code=payment.currency_code,
            reason=payload.reason,
            status=refund_status,
            processed_at=now if refund_status == "succeeded" else None,
        )
        session.add(refund)
        try:
            await session.flush()
        except IntegrityError as exc:
            await session.rollback()
            raise ConflictError(
                "Duplicate refund idempotency key conflict.",
                code="IDEMPOTENCY_CONFLICT",
            ) from exc

        is_full_refund = (prior_refunded_minor + refund_amount) >= payment.gross_amount_minor
        payment.status = "refunded" if is_full_refund else "partially_refunded"
        if milestone is not None and is_full_refund and milestone.status != "disputed":
            milestone.status = "refunded"

        # Compute balanced reversal lines across escrow (+ fee/tax if full pre-work refund)
        await set_actor_rls(session, user_id=actor.id, role="payment_webhook")
        ledger_lines: list[LedgerLineInput] = []
        if is_full_refund and prior_refunded_minor == 0:
            ledger_lines.append(
                LedgerLineInput(
                    account_scope="platform_escrow",
                    direction="debit",
                    amount_minor=payment.net_escrow_minor,
                    currency_code=payment.currency_code,
                    owner_user_id=payment.payer_user_id,
                    refund_id=refund.id,
                    description="Escrow reversed for full milestone refund",
                )
            )
            if payment.platform_fee_minor > 0:
                ledger_lines.append(
                    LedgerLineInput(
                        account_scope="platform_revenue",
                        direction="debit",
                        amount_minor=payment.platform_fee_minor,
                        currency_code=payment.currency_code,
                        refund_id=refund.id,
                        description="Platform commission reversed on full refund",
                    )
                )
            if payment.tax_minor > 0:
                ledger_lines.append(
                    LedgerLineInput(
                        account_scope="tax_payable",
                        direction="debit",
                        amount_minor=payment.tax_minor,
                        currency_code=payment.currency_code,
                        refund_id=refund.id,
                        description="GST reversed on full refund",
                    )
                )
        else:
            ledger_lines.append(
                LedgerLineInput(
                    account_scope="platform_escrow",
                    direction="debit",
                    amount_minor=refund_amount,
                    currency_code=payment.currency_code,
                    owner_user_id=payment.payer_user_id,
                    refund_id=refund.id,
                    description="Escrow debited for partial/split refund",
                )
            )
        ledger_lines.append(
            LedgerLineInput(
                account_scope="refund_clearing",
                direction="credit",
                amount_minor=refund_amount,
                currency_code=payment.currency_code,
                owner_user_id=payment.payer_user_id,
                refund_id=refund.id,
                description="Refund clearing credit to client payment instrument",
            )
        )
        await _ledger_service.record_balanced_group(
            session, entries=ledger_lines, prevent_duplicate_source=True
        )

        await set_actor_rls(session, user_id=actor.id, role=rls_role)
        await record_audit_log(
            session,
            actor_user_id=actor.id,
            actor_role=actor.account_type,
            action="payment.refunded",
            entity_type="refund",
            entity_id=refund.id,
            after_state={
                "payment_id": str(payment.id),
                "amount_minor": refund_amount,
                "status": refund.status,
                "gateway_refund_id": refund.gateway_refund_id,
            },
            reason=payload.reason,
            request_id=request_id,
            ip_address=ip_address,
        )
        await record_notification(
            session,
            user_id=payment.payer_user_id,
            category="finance",
            title="Refund initiated" if refund.status == "processing" else "Refund processed",
            body=(
                f"Refund of INR {refund_amount / 100:.2f} "
                f"({refund.status}: {refund.gateway_refund_id})."
            ),
            action_url="/client/payments",
            idempotency_key=f"refund-{refund.id}",
        )
        await session.refresh(refund)
        if not skip_commit:
            await session.commit()
        return RefundResponse(
            id=refund.id,
            payment_id=refund.payment_id,
            dispute_id=refund.dispute_id,
            gateway_refund_id=refund.gateway_refund_id,
            amount_minor=refund.amount_minor,
            currency_code=refund.currency_code,
            reason=refund.reason,
            status=refund.status,
            processed_at=refund.processed_at,
            created_at=refund.created_at,
        )
