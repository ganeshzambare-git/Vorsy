"""Client/Freelancer payments, Razorpay webhook, refunds, disputes, and mutual reviews API."""

import json
import uuid

from fastapi import APIRouter, Depends, Header, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_current_principal,
    get_runtime_settings,
    require_customer_or_finance_admin,
    require_permission,
)
from app.exceptions import UnauthorizedError, ValidationError
from app.integrations.payments import PaymentGatewayAdapter, get_payment_gateway
from app.integrations.razorpay_client import RazorpayClient
from app.schemas.finance import (
    DirectReviewCreateRequest,
    DisputeCreateRequest,
    DisputeEvidenceRequest,
    DisputeResponse,
    LedgerEntryResponse,
    PaymentOrderCreateRequest,
    PaymentOrderResponse,
    PaymentResponse,
    PaymentVerifyRequest,
    PayoutRequestCreate,
    PayoutResponse,
    RefundCreateRequest,
    RefundResponse,
    ReviewCreateRequest,
    ReviewResponse,
    WebhookAckResponse,
)
from app.services.dispute_service import DisputeService
from app.services.payment_service import PaymentService
from app.services.refund_payout_service import RefundPayoutService
from app.services.review_service import ReviewService

router = APIRouter(tags=["finance"])
_payment_svc = PaymentService()
_refund_payout_svc = RefundPayoutService()
_dispute_svc = DisputeService()
_review_svc = ReviewService()


def _request_meta(request: Request) -> tuple[str | None, str]:
    req_id = getattr(request.state, "request_id", None)
    ip = request.client.host if request.client else "127.0.0.1"
    return req_id, ip


def _get_razorpay_client(request: Request) -> RazorpayClient:
    override = getattr(request.app.state, "razorpay_client", None)
    if override is not None:
        return override  # type: ignore[no-any-return]
    return RazorpayClient(get_runtime_settings(request))


def _resolve_gateway_override(
    request: Request, provider: str
) -> PaymentGatewayAdapter | None:
    gw_override = getattr(request.app.state, "payment_gateway", None)
    if gw_override is not None:
        return gw_override  # type: ignore[no-any-return]
    if provider == "razorpay":
        rzp_override = getattr(request.app.state, "razorpay_client", None)
        if rzp_override is not None:
            return rzp_override  # type: ignore[no-any-return]
    return None


@router.post(
    "/payments/orders",
    response_model=PaymentOrderResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_milestone_payment_order(
    payload: PaymentOrderCreateRequest,
    request: Request,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    principal: AuthenticatedPrincipal = Depends(require_customer_or_finance_admin),
    db_session: AsyncSession = Depends(get_db_session),
) -> PaymentOrderResponse:
    """Create a dual-gateway escrow order idempotently using Idempotency-Key header."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    if not idempotency_key:
        raise ValidationError(
            "Idempotency-Key header is required.",
            code="IDEMPOTENCY_KEY_REQUIRED",
        )
    req_id, ip = _request_meta(request)
    provider = (payload.provider or settings.default_payment_provider).lower()
    gateway_override = _resolve_gateway_override(request, provider)
    gateway = gateway_override or get_payment_gateway(provider, settings)
    return await _payment_svc.create_milestone_order(
        db_session,
        payload=payload,
        idempotency_key_header=idempotency_key,
        client_user=principal.user,
        settings=settings,
        gateway=gateway,
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/payments/{payment_id}/status",
    response_model=PaymentResponse,
    status_code=status.HTTP_200_OK,
)
async def get_payment_status_endpoint(
    payment_id: uuid.UUID,
    request: Request,
    reconcile: bool = Query(default=True),
    principal: AuthenticatedPrincipal = Depends(require_customer_or_finance_admin),
    db_session: AsyncSession = Depends(get_db_session),
) -> PaymentResponse:
    """Fetch authoritative payment status, reconciling pending orders with gateway."""
    settings = get_runtime_settings(request)
    req_id, ip = _request_meta(request)
    gw_override = getattr(request.app.state, "payment_gateway", None)
    return await _payment_svc.get_payment_status(
        db_session,
        payment_id=payment_id,
        actor=principal.user,
        settings=settings,
        reconcile=reconcile,
        gateway_override=gw_override,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/payments/verify",
    response_model=PaymentResponse,
    status_code=status.HTTP_200_OK,
)
async def verify_payment_capture(
    payload: PaymentVerifyRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require_customer_or_finance_admin),
    db_session: AsyncSession = Depends(get_db_session),
) -> PaymentResponse:
    """Verify Razorpay Checkout HMAC signature and capture milestone into escrow."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _payment_svc.verify_and_capture_payment(
        db_session,
        payload=payload,
        client_user=principal.user,
        razorpay_client=_get_razorpay_client(request),
        request_id=req_id,
        ip_address=ip,
    )


