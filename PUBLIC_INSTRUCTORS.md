# Public instructors implementation and release report

12 December 2026 · El Mansour Academy

## Operating the feature

- Visitors open **محاضرونا** after Courses or visit `/instructors`. The new public pages default to Arabic and support `?lang=en`. Instructor-authored names, text and course content stay in their submitted language.
- Instructors open **Public Profile** at `/instructor?tab=public`. The initial form suggests the existing teaching name and biography. Saving creates a separate revision. Name, professional headline, specialization and short introduction are required for submission. The completion meter counts all 13 text fields plus the optional photo. The same profile component and catalog cards render private previews and public pages.
- Super Admins open `/control/teaching?tab=people`, filter by publication or review status, then follow the public profile column or the link in the existing instructor detail view. The URL is `/control/teaching/{id}?tab=public`. The reviewer compares the proposal to the approved version, including photos. Requesting changes or rejecting requires feedback. Review a pending proposal before editing it. To correct it directly, return it with feedback and submit a new version from the same screen.
- Approval replaces the approved revision. **Visibility must be switched on separately** for first publication. Existing live profiles stay visible while their owners draft or await review. A new approval on a visible profile is effective immediately. Settings can hide an approved profile at any time. Links and student counts are off by default.
- Featured profiles sort ahead of other directory entries. Within a group, lower numeric priority comes first, then the instructor ID. The homepage takes the first three eligible featured profiles after courses and omits the section when there are none. Founder status is a separate manual setting.
- The directory shows 12 entries per page. A specialization filter appears at four profiles with multiple fields. Name, field and skill search works even for a single instructor. Cards show up to three skills and a short introduction. Missing photos use initials. The design uses the existing Tajawal faces, cream and navy surfaces, orange actions, radii, shadows, catalog hero, navigation and footer. Courses retain catalog pricing and detail links. Learning, checkout, payments and accounting handlers were left in place.

## Data and access

Migration `0020_public_instructors` follows the custom SQL teaching migrations. It creates four tables and two views without backfilling, rewriting or publishing existing accounts. Composite foreign keys bind revisions, reserved slugs and portraits to the same teaching profile. Database triggers protect earlier text, decisions and photo bytes. The partial unique index allows at most one pending proposal per teacher.

| Relation | Responsibility |
| --- | --- |
| `teaching_public` | Publication pointer, controls, ordering, current slug and optimistic version |
| `teaching_bios` | Each draft or submission, timestamps, review outcome, reviewer, feedback, completion and portrait reference |
| `teaching_portraits` | Private WebP image and thumbnail, served only for a current eligible revision |
| `teaching_slugs` | Unique current and previous addresses. Another instructor cannot claim a previous slug |
| `teaching_directory` | Visible approved version for active teaching membership, including active verified linked student checks |
| `teaching_listed_courses` | Mapped, selling, versioned courses with both publication indicators set |

Public counts use distinct course IDs and distinct students with active or completed, non-revoked enrollments across those listed courses. They intentionally exclude inactive offerings. A profile visibility change does not change course availability or historical student access. Existing instructor suspension policy still stops sales. The catalog retains legacy unmapped course behavior and uses approved attribution for mapped instructors.

All edits use the existing teaching transaction. A locked settings row and version check serialize writes. The reviewer must identify the latest pending revision. Approval, slug reservation, pointer replacement, decision and audit entry commit together. The existing append-only `teaching_audit` records actor, time, teacher, action, old and new settings or revision identifiers. Review events reference immutable decisions containing feedback. This avoids copying profile text, links, images or credentials into audit payloads.

## Interfaces

| Request | Purpose |
| --- | --- |
| `GET /api/instructors?q=...&field=...&featured=1&page=1` | Optional filters, public entries, match count and available fields |
| `GET /api/instructors/{slug}` | Approved public information, permitted statistics and eligible course details |
| `GET /instructors/{slug}/photo?v={portrait}` | Current published photo. Append `&size=small` for the thumbnail |
| `POST /api/teaching` | Authenticated JSON actions below |

- `public.read` returns the scoped workspace, current version, latest proposal, approved snapshot, review history and feedback. History uses 20 entries per page. Only Super Admins receive the audit stream.
- `public.save` and `public.submit` take the current `version`, full `content` object and optional `image`. Omission keeps the latest photo and null removes it. The content allowlist and field limits are defined in `app/teaching/bio.ts`.
- `public.review` takes `version`, `revision`, `status` of `approved`, `changes` or `rejected`, and feedback. `public.settings` takes `version`, `slug`, `priority`, `visible`, `featured`, `founder`, `show_students` and `show_links`. Both require Super Admin access.
- Administrative calls include `context: "admin"` and `teacher`. The existing server verifies the active Super Admin session and production second factor. Ordinary callers use their instructor or linked student session. Supplying a teacher ID in self-service requests is rejected.

Public responses project explicitly selected fields. Queries use bound parameters. React escapes text and JSON-LD escapes angle brackets. External links require HTTPS, no credentials and appropriate professional domains. Uploaded JPEG, PNG and WebP files must be at most 350 KiB with both dimensions at least 96 px and at most 16 million pixels total. Sharp verifies format and decodability, rejects multiple pages and re-encodes to WebP at up to 800 and 240 px. Images are kept out of static storage. Draft previews use authenticated page data. The existing request limit, same-origin checks, rate limits, CSP, private response and no-index policies apply.

