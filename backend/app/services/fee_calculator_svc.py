"""Effective-dated Decimal fee calculation & tax metadata service (Task A2.2.01)."""

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

from app.core.config import Settings
from app.exceptions import ValidationError

TWO_PLACES = Decimal("0.01")
HUNDRED = Decimal("100")
TEN_THOUSAND = Decimal("10000")

TAX_METADATA_DISCLAIMER = (
    "Informational GST/TDS metadata only; statutory tax calculation, invoicing, and "
    "withholding applicability depend on verified supplier/client tax profiles."
)


@dataclass(frozen=True, slots=True)
class EffectiveFeeRule:
    """Effective-dated platform fee and informational tax metadata rule."""

    rule_id: str
    effective_from: datetime
    effective_until: datetime | None
    client_fee_bps: int
    freelancer_fee_bps: int
    gst_on_fee_bps: int
    tds_withholding_bps: int
    tds_annual_threshold_minor: int
    currency_code: str = "INR"
    description: str = "Default VORKSY milestone fee schedule"


@dataclass(frozen=True, slots=True)
class FeeCalculationBreakdown:
    """Complete Decimal-accurate payment and tax metadata breakdown."""

    fee_rule_id: str
    effective_from: datetime
    effective_until: datetime | None
    currency_code: str
    gross_amount_inr: Decimal
    gross_amount_minor: int
    client_fee_bps: int
    client_fee_inr: Decimal
    client_fee_minor: int
    freelancer_fee_bps: int
    platform_fee_inr: Decimal
    platform_fee_minor: int
    gst_on_fee_bps: int
    tax_inr: Decimal
    tax_minor: int
    net_escrow_inr: Decimal
    net_escrow_minor: int
    total_client_charge_inr: Decimal
    total_client_charge_minor: int
    tds_metadata: dict[str, Any]

    def to_snapshot_dict(self) -> dict[str, Any]:
        """Serialize immutable calculation breakdown with Decimal string precision."""
        return {
            "fee_rule_id": self.fee_rule_id,
            "effective_from": self.effective_from.isoformat(),
            "effective_until": self.effective_until.isoformat() if self.effective_until else None,
            "currency_code": self.currency_code,
            "gross_amount_inr": str(self.gross_amount_inr),
            "gross_amount_minor": self.gross_amount_minor,
            "client_fee_bps": self.client_fee_bps,
            "client_fee_inr": str(self.client_fee_inr),
            "client_fee_minor": self.client_fee_minor,
            "freelancer_fee_bps": self.freelancer_fee_bps,
            "platform_fee_inr": str(self.platform_fee_inr),
            "platform_fee_minor": self.platform_fee_minor,
            "gst_on_fee_bps": self.gst_on_fee_bps,
            "tax_inr": str(self.tax_inr),
            "tax_minor": self.tax_minor,
            "net_escrow_inr": str(self.net_escrow_inr),
            "net_escrow_minor": self.net_escrow_minor,
            "total_client_charge_inr": str(self.total_client_charge_inr),
            "total_client_charge_minor": self.total_client_charge_minor,
            "tds_metadata": dict(self.tds_metadata),
        }


def parse_major_to_minor(amount: Decimal | str | int, *, field_name: str = "amount") -> int:
    """Convert major currency amount (e.g. INR) cleanly to integer minor units via Decimal."""
    if isinstance(amount, float):
        raise ValidationError(
            f"{field_name} must use exact Decimal or string representation, never float.",
            code="INVALID_DECIMAL_INPUT",
        )
    try:
        dec = Decimal(str(amount)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError) as exc:
        raise ValidationError(
            f"Invalid monetary value for {field_name}.",
            code="INVALID_AMOUNT",
        ) from exc
    if dec <= Decimal("0.00"):
        raise ValidationError(
            f"{field_name} must be strictly positive.",
            code="INVALID_AMOUNT",
        )
    return int((dec * HUNDRED).to_integral_value(rounding=ROUND_HALF_UP))


