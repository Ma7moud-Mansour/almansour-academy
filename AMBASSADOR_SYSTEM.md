# El Mansour Campus Ambassadors

## Architecture and scope

This module runs inside the academy's Next.js App Router. It uses the existing PostgreSQL database, Drizzle migrations, student and admin sessions, course pricing, enrollments, audit log, Tajawal typeface and academy logo. The academy currently handles subscription payments through WhatsApp and staff verification. The program adds an order and reconciliation step to that workflow. **Staff must confirm the transfer in the receiving account before verifying an order.** The app does not move money.

| Entry point | Purpose |
| --- | --- |
| `/ambassadors` | Public program, terms, semester tiers and progressive earnings estimate |
| `/ambassadors/apply` | Application, review status and invitation acceptance |
| `/courses/[courseSlug]` | Course details with an inline promo field, price review and payment order for signed-in students |
| `/courses/[courseSlug]/checkout` | Student price review, payment order and WhatsApp handoff |
| `/ambassador/dashboard` | Personal referrals, performance, sales, ledger, withdrawals, kit, rankings, awards, notices, settings and support |
| `/control/ambassadors` | Program administration inside the existing control workspace |
| `/ambassadors/verify/[id]` | Public verification of an issued or revoked certificate |

Arabic is the default. Add `?lang=en` for English. The surrounding academy, its login and its control shell retain their existing Arabic UI. The site currently uses a light theme.

`app/campus` contains validation, exact financial arithmetic, transactional services, reports, shared components and labels. Route handlers authenticate the caller and validate inputs before invoking the services. Server-rendered pages read authorized data directly. Financial queries use parameterized postgres.js transactions. A separate driver pool for campus operations preserves native timestamp and JSON handling because Drizzle installs its own codecs. Allow up to 14 database connections per production app process across both pools, plus maintenance jobs.

## Database and initial setup

Use Node.js 22.13+ and PostgreSQL 15+. Set the database variables for the application and export them to the shell for database commands.

| Environment variable | Use |
| --- | --- |
| `DATABASE_URL`, `DATABASE_SSL` | Academy PostgreSQL connection and TLS mode |
| `NEXT_PUBLIC_SITE_URL` | Canonical HTTPS academy origin. Set before building for referral links and verification QR codes. |
| `CAMPUS_PUBLIC_URL` | Optional origin for the public program homepage, such as `https://ambassadors.elmansour.online`. Application, sign-in, dashboard and checkout use the academy origin. |
| `CAMPUS_PAYOUT_KEY` | 32 cryptographically random bytes encoded as base64. Required to submit and reveal payout destinations. Keep a protected backup separate from database backups. |
| `AUTH_CODE_SECRET`, `ADMIN_BOOTSTRAP_*` | Existing academy verification and first-manager setup |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Optional program status email. New student registration uses the academy's existing email verification. |
| `TRUST_PROXY` | Enable only behind a proxy that overwrites forwarded headers. |
| `CAMPUS_TEST_DATABASE_URL` | Test-only loopback PostgreSQL connection with permission to create disposable databases |
| `CAMPUS_BROWSER_PATH` | Optional path to a Chromium-family browser for browser tests |

Generate the payout key once with `openssl rand -base64 32`. Store it in the environment or a secret manager. Rotation requires re-encrypting existing destinations with the old and new keys.

```sh
npm ci
npm run db:migrate
npm run db:check
npm run dev
```

The additional schema lives in `db/campus.ts`. Migrations 0010–0014 add 18 tables, guarded ledger history, reward fulfillment, attribution snapshots and an index for unreleased commissions. Only the policy defaults and a link to the existing academy logo are inserted. The release creates no fictitious sales, universities or active semesters.

- `campus_settings`, `campus_semesters` and `campus_universities` hold policies, dates, tiers and the university/faculty directory.
- `campus_applications`, `campus_invites`, `campus_profiles`, `campus_code_courses` and `campus_clicks` handle identity, restrictions and referral sessions.
- `campus_orders`, `campus_refunds`, `campus_withdrawals` and `campus_ledger` store orders, receipt references and financial history.
- `campus_assets`, `campus_media`, `campus_rewards`, `campus_awards`, `campus_certificates` and `campus_notices` support marketing and participation.

Existing student, admin and course IDs are foreign keys. Financial history can prevent permanent deletion of referenced records. Use suspension or archiving where appropriate.

## Launch configuration

1. Sign in at `/control/login` as an admin or super-admin. Open **Campus ambassadors → Policies & semesters**.
2. Create a semester, set its dates and activate it. Dates use Cairo time. The start is inclusive and the end is exclusive. One campaign can be active at a time. Activating another immediately deactivates the previous one. Close out pending orders before switching.
3. Check the default discount, attribution window, hold, payout minimum, payout cycle, optional bank transfer and certificate threshold. Set actual course prices and publication status in the existing course editor.
4. Review applications or generate invitations. Configure individual codes, eligible course IDs, university restrictions, expiration, usage caps and rate overrides as needed.
5. Publish materials, announcements and milestone rewards. Set up a scheduled release task on the same database, for example hourly using `npm run campus:release`. Opening the portal or requesting a payout also releases matured funds.

