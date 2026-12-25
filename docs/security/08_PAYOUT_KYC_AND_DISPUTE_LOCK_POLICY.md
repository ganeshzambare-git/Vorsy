# 08 — Payout KYC and Dispute Lock Policy

**Status:** `IMPLEMENTED` (Verified via `test_refunds_payouts_disputes.py`)

## Explicit Payout Release Gates (`POST /api/v1/payouts/request`)
1. Caller must hold authenticated `freelancer` account owning the target `Contract`.
2. `FreelancerProfile.kyc_status == 'verified'` (`403 PAYOUT_KYC_REQUIRED`).
3. `FreelancerProfile.payout_ready == True` (`403 PAYOUT_ACCOUNT_NOT_READY`).
4. Target `Milestone.status == 'approved'` with a captured escrow `Payment` and zero existing active (`queued`, `processing`, `settled`) payouts (`409 PAYOUT_ALREADY_EXISTS`).
5. Mandatory `Idempotency-Key` header enforcing replay / `409 IDEMPOTENCY_CONFLICT` safety.

## BR-010 Active Dispute Lock
- Both `POST /api/v1/payouts/request` and `POST /api/v1/admin/payouts/{id}/settle` execute `_assert_no_active_dispute(...)`, rejecting payout creation or settlement (`409 PAYOUT_BLOCKED_BY_DISPUTE`) whenever any `open`, `under_review`, or `awaiting_evidence` dispute exists on the contract (`milestone_id IS NULL`) or target milestone.
- Once a payout reaches `settled`, opening a dispute on that milestone is blocked (`409 MILESTONE_ALREADY_RELEASED`).
