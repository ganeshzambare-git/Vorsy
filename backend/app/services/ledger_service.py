"""Double-entry immutable ledger service and Decimal commission/GST/TDS calculators (G6)."""

import uuid
from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import insert, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.exceptions import ConflictError, NotFoundError, ValidationError
from app.models.finance import TransactionsLedger

TEN_THOUSAND_DEC = Decimal("10000")

VALID_ACCOUNT_SCOPES = frozenset(
    {
        "client_funding",
        "platform_escrow",
        "platform_revenue",
        "tax_payable",
        "freelancer_payable",
        "refund_clearing",
    }
)


@dataclass(frozen=True, slots=True)
class LedgerLineInput:
    """Single debit or credit line inside a balanced ledger entry group."""

    account_scope: str
    direction: str
    amount_minor: int
    description: str
    currency_code: str = "INR"
    owner_user_id: uuid.UUID | None = None
    payment_id: uuid.UUID | None = None
    payout_id: uuid.UUID | None = None
    refund_id: uuid.UUID | None = None


def _round_bps_minor(base_minor: int, bps: int) -> int:
    return int(
        (Decimal(base_minor) * Decimal(bps) / TEN_THOUSAND_DEC).to_integral_value(
            rounding=ROUND_HALF_UP
        )
    )


def compute_fee_breakdown(
    *,
    gross_amount_minor: int,
    fee_bps: int,
    gst_on_fee_bps: int,
) -> tuple[int, int, int]:
    """Return (platform_fee_minor, tax_minor, net_escrow_minor) using Decimal precision."""
    if not isinstance(gross_amount_minor, int) or isinstance(gross_amount_minor, bool):
        raise ValidationError("gross_amount_minor must be an integer.", code="INVALID_AMOUNT")
    if gross_amount_minor <= 0:
        raise ValidationError("Payment gross amount must be positive.", code="INVALID_AMOUNT")
    platform_fee_minor = _round_bps_minor(gross_amount_minor, fee_bps)
    tax_minor = _round_bps_minor(platform_fee_minor, gst_on_fee_bps)
    net_escrow_minor = gross_amount_minor - platform_fee_minor - tax_minor
    if net_escrow_minor < 0:
        raise ValidationError(
            "Commission and tax deductions exceed milestone payment gross amount.",
            code="INVALID_FEE_SCHEDULE",
        )
    return platform_fee_minor, tax_minor, net_escrow_minor


def compute_tds_withholding(
    *,
    gross_payout_minor: int,
    ytd_payouts_minor: int,
    threshold_minor: int,
    tds_bps: int,
) -> tuple[int, int]:
    """Compute Section 194C/194O style TDS metadata once annual threshold applies."""
    if not isinstance(gross_payout_minor, int) or isinstance(gross_payout_minor, bool):
        raise ValidationError("gross_payout_minor must be an integer.", code="INVALID_AMOUNT")
    if gross_payout_minor <= 0:
        raise ValidationError("Payout gross amount must be positive.", code="INVALID_PAYOUT_AMOUNT")
    if tds_bps <= 0 or (ytd_payouts_minor + gross_payout_minor) <= threshold_minor:
        return 0, gross_payout_minor
    tds_minor = _round_bps_minor(gross_payout_minor, tds_bps)
    net_payout_minor = gross_payout_minor - tds_minor
    return tds_minor, net_payout_minor


