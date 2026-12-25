# 09 — File Upload Quarantine and Anti-Malware Policy

**Status:** `IMPLEMENTED` (`InMemoryObjectStorageBackend` & EICAR stub tested; live `clamd` daemon & live S3 bucket `PARTIALLY IMPLEMENTED / BLOCKED` awaiting Docker/AWS runtime)

## Pipeline (`backend/app/services/storage_service.py`, `backend/app/workers/upload_scan_worker.py`)
1. **Presign (`POST /api/v1/uploads/presign`):** Validates allowed `entity_type`, MIME allowlist (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), and size ceilings (`10 MiB` images, `15 MiB` PDFs); issues short-lived S3 `PUT` URL targeting private `quarantine/` prefix only (`scan_status = 'pending'`).
2. **Completion & Async Scan (`POST /api/v1/uploads/{id}/complete`):** Verifies object size and enqueues `vorksy.uploads.scan_attachment`.
3. **Inspection & Sanitization:** Executes ClamAV stream scan (`EICAR` moved to `rejected/`, `scan_status = 'infected'`), verifies true magic bytes (`filetype`) + pixel dimension ceilings (`<= 8192px`), and strips image EXIF/metadata via Pillow re-encoding before promoting to `clean/`.
4. **Fail-Closed Guarantee:** Scanner errors or timeouts set `scan_status = 'failed'` — never `clean`. Previews/downloads (`/uploads/{id}/download`) strictly require `scan_status == 'clean'` and authorized ownership/visibility.
