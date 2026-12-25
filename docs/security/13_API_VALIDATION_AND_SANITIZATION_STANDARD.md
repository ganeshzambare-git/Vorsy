# 13 — API Validation and Sanitization Standard

**Status:** `IMPLEMENTED` (Verified across backend Pydantic schemas and exception handler tests)

## Input Boundaries (`backend/app/schemas/*.py`, `backend/app/exceptions/handlers.py`)
- All write request models inherit `ConfigDict(extra="forbid", str_strip_whitespace=True)` rejecting unexpected payload attributes (`422`).
- Permitted free-text fields (`description`, `comment`, `resolution_notes`, `bio`) pass through `nh3.clean(...)` stripping `<script>`, event handlers, and unsafe tags.
- Portfolio and profile external links validate URLs via `urllib.parse.urlparse`, allowing `http`/`https` schemes exclusively (`javascript:`/`data:` rejected).
- Indian GSTIN inputs normalize uppercase formatting and validate 15-character checksum regex (`test_block13_workflows`).
- Project edits enforce optimistic concurrency via `expected_version` (`409 VERSION_CONFLICT`), centralized 14-transition `state_machines.py`, and **BR-001** material-edit reversion (`PUBLISHED -> UNDER_REVIEW`).
- `handlers.py` converts Pydantic v2 `RequestValidationError` error dictionaries into JSON-safe strings without leaking internal stack traces.
