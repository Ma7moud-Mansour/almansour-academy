# API Documentation — Campus Ambassador Recruitment Platform

All write endpoints enforce same-origin checks (`proxy.ts`), JSON content-type validation, payload size limits (`128 KB`), rate limiting, and parameterized PostgreSQL queries. Responses include `Cache-Control: no-store` on all sensitive endpoints.

## 1. Public Recruitment APIs

Accessible on both `https://ambassadorsform.elmansour.online` and `https://elmansour.online`.

### `GET /api/recruitment/settings`
Returns public, admin-configured recruitment settings (no internal data or secrets).

- **Response `200`**:
```json
{
  "ok": true,
  "settings": {
    "applicationsOpen": true,
    "responseTimeAr": null,
    "responseTimeEn": null,
    "showCommissionRatesPublic": false,
    "showCertificatesPublic": false,
    "showRewardsPublic": false,
    "faqCommissionsAr": null,
    "faqCommissionsEn": null,
    "faqPayoutsAr": null,
    "faqPayoutsEn": null,
    "privacyNoticeVersion": "2026-v1",
    "programTermsVersion": "2026-v1"
  }
}
```

### `GET /api/recruitment/universities?search=...`
Lists active Egyptian public, national, private, technological universities, and higher institutes along with their faculties.

- **Response `200`**: `{ "ok": true, "universities": [{ "id": 1, "name": "...", "nameEn": "...", "category": "public", "governorate": "...", "faculties": ["..."], "active": true }] }`

### `POST /api/recruitment/apply`
Submits a validated 4-step campus ambassador application. Rate-limited (`8 requests / 10 minutes / IP`).

- **Body**: JSON containing `idempotencyKey` (optional UUID), `locale` (`"ar" | "en"`), `website` (honeypot — must be empty), Step 1 personal/university fields, Step 2 community/reach fields, Step 3 `answers` (`why_ambassador`, `promote_programming_course`, `handle_price_objection`, `needed_subjects`) & `weeklyAvailability`, and Step 4 `agreements` (all 7 booleans must be `true`).
- **Responses**:
  - `201`: `{ "ok": true, "referenceCode": "EMA-2026-...", "firstName": "...", "status": "SUBMITTED", "statusToken": "...", "emailDelivery": "sent|skipped|failed", "responseTimeAr": null, "responseTimeEn": null }`
  - `400`: Validation error with `fieldErrors` map.
  - `403`: Applications currently closed.
  - `409`: Active duplicate application already exists for email or WhatsApp.
  - `429`: Rate limit exceeded.

### `POST /api/recruitment/status`
Verifies application status using the applicant's private status token (never predictable reference numbers alone). Rate-limited (`20 requests / minute / IP`).

- **Body**: `{ "token": "<private_status_token>" }`
- **Responses**:
  - `200`: Safe applicant status summary, timeline milestones, interview schedule / info request message (if applicable), and promo code (only when `ACCEPTED`). Never exposes internal admin notes or evaluation scores.
  - `404`: Token unrecognized.

### `POST /api/recruitment/activate`
Validates a one-time activation token (`mode: "lookup"`) or completes account activation and issues an `HttpOnly` `student_session` cookie. Rate-limited (`10 requests / 10 minutes / IP`).

- **Body (Activate)**: `{ "token": "<activation_token>", "password": "<8-128 chars>" }`
- **Responses**:
  - `200`: `{ "ok": true, "promoCode": "...", "ambassadorUid": "AMB-...", "redirectUrl": "/ambassador/dashboard" }` + `Set-Cookie: student_session=...`
  - `400` / `404` / `409` (already activated) / `410` (expired).

---

## 2. Admin & Super Admin Recruitment APIs

Require an active `admin_session` cookie (and `admin_factor` TOTP cookie for `super_admin` in production).

### `GET /api/admin/recruitment/applications`
- **Roles**: `super_admin`, `admin`
- **Query Params**: `search`, `university`, `academicYear`, `hasExperience` (`yes|no`), `status`, `dateFrom` (`YYYY-MM-DD`), `dateTo` (`YYYY-MM-DD`), `sortBy` (`submitted_at|total_score|full_name|university_name|status`), `sortDir` (`asc|desc`), `page`, `pageSize` (max 100), `includeOverview` (`true|false`).
- **Response `200`**: Paginated `items`, `pagination`, and optional `overview` KPIs & charts.