The 600 EGP reference price initializes the public calculator and appears as an optional suggestion in the course editor. Actual orders use the course price after any active catalog discount. The ambassador discount then applies to that amount. With the default 15% discount, a 600 EGP course costs 510 EGP. The initial hold is 14 days, the referral window is 30 days, the withdrawal minimum is 200 EGP, and the manual payout cycle is 14 days.

## Accounts, permissions and onboarding

- Students use their existing accounts. Applications take identity and academic information from the signed-in profile, add WhatsApp, channels, motivation and optional experience and social profiles, and record acceptance of program terms.
- Staff can review a submitted application, waitlist, approve or reject it. Approval provisions a unique code, Bronze progression, an opening ledger entry and a notification. A manager can alternatively generate a single-use link bound to the student's email address. Deliver that link privately. It expires after seven days. Acceptance with the matching signed-in account completes onboarding.
- Active ambassadors see their own finances and referrals. The leaderboard is opt-in and displays name, campus and sales. Leaders see counts for their assigned university. Leadership grants no commission share or access to other ambassadors' finances.
- Only `admin` and `super_admin` may run program operations. Instructors and content editors cannot reconcile payments or access the private control workspace. Sensitive operations require a reason and produce an entry in the academy audit log.

## Attribution and payment reconciliation

A visit to `/?ref=CODE` or `/courses/slug?ref=CODE` records a click and stores an opaque, expiring HTTP-only cookie. A valid explicit code takes precedence. An invalid explicit code produces an error. Ineligible passive referrals fall back to the public course price. A click creates no commission.

Checkout verifies course availability, the active semester, ambassador and code status, self-referrals, expiry, eligible courses, campus restrictions and usage caps. Open valid orders reserve code uses. Once verified, a use counts toward the cap even after a refund. A confirmed purchase belongs to at most one ambassador. Conversion measures unique recorded clicks associated with qualifying orders, divided by recorded clicks.

1. The student reviews the server price and creates a payment order. Its validity ends after 24 hours or at the end of its semester, whichever comes first. Explicit replacement cancels the previous unpaid order. Each order preserves its price, code, linked click where applicable and ambassador.
2. The student uses the academy WhatsApp link to coordinate payment and supplies the order number. Staff verify the receipt, amount and student against the actual receiving account.
3. In **Orders & refunds**, enter the exact received amount and unique external reference. Enrollment, verification, progressive commission, ledger posting, milestones and notices commit together. Existing standalone admin course grants remain independent of commissions.
4. Cancel invalid unpaid orders. For a fraudulent or reversed payment, suspend the account if appropriate and record the reversal against the verified order. Paid funds, disputed receipts and expired orders require staff reconciliation.

The quoted discount is fixed for the life of the order. The commission and hold use settings at verification. An inactive ambassador or a closed campaign blocks verification. Repeated verification with the same receipt cannot grant access or post another commission.

## Commissions and ledger

All financial inputs are EGP decimal strings with at most two decimal places. Amounts are stored as integer piasters, rates as basis points. Proportions use integer arithmetic with half-up rounding. The order contains one eligible course. Staff enter only the course amount, excluding any separate charges.

| Qualifying semester sale | Tier | Rate | Commission on 510 EGP | Academy share |
| --- | --- | --- | --- | --- |
| 1–9 | Bronze | 10% | 51.00 | 459.00 |
| 10–24 | Silver | 15% | 76.50 | 433.50 |
| 25–49 | Gold | 20% | 102.00 | 408.00 |
| 50+ | Diamond | 25% | 127.50 | 382.50 |

Progression counts verified sales with a positive remaining paid amount in the semester. The threshold sale earns the new rate. A custom agreement overrides the rate. A new semester starts a fresh count. Recorded rates, amounts and historical awards remain attached to their original transactions.

The ledger stores signed changes to pending, available, reserved and withdrawn funds. Balances are sums of entries. An update/delete trigger protects posted entries. Buyer, profile and order locks serialize concurrent mutations. Unique receipt, event, request and award keys guard against duplicate posting. A failed transaction rolls back all its changes. The release job moves the remaining commission from pending to available once the hold expires.

## Refunds and adjustments

Record each actual refund with its own reference and incremental amount. The reversal is the difference between the rounded cumulative proportional reversal and the amount already reversed. This avoids rounding drift over several partial refunds. Before release, the reversal reduces pending funds. After release, it reduces available funds. An overdraft blocks further payout processing until resolved. A full refund cancels purchase-based access when no later qualifying purchase supersedes it. Separately granted admin access is preserved.

Full refunds reduce future progression. Partial refunds retain one qualifying sale. Staff can post reasoned credits and debits through **Wallet & withdrawals**. Use offsetting entries to correct errors. Review any already granted discretionary awards or certificates separately.

## Withdrawals

The student confirms the amount and destination. Supported destinations are InstaPay addresses, Vodafone Cash numbers and optionally Egyptian bank IBANs. AES-256-GCM encrypts the destination. Histories show a mask. A manager must provide an audit reason to reveal the destination.

