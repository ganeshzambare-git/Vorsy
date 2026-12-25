"""SQLAlchemy repository for escrow Payments, Milestones, and Gateway Events."""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.contracts import Contract, Milestone
from app.models.finance import Payment, PaymentGatewayEvent
from app.models.profiles import ClientProfile, FreelancerProfile


class PaymentRepository:
    """Typed transactional repository for payment lifecycle queries and row locks."""

    async def get_by_id(
        self,
        session: AsyncSession,
        payment_id: uuid.UUID,
        *,
        for_update: bool = False,
    ) -> Payment | None:
        """Fetch Payment by ID, optionally locking row with SELECT FOR UPDATE."""
        stmt = select(Payment).where(Payment.id == payment_id)
        if for_update:
            stmt = stmt.with_for_update()
        return (await session.execute(stmt)).scalar_one_or_none()

    async def get_by_idempotency_key(
        self,
        session: AsyncSession,
        idempotency_key: str,
    ) -> Payment | None:
        """Fetch existing payment operation matching client Idempotency-Key."""
        return (
            await session.execute(
                select(Payment).where(Payment.idempotency_key == idempotency_key)
            )
        ).scalar_one_or_none()

    async def get_by_gateway_order_id(
        self,
        session: AsyncSession,
        gateway_order_id: str,
        *,
        gateway_name: str | None = None,
        for_update: bool = False,
    ) -> Payment | None:
        """Fetch payment matching gateway order ID."""
        stmt = select(Payment).where(Payment.gateway_order_id == gateway_order_id)
        if gateway_name is not None:
            stmt = stmt.where(Payment.gateway_name == gateway_name)
        if for_update:
            stmt = stmt.with_for_update()
        return (await session.execute(stmt)).scalar_one_or_none()

    async def get_milestone_for_update(
        self,
        session: AsyncSession,
        milestone_id: uuid.UUID,
    ) -> Milestone | None:
        """Acquire row lock on Milestone before initiating or capturing escrow."""
        return (
            await session.execute(
                select(Milestone).where(Milestone.id == milestone_id).with_for_update()
            )
        ).scalar_one_or_none()

    async def get_contract(
        self,
        session: AsyncSession,
        contract_id: uuid.UUID,
    ) -> Contract | None:
        """Fetch Contract by primary key."""
        return (
            await session.execute(select(Contract).where(Contract.id == contract_id))
        ).scalar_one_or_none()

    async def get_client_profile(
        self,
        session: AsyncSession,
        client_id: uuid.UUID,
    ) -> ClientProfile | None:
        """Fetch ClientProfile by primary key."""
        return (
            await session.execute(select(ClientProfile).where(ClientProfile.id == client_id))
        ).scalar_one_or_none()

    async def get_freelancer_profile(
        self,
        session: AsyncSession,
        freelancer_id: uuid.UUID,
    ) -> FreelancerProfile | None:
        """Fetch FreelancerProfile by primary key."""
        return (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.id == freelancer_id)
            )
        ).scalar_one_or_none()

    async def has_captured_milestone_payment(
        self,
        session: AsyncSession,
        milestone_id: uuid.UUID,
    ) -> bool:
        """Return True if a captured escrow payment already exists for this milestone."""
        existing_id = (
            await session.execute(
                select(Payment.id).where(
                    Payment.milestone_id == milestone_id,
                    Payment.status == "captured",
                )
            )
        ).scalar_one_or_none()
        return existing_id is not None

    async def get_gateway_event(
        self,
        session: AsyncSession,
        *,
        gateway_name: str,
        gateway_event_id: str,
    ) -> PaymentGatewayEvent | None:
        """Fetch stored webhook event by composite provider + event identifier."""
        return (
            await session.execute(
                select(PaymentGatewayEvent).where(
                    PaymentGatewayEvent.gateway_name == gateway_name,
                    PaymentGatewayEvent.gateway_event_id == gateway_event_id,
                )
            )
        ).scalar_one_or_none()