### `GET /api/admin/recruitment/applications/[id]`
- **Roles**: `super_admin`, `admin`
- **Response `200`**: Full application record, written answers, evaluation breakdown, internal notes, status history, notification log, activation invitation state, active ambassador levels, and courses list.

### `PATCH /api/admin/recruitment/applications/[id]/status`
- **Roles**: `super_admin`, `admin`
- **Body**: `{ "status": "UNDER_REVIEW | SHORTLISTED | ADDITIONAL_INFORMATION_REQUIRED | INTERVIEW_REQUIRED | REJECTED | WITHDRAWN | ARCHIVED", "reason": "...", "infoRequestMessage": "...", "interviewScheduledAt": "<ISO>", "interviewNotes": "...", "notifyApplicant": true }`
- **Validation**: Enforces `VALID_STATUS_TRANSITIONS` server-side. Rejects `ACCEPTED` (must use `/accept`). Records `ambassador_application_status_history` and `audit_logs`.

### `POST /api/admin/recruitment/applications/[id]/accept`
- **Roles**: `super_admin` ONLY
- **Body**: `{ "promoCode": "OPTIONAL_CODE", "commissionRatePercent": "15", "discountPercent": "10", "levelId": 1, "eligibleCourseIds": [1, 2], "reason": "..." }`
- **Behavior**: Transactional & idempotent. Links existing verified student account or issues a 14-day single-use activation invitation. Reserves unique promo code & `ambassador_uid`, creates `campus_profiles` + `campus_code_courses` + opening `campus_ledger` (when linked), logs audit & sends onboarding email.
- **Responses**: `200` (including `alreadyProvisioned` flag and one-time `activationUrl` when applicable), `403` (non-super_admin), `409` (invalid state or duplicate promo code).

### `PUT /api/admin/recruitment/applications/[id]/evaluation`
- **Roles**: `super_admin`, `admin`
- **Body**: `{ "reachScore": 0..30, "marketingScore": 0..30 | null, "availabilityScore": 0..20, "motivationScore": 0..10 | null, "experienceScore": 0..10 }`
- **Behavior**: Recomputes `totalScore`, `manualReviewCompleted`, and `classification` (`PENDING_REVIEW`, `STRONG_CANDIDATE`, `REQUIRES_REVIEW`, `LOWER_PRIORITY`). Never auto-accepts or auto-rejects.

### `POST /api/admin/recruitment/applications/[id]/notes`
- **Roles**: `super_admin`, `admin`
- **Body**: `{ "note": "..." }` — Stores internal-only note + audit entry.

### `POST /api/admin/recruitment/applications/[id]/notify`
- **Roles**: `super_admin`, `admin`
- **Body**: `{ "subject": "...", "message": "..." }` — Sends email (if Resend configured) + in-app `campus_notices` (if linked) and logs delivery outcome in `ambassador_notifications`.

### `GET /api/admin/recruitment/export`
- **Roles**: `super_admin`, `admin`
- **Query Params**: Same filter params as listing endpoint.
- **Response `200`**: `text/csv; charset=utf-8` (UTF-8 BOM for Excel) with formula-injection neutralization and audit log entry.

### `GET / PUT / DELETE /api/admin/recruitment/settings`
- **GET**: `super_admin`, `admin`
- **PUT** (`super_admin` ONLY): Updates `ambassador_program_settings` (open/closed toggle, optional response times, public claim toggles, commission & payout FAQs, data retention days).
- **DELETE** (`super_admin` ONLY): Executes retention purge of `REJECTED`/`WITHDRAWN`/`ARCHIVED` applications past `retention_expires_at`.

### `GET / POST /api/admin/recruitment/universities`
- **Roles**: `super_admin`, `admin`
- **POST**: Creates or updates a university entry in `campus_universities` (Arabic/English name, category, governorate, faculties array, active flag).

### `GET / PUT /api/admin/recruitment/levels`
- **GET**: `super_admin`, `admin`
- **PUT** (`super_admin` ONLY): Updates configurable ambassador progression levels (`ambassador_levels`).