async def _dispatch_verified_webhook(
    *,
    provider: str,
    gateway: PaymentGatewayAdapter,
    request: Request,
    db_session: AsyncSession,
) -> WebhookAckResponse:
    raw_body = await request.body()
    headers_dict = dict(request.headers.items())
    # Verify signature against exact raw bytes before parsing untrusted JSON
    if not gateway.verify_webhook_signature(raw_body=raw_body, headers=headers_dict):
        raise UnauthorizedError(
            f"Invalid {provider} webhook signature or expired timestamp.",
            code="INVALID_WEBHOOK_SIGNATURE",
        )
    try:
        parsed = json.loads(raw_body.decode("utf-8")) if raw_body else {}
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValidationError("Invalid JSON webhook body.", code="INVALID_JSON") from exc
    if not isinstance(parsed, dict):
        raise ValidationError("Webhook payload must be a JSON object.", code="INVALID_WEBHOOK")
    req_id, ip = _request_meta(request)
    return await _payment_svc.handle_provider_webhook(
        db_session,
        provider=provider,
        raw_body=raw_body,
        headers=headers_dict,
        payload_json=parsed,
        gateway=gateway,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/payments/webhooks/{provider}",
    response_model=WebhookAckResponse,
    status_code=status.HTTP_200_OK,
)
async def provider_payment_webhook(
    provider: str,
    request: Request,
    db_session: AsyncSession = Depends(get_db_session),
) -> WebhookAckResponse:
    """Unified signed webhook endpoint for razorpay and cashfree (fail-closed)."""
    settings = get_runtime_settings(request)
    normalized = provider.strip().lower()
    gateway = _resolve_gateway_override(request, normalized) or get_payment_gateway(
        normalized, settings
    )
    return await _dispatch_verified_webhook(
        provider=normalized,
        gateway=gateway,
        request=request,
        db_session=db_session,
    )


@router.post(
    "/webhooks/razorpay",
    response_model=WebhookAckResponse,
    status_code=status.HTTP_200_OK,
)
async def razorpay_webhook(
    request: Request,
    db_session: AsyncSession = Depends(get_db_session),
) -> WebhookAckResponse:
    """Signed Razorpay webhook endpoint (idempotent, fail-closed signature check)."""
    return await _dispatch_verified_webhook(
        provider="razorpay",
        gateway=_get_razorpay_client(request),
        request=request,
        db_session=db_session,
    )


