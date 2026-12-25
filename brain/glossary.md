# VORKSY Domain & Technical Glossary

- **VORKSY:** Multi-service freelancing marketplace connecting Clients and Freelancers across physical/onsite (`Electrical`, `Construction`, `Plumbing`, `Painting`, `Carpentry`, `Maintenance`) and remote categories.
- **`VRK-YYYY-NNNNN`:** Collision-free human-readable project reference generated via PostgreSQL sequence `project_ref_seq` (e.g., `VRK-2026-00001`).
- **Lifecycle States:** `DRAFT` (`draft`/`pending`), `UNDER_REVIEW` (`pending_review`/`pending`), `CHANGES_REQUESTED` (`draft`/`changes_requested`), `PUBLISHED` (`open`/`approved`), `IN_PROGRESS`, `CLOSED` (`completed`), `CANCELLED`, `EXPIRED`, `REJECTED`.
- **BR-001 (Material Edit Reversion):** Rule forcing any material change (title, scope, category, location, budget, skills, milestones, attachments) on a `PUBLISHED` project back to `UNDER_REVIEW` for moderator re-approval.
- **`share_phone_on_apply` / `share_address_on_apply`:** Client privacy flags (`false` by default) governing whether an applicant freelancer may view client phone or street address via backend DTO projection.
- **GSTIN:** 15-character Indian Goods and Services Tax Identification Number normalized and format-validated (`^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$`), distinct from live GST registry verification.
- **Quarantine / Clean / Rejected Prefixes:** S3 object prefixes (`quarantine/{user_id}/{upload_id}/`, `clean/...`, `rejected/...`); only `clean` objects passing ClamAV + EXIF/content checks may be downloaded via short-lived presigned GET.
- **EICAR:** Standard harmless antivirus test string used to verify malware detection pipelines safely.
- **`vorksy_app_rw` / `vorksy_migrator`:** Least-privilege runtime DML role (`NOBYPASSRLS`) vs schema-owning Alembic DDL role.
- **5 Admin Roles:** `super_admin`, `project_reviewer`, `user_manager`, `finance_manager`, `support_manager`.
- **Step-Up Authentication:** Five-minute TOTP verification window required on sensitive administrative operations (`assign_admin_role`).