The request atomically moves available funds to reserved. Staff approve it, mark it processing, make the transfer externally, then record the unique payout reference and a private proof-document reference or URL. Payment moves reserved funds to withdrawn. Rejection releases reserved funds. Students may cancel a pending request. Check the receiving details, account eligibility and outstanding reversals before transferring. Reconcile ambiguous transfers before retrying or rejecting a request.

## Marketing, rewards and certificates

Managers can publish course-specific assets, text templates and campaigns. Templates substitute `{code}` and `{link}`. Uploaded JPEG, PNG and WebP images are size-limited, decoded and re-encoded as WebP. Larger resources and videos use HTTPS links. The kit supports filters, preview, copy and download. External download behavior depends on the hosting service.

Milestones at 1, 10, 25, 50 and 100 sales are recorded once per semester. Configurable rewards can unlock course access. Staff fulfill cash bonuses and leader promotions after enough qualifying sales have passed the hold. The system snapshots the promised benefits and prevents duplicate fulfillment. Managers assign Campus Champion, Founding Ambassador and Top Performer distinctions. Certificates require a configurable threshold, initially 10 sales. Regeneration invalidates the old verification ID. Revocation changes the public verification result.

## API

| Method and path | Allowed actions or response |
| --- | --- |
| `POST /api/campus` | Signed-in student actions `apply`, `quote`, `order`, `withdraw`, `cancel`, `privacy` |
| `POST /api/admin/campus` | Manager actions `invite`, `review`, `profile`, `semester`, `policy`, `university`, `confirm`, `voidOrder`, `refund`, `adjust`, `withdrawal`, `destination`, `asset`, `removeAsset`, `reward`, `fulfill`, `award`, `certificate`, `revoke` |
| `GET /api/campus/ref` | Link capture and redirect |
| `GET /api/campus/qr` | Private referral PNG with optional course slug |
| `GET /api/campus/media/[id]` | Authorized access to uploaded images |
| `GET /api/campus/report` | Streamed CSV of sales or ledger. Sales filters include course, semester, status and dates. `scope=admin` requires manager authorization. |

POST requests use JSON and the existing session cookie. Admin calls require `reason`. Withdrawals and adjustments require a UUID `key`. A price quote returns piasters. Order creation requires the quoted `expected` total and optionally the existing order ID in `replacing`. The server recalculates all amounts. Sales exports omit buyer details.

## Security and operational limits

The existing same-origin API checks and CSP remain in force. Campus writes enforce JSON size limits and rate limits. No destination, receipt or contact data is shared on the leaderboard. Managers see click spikes of at least 50 in an hour for review. Shared networks alone do not trigger suspension. Rate limits are per process. Deployments with multiple workers need a shared limiter for a global limit.

Staff are the trusted verifiers for incoming payments, refunds, outgoing transfers and dispute decisions. The configured payout cycle is an operational schedule. External transfers, provider webhooks, Fawry integration and automatic dispute feeds are outside the current academy infrastructure. In-app notices are primary. Optional status emails are sent after commit and have no durable retry queue. Marketing files and payout evidence stored elsewhere require appropriate permissions at the host. Keep proof references private.

## Verification and deployment

```sh
npm test
npm run build
npm run test:campus:http
npm run db:check
npm run campus:release
```

Set `CAMPUS_TEST_DATABASE_URL` for PostgreSQL integration and HTTP tests. The suites create uniquely named databases, run migrations, seed synthetic accounts and remove only their own test databases. The browser suite also requires `CAMPUS_BROWSER_PATH`. CI runs the database suite and production HTTP tests.

### Local verification results

Verified on 5 December 2026 with Node.js 24, PostgreSQL 16 and headless Microsoft Edge. All 22 unit/database tests and all 5 production HTTP/browser tests passed, including the parent test cases. TypeScript, ESLint, the Next.js production build, migrations and the 45-table database check passed. The release command completed on an empty database. The database suite exercised release against funded test wallets.

Tests covered the seven rate boundaries, 50 parallel confirmations, competing capped orders, duplicate receipts, holding periods, partial and post-payout refunds, enrollment, wallet reservation, award fulfillment, role checks, file access and certificate revocation. Browser checks covered both landing-page directions, keyboard focus, 360/390/768/1366 px layouts, mobile navigation, price review, order creation and invitation acceptance. Automated axe checks passed on the tested landing, overview, withdrawal, checkout and invitation views. Live transfers, external email delivery and production infrastructure require separate operational verification.

### Release procedure

Release only after production approval. Back up the database and payout key separately. Check the existing migration history first. Legacy academy migration 0007 is destructive on older schemas. For an academy already on 0009, only 0010–0014 are new. Rehearse on staging, apply the migrations before starting the updated app, run the schema check, verify academy health, configure a semester and schedule the release task. Use the existing Hostinger deployment procedure in `README.md`. For rollback, deactivate the semester, pause new transfers and restore the earlier application build while retaining financial history.
