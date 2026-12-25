"""customer_payments_rls

Revision ID: 0011
Revises: 0010
Create Date: 2026-12-25 22:00:00.000000
"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0011"
down_revision: str | Sequence[str] | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Allow Customers to access their own Payment records while keeping Workers & other financial tables locked."""
    op.execute("DROP POLICY IF EXISTS payments_party_policy ON payments")
    op.execute(
        """
        CREATE POLICY payments_party_policy ON payments
        USING (
            (
                current_setting('app.current_user_role', true) = 'client'
                AND payer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        )
        WITH CHECK (
            (
                current_setting('app.current_user_role', true) = 'client'
                AND payer_user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
            )
            OR current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        );
        """
    )


def downgrade() -> None:
    """Restore admin/payment_webhook-only SELECT/WRITE policy on payments."""
    op.execute("DROP POLICY IF EXISTS payments_party_policy ON payments")
    op.execute(
        """
        CREATE POLICY payments_party_policy ON payments
        USING (
            current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        )
        WITH CHECK (
            current_setting('app.current_user_role', true) IN ('admin', 'payment_webhook')
        );
        """
    )
