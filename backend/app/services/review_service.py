"""Mutual blind-review service (14-day blind window + profile aggregate updates, G8)."""

import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.models.contracts import Contract, Milestone, Review
from app.models.identity import User
from app.models.profiles import ClientProfile, FreelancerProfile
from app.schemas.finance import ReviewCreateRequest, ReviewModerateRequest, ReviewResponse
from app.services.audit_service import record_audit_log
from app.services.notification_service import record_notification
from app.services.profile_service import set_actor_rls


def _to_review_out(r: Review) -> ReviewResponse:
    return ReviewResponse(
        id=r.id,
        contract_id=r.contract_id,
        reviewer_user_id=r.reviewer_user_id,
        reviewee_user_id=r.reviewee_user_id,
        rating=r.rating,
        dimensions=r.dimensions,
        comment=r.comment,
        is_published=r.is_published,
        moderated_status=r.moderated_status,
        blind_window_ends_at=r.blind_window_ends_at,
        published_at=r.published_at,
        created_at=r.created_at,
    )


class ReviewService:
    """Enforces 14-day mutual blind reviews and recalculates verified profile rating aggregates."""

    async def _recompute_profile_rating(
        self, session: AsyncSession, *, reviewee_user_id: uuid.UUID
    ) -> None:
        stats = (
            await session.execute(
                select(
                    func.count(Review.id),
                    func.coalesce(func.avg(Review.rating), 0),
                ).where(
                    Review.reviewee_user_id == reviewee_user_id,
                    Review.is_published.is_(True),
                    Review.moderated_status == "visible",
                )
            )
        ).one()
        total = int(stats[0] or 0)
        avg_dec = Decimal(str(round(float(stats[1] or 0), 2)))

        cp = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.user_id == reviewee_user_id)
            )
        ).scalar_one_or_none()
        if cp is not None:
            cp.total_reviews = total
            cp.avg_rating = avg_dec

        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.user_id == reviewee_user_id)
            )
        ).scalar_one_or_none()
        if fp is not None:
            fp.total_reviews = total
            fp.avg_rating = avg_dec

    async def _publish_due_reviews_for_contract(
        self,
        session: AsyncSession,
        *,
        contract_id: uuid.UUID,
        actor_user_id: uuid.UUID,
        actor_role: str,
    ) -> None:
        now = datetime.now(UTC)
        rows = list(
            (
                await session.execute(
                    select(Review)
                    .where(Review.contract_id == contract_id)
                    .with_for_update()
                )
            )
            .scalars()
            .all()
        )
        if not rows:
            return
        both_submitted = len(rows) >= 2
        changed_reviewees: set[uuid.UUID] = set()
        for rev in rows:
            window_expired = (
                rev.blind_window_ends_at is not None and now >= rev.blind_window_ends_at
            )
            if not rev.is_published and (both_submitted or window_expired):
                rev.is_published = True
                rev.published_at = now
                changed_reviewees.add(rev.reviewee_user_id)

        if changed_reviewees:
            await session.flush()
            # Profile owner_write RLS permits admin updates cleanly; restore actor right after.
            await set_actor_rls(session, user_id=actor_user_id, role="admin")
            for uid in changed_reviewees:
                await self._recompute_profile_rating(session, reviewee_user_id=uid)
            for rev in rows:
                if rev.reviewee_user_id in changed_reviewees and rev.is_published:
                    await record_notification(
                        session,
                        user_id=rev.reviewee_user_id,
                        category="review",
                        title="Mutual review published",
                        body="Your contract review is now visible on your verified profile.",
                        action_url=f"/projects/{rev.contract_id}/review",
                        idempotency_key=f"review-pub-{rev.id}",
                    )
            await set_actor_rls(session, user_id=actor_user_id, role=actor_role)

    async def submit_contract_review(
        self,
        session: AsyncSession,
        *,
        contract_id: uuid.UUID,
        payload: ReviewCreateRequest,
        actor: User,
        settings: Settings,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ReviewResponse:
        """Submit blind review; immediately publish both once both contract parties submit (G8)."""
        await set_actor_rls(session, user_id=actor.id, role=actor.account_type)

        contract = (
            await session.execute(select(Contract).where(Contract.id == contract_id))
        ).scalar_one_or_none()
        if contract is None:
            raise NotFoundError("Contract not found.", code="CONTRACT_NOT_FOUND")

        cp = (
            await session.execute(
                select(ClientProfile).where(ClientProfile.id == contract.client_id)
            )
        ).scalar_one()
        fp = (
            await session.execute(
                select(FreelancerProfile).where(FreelancerProfile.id == contract.freelancer_id)
            )
        ).scalar_one()
        if actor.id not in {cp.user_id, fp.user_id}:
            raise ForbiddenError("Only contract parties can leave a review.", code="FORBIDDEN")

        has_approved_ms = (
            await session.execute(
                select(Milestone.id).where(
                    Milestone.contract_id == contract.id,
                    Milestone.status.in_(("approved", "released")),
                )
            )
        ).scalar_one_or_none()
        if contract.status != "completed" and has_approved_ms is None:
            raise ConflictError(
                "At least one milestone must be approved before submitting a contract review.",
                code="REVIEW_PRECONDITION_UNMET",
            )

        dup = (
            await session.execute(
                select(Review.id).where(
                    Review.contract_id == contract.id,
                    Review.reviewer_user_id == actor.id,
                )
            )
        ).scalar_one_or_none()
        if dup is not None:
            raise ConflictError("You have already reviewed this contract.", code="DUPLICATE_REVIEW")

        reviewee_user_id = fp.user_id if actor.id == cp.user_id else cp.user_id
        effective_rating = payload.rating if payload.rating is not None else 5
        if payload.dimensions is not None and payload.rating is None:
            effective_rating = payload.dimensions.computed_overall_rating()
        now = datetime.now(UTC)
        review = Review(
            contract_id=contract.id,
            reviewer_user_id=actor.id,
            reviewee_user_id=reviewee_user_id,
            rating=effective_rating,
            dimensions=payload.dimensions.model_dump() if payload.dimensions else None,
            comment=payload.comment,
            is_published=False,
            moderated_status="visible",
            blind_window_ends_at=now + timedelta(days=settings.review_blind_window_days),
        )
        session.add(review)
        await session.flush()

        # Check under admin RLS whether the counterparty also submitted so both reveal mutually.
        await set_actor_rls(session, user_id=actor.id, role="admin")
        await self._publish_due_reviews_for_contract(
            session, contract_id=contract.id, actor_user_id=actor.id, actor_role=actor.account_type
        )
        await set_actor_rls(session, user_id=actor.id, role=actor.account_type)

        await record_notification(
            session,
            user_id=reviewee_user_id,
            category="review",
            title=f"New review activity on {contract.contract_number}",
            body=(
                "Both mutual reviews are now published!"
                if review.is_published
                else "Counterparty reviewed. Submit yours to reveal both (or after 14 days)."
            ),
            action_url=f"/projects/{contract.id}/review",
            idempotency_key=f"review-sub-{review.id}",
        )
        await record_audit_log(
            session,
            actor_user_id=actor.id,
            actor_role=actor.account_type,
            action="review.submitted",
            entity_type="review",
            entity_id=review.id,
            after_state={
                "rating": review.rating,
                "dimensions": review.dimensions,
                "is_published": review.is_published,
            },
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.refresh(review)
        out = _to_review_out(review)
        await session.commit()
        return out

    async def list_contract_reviews(
        self, session: AsyncSession, *, contract_id: uuid.UUID, actor: User
    ) -> list[ReviewResponse]:
        """Return contract reviews honoring 14-day blind window via RLS + expiry check."""
        await set_actor_rls(session, user_id=actor.id, role=actor.account_type)
        await self._publish_due_reviews_for_contract(
            session, contract_id=contract_id, actor_user_id=actor.id, actor_role=actor.account_type
        )
        rows = (
            (
                await session.execute(
                    select(Review)
                    .where(Review.contract_id == contract_id)
                    .order_by(Review.created_at.asc())
                )
            )
            .scalars()
            .all()
        )
        await session.commit()
        return [_to_review_out(r) for r in rows]

    async def moderate_review(
        self,
        session: AsyncSession,
        *,
        review_id: uuid.UUID,
        payload: ReviewModerateRequest,
        admin_user: User,
        request_id: str | None = None,
        ip_address: str | None = None,
    ) -> ReviewResponse:
        """Admin moderation to flag or hide abusive reviews and recompute profile averages."""
        await set_actor_rls(session, user_id=admin_user.id, role="admin")
        review = (
            await session.execute(select(Review).where(Review.id == review_id).with_for_update())
        ).scalar_one_or_none()
        if review is None:
            raise NotFoundError("Review not found.", code="REVIEW_NOT_FOUND")
        old_status = review.moderated_status
        review.moderated_status = payload.moderated_status
        await session.flush()
        await self._recompute_profile_rating(session, reviewee_user_id=review.reviewee_user_id)
        await record_audit_log(
            session,
            actor_user_id=admin_user.id,
            actor_role=admin_user.account_type,
            action="review.moderated",
            entity_type="review",
            entity_id=review.id,
            before_state={"moderated_status": old_status},
            after_state={"moderated_status": review.moderated_status},
            request_id=request_id,
            ip_address=ip_address,
        )
        await session.refresh(review)
        out = _to_review_out(review)
        await session.commit()
        return out
