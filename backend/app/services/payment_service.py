"""Escrow payment order creation, signature verification, webhooks & admin finance."""

import csv
import hashlib
import io
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
    UnauthorizedError,
    ValidationError,
)
from app.integrations.payments import PaymentGatewayAdapter, get_payment_gateway
from app.integrations.razorpay_client import RazorpayClient
from app.models.contracts import Contract, Dispute, Milestone
from app.models.finance import Payment, PaymentGatewayEvent, Payout, Refund, TransactionsLedger
from app.models.identity import User
from app.models.profiles import FreelancerProfile
from app.repositories.payment_repository import PaymentRepository
from app.schemas.finance import (
    AdminLedgerListResponse,
    AdminPaymentListResponse,
    FinanceSummaryResponse,
    LedgerEntryResponse,
    PaymentOrderCreateRequest,
    PaymentOrderResponse,
    PaymentResponse,
    PaymentVerifyRequest,
    PayoutResponse,
    RefundResponse,
    WebhookAckResponse,
)
from app.services.audit_service import record_audit_log
from app.services.fee_calculator_svc import FeeCalculatorService, parse_major_to_minor
from app.services.ledger_service import LedgerLineInput, LedgerService
from app.services.notification_service import record_notification
from app.services.profile_service import set_actor_rls

_ledger_service = LedgerService()
_fee_calculator = FeeCalculatorService()
_payment_repo = PaymentRepository()


def _to_payment_out(p: Payment, *, include_internal_breakdown: bool = True) -> PaymentResponse:
    return PaymentResponse(
        id=p.id,
        contract_id=p.contract_id,
        milestone_id=p.milestone_id,
        payer_user_id=p.payer_user_id,
        gateway_name=p.gateway_name,
        payment_method=p.payment_method,
        gateway_order_id=p.gateway_order_id,
        gateway_payment_id=p.gateway_payment_id,
        gateway_response_meta=p.gateway_response_meta if include_internal_breakdown else None,
        gross_amount_minor=p.gross_amount_minor,
        platform_fee_minor=p.platform_fee_minor if include_internal_breakdown else 0,
        tax_minor=p.tax_minor if include_internal_breakdown else 0,
        net_escrow_minor=p.net_escrow_minor if include_internal_breakdown else 0,
        currency_code=p.currency_code,
        status=p.status,
        fee_rule_id=p.fee_rule_id if include_internal_breakdown else None,
        fee_breakdown_snapshot=p.fee_breakdown_snapshot if include_internal_breakdown else None,
        captured_at=p.captured_at,
        created_at=p.created_at,
    )


def _to_payout_out(p: Payout) -> PayoutResponse:
    return PayoutResponse(
        id=p.id,
        freelancer_id=p.freelancer_id,
        milestone_id=p.milestone_id,
        gateway_name=p.gateway_name,
        gateway_payout_id=p.gateway_payout_id,
        gross_amount_minor=p.gross_amount_minor,
        withholding_tax_minor=p.withholding_tax_minor,
        net_payout_minor=p.net_payout_minor,
        currency_code=p.currency_code,
        status=p.status,
        failure_reason=p.failure_reason,
        settled_at=p.settled_at,
        created_at=p.created_at,
    )


def _to_refund_out(r: Refund) -> RefundResponse:
    return RefundResponse(
        id=r.id,
        payment_id=r.payment_id,
        dispute_id=r.dispute_id,
        gateway_refund_id=r.gateway_refund_id,
        amount_minor=r.amount_minor,
        currency_code=r.currency_code,
        reason=r.reason,
        status=r.status,
        processed_at=r.processed_at,
        created_at=r.created_at,
    )


