"""Administrative finance reconciliation, payout settlement, refunds, disputes, and reviews."""

import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Body, Depends, Query, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.csrf import validate_origin_and_csrf
from app.db.session import get_db_session
from app.dependencies.auth import (
    AuthenticatedPrincipal,
    get_runtime_settings,
    require_any_permission,
    require_permission,
)
from app.integrations.razorpay_client import RazorpayClient
from app.schemas.finance import (
    AdminLedgerListResponse,
    AdminPaymentListResponse,
    AdminPayoutSettleRequest,
    DisputeResolveRequest,
    DisputeResponse,
    FinanceSummaryResponse,
    PayoutResponse,
    RefundCreateRequest,
    RefundResponse,
    ReviewModerateRequest,
    ReviewResponse,
)
from app.services.dispute_service import DisputeService
from app.services.payment_service import PaymentService
from app.services.refund_payout_service import RefundPayoutService
from app.services.review_service import ReviewService

router = APIRouter(prefix="/admin", tags=["admin-finance"])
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


@router.get(
    "/finance/summary",
    response_model=FinanceSummaryResponse,
    status_code=status.HTTP_200_OK,
)
async def admin_finance_summary(
    principal: AuthenticatedPrincipal = Depends(
        require_any_permission("finance:manage", "audit:read_finance")
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> FinanceSummaryResponse:
    """Return double-entry ledger reconciliation, escrow balances, and payout/refund queues."""
    return await _payment_svc.get_admin_finance_summary(db_session, admin_user=principal.user)


@router.get(
    "/payments",
    response_model=AdminPaymentListResponse,
    status_code=status.HTTP_200_OK,
)
async def admin_list_payments(
    search: str | None = Query(default=None, max_length=128),
    status_filter: str | None = Query(default=None, alias="status"),
    payment_method: str | None = Query(default=None, max_length=32),
    gateway_name: str | None = Query(default=None, max_length=32),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=25, ge=1, le=100),
    principal: AuthenticatedPrincipal = Depends(
        require_any_permission("finance:manage", "audit:read_finance")
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminPaymentListResponse:
    """Paginated Admin Payments Management console endpoint with filters & method breakdown."""
    return await _payment_svc.list_admin_payments(
        db_session,
        admin_user=principal.user,
        search=search,
        status_filter=status_filter,
        payment_method=payment_method,
        gateway_name=gateway_name,
        date_from=date_from,
        date_to=date_to,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/payments/export",
    status_code=status.HTTP_200_OK,
)
async def admin_export_payments_csv(
    search: str | None = Query(default=None, max_length=128),
    status_filter: str | None = Query(default=None, alias="status"),
    payment_method: str | None = Query(default=None, max_length=32),
    gateway_name: str | None = Query(default=None, max_length=32),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    principal: AuthenticatedPrincipal = Depends(
        require_any_permission("finance:manage", "audit:read_finance")
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> Response:
    """Export filtered Admin Payments ledger slice as sanitized CSV."""
    csv_body = await _payment_svc.export_admin_payments_csv(
        db_session,
        admin_user=principal.user,
        search=search,
        status_filter=status_filter,
        payment_method=payment_method,
        gateway_name=gateway_name,
        date_from=date_from,
        date_to=date_to,
    )
    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="vorksy-payments.csv"',
            "Cache-Control": "no-store",
        },
    )


@router.get(
    "/ledger",
    response_model=AdminLedgerListResponse,
    status_code=status.HTTP_200_OK,
)
async def admin_list_ledger(
    account_scope: Literal[
        "client_funding",
        "platform_escrow",
        "platform_revenue",
        "tax_payable",
        "freelancer_payable",
        "refund_clearing",
    ]
    | None = Query(default=None),
    direction: Literal["debit", "credit"] | None = Query(default=None),
    payment_id: uuid.UUID | None = Query(default=None),
    payout_id: uuid.UUID | None = Query(default=None),
    refund_id: uuid.UUID | None = Query(default=None),
    entry_group_id: uuid.UUID | None = Query(default=None),
    page: int = Query(default=1, ge=1, le=500),
    page_size: int = Query(default=50, ge=1, le=100),
    principal: AuthenticatedPrincipal = Depends(
        require_any_permission("finance:manage", "audit:read_finance")
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> AdminLedgerListResponse:
    """Paginated read-only double-entry ledger search & reconciliation view."""
    return await _payment_svc.list_admin_ledger(
        db_session,
        admin_user=principal.user,
        account_scope=account_scope,
        direction=direction,
        payment_id=payment_id,
        payout_id=payout_id,
        refund_id=refund_id,
        entry_group_id=entry_group_id,
        page=page,
        page_size=page_size,
    )


@router.post(
    "/payouts/{payout_id}/settle",
    response_model=PayoutResponse,
    status_code=status.HTTP_200_OK,
)
async def admin_settle_payout(
    payout_id: uuid.UUID,
    request: Request,
    payload: AdminPayoutSettleRequest = Body(default_factory=AdminPayoutSettleRequest),
    principal: AuthenticatedPrincipal = Depends(
        require_permission("finance:manage", require_step_up=True)
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> PayoutResponse:
    """Settle a queued freelancer payout (requires finance:manage + 5m step-up)."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _refund_payout_svc.settle_payout(
        db_session,
        payout_id=payout_id,
        admin_user=principal.user,
        razorpay_client=_get_razorpay_client(request),
        gateway=getattr(request.app.state, "payment_gateway", None),
        settings=settings,
        notes=payload.notes,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/refunds",
    response_model=RefundResponse,
    status_code=status.HTTP_201_CREATED,
)
async def admin_issue_refund(
    payload: RefundCreateRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(
        require_permission("finance:manage", require_step_up=True)
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> RefundResponse:
    """Issue a full or partial admin refund (requires finance:manage + 5m step-up)."""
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
        request_id=req_id,
        ip_address=ip,
    )


@router.get(
    "/disputes",
    response_model=list[DisputeResponse],
    status_code=status.HTTP_200_OK,
)
async def admin_list_disputes(
    principal: AuthenticatedPrincipal = Depends(
        require_any_permission("finance:manage", "support:manage")
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> list[DisputeResponse]:
    """List formal contract/milestone disputes for administrative triage."""
    return await _dispute_svc.list_disputes(db_session, actor=principal.user, is_admin=True)


@router.post(
    "/disputes/{dispute_id}/resolve",
    response_model=DisputeResponse,
    status_code=status.HTTP_200_OK,
)
async def admin_resolve_dispute(
    dispute_id: uuid.UUID,
    payload: DisputeResolveRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(
        require_any_permission("finance:manage", "support:manage", require_step_up=True)
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> DisputeResponse:
    """Resolve dispute (full refund, freelancer release, or custom split; requires 5m step-up)."""
    settings = get_runtime_settings(request)
    validate_origin_and_csrf(request, settings)
    req_id, ip = _request_meta(request)
    return await _dispute_svc.resolve_dispute(
        db_session,
        dispute_id=dispute_id,
        payload=payload,
        admin_user=principal.user,
        razorpay_client=_get_razorpay_client(request),
        settings=settings,
        request_id=req_id,
        ip_address=ip,
    )


@router.post(
    "/reviews/{review_id}/moderate",
    response_model=ReviewResponse,
    status_code=status.HTTP_200_OK,
)
async def admin_moderate_review(
    review_id: uuid.UUID,
    payload: ReviewModerateRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(
        require_any_permission("support:manage", "projects:moderate", require_step_up=True)
    ),
    db_session: AsyncSession = Depends(get_db_session),
) -> ReviewResponse:
    """Flag or hide abusive reviews and recalculate profile ratings (requires 5m step-up)."""
    validate_origin_and_csrf(request, get_runtime_settings(request))
    req_id, ip = _request_meta(request)
    return await _review_svc.moderate_review(
        db_session,
        review_id=review_id,
        payload=payload,
        admin_user=principal.user,
        request_id=req_id,
        ip_address=ip,
    )
