# Architecture — El Mansour Academy Campus Ambassador Recruitment Platform

## 1. Overview & Design Principles

The Campus Ambassador Recruitment Platform is implemented as a modular, production-grade extension directly inside the existing **El Mansour Academy** Next.js 16 (App Router) + PostgreSQL + Drizzle ORM codebase.

Key architectural decisions:
- **Zero Duplicate Auth or User Systems**: Reuses `students`, `student_sessions`, `admins`, `admin_sessions`, PBKDF2-SHA256 (600,000 iterations), TOTP MFA for `super_admin`, and `audit_logs`.
- **Direct Integration with Existing Ambassador Operations**: Accepted candidates are provisioned directly into the existing `campus_profiles`, `campus_code_courses`, `campus_ledger`, and `campus_notices` tables so they immediately access `/ambassador/dashboard` and the academy's promo code checkout flow without rebuilding affiliate operations.
- **Zero Breaking Changes**: Existing `/ambassadors`, `/ambassadors/apply?invite=...`, `/ambassador/dashboard`, `/control/ambassadors`, and `CAMPUS_PUBLIC_URL` behaviors remain 100% backward-compatible with all existing tests.
- **Single Deployment Runtime, Multi-Host Routing**: Runs on the existing PM2 + PostgreSQL + Nginx VPS stack without adding extra services or exposing internal ports.

## 2. Subdomain & Routing Architecture

`proxy.ts` inspects the trusted host (`X-Forwarded-Host` when `TRUST_PROXY=true`, else `Host`) and routes traffic cleanly:

| Host | Env Var | Paths Served | Other GET/HEAD Paths |
| --- | --- | --- | --- |
| `elmansour.online` | `NEXT_PUBLIC_SITE_URL` | Full academy, `/ambassadors`, `/ambassadors/recruit/*`, `/ambassador/dashboard`, `/control/ambassadors/applications/*` | Standard academy routing |
| `ambassadorsform.elmansour.online` | `RECRUITMENT_PUBLIC_URL` | `/` → `/ambassadors/recruit`, `/apply` → `/ambassadors/recruit/apply`, `/status` → `/ambassadors/recruit/status`, `/activate` → `/ambassadors/recruit/activate`, `/privacy`, `/terms`, `/api/recruitment/*`, `/api/health` | `308` permanent redirect to `NEXT_PUBLIC_SITE_URL` |
| `ambassadors.elmansour.online` | `CAMPUS_PUBLIC_URL` | `/` → `/ambassadors` (program homepage) | `308` permanent redirect to `NEXT_PUBLIC_SITE_URL` |

## 3. Module Structure

```text
db/
  campus.ts              # Extended campus_profiles (ambassador_uid, level_id) & campus_universities (category, name_en, governorate, active)
  recruitment.ts         # Drizzle definitions for all 8 recruitment tables

drizzle-pg/
  0017_ambassador_recruitment.sql  # Additive PostgreSQL migration + Egyptian universities & levels seed

app/recruitment/
  constants.ts           # Bilingual options, status metadata, mindset questions, required agreements
  validation.ts          # Strict server-side & client-compatible payload validation + anti-bot checks
  scoring.ts             # 100-point rubric (provisional structured vs manual human scoring)
  lifecycle.ts           # Enforced 9-status transition state machine
  public-url.ts          # Subdomain host matching & canonical URL builders
  email.ts               # Bilingual Resend email templates with graceful degradation
  http.ts                # Bounded JSON reader & sanitized error mapper
  service.ts             # Transactional PostgreSQL services (submission, status, evaluation, provisioning, activation, export, retention)
  shell.tsx              # Bilingual RTL/LTR recruitment header, mobile drawer, and footer
  recruitment.css        # Brand-aligned styles reusing --navy, --cream, --orange-btn, Tajawal font

app/ambassadors/recruit/
  page.tsx               # Recruitment landing page (Hero, About, Benefits, How It Works, Who, Admin-configurable FAQ)
  apply/page.tsx         # 4-step application page (Server Component loading active universities & settings)
  apply/application-wizard.tsx  # Interactive 4-step form + privacy-safe draft recovery + Confirmation Page
  status/page.tsx        # Secure token-based status verification page
  activate/page.tsx      # One-time account activation & onboarding page for newly accepted applicants

app/control/(workspace)/ambassadors/applications/
  page.tsx               # Super Admin Recruitment Overview, KPIs, Charts, Filters, Table, Universities, Levels, Settings
  [id]/page.tsx          # Applicant Details, 100-Point Evaluation, Internal Notes, Status Transitions, Idempotent Provisioning, Timeline

app/api/recruitment/*        # Public recruitment REST APIs
app/api/admin/recruitment/*  # RBAC-protected Admin & Super Admin REST APIs
```

## 4. Security & Privacy Architecture

- **Role-Based Access Control (Least Privilege)**:
  - `super_admin` & `admin`: View applications, filter/search, edit evaluation scores, add internal notes, send notifications, export CSV, update non-acceptance workflow statuses, manage universities.
  - `super_admin` ONLY (with TOTP MFA in production): Accept & provision ambassadors (assigning promo codes, custom commission/discount rates, levels, eligible courses), update public program settings & commercial FAQ, configure ambassador levels, execute data retention purge.
  - `instructor`, `content_editor`, students, and anonymous callers: `401` / `403` blocked server-side.
- **Secure Status Verification (Anti-IDOR)**:
  - Reference numbers (`EMA-YYYY-XXXXXXXX`) are human-friendly identifiers ONLY and never unlock application data.
  - Status verification requires a 256-bit cryptographically random token (`statusToken`) stored strictly as a SHA-256 hash (`status_token_hash`), verified via `POST /api/recruitment/status` (keeping secrets out of URL query logs).
  - Internal admin notes, reviewer identities, and evaluation scores are never returned to applicants.
- **Privacy-Safe Draft Recovery**:
  - Client-side `sessionStorage` stores only non-sensitive academic/community/mindset draft fields and explicitly excludes `email`, `whatsapp`, and `fullName`. Consent checkboxes are never preselected or persisted.
- **Anti-Abuse & Input Hardening**:
  - `proxy.ts` enforces same-origin checks (`Sec-Fetch-Site`, `Origin`/`Referer`), strict nonce-based CSP, and body size caps.
  - Submission endpoint enforces per-IP rate limiting, honeypot field check, minimum fill-time guard, UUID idempotency keys, and PostgreSQL partial unique indexes preventing active duplicate submissions by email or WhatsApp.
  - CSV export neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR).
- **Idempotent Transactional Provisioning**:
  - Acceptance runs inside a single PostgreSQL transaction with `FOR UPDATE` row locking.
  - Existing verified student accounts are linked directly; applicants without accounts receive a SHA-256-hashed 14-day single-use activation link. Passwords are always chosen by the user and hashed with PBKDF2-SHA256 (600,000 iterations).
  - Repeated acceptance requests safely return the existing provisioned record without duplicating users, promo codes, or ledger rows.
