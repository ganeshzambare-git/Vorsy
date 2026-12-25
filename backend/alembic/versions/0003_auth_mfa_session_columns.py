"""auth_mfa_session_columns

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-15 17:02:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0003"
down_revision: str | Sequence[str] | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add encrypted admin TOTP MFA fields on users and step-up timestamps on user_sessions."""
    op.add_column("users", sa.Column("mfa_secret_encrypted", sa.Text(), nullable=True))
    op.add_column(
        "users",
        sa.Column(
            "mfa_recovery_codes_hashes",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )
    op.add_column("users", sa.Column("mfa_last_totp_step", sa.BigInteger(), nullable=True))

    op.add_column(
        "user_sessions",
        sa.Column("mfa_verified_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "user_sessions",
        sa.Column("step_up_verified_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    """Remove MFA and session step-up columns."""
    op.drop_column("user_sessions", "step_up_verified_at")
    op.drop_column("user_sessions", "mfa_verified_at")
    op.drop_column("users", "mfa_last_totp_step")
    op.drop_column("users", "mfa_recovery_codes_hashes")
    op.drop_column("users", "mfa_secret_encrypted")
