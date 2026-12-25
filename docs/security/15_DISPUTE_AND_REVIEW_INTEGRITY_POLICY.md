# 15 — Dispute and Review Integrity Policy

**Status:** `IMPLEMENTED` (Verified in `test_block22_finance_disputes_reviews.py` and `test_reviews_notifications_admin_rbac.py`)

## Dispute Integrity (`backend/app/services/dispute_service.py`)
- Only authenticated contract counterparties can file a dispute (`CONTRACT_PARTY` verification), locking contract/milestone status to `disputed` and freezing payouts (`BR-010`).
- **7-Day Evidence Window:** Filing opens `evidence_deadline_at = now + 7 days`; late evidence submissions fail with `409 EVIDENCE_WINDOW_EXPIRED`.
- **Clean-Only Evidence:** Attached files must belong to the uploader, use `entity_type = 'dispute'`, and satisfy `scan_status == 'clean'`.
- **Step-Up Resolution:** `finance:manage` or `support:manage` admins with valid 5m MFA resolve disputes atomically (`resolved_client`, `resolved_freelancer`, `resolved_split` capped to `net_escrow_minor`, or `closed`).

## BR-012 Mutual Blind Reviews (`backend/app/services/review_service.py`)
- Enforces approved 5-dimension scoring (`quality_of_work`, `communication`, `timeliness`, `professionalism`, `value_for_money` in `1..5`) + milestone approval/completion precondition.
- Counterparty reviews remain concealed for 14 days (`blind_window_ends_at`) until BOTH parties submit, preventing retaliatory rating manipulation; verified profile aggregates recompute only on published, visible (`moderated_status='visible'`) reviews.