class PaymentService:
    """Manages escrow orders, Decimal fees, dual gateway verification, webhooks & ledger."""

    @staticmethod
    def _build_request_hash(
        *,
        milestone_id: uuid.UUID,
        provider: str,
        gross_amount_minor: int,
        currency_code: str,
    ) -> str:
        raw = f"{milestone_id}:{provider}:{gross_amount_minor}:{currency_code.upper()}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    @staticmethod
    def _to_order_response(
        payment: Payment,
        *,
        settings: Settings,
        gateway: PaymentGatewayAdapter,
        payment_session_id: str | None = None,
        include_internal_breakdown: bool = True,
    ) -> PaymentOrderResponse:
        if payment.gateway_name == "cashfree":
            key_id = settings.cashfree_app_id or "cf_test_sandbox"
        else:
            key_id = settings.razorpay_key_id or "rzp_test_sandbox"
        return PaymentOrderResponse(
            payment_id=payment.id,
            contract_id=payment.contract_id,
            milestone_id=payment.milestone_id or uuid.UUID(int=0),
            gateway_name=payment.gateway_name,
            gateway_order_id=payment.gateway_order_id or "",
            gateway_key_id=key_id,
            payment_session_id=payment_session_id,
            sandbox_mode=not gateway.is_configured,
            gross_amount_minor=payment.gross_amount_minor,
            platform_fee_minor=payment.platform_fee_minor if include_internal_breakdown else 0,
            tax_minor=payment.tax_minor if include_internal_breakdown else 0,
            net_escrow_minor=payment.net_escrow_minor if include_internal_breakdown else 0,
            currency_code=payment.currency_code,
            status=payment.status,
            fee_rule_id=payment.fee_rule_id if include_internal_breakdown else None,
            fee_breakdown_snapshot=(
                payment.fee_breakdown_snapshot if include_internal_breakdown else None
            ),
        )

    async def create_milestone_order(
        self,
        session: AsyncSession,
        *,
        payload: PaymentOrderCreateRequest,
        idempotency_key_header: str | None = None,
        client_user: User,
        settings: Settings,
        gateway: PaymentGatewayAdapter | None = None,
        razorpay_client: RazorpayClient | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> PaymentOrderResponse:
        """Create a dual-gateway escrow order idempotently for one unfunded milestone."""
        is_admin = client_user.account_type in {"admin", "super_admin"}
        if client_user.account_type not in {"client", "admin", "super_admin"}:
            raise ForbiddenError(
                "Only authorized Finance admins or contract clients can fund milestone escrow.",
                code="CLIENT_ROLE_REQUIRED",
            )
        rls_role = "admin" if is_admin else client_user.account_type
        await set_actor_rls(session, user_id=client_user.id, role=rls_role)

        idem_key = (idempotency_key_header or payload.idempotency_key or "").strip()
        if len(idem_key) < 8 or len(idem_key) > 128:
            raise ValidationError(
                "Idempotency-Key header (8-128 characters) is required.",
                code="IDEMPOTENCY_KEY_REQUIRED",
            )

        provider_name = (payload.provider or settings.default_payment_provider).lower()
        active_gateway: PaymentGatewayAdapter
        if gateway is not None:
            active_gateway = gateway
        elif provider_name == "razorpay" and razorpay_client is not None:
            active_gateway = razorpay_client
        else:
            active_gateway = get_payment_gateway(provider_name, settings)

        milestone = await _payment_repo.get_milestone_for_update(session, payload.milestone_id)
        if milestone is None:
            raise NotFoundError("Milestone not found.", code="MILESTONE_NOT_FOUND")

        contract = await _payment_repo.get_contract(session, milestone.contract_id)
        if contract is None:
            raise NotFoundError("Contract not found.", code="CONTRACT_NOT_FOUND")
        cp = await _payment_repo.get_client_profile(session, contract.client_id)
        if cp is None or (not is_admin and cp.user_id != client_user.id):
            raise ForbiddenError(
                "You can only fund milestones for your own contracts.",
                code="MILESTONE_PAYMENT_FORBIDDEN",
            )
        payer_uid = cp.user_id

        # Authoritative validation: never trust submitted client amount or currency
        if payload.amount is not None:
            submitted_minor = parse_major_to_minor(payload.amount, field_name="amount")
            if submitted_minor != milestone.amount_minor:
                raise ValidationError(
                    "Submitted payment amount does not match authoritative milestone amount.",
                    code="AMOUNT_MISMATCH",
                )
        if (
            payload.currency is not None
            and payload.currency.strip().upper() != milestone.currency_code.upper()
        ):
            raise ValidationError(
                "Submitted currency does not match authoritative milestone currency.",
                code="CURRENCY_MISMATCH",
            )

        canonical_hash = self._build_request_hash(
            milestone_id=milestone.id,
            provider=provider_name,
            gross_amount_minor=milestone.amount_minor,
            currency_code=milestone.currency_code,
        )

        existing = await _payment_repo.get_by_idempotency_key(session, idem_key)
        if existing is not None:
            if not is_admin and existing.payer_user_id != client_user.id:
                raise ForbiddenError(
                    "Idempotency key belongs to another user.", code="FORBIDDEN"
                )
            if existing.request_hash and existing.request_hash != canonical_hash:
                raise ConflictError(
                    "Idempotency-Key was already used for a different payment request.",
                    code="IDEMPOTENCY_CONFLICT",
                )
            return self._to_order_response(
                existing,
                settings=settings,
                gateway=active_gateway,
                include_internal_breakdown=is_admin,
            )

        if contract.status not in {"pending_signatures", "active"}:
            raise ConflictError(
                f"Cannot fund milestone while contract is '{contract.status}'.",
                code="CONTRACT_NOT_FUNDABLE",
            )
        if milestone.status not in {"planned", "in_progress"}:
            raise ConflictError(
                f"Milestone in '{milestone.status}' state cannot accept new escrow funding.",
                code="MILESTONE_NOT_FUNDABLE",
            )
        if await _payment_repo.has_captured_milestone_payment(session, milestone.id):
            raise ConflictError(
                "This milestone has already been funded into escrow.",
                code="MILESTONE_ALREADY_FUNDED",
            )

        breakdown = _fee_calculator.calculate_breakdown(
            settings=settings,
            gross_amount_minor=milestone.amount_minor,
            currency_code=milestone.currency_code,
            contract_fee_bps_override=contract.platform_fee_bps,
        )

        receipt = f"ms_{str(milestone.id).replace('-', '')[:24]}"
        try:
            order_res = await active_gateway.create_order(
                amount_minor=milestone.amount_minor,
                currency=milestone.currency_code,
                receipt=receipt,
                notes={
                    "contract_id": str(contract.id),
                    "milestone_id": str(milestone.id),
                    "payer_user_id": str(payer_uid),
                },
                idempotency_key=idem_key,
            )
        except ServiceUnavailableError as exc:
            if exc.code == "PAYMENT_GATEWAY_TIMEOUT":
                pending_payment = Payment(
                    contract_id=contract.id,
                    milestone_id=milestone.id,
                    payer_user_id=payer_uid,
                    idempotency_key=idem_key,
                    request_hash=canonical_hash,
                    gateway_name=provider_name,
                    gateway_order_id=receipt,
                    fee_rule_id=breakdown.fee_rule_id,
                    fee_breakdown_snapshot=breakdown.to_snapshot_dict(),
                    gross_amount_minor=breakdown.gross_amount_minor,
                    platform_fee_minor=breakdown.platform_fee_minor,
                    tax_minor=breakdown.tax_minor,
                    net_escrow_minor=breakdown.net_escrow_minor,
                    currency_code=milestone.currency_code,
                    status="pending",
                )
                session.add(pending_payment)
                await session.flush()
                await record_audit_log(
                    session,
                    actor_user_id=client_user.id,
                    actor_role=rls_role,
                    action="payment.order_timeout",
                    entity_type="payment",
                    entity_id=pending_payment.id,
                    after_state={
                        "provider": provider_name,
                        "receipt": receipt,
                        "status": "pending",
                    },
                    request_id=request_id,
                    ip_address=ip_address,
                )
                await session.commit()
            raise

        payment = Payment(
            contract_id=contract.id,
            milestone_id=milestone.id,
            payer_user_id=payer_uid,
            idempotency_key=idem_key,
            request_hash=canonical_hash,
            gateway_name=order_res.provider,
            gateway_order_id=order_res.order_id,
            fee_rule_id=breakdown.fee_rule_id,
            fee_breakdown_snapshot=breakdown.to_snapshot_dict(),
            gross_amount_minor=breakdown.gross_amount_minor,
            platform_fee_minor=breakdown.platform_fee_minor,
            tax_minor=breakdown.tax_minor,
            net_escrow_minor=breakdown.net_escrow_minor,
            currency_code=milestone.currency_code,
            status="initiated",
        )
        session.add(payment)
        try:
            await session.flush()
        except IntegrityError:
            await session.rollback()
            await set_actor_rls(session, user_id=client_user.id, role=rls_role)
            raced = await _payment_repo.get_by_idempotency_key(session, idem_key)
            if raced is not None:
                if not is_admin and raced.payer_user_id != client_user.id:
                    raise ForbiddenError(
                        "Idempotency key belongs to another user.", code="FORBIDDEN"
                    ) from None
                if raced.request_hash and raced.request_hash != canonical_hash:
                    raise ConflictError(
                        "Idempotency-Key was already used for a different payment request.",
                        code="IDEMPOTENCY_CONFLICT",
                    ) from None
                return self._to_order_response(
                    raced,
                    settings=settings,
                    gateway=active_gateway,
                    include_internal_breakdown=is_admin,
                )
            raise

        await session.refresh(payment)

        await record_audit_log(
            session,
            actor_user_id=client_user.id,
            actor_role=client_user.account_type,
            action="payment.order_created",
            entity_type="payment",
            entity_id=payment.id,
            after_state={
                "milestone_id": str(milestone.id),
                "provider": order_res.provider,
                "fee_rule_id": breakdown.fee_rule_id,
                "gross_amount_minor": payment.gross_amount_minor,
                "gateway_order_id": payment.gateway_order_id,
            },
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.commit()

        return self._to_order_response(
            payment,
            settings=settings,
            gateway=active_gateway,
            payment_session_id=order_res.payment_session_id,
            include_internal_breakdown=is_admin,
        )

    async def get_payment_status(
        self,
        session: AsyncSession,
        *,
        payment_id: uuid.UUID,
        actor: User,
        settings: Settings,
        reconcile: bool = True,
        gateway_override: PaymentGatewayAdapter | None = None,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> PaymentResponse:
        """Return authoritative payment status, reconciling pending/initiated orders when needed."""
        is_admin = actor.account_type in {"admin", "super_admin"}
        rls_role = "admin" if is_admin else actor.account_type
        await set_actor_rls(session, user_id=actor.id, role=rls_role)

        payment = await _payment_repo.get_by_id(session, payment_id, for_update=reconcile)
        if payment is None:
            raise NotFoundError("Payment not found.", code="PAYMENT_NOT_FOUND")

        contract = await _payment_repo.get_contract(session, payment.contract_id)
        if contract is None:
            raise NotFoundError("Contract not found.", code="CONTRACT_NOT_FOUND")
        fp = await _payment_repo.get_freelancer_profile(session, contract.freelancer_id)

        if not is_admin and payment.payer_user_id != actor.id and (
            fp is None or fp.user_id != actor.id
        ):
            raise ForbiddenError(
                "You are not authorized to inspect this payment.",
                code="PAYMENT_STATUS_FORBIDDEN",
            )

        if (
            reconcile
            and payment.status in {"initiated", "pending"}
            and payment.gateway_order_id
        ):
            gateway = gateway_override or get_payment_gateway(payment.gateway_name, settings)
            if gateway.is_configured or gateway_override is not None:
                try:
                    gw_status = await gateway.get_payment_status(
                        order_id=payment.gateway_order_id,
                        payment_id=payment.gateway_payment_id,
                    )
                    if gw_status.status == "captured" and (
                        gw_status.amount_minor is None
                        or gw_status.amount_minor == payment.gross_amount_minor
                    ):
                        reconcile_pay_id = (
                            gw_status.payment_id or f"reconcile_{payment.id.hex[:12]}"
                        )
                        await self._finalize_payment_capture(
                            session,
                            payment=payment,
                            gateway_payment_id=reconcile_pay_id,
                            actor_user_id=actor.id,
                            actor_role="admin" if is_admin else actor.account_type,
                            request_id=request_id,
                            ip_address=ip_address,
                            payment_method=gw_status.payment_method,
                            gateway_meta=gw_status.gateway_meta,
                        )
                        await session.commit()
                    elif gw_status.status == "failed":
                        payment.status = "failed"
                        await record_audit_log(
                            session,
                            actor_user_id=actor.id,
                            actor_role=rls_role,
                            action="payment.failed_reconciled",
                            entity_type="payment",
                            entity_id=payment.id,
                            after_state={
                                "raw_status": gw_status.raw_status,
                                "provider": payment.gateway_name,
                            },
                            request_id=request_id,
                            ip_address=ip_address,
                        )
                        await session.commit()
                except ServiceUnavailableError:
                    # Keep pending state if gateway lookup temporarily fails
                    pass

        return _to_payment_out(payment, include_internal_breakdown=is_admin)

    async def _finalize_payment_capture(
        self,
        session: AsyncSession,
        *,
        payment: Payment,
        gateway_payment_id: str,
        actor_user_id: uuid.UUID,
        actor_role: str,
        request_id: str | None,
        ip_address: str | None,
        payment_method: str | None = None,
        gateway_meta: dict[str, Any] | None = None,
    ) -> Payment:
        """Atomically capture payment, fund milestone, and write balanced double-entry ledger."""
        if payment.status == "captured":
            return payment
        if payment.status not in {"initiated", "pending"}:
            raise ConflictError(
                f"Cannot capture payment in '{payment.status}' status.",
                code="INVALID_PAYMENT_STATE",
            )

        rls_read_role = "admin" if actor_role == "payment_webhook" else actor_role
        await set_actor_rls(session, user_id=actor_user_id, role=rls_read_role)

        milestone: Milestone | None = None
        if payment.milestone_id is not None:
            milestone = (
                await session.execute(
                    select(Milestone).where(Milestone.id == payment.milestone_id).with_for_update()
                )
            ).scalar_one()

        contract = (
            await session.execute(select(Contract).where(Contract.id == payment.contract_id))
        ).scalar_one()
        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.id == contract.freelancer_id)
            )
        ).scalar_one()

        now = datetime.now(UTC)
        payment.gateway_payment_id = gateway_payment_id
        if payment_method:
            payment.payment_method = payment_method[:32]
        if gateway_meta:
            payment.gateway_response_meta = gateway_meta
        payment.status = "captured"
        payment.captured_at = now
        if milestone is not None and milestone.status in {"planned", "in_progress"}:
            milestone.status = "funded"
            milestone.funded_at = now

        await session.flush()

        # Ledger INSERT policy requires admin or payment_webhook context inside transaction.
        await set_actor_rls(session, user_id=actor_user_id, role="payment_webhook")
        ledger_lines = [
            LedgerLineInput(
                account_scope="client_funding",
                direction="debit",
                amount_minor=payment.gross_amount_minor,
                currency_code=payment.currency_code,
                owner_user_id=payment.payer_user_id,
                payment_id=payment.id,
                description=f"Client funding captured for {contract.contract_number}",
            ),
            LedgerLineInput(
                account_scope="platform_escrow",
                direction="credit",
                amount_minor=payment.net_escrow_minor,
                currency_code=payment.currency_code,
                owner_user_id=fp.user_id,
                payment_id=payment.id,
                description=f"Net milestone escrow held for {contract.contract_number}",
            ),
        ]
        if payment.platform_fee_minor > 0:
            ledger_lines.append(
                LedgerLineInput(
                    account_scope="platform_revenue",
                    direction="credit",
                    amount_minor=payment.platform_fee_minor,
                    currency_code=payment.currency_code,
                    payment_id=payment.id,
                    description=f"Platform commission recognized for {contract.contract_number}",
                )
            )
        if payment.tax_minor > 0:
            ledger_lines.append(
                LedgerLineInput(
                    account_scope="tax_payable",
                    direction="credit",
                    amount_minor=payment.tax_minor,
                    currency_code=payment.currency_code,
                    payment_id=payment.id,
                    description=f"GST on platform fee for {contract.contract_number}",
                )
            )
        await _ledger_service.record_balanced_group(
            session, entries=ledger_lines, prevent_duplicate_source=True
        )

        await set_actor_rls(session, user_id=actor_user_id, role=rls_read_role)
        await record_audit_log(
            session,
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            action="payment.captured",
            entity_type="payment",
            entity_id=payment.id,
            after_state={
                "status": "captured",
                "gateway_payment_id": gateway_payment_id,
                "net_escrow_minor": payment.net_escrow_minor,
            },
            request_id=request_id,
            ip_address=ip_address,
        )
        await record_notification(
            session,
            user_id=fp.user_id,
            category="finance",
            title=f"Milestone funded in escrow ({contract.contract_number})",
            body=(
                f"Client funded {milestone.title if milestone else contract.title} into escrow."
            ),
            action_url="/freelancer/dashboard",
        )
        await set_actor_rls(session, user_id=actor_user_id, role=actor_role)
        await session.flush()
        return payment

    async def verify_and_capture_payment(
        self,
        session: AsyncSession,
        *,
        payload: PaymentVerifyRequest,
        client_user: User,
        razorpay_client: RazorpayClient,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> PaymentResponse:
        """Verify Razorpay Checkout HMAC signature and capture escrow payment."""
        is_admin = client_user.account_type in {"admin", "super_admin"}
        if client_user.account_type not in {"client", "admin", "super_admin"}:
            raise ForbiddenError(
                "Client or Finance admin role required.", code="CLIENT_ROLE_REQUIRED"
            )
        rls_role = "admin" if is_admin else client_user.account_type
        await set_actor_rls(session, user_id=client_user.id, role=rls_role)

        if not razorpay_client.verify_payment_signature(
            order_id=payload.gateway_order_id,
            payment_id=payload.gateway_payment_id,
            signature=payload.gateway_signature,
        ):
            raise UnauthorizedError(
                "Invalid payment gateway signature.",
                code="INVALID_PAYMENT_SIGNATURE",
            )

        payment = (
            await session.execute(
                select(Payment)
                .where(Payment.gateway_order_id == payload.gateway_order_id)
                .with_for_update()
            )
        ).scalar_one_or_none()
        if payment is None:
            raise NotFoundError("Payment order not found.", code="PAYMENT_NOT_FOUND")
        if not is_admin and payment.payer_user_id != client_user.id:
            raise ForbiddenError("You cannot verify another client's payment.", code="FORBIDDEN")

        gw_status, gw_method, gw_meta = await razorpay_client.fetch_payment_details(
            payment_id=payload.gateway_payment_id
        )
        if gw_status == "failed":
            raise ConflictError(
                "Payment failed at gateway and cannot be captured.",
                code="PAYMENT_FAILED",
            )
        if gw_status == "authorized":
            payment.gateway_payment_id = payload.gateway_payment_id
            if gw_method:
                payment.payment_method = gw_method[:32]
            if gw_meta:
                payment.gateway_response_meta = gw_meta
            if payment.status == "initiated":
                payment.status = "pending"
            await session.flush()
            await session.refresh(payment)
            await session.commit()
            return _to_payment_out(payment, include_internal_breakdown=is_admin)

        payment = await self._finalize_payment_capture(
            session,
            payment=payment,
            gateway_payment_id=payload.gateway_payment_id,
            actor_user_id=client_user.id,
            actor_role=rls_role,
            request_id=request_id,
            ip_address=ip_address,
            payment_method=gw_method,
            gateway_meta=gw_meta,
        )
        await session.refresh(payment)
        await session.commit()
        return _to_payment_out(payment, include_internal_breakdown=is_admin)

    async def handle_provider_webhook(
        self,
        session: AsyncSession,
        *,
        provider: str,
        raw_body: bytes,
        headers: dict[str, str],
        payload_json: dict[str, Any],
        gateway: PaymentGatewayAdapter,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> WebhookAckResponse:
        """Verify provider webhook HMAC + timestamp, deduplicate, and reconcile state safely."""
        if not gateway.verify_webhook_signature(raw_body=raw_body, headers=headers):
            raise UnauthorizedError(
                f"Invalid {provider} webhook signature or expired timestamp.",
                code="INVALID_WEBHOOK_SIGNATURE",
            )

        parsed = gateway.parse_webhook_event(payload=payload_json, headers=headers)
        event_id = parsed.event_id.strip()
        event_type = parsed.event_type.strip()
        if not event_id or not event_type:
            raise ValidationError(
                "Missing webhook event ID or event type.", code="INVALID_WEBHOOK"
            )

        webhook_actor = uuid.UUID("00000000-0000-0000-0000-000000000000")
        await set_actor_rls(session, user_id=webhook_actor, role="payment_webhook")

        existing = await _payment_repo.get_gateway_event(
            session, gateway_name=provider, gateway_event_id=event_id
        )
        if existing is not None:
            await session.commit()
            return WebhookAckResponse(
                received=True,
                duplicate=True,
                event_id=event_id,
                processing_status=existing.processing_status,
            )

        gw_event = PaymentGatewayEvent(
            gateway_name=provider,
            gateway_event_id=event_id[:128],
            event_type=event_type[:64],
            signature_verified=True,
            processing_status="received",
            payload=payload_json,
        )
        try:
            session.add(gw_event)
            await session.flush()
        except IntegrityError:
            await session.rollback()
            return WebhookAckResponse(
                received=True,
                duplicate=True,
                event_id=event_id,
                processing_status="processed",
            )

        processing_status = "ignored"
        norm_type = event_type.lower()

        is_capture = norm_type in {"payment.captured", "payment_success_webhook", "order.paid"}
        is_authorized = norm_type == "payment.authorized"
        is_failed = norm_type in {
            "payment.failed",
            "payment_failed_webhook",
            "payment_user_dropped_webhook",
        }
        is_refund = norm_type in {"refund.processed", "refund_status_webhook", "refund.failed"}

        if (is_capture or is_authorized or is_failed) and parsed.gateway_order_id:
            payment = await _payment_repo.get_by_gateway_order_id(
                session, parsed.gateway_order_id, gateway_name=provider, for_update=True
            )
            if payment is not None:
                gw_event.payment_id = payment.id
                if is_authorized:
                    if payment.status in {"initiated", "pending"}:
                        payment.status = "pending"
                        if parsed.gateway_payment_id:
                            payment.gateway_payment_id = parsed.gateway_payment_id
                        if parsed.payment_method:
                            payment.payment_method = parsed.payment_method[:32]
                        if parsed.gateway_meta:
                            payment.gateway_response_meta = parsed.gateway_meta
                        await set_actor_rls(session, user_id=payment.payer_user_id, role="admin")
                        await record_audit_log(
                            session,
                            actor_user_id=payment.payer_user_id,
                            actor_role="payment_webhook",
                            action="payment.authorized",
                            entity_type="payment",
                            entity_id=payment.id,
                            after_state={
                                "provider": provider,
                                "payment_method": payment.payment_method,
                                "status": "pending",
                            },
                            request_id=request_id,
                            ip_address=ip_address,
                        )
                        await set_actor_rls(session, user_id=webhook_actor, role="payment_webhook")
                    processing_status = "processed"
                elif is_capture and parsed.gateway_payment_id:
                    amt_mismatch = (
                        parsed.amount_minor is not None
                        and parsed.amount_minor != payment.gross_amount_minor
                    )
                    curr_mismatch = (
                        parsed.currency is not None
                        and parsed.currency.upper() != payment.currency_code.upper()
                    )
                    if amt_mismatch or curr_mismatch:
                        processing_status = "failed"
                        await set_actor_rls(session, user_id=payment.payer_user_id, role="admin")
                        await record_audit_log(
                            session,
                            actor_user_id=payment.payer_user_id,
                            actor_role="payment_webhook",
                            action="payment.webhook_amount_mismatch",
                            entity_type="payment",
                            entity_id=payment.id,
                            after_state={
                                "provider": provider,
                                "event_id": event_id,
                                "expected_minor": payment.gross_amount_minor,
                                "received_minor": parsed.amount_minor,
                                "expected_currency": payment.currency_code,
                                "received_currency": parsed.currency,
                            },
                            request_id=request_id,
                            ip_address=ip_address,
                        )
                        await set_actor_rls(session, user_id=webhook_actor, role="payment_webhook")
                    elif payment.status in {"failed", "refunded", "partially_refunded"}:
                        processing_status = "ignored"
                        await set_actor_rls(session, user_id=payment.payer_user_id, role="admin")
                        await record_audit_log(
                            session,
                            actor_user_id=payment.payer_user_id,
                            actor_role="payment_webhook",
                            action="payment.webhook_out_of_order_ignored",
                            entity_type="payment",
                            entity_id=payment.id,
                            after_state={
                                "current_status": payment.status,
                                "event_type": event_type,
                            },
                            request_id=request_id,
                            ip_address=ip_address,
                        )
                        await set_actor_rls(session, user_id=webhook_actor, role="payment_webhook")
                    else:
                        await self._finalize_payment_capture(
                            session,
                            payment=payment,
                            gateway_payment_id=parsed.gateway_payment_id,
                            actor_user_id=payment.payer_user_id,
                            actor_role="payment_webhook",
                            request_id=request_id,
                            ip_address=ip_address,
                            payment_method=parsed.payment_method,
                            gateway_meta=parsed.gateway_meta,
                        )
                        processing_status = "processed"
                elif is_failed and payment.status in {"initiated", "pending"}:
                    payment.status = "failed"
                    if parsed.gateway_payment_id:
                        payment.gateway_payment_id = parsed.gateway_payment_id
                    await set_actor_rls(session, user_id=payment.payer_user_id, role="admin")
                    await record_audit_log(
                        session,
                        actor_user_id=payment.payer_user_id,
                        actor_role="payment_webhook",
                        action="payment.failed",
                        entity_type="payment",
                        entity_id=payment.id,
                        after_state={"provider": provider, "event_type": event_type},
                        request_id=request_id,
                        ip_address=ip_address,
                    )
                    await record_notification(
                        session,
                        user_id=payment.payer_user_id,
                        category="finance",
                        title="Milestone payment did not complete",
                        body=(
                            f"Your {provider.title()} payment attempt failed or was cancelled. "
                            "You may retry safely."
                        ),
                        action_url="/client/payments/checkout",
                        idempotency_key=f"pay-fail-{payment.id}-{event_id}",
                    )
                    await set_actor_rls(session, user_id=webhook_actor, role="payment_webhook")
                    processing_status = "processed"

        elif is_refund and parsed.gateway_refund_id:
            refund = (
                await session.execute(
                    select(Refund)
                    .where(Refund.gateway_refund_id == parsed.gateway_refund_id)
                    .with_for_update()
                )
            ).scalar_one_or_none()
            if refund is not None:
                gw_event.payment_id = refund.payment_id
                refund_status_upper = (parsed.status or "").upper()
                if norm_type == "refund.failed" or refund_status_upper in {"FAILED", "CANCELLED"}:
                    if refund.status in {"requested", "processing"}:
                        refund.status = "failed"
                        processing_status = "processed"
                elif refund.status in {"requested", "processing"}:
                    refund.status = "succeeded"
                    refund.processed_at = datetime.now(UTC)
                    processing_status = "processed"
                else:
                    processing_status = "processed"

        gw_event.processing_status = processing_status
        gw_event.processed_at = datetime.now(UTC)
        await session.flush()
        await session.commit()
        return WebhookAckResponse(
            received=True,
            duplicate=False,
            event_id=event_id,
            processing_status=processing_status,
        )

    async def handle_razorpay_webhook(
        self,
        session: AsyncSession,
        *,
        raw_body: bytes,
        signature: str | None,
        event_id_header: str | None,
        payload_json: dict[str, Any],
        razorpay_client: RazorpayClient,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> WebhookAckResponse:
        """Legacy Razorpay webhook adapter delegating to handle_provider_webhook."""
        headers: dict[str, str] = {}
        if signature:
            headers["X-Razorpay-Signature"] = signature
        if event_id_header:
            headers["X-Razorpay-Event-Id"] = event_id_header
        return await self.handle_provider_webhook(
            session,
            provider="razorpay",
            raw_body=raw_body,
            headers=headers,
            payload_json=payload_json,
            gateway=razorpay_client,
            request_id=request_id,
            ip_address=ip_address,
        )

    async def list_my_payments(
        self, session: AsyncSession, *, actor: User
    ) -> list[PaymentResponse]:
        """Return payments visible to owning customer (masked fees) or admin finance."""
        is_admin = actor.account_type in {"admin", "super_admin"}
        rls_role = "admin" if is_admin else actor.account_type
        await set_actor_rls(session, user_id=actor.id, role=rls_role)
        rows = (
            (
                await session.execute(
                    select(Payment).order_by(Payment.created_at.desc()).limit(100)
                )
            )
            .scalars()
            .all()
        )
        return [_to_payment_out(row, include_internal_breakdown=is_admin) for row in rows]

    @staticmethod
    def _apply_admin_payment_filters(
        stmt: Any,
        *,
        search: str | None = None,
        status_filter: str | None = None,
        payment_method: str | None = None,
        gateway_name: str | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
    ) -> Any:
        if search and search.strip():
            term = f"%{search.strip()}%"
            stmt = stmt.where(
                or_(
                    Payment.gateway_order_id.ilike(term),
                    Payment.gateway_payment_id.ilike(term),
                    Payment.idempotency_key.ilike(term),
                )
            )
        if status_filter:
            stmt = stmt.where(Payment.status == status_filter)
        if payment_method:
            stmt = stmt.where(Payment.payment_method == payment_method.strip().lower())
        if gateway_name:
            stmt = stmt.where(Payment.gateway_name == gateway_name.strip().lower())
        if date_from:
            stmt = stmt.where(Payment.created_at >= date_from)
        if date_to:
            stmt = stmt.where(Payment.created_at <= date_to)
        return stmt

    async def list_admin_payments(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        search: str | None = None,
        status_filter: str | None = None,
        payment_method: str | None = None,
        gateway_name: str | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
        page: int = 1,
        page_size: int = 25,
    ) -> AdminPaymentListResponse:
        """Paginated Admin Payments Management list with aggregates by status & method."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")

        base = self._apply_admin_payment_filters(
            select(Payment),
            search=search,
            status_filter=status_filter,
            payment_method=payment_method,
            gateway_name=gateway_name,
            date_from=date_from,
            date_to=date_to,
        )
        total = int(
            (await session.execute(select(func.count()).select_from(base.subquery()))).scalar_one()
        )
        offset = (page - 1) * page_size
        rows = (
            (
                await session.execute(
                    base.order_by(Payment.created_at.desc()).offset(offset).limit(page_size)
                )
            )
            .scalars()
            .all()
        )

        status_rows = (
            await session.execute(
                select(
                    Payment.status,
                    func.count(Payment.id),
                    func.coalesce(func.sum(Payment.gross_amount_minor), 0),
                ).group_by(Payment.status)
            )
        ).all()
        counts_by_status: dict[str, int] = {}
        sums_by_status: dict[str, int] = {}
        for st, cnt, amt in status_rows:
            counts_by_status[str(st)] = int(cnt or 0)
            sums_by_status[str(st)] = int(amt or 0)

        method_rows = (
            await session.execute(
                select(
                    Payment.payment_method,
                    func.count(Payment.id),
                ).group_by(Payment.payment_method)
            )
        ).all()
        counts_by_method: dict[str, int] = {}
        for method_val, cnt in method_rows:
            key = str(method_val) if method_val else "unspecified"
            counts_by_method[key] = counts_by_method.get(key, 0) + int(cnt or 0)

        return AdminPaymentListResponse(
            items=[_to_payment_out(r, include_internal_breakdown=True) for r in rows],
            total=total,
            page=page,
            page_size=page_size,
            total_captured_minor=sums_by_status.get("captured", 0),
            total_pending_minor=sums_by_status.get("pending", 0)
            + sums_by_status.get("initiated", 0),
            total_failed_minor=sums_by_status.get("failed", 0),
            total_refunded_minor=sums_by_status.get("refunded", 0)
            + sums_by_status.get("partially_refunded", 0),
            counts_by_status=counts_by_status,
            counts_by_method=counts_by_method,
        )

    @staticmethod
    def _neutralize_csv_cell(val: object) -> str:
        s = "" if val is None else str(val)
        if s and s[0] in {"=", "+", "-", "@", "\t", "\r"}:
            return f"'{s}"
        return s

    async def export_admin_payments_csv(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        search: str | None = None,
        status_filter: str | None = None,
        payment_method: str | None = None,
        gateway_name: str | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
    ) -> str:
        """Export filtered Admin payment records as formula-injection-safe CSV."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        stmt = self._apply_admin_payment_filters(
            select(Payment),
            search=search,
            status_filter=status_filter,
            payment_method=payment_method,
            gateway_name=gateway_name,
            date_from=date_from,
            date_to=date_to,
        ).order_by(Payment.created_at.desc()).limit(1000)
        rows = (await session.execute(stmt)).scalars().all()

        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "payment_id",
                "contract_id",
                "milestone_id",
                "payer_user_id",
                "gateway",
                "payment_method",
                "gateway_order_id",
                "gateway_payment_id",
                "gross_amount_minor",
                "platform_fee_minor",
                "tax_minor",
                "net_escrow_minor",
                "currency",
                "status",
                "captured_at",
                "created_at",
            ]
        )
        for r in rows:
            writer.writerow(
                [
                    self._neutralize_csv_cell(r.id),
                    self._neutralize_csv_cell(r.contract_id),
                    self._neutralize_csv_cell(r.milestone_id),
                    self._neutralize_csv_cell(r.payer_user_id),
                    self._neutralize_csv_cell(r.gateway_name),
                    self._neutralize_csv_cell(r.payment_method or ""),
                    self._neutralize_csv_cell(r.gateway_order_id or ""),
                    self._neutralize_csv_cell(r.gateway_payment_id or ""),
                    r.gross_amount_minor,
                    r.platform_fee_minor,
                    r.tax_minor,
                    r.net_escrow_minor,
                    self._neutralize_csv_cell(r.currency_code),
                    self._neutralize_csv_cell(r.status),
                    r.captured_at.isoformat() if r.captured_at else "",
                    r.created_at.isoformat() if r.created_at else "",
                ]
            )
        return buf.getvalue()

    async def list_my_payouts(
        self, session: AsyncSession, *, actor: User
    ) -> list[PayoutResponse]:
        """Return milestone payouts visible to the authenticated freelancer or admin."""
        await set_actor_rls(session, user_id=actor.id, role=actor.account_type)
        rows = (
            (
                await session.execute(
                    select(Payout).order_by(Payout.created_at.desc()).limit(100)
                )
            )
            .scalars()
            .all()
        )
        return [_to_payout_out(row) for row in rows]

    async def list_my_ledger(
        self, session: AsyncSession, *, actor: User
    ) -> list[LedgerEntryResponse]:
        """Return immutable double-entry ledger lines owned by caller (or all for admin)."""
        await set_actor_rls(session, user_id=actor.id, role=actor.account_type)
        rows = (
            (
                await session.execute(
                    select(TransactionsLedger)
                    .order_by(TransactionsLedger.created_at.desc())
                    .limit(200)
                )
            )
            .scalars()
            .all()
        )
        return [
            LedgerEntryResponse(
                id=row.id,
                entry_group_id=row.entry_group_id,
                account_scope=row.account_scope,
                owner_user_id=row.owner_user_id,
                payment_id=row.payment_id,
                payout_id=row.payout_id,
                refund_id=row.refund_id,
                direction=row.direction,
                amount_minor=row.amount_minor,
                currency_code=row.currency_code,
                description=row.description,
                created_at=row.created_at,
            )
            for row in rows
        ]

    async def list_admin_ledger(
        self,
        session: AsyncSession,
        *,
        admin_user: User,
        account_scope: str | None = None,
        direction: str | None = None,
        payment_id: uuid.UUID | None = None,
        payout_id: uuid.UUID | None = None,
        refund_id: uuid.UUID | None = None,
        entry_group_id: uuid.UUID | None = None,
        page: int = 1,
        page_size: int = 50,
    ) -> AdminLedgerListResponse:
        """Paginated read-only TransactionsLedger search & balance proof for Admins."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")

        stmt = select(TransactionsLedger)
        count_stmt = select(func.count(TransactionsLedger.id))

        if account_scope:
            stmt = stmt.where(TransactionsLedger.account_scope == account_scope)
            count_stmt = count_stmt.where(TransactionsLedger.account_scope == account_scope)
        if direction:
            stmt = stmt.where(TransactionsLedger.direction == direction)
            count_stmt = count_stmt.where(TransactionsLedger.direction == direction)
        if payment_id:
            stmt = stmt.where(TransactionsLedger.payment_id == payment_id)
            count_stmt = count_stmt.where(TransactionsLedger.payment_id == payment_id)
        if payout_id:
            stmt = stmt.where(TransactionsLedger.payout_id == payout_id)
            count_stmt = count_stmt.where(TransactionsLedger.payout_id == payout_id)
        if refund_id:
            stmt = stmt.where(TransactionsLedger.refund_id == refund_id)
            count_stmt = count_stmt.where(TransactionsLedger.refund_id == refund_id)
        if entry_group_id:
            stmt = stmt.where(TransactionsLedger.entry_group_id == entry_group_id)
            count_stmt = count_stmt.where(TransactionsLedger.entry_group_id == entry_group_id)

        total = int((await session.execute(count_stmt)).scalar_one() or 0)
        offset = (page - 1) * page_size
        rows = (
            (
                await session.execute(
                    stmt.order_by(TransactionsLedger.created_at.desc())
                    .offset(offset)
                    .limit(page_size)
                )
            )
            .scalars()
            .all()
        )

        def _sum_dir_expr(dir_val: str) -> Any:
            return func.coalesce(
                func.sum(TransactionsLedger.amount_minor).filter(
                    TransactionsLedger.direction == dir_val
                ),
                0,
            )

        totals = (
            await session.execute(select(_sum_dir_expr("debit"), _sum_dir_expr("credit")))
        ).one()
        total_debits = int(totals[0] or 0)
        total_credits = int(totals[1] or 0)

        return AdminLedgerListResponse(
            items=[
                LedgerEntryResponse(
                    id=row.id,
                    entry_group_id=row.entry_group_id,
                    account_scope=row.account_scope,
                    owner_user_id=row.owner_user_id,
                    payment_id=row.payment_id,
                    payout_id=row.payout_id,
                    refund_id=row.refund_id,
                    direction=row.direction,
                    amount_minor=row.amount_minor,
                    currency_code=row.currency_code,
                    description=row.description,
                    created_at=row.created_at,
                )
                for row in rows
            ],
            total=total,
            page=page,
            page_size=page_size,
            total_debits_minor=total_debits,
            total_credits_minor=total_credits,
            ledger_balanced=total_debits == total_credits,
        )

    async def get_admin_finance_summary(
        self, session: AsyncSession, *, admin_user: User
    ) -> FinanceSummaryResponse:
        """Compute double-entry reconciliation & queue summary for Finance Manager / Super Admin."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")

        def _sum_dir_expr(direction: str) -> Any:
            return func.coalesce(
                func.sum(TransactionsLedger.amount_minor).filter(
                    TransactionsLedger.direction == direction
                ),
                0,
            )

        totals = (
            await session.execute(
                select(_sum_dir_expr("debit"), _sum_dir_expr("credit"))
            )
        ).one()
        total_debits = int(totals[0] or 0)
        total_credits = int(totals[1] or 0)

        scope_rows = (
            await session.execute(
                select(
                    TransactionsLedger.account_scope,
                    _sum_dir_expr("credit") - _sum_dir_expr("debit"),
                ).group_by(TransactionsLedger.account_scope)
            )
        ).all()
        balances = {str(scope): int(bal or 0) for scope, bal in scope_rows}

        queued_payouts_count = int(
            (
                await session.execute(
                    select(func.count(Payout.id)).where(Payout.status == "queued")
                )
            ).scalar_one()
        )
        open_disputes_count = int(
            (
                await session.execute(
                    select(func.count(Dispute.id)).where(
                        Dispute.status.in_(("open", "under_review", "awaiting_evidence"))
                    )
                )
            ).scalar_one()
        )

        recent_payments = (
            (await session.execute(select(Payment).order_by(Payment.created_at.desc()).limit(20)))
            .scalars()
            .all()
        )
        recent_payouts = (
            (await session.execute(select(Payout).order_by(Payout.created_at.desc()).limit(20)))
            .scalars()
            .all()
        )
        recent_refunds = (
            (await session.execute(select(Refund).order_by(Refund.created_at.desc()).limit(20)))
            .scalars()
            .all()
        )

        return FinanceSummaryResponse(
            total_debits_minor=total_debits,
            total_credits_minor=total_credits,
            ledger_balanced=total_debits == total_credits,
            escrow_held_minor=balances.get("platform_escrow", 0),
            platform_revenue_minor=balances.get("platform_revenue", 0),
            tax_payable_minor=balances.get("tax_payable", 0),
            freelancer_payable_minor=balances.get("freelancer_payable", 0),
            refund_clearing_minor=balances.get("refund_clearing", 0),
            queued_payouts_count=queued_payouts_count,
            open_disputes_count=open_disputes_count,
            recent_payments=[_to_payment_out(p) for p in recent_payments],
            recent_payouts=[_to_payout_out(p) for p in recent_payouts],
            recent_refunds=[_to_refund_out(r) for r in recent_refunds],
        )