def minor_to_major_decimal(amount_minor: int) -> Decimal:
    """Convert integer minor units (paise) to exact 2-decimal-place Decimal."""
    return (Decimal(amount_minor) / HUNDRED).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def _parse_iso_dt(raw: str | None) -> datetime | None:
    if raw is None or raw == "":
        return None
    dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def load_fee_rules(settings: Settings) -> list[EffectiveFeeRule]:
    """Load effective-dated fee rules from settings or return approved default schedule."""
    raw_json = (settings.fee_rules_schedule_json or "").strip()
    if raw_json and raw_json != "[]":
        try:
            items = json.loads(raw_json)
        except json.JSONDecodeError as exc:
            raise ValidationError(
                "Invalid fee rules schedule configuration.",
                code="INVALID_FEE_SCHEDULE_CONFIG",
            ) from exc
        if not isinstance(items, list) or not items:
            raise ValidationError(
                "Fee rules schedule must contain at least one effective rule.",
                code="MISSING_FEE_RULE",
            )
        rules: list[EffectiveFeeRule] = []
        for item in items:
            eff_from = _parse_iso_dt(item.get("effective_from"))
            if eff_from is None:
                raise ValidationError(
                    "Fee rule effective_from timestamp is required.",
                    code="INVALID_FEE_RULE",
                )
            eff_until = _parse_iso_dt(item.get("effective_until"))
            if eff_until is not None and eff_until <= eff_from:
                raise ValidationError(
                    "Fee rule effective_until must be after effective_from.",
                    code="INVALID_FEE_RULE",
                )
            rules.append(
                EffectiveFeeRule(
                    rule_id=str(item["rule_id"]),
                    effective_from=eff_from,
                    effective_until=eff_until,
                    client_fee_bps=int(item.get("client_fee_bps", 0)),
                    freelancer_fee_bps=int(
                        item.get("freelancer_fee_bps", settings.platform_fee_bps)
                    ),
                    gst_on_fee_bps=int(item.get("gst_on_fee_bps", settings.gst_on_fee_bps)),
                    tds_withholding_bps=int(
                        item.get("tds_withholding_bps", settings.tds_withholding_bps)
                    ),
                    tds_annual_threshold_minor=int(
                        item.get("tds_annual_threshold_minor", settings.tds_annual_threshold_minor)
                    ),
                    currency_code=str(item.get("currency_code", "INR")),
                    description=str(item.get("description", "Configured VORKSY fee rule")),
                )
            )
        return sorted(rules, key=lambda r: r.effective_from, reverse=True)

    return [
        EffectiveFeeRule(
            rule_id="VRK-FEE-2026-01",
            effective_from=datetime(2026, 1, 1, 0, 0, tzinfo=UTC),
            effective_until=None,
            client_fee_bps=0,
            freelancer_fee_bps=settings.platform_fee_bps,
            gst_on_fee_bps=settings.gst_on_fee_bps,
            tds_withholding_bps=settings.tds_withholding_bps,
            tds_annual_threshold_minor=settings.tds_annual_threshold_minor,
            currency_code="INR",
            description=(
                "Standard INR schedule: 0% additive client fee, contract/platform "
                "freelancer fee, 18% GST metadata on platform fee."
            ),
        )
    ]


