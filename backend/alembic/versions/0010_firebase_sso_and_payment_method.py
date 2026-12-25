"""firebase_sso_and_payment_method

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-25 21:35:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0010"
down_revision: str | Sequence[str] | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add Firebase federated identity columns on users and payment method metadata on payments."""
    op.alter_column("users", "password_hash", existing_type=sa.Text(), nullable=True)
    op.add_column("users", sa.Column("firebase_uid", sa.String(length=128), nullable=True))
    op.add_column(
        "users",
        sa.Column(
            "auth_provider",
            sa.String(length=32),
            server_default=sa.text("'password'"),
            nullable=False,
        ),
    )
    op.create_unique_constraint(op.f("uq_users_firebase_uid"), "users", ["firebase_uid"])
    op.create_check_constraint(
        "auth_provider_valid",
        "users",
        "auth_provider IN ('password','firebase_email','google','github','linked')",
    )

    op.add_column("payments", sa.Column("payment_method", sa.String(length=32), nullable=True))
    op.add_column(
        "payments",
        sa.Column(
            "gateway_response_meta",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )


def downgrade() -> None:
    """Revert Firebase identity and payment method columns."""
    op.drop_column("payments", "gateway_response_meta")
    op.drop_column("payments", "payment_method")

    op.drop_constraint("auth_provider_valid", "users", type_="check")
    op.drop_constraint(op.f("uq_users_firebase_uid"), "users", type_="unique")
    op.drop_column("users", "auth_provider")
    op.drop_column("users", "firebase_uid")
    op.alter_column("users", "password_hash", existing_type=sa.Text(), nullable=False)