class LedgerService:
    """Writes balanced append-only double-entry journal groups without RETURNING."""

    async def _guard_duplicate_source(
        self, session: AsyncSession, entries: list[LedgerLineInput]
    ) -> None:
        payment_ids = {line.payment_id for line in entries if line.payment_id is not None}
        payout_ids = {line.payout_id for line in entries if line.payout_id is not None}
        refund_ids = {line.refund_id for line in entries if line.refund_id is not None}

        prev_role = (
            await session.execute(text("SELECT current_setting('app.current_user_role', true)"))
        ).scalar_one_or_none()
        switched_to_admin = prev_role == "payment_webhook"
        if switched_to_admin:
            await session.execute(text("SET LOCAL app.current_user_role = 'admin'"))
        try:
            if len(payment_ids) == 1 and not payout_ids and not refund_ids:
                pid = next(iter(payment_ids))
                existing = (
                    await session.execute(
                        select(TransactionsLedger.id)
                        .where(
                            TransactionsLedger.payment_id == pid,
                            TransactionsLedger.account_scope == "client_funding",
                            TransactionsLedger.direction == "debit",
                        )
                        .limit(1)
                    )
                ).scalar_one_or_none()
                if existing is not None:
                    raise ConflictError(
                        "Double-entry capture journal already posted for this payment.",
                        code="DUPLICATE_LEDGER_SOURCE",
                    )
            if len(payout_ids) == 1:
                poid = next(iter(payout_ids))
                existing_po = (
                    await session.execute(
                        select(TransactionsLedger.id)
                        .where(TransactionsLedger.payout_id == poid)
                        .limit(1)
                    )
                ).scalar_one_or_none()
                if existing_po is not None:
                    raise ConflictError(
                        "Double-entry disbursement journal already posted for this payout.",
                        code="DUPLICATE_LEDGER_SOURCE",
                    )
            if len(refund_ids) == 1:
                rid = next(iter(refund_ids))
                existing_r = (
                    await session.execute(
                        select(TransactionsLedger.id)
                        .where(TransactionsLedger.refund_id == rid)
                        .limit(1)
                    )
                ).scalar_one_or_none()
                if existing_r is not None:
                    raise ConflictError(
                        "Double-entry refund journal already posted for this refund.",
                        code="DUPLICATE_LEDGER_SOURCE",
                    )
        finally:
            if switched_to_admin:
                await session.execute(text("SET LOCAL app.current_user_role = 'payment_webhook'"))

    async def record_balanced_group(
        self,
        session: AsyncSession,
        *,
        entries: list[LedgerLineInput],
        entry_group_id: uuid.UUID | None = None,
        prevent_duplicate_source: bool = False,
    ) -> uuid.UUID:
        """Persist >=2 balanced ledger entries (sum(debits) == sum(credits) per currency)."""
        if len(entries) < 2:
            raise ValidationError(
                "Double-entry ledger group requires at least two entries.",
                code="LEDGER_MIN_ENTRIES",
            )

        debits_by_currency: dict[str, int] = {}
        credits_by_currency: dict[str, int] = {}
        for line in entries:
            if line.account_scope not in VALID_ACCOUNT_SCOPES:
                raise ValidationError("Unsupported ledger account scope.", code="INVALID_SCOPE")
            if line.direction not in {"debit", "credit"}:
                raise ValidationError(
                    "Ledger direction must be debit or credit.", code="INVALID_DIR"
                )
            if not isinstance(line.amount_minor, int) or isinstance(line.amount_minor, bool):
                raise ValidationError(
                    "Ledger entry amount_minor must be an integer.", code="INVALID_AMOUNT"
                )
            if line.amount_minor <= 0:
                raise ValidationError(
                    "Ledger entry amount must be positive.", code="INVALID_AMOUNT"
                )
            curr = line.currency_code.upper().strip()
            if len(curr) != 3:
                raise ValidationError(
                    "Ledger currency_code must be ISO 4217.", code="INVALID_CURRENCY"
                )
            if line.direction == "debit":
                debits_by_currency[curr] = debits_by_currency.get(curr, 0) + line.amount_minor
            else:
                credits_by_currency[curr] = credits_by_currency.get(curr, 0) + line.amount_minor

        if debits_by_currency != credits_by_currency:
            raise ValidationError(
                "Unbalanced double-entry ledger group rejected.",
                code="LEDGER_UNBALANCED",
            )

        if prevent_duplicate_source:
            await self._guard_duplicate_source(session, entries)

        group_id = entry_group_id or uuid.uuid4()
        rows = [
            {
                "id": uuid.uuid4(),
                "entry_group_id": group_id,
                "account_scope": line.account_scope,
                "owner_user_id": line.owner_user_id,
                "payment_id": line.payment_id,
                "payout_id": line.payout_id,
                "refund_id": line.refund_id,
                "direction": line.direction,
                "amount_minor": line.amount_minor,
                "currency_code": line.currency_code.upper().strip(),
                "description": line.description[:255],
            }
            for line in entries
        ]
        # Direct multi-row insert without RETURNING complies with append-only RLS & triggers.
        await session.execute(insert(TransactionsLedger).values(rows))
        return group_id

    async def record_reversal_group(
        self,
        session: AsyncSession,
        *,
        original_entry_group_id: uuid.UUID,
        reason: str,
        new_group_id: uuid.UUID | None = None,
    ) -> uuid.UUID:
        """Create a balanced compensating journal group flipping debits/credits without mutation."""
        cleaned_reason = reason.strip()
        if not cleaned_reason:
            raise ValidationError("Reversal reason is required.", code="REVERSAL_REASON_REQUIRED")

        originals = (
            (
                await session.execute(
                    select(TransactionsLedger)
                    .where(TransactionsLedger.entry_group_id == original_entry_group_id)
                    .order_by(TransactionsLedger.created_at.asc())
                )
            )
            .scalars()
            .all()
        )
        if not originals:
            raise NotFoundError(
                "Original ledger entry group not found for reversal.",
                code="LEDGER_GROUP_NOT_FOUND",
            )

        reversal_entries = [
            LedgerLineInput(
                account_scope=row.account_scope,
                direction="credit" if row.direction == "debit" else "debit",
                amount_minor=row.amount_minor,
                currency_code=row.currency_code,
                owner_user_id=row.owner_user_id,
                payment_id=row.payment_id,
                payout_id=row.payout_id,
                refund_id=row.refund_id,
                description=f"REVERSAL ({cleaned_reason}): {row.description}"[:255],
            )
            for row in originals
        ]
        return await self.record_balanced_group(
            session,
            entries=reversal_entries,
            entry_group_id=new_group_id,
        )
