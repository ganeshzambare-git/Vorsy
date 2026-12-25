"""block22_dual_gateway_dimensions

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-20 18:45:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0007"
down_revision: str | Sequence[str] | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add idempotency request hash, fee snapshots, 5-dimension review JSONB, and notification key."""
    op.add_column("payments", sa.Column("request_hash", sa.String(length=64), nullable=True))
    op.add_column("payments", sa.Column("fee_rule_id", sa.String(length=64), nullable=True))
    op.add_column(
        "payments",
        sa.Column(
            "fee_breakdown_snapshot",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )

    op.add_column(
        "reviews",
        sa.Column(
            "dimensions",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )

    op.add_column(
        "notifications",
        sa.Column("idempotency_key", sa.String(length=128), nullable=True),
    )
    op.create_index(
        "uq_notifications_idempotency_key",
        "notifications",
        ["idempotency_key"],
        unique=True,
        postgresql_where=sa.text("idempotency_key IS NOT NULL"),
    )


def downgrade() -> None:
    """Remove Block 2.2 metadata columns and indexes cleanly."""
    op.drop_index(
        "uq_notifications_idempotency_key",
        table_name="notifications",
        postgresql_where=sa.text("idempotency_key IS NOT NULL"),
    )
    op.drop_column("notifications", "idempotency_key")
    op.drop_column("reviews", "dimensions")
    op.drop_column("payments", "fee_breakdown_snapshot")
    op.drop_column("payments", "fee_rule_id")
    op.drop_column("payments", "request_hash")