@router.get("/payments/my", response_model=list[PaymentResponse], status_code=status.HTTP_200_OK)
async def list_my_payments(
    principal: AuthenticatedPrincipal = Depends(require_customer_or_finance_admin),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[PaymentResponse]:
    """Return owning Customer's payment receipts or Admin Finance payment view."""
    return await _payment_svc.list_my_payments(db_session, actor=principal.user)


@router.post("/payouts/request", response_model=PayoutResponse, status_code=status.HTTP_201_CREATED)
async def request_freelancer_payout(
    payload: PayoutRequestCreate,
    request: Request,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    principal: AuthenticatedPrincipal = Depends(require_permission("finance:manage")),
    db_session: AsyncSession = Depends(get_db_session),
) -> PayoutResponse:
    """Admin-only payout initiation (customers & workers cannot access payouts)."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    if not idempotency_key:
        raise ValidationError(
            "Idempotency-Key header is required.",
            code="IDEMPOTENCY_KEY_REQUIRED",
        )
    req_id, ip = _request_meta(request)
    return await _refund_payout_svc.request_freelancer_payout(
        db_session,
        payload=payload,
        idempotency_key=idempotency_key,
        freelancer_user=principal.user,
        settings=settings,
        request_id=req_id,
        ip_address=ip,
    )


@router.get("/payouts/my", response_model=list[PayoutResponse], status_code=status.HTTP_200_OK)
async def list_my_payouts(
    principal: AuthenticatedPrincipal = Depends(require_permission("finance:manage")),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[PayoutResponse]:
    """Admin-only payout list."""
    return await _payment_svc.list_my_payouts(db_session, actor=principal.user)


@router.get("/ledger/my", response_model=list[LedgerEntryResponse], status_code=status.HTTP_200_OK)
async def list_my_ledger(
    principal: AuthenticatedPrincipal = Depends(require_permission("finance:manage")),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[LedgerEntryResponse]:
    """Admin-only ledger projection."""
    return await _payment_svc.list_my_ledger(db_session, actor=principal.user)


@router.post("/refunds", response_model=RefundResponse, status_code=status.HTTP_201_CREATED)
async def request_client_refund(
    payload: RefundCreateRequest,
    request: Request,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    principal: AuthenticatedPrincipal = Depends(require_permission("finance:manage")),
    db_session: AsyncSession = Depends(get_db_session),
) -> RefundResponse:
    """Admin-only refund execution for eligible escrow payments (G7)."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _refund_payout_svc.execute_refund(
        db_session,
        payload=payload,
        actor=principal.user,
        is_admin=True,
        razorpay_client=_get_razorpay_client(request),
        gateway=getattr(request.app.state, "payment_gateway", None),
        settings=settings,
        idempotency_key_header=idempotency_key,
        request_id=req_id,
        ip_address=ip,
    )


@router.post("/disputes", response_model=DisputeResponse, status_code=status.HTTP_201_CREATED)
async def open_dispute(
    payload: DisputeCreateRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> DisputeResponse:
    """Open a formal contract/milestone dispute with a 7-day evidence window."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _dispute_svc.open_dispute(
        db_session,
        payload=payload,
        actor=principal.user,
        settings=settings,
        request_id=req_id,
        ip_address=ip,
    )


@router.get("/disputes/my", response_model=list[DisputeResponse], status_code=status.HTTP_200_OK)
async def list_my_disputes(
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[DisputeResponse]:
    """List disputes for contracts involving the authenticated principal."""
    return await _dispute_svc.list_disputes(db_session, actor=principal.user, is_admin=False)


@router.post(
    "/disputes/{dispute_id}/evidence",
    response_model=DisputeResponse,
    status_code=status.HTTP_200_OK,
)
async def attach_dispute_evidence(
    dispute_id: uuid.UUID,
    payload: DisputeEvidenceRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> DisputeResponse:
    """Attach clean scanned evidence within the 7-day dispute evidence window."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    return await _dispute_svc.attach_evidence(
        db_session, dispute_id=dispute_id, payload=payload, actor=principal.user
    )


@router.post(
    "/reviews",
    response_model=ReviewResponse,
    status_code=status.HTTP_201_CREATED,
)
async def submit_direct_review(
    payload: DirectReviewCreateRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ReviewResponse:
    """Submit 5-dimension BR-012 mutual blind review via /api/v1/reviews."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _review_svc.submit_contract_review(
        db_session,
        contract_id=payload.contract_id,
        payload=ReviewCreateRequest(
            rating=payload.rating,
            dimensions=payload.dimensions,
            comment=payload.comment,
        ),
        actor=principal.user,
        settings=settings,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/contracts/{contract_id}/reviews",
    response_model=ReviewResponse,
    status_code=status.HTTP_201_CREATED,
)
async def submit_contract_review(
    contract_id: uuid.UUID,
    payload: ReviewCreateRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> ReviewResponse:
    """Submit mutual blind review on a contract (14-day blind reveal window)."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _review_svc.submit_contract_review(
        db_session,
        contract_id=contract_id,
        payload=payload,
        actor=principal.user,
        settings=settings,
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/contracts/{contract_id}/reviews",
    response_model=list[ReviewResponse],
    status_code=status.HTTP_200_OK,
)
async def list_contract_reviews(
    contract_id: uuid.UUID,
    principal: AuthenticatedPrincipal = Depends(get_current_principal),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[ReviewResponse]:
    """List reviews for a contract honoring the 14-day blind reveal window."""
    return await _review_svc.list_contract_reviews(
        db_session, contract_id=contract_id, actor=principal.user
    )