Profile pages emit canonical links, Open Graph and Twitter metadata and Person JSON-LD. The proxy checks the current slug before the loading boundary streams a response. Old slugs redirect with HTTP 307 only while eligible. Hidden profiles return 404. The dynamic sitemap lists current eligible slugs. Request-local memoization and uncached public responses prevent a cross-request stale profile cache. Existing third-party copies or an already open page cannot be recalled.

## File inventory

| Area | New files |
| --- | --- |
| Data | `drizzle-pg/0020_public_instructors.sql`, `app/teaching/bio.ts`, `app/teaching/public-profile.ts`, `app/instructors/data.ts` |
| Public routes | `app/api/instructors/route.ts`, `app/api/instructors/[slug]/route.ts`, `app/instructors/page.tsx`, `app/instructors/[slug]/page.tsx`, `app/instructors/[slug]/photo/route.ts`, `app/instructors/error.tsx` |
| Components | `app/instructors/person.tsx`, `app/instructors/people.module.css`, `app/instructors/field-select.tsx`, `app/instructors/featured.tsx`, `app/instructors/share.tsx`, `app/courses/course-card.tsx`, `app/teaching/profile-editor.tsx`, `app/teaching/profile-panel.tsx` |
| Verification and handover | `tests/public-instructors-http.test.mjs`, `PUBLIC_INSTRUCTORS.md` |

| Area | Modified files |
| --- | --- |
| Migration, verification and CI | `drizzle-pg/meta/_journal.json`, `scripts/db-check.mjs`, `package.json`, `.github/workflows/ci.yml`, `tests/teaching-http.test.mjs` |
| Access and moderation | `app/api/teaching/route.ts`, `app/teaching/portal.tsx`, `app/teaching/portal.css`, `app/teaching/reports.ts`, `app/control/(workspace)/teaching/[id]/page.tsx` |
| Public integration | `proxy.ts`, `app/sitemap.ts`, `app/api/content/route.ts`, `app/public-content.ts`, `app/page.tsx`, `app/home-client.tsx`, `app/site-header.tsx`, `app/student-header.tsx`, `app/site-footer.tsx`, `app/globals.css`, `app/courses/page.tsx`, `app/courses/[courseSlug]/page.tsx` |

## Verification

Local Windows production build with Node 24.24, PostgreSQL 17.12 on loopback, temporary test databases and headless Edge. No real instructor, live mail, payment or production data was used.

| Check | Result |
| --- | --- |
| Drizzle migrate and database check | Passed, 81 required relations plus migration history |
| Production build, TypeScript, ESLint, Git whitespace check | Passed |
| Node unit and database tests | 35 passed, including order commitment, enrollment, refunds, settlement, instructor revenue and historical access |
| Existing teaching, Campus and recruitment HTTP suites | 18 passed, including independent instructor sessions and the new self-service scope check |
| Public instructor HTTP and browser suite | 6 passed, including the parent lifecycle test. No skipped cases in the local runs |

The profile suite exercises eligibility, ordering, search, filters, course publication, duplicate students, upload rejection, permissions, review isolation, changed slugs, portraits, direct URLs, metadata and sitemap. Browser runs cover directory, populated and minimal profiles, both dashboard previews and an instructor submission followed by an administrative change request. Widths were 320, 375, 768, 1024, 1180 and 1366 CSS pixels. The tests check page overflow and run axe WCAG A/AA rules on the relevant main or teaching region. The existing invitation test intentionally simulates a mail delivery failure. A transient Next.js stream-close diagnostic occurred during a navigation run without a failed assertion.

To reproduce, set `CAMPUS_TEST_DATABASE_URL` to a disposable loopback PostgreSQL maintenance database with permission to create databases. Set `CAMPUS_BROWSER_PATH` to a compatible Chromium or Edge executable for browser coverage. Run `npm test`, `npm run build`, `npm run test:profiles:http`, `npm run test:teaching:http`, `npm run test:campus:http` and `npm run test:recruitment:http`. The profile HTTP suite is included in CI. Its browser subtest requires the browser environment variable.

## Deployment and rollback

1. Back up the target database, verify restore access and retain the prior build. Use the existing Node and PostgreSQL environment. No additional packages, image storage service or new secrets are required. Verify `DATABASE_URL`, `DATABASE_SSL`, `NEXT_PUBLIC_SITE_URL` and the existing production Super Admin TOTP configuration. Keep the canonical HTTPS domain correct at build and runtime.
2. Install with `npm ci`. Apply `npm run db:migrate` and `npm run db:check` before serving this build. The catalog and proxy depend on the new views. Build with `npm run build` and switch application workers using the normal deployment process. Keep the Node proxy active and preserve query strings on portrait requests.
3. Purge prior cached HTML, `/api/content` and sitemap responses if an upstream cache is present. Honor no-store and avoid proxy caching portraits, authenticated responses, redirects or 404s. Include private portraits and revision history in database backup and storage planning.
4. In staging, approve a consented profile, enable visibility, verify the homepage, metadata and real course linkage, then hide it and check that direct requests return 404. Repeat the publication steps in production only for authorized profiles.
5. For an individual issue disable visibility in instructor management. For application rollback switch to the previous compatible build, retain the additive tables and migration journal, and purge cached public responses. The older build predates the approved attribution controls and can show the previous teaching account names on courses. Review that behavior before rollback. Retain revision and audit history for a forward fix.

No production deployment or production migration was performed. Live CDN behavior, external social preview caches, device-native share sheets, physical mobile browsers and production-scale load were outside the local checks. Automated accessibility testing does not certify full screen-reader usability.