class FeeCalculatorService:
    """Centralized Decimal fee calculator with effective-dated rules and tax metadata."""

    def select_effective_rule(
        self,
        settings: Settings,
        *,
        effective_at: datetime | None = None,
        currency_code: str = "INR",
        rule_id: str | None = None,
    ) -> EffectiveFeeRule:
        """Select matching effective-dated fee rule, failing closed if missing or expired."""
        rules = load_fee_rules(settings)
        normalized_currency = currency_code.upper().strip()

        if rule_id is not None:
            for rule in rules:
                if rule.rule_id == rule_id and rule.currency_code.upper() == normalized_currency:
                    return rule
            raise ValidationError(
                f"Historical fee rule '{rule_id}' for {normalized_currency} was not found.",
                code="MISSING_FEE_RULE",
            )

        target_dt = effective_at or datetime.now(UTC)
        if target_dt.tzinfo is None:
            target_dt = target_dt.replace(tzinfo=UTC)
        else:
            target_dt = target_dt.astimezone(UTC)

        for rule in rules:
            if rule.currency_code.upper() != normalized_currency:
                continue
            if target_dt < rule.effective_from:
                continue
            if rule.effective_until is not None and target_dt >= rule.effective_until:
                continue
            return rule

        raise ValidationError(
            f"No active or non-expired platform fee rule exists for {normalized_currency} "
            f"at {target_dt.isoformat()}.",
            code="EXPIRED_OR_MISSING_FEE_RULE",
        )

    def calculate_breakdown(
        self,
        *,
        settings: Settings,
        gross_amount_minor: int,
        currency_code: str = "INR",
        effective_at: datetime | None = None,
        contract_fee_bps_override: int | None = None,
        client_fee_bps_override: int | None = None,
        rule_id: str | None = None,
        apply_gst_metadata: bool = True,
    ) -> FeeCalculationBreakdown:
        """Compute Decimal fee & tax metadata breakdown using ROUND_HALF_UP precision."""
        if not isinstance(gross_amount_minor, int) or isinstance(gross_amount_minor, bool):
            raise ValidationError("gross_amount_minor must be an integer.", code="INVALID_AMOUNT")
        if gross_amount_minor <= 0:
            raise ValidationError(
                "Milestone gross amount must be strictly positive.",
                code="INVALID_AMOUNT",
            )

        rule = self.select_effective_rule(
            settings,
            effective_at=effective_at,
            currency_code=currency_code,
            rule_id=rule_id,
        )

        client_fee_bps = (
            client_fee_bps_override if client_fee_bps_override is not None else rule.client_fee_bps
        )
        freelancer_fee_bps = (
            contract_fee_bps_override
            if contract_fee_bps_override is not None
            else rule.freelancer_fee_bps
        )
        gst_bps = rule.gst_on_fee_bps if apply_gst_metadata else 0

        for label, bps_val in (
            ("client_fee_bps", client_fee_bps),
            ("freelancer_fee_bps", freelancer_fee_bps),
            ("gst_on_fee_bps", gst_bps),
        ):
            if bps_val < 0 or bps_val >= 10000:
                raise ValidationError(
                    f"{label} must be between 0 and 9999 basis points.",
                    code="INVALID_FEE_SCHEDULE",
                )

        gross_inr = minor_to_major_decimal(gross_amount_minor)

        client_fee_inr = (
            gross_inr * Decimal(client_fee_bps) / TEN_THOUSAND
        ).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        client_fee_minor = int((client_fee_inr * HUNDRED).to_integral_value(rounding=ROUND_HALF_UP))

        platform_fee_inr = (
            gross_inr * Decimal(freelancer_fee_bps) / TEN_THOUSAND
        ).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        platform_fee_minor = int(
            (platform_fee_inr * HUNDRED).to_integral_value(rounding=ROUND_HALF_UP)
        )

        tax_inr = (
            platform_fee_inr * Decimal(gst_bps) / TEN_THOUSAND
        ).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        tax_minor = int((tax_inr * HUNDRED).to_integral_value(rounding=ROUND_HALF_UP))

        net_escrow_minor = gross_amount_minor - platform_fee_minor - tax_minor
        if net_escrow_minor < 0:
            raise ValidationError(
                "Commission and tax metadata exceed milestone gross amount.",
                code="INVALID_FEE_SCHEDULE",
            )
        net_escrow_inr = minor_to_major_decimal(net_escrow_minor)

        total_charge_minor = gross_amount_minor + client_fee_minor
        total_charge_inr = minor_to_major_decimal(total_charge_minor)

        tds_metadata = {
            "tds_withholding_bps": rule.tds_withholding_bps,
            "tds_annual_threshold_minor": rule.tds_annual_threshold_minor,
            "gst_on_platform_fee_bps": gst_bps,
            "applies_on": "payout_release_metadata_only",
            "disclaimer": TAX_METADATA_DISCLAIMER,
        }

        return FeeCalculationBreakdown(
            fee_rule_id=rule.rule_id,
            effective_from=rule.effective_from,
            effective_until=rule.effective_until,
            currency_code=rule.currency_code,
            gross_amount_inr=gross_inr,
            gross_amount_minor=gross_amount_minor,
            client_fee_bps=client_fee_bps,
            client_fee_inr=client_fee_inr,
            client_fee_minor=client_fee_minor,
            freelancer_fee_bps=freelancer_fee_bps,
            platform_fee_inr=platform_fee_inr,
            platform_fee_minor=platform_fee_minor,
            gst_on_fee_bps=gst_bps,
            tax_inr=tax_inr,
            tax_minor=tax_minor,
            net_escrow_inr=net_escrow_inr,
            net_escrow_minor=net_escrow_minor,
            total_client_charge_inr=total_charge_inr,
            total_client_charge_minor=total_charge_minor,
            tds_metadata=tds_metadata,
        )
