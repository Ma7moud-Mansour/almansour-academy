# Database Schema — Campus Ambassador Recruitment Platform

Migration: `drizzle-pg/0017_ambassador_recruitment.sql`
Drizzle Schema: `db/recruitment.ts` (extends `db/campus.ts` and references `db/schema.ts`)

## 1. Reused Existing Entities (No Duplication)

| Existing Table | Reuse Role |
| --- | --- |
| `students` | Verified academy user accounts linked on submission/acceptance or created during activation. |
| `student_sessions` | Standard session cookies issued upon ambassador account activation. |
| `admins` | Staff & Super Admin accounts performing reviews, evaluations, and provisioning. |
| `courses` | Eligible courses assigned to an ambassador's promotional code. |
| `campus_profiles` | Extended with nullable `ambassador_uid` (`UNIQUE`) and `level_id` (`FK -> ambassador_levels.id`). Holds active ambassador promo code, custom commission rate, custom discount, and status. |
| `campus_code_courses` | Maps promo codes to specific eligible courses. |
| `campus_ledger` | Opening wallet entry (`opening:<student_id>`) created idempotently on provisioning. |
| `campus_notices` | In-app notifications for linked student accounts. |
| `campus_universities` | Extended with `name_en`, `category` (`public|national|private|technological|institute`), `governorate`, and `active`. Seeded with 70+ Egyptian universities and institutes (`ON CONFLICT DO NOTHING`). |
| `audit_logs` | Records every administrative recruitment action (`recruitment_*`). |

## 2. New Recruitment Tables

### `ambassador_levels`
Configurable ambassador progression tiers (`campus_ambassador`, `senior_ambassador`, `campus_leader`, `university_manager`).
- `id` (PK), `slug` (UNIQUE), `name_ar`, `name_en`, `rank_order` (UNIQUE, `>= 1`)
- `default_commission_bps` (0–10000 nullable), `default_discount_bps` (0–10000 nullable)
- `requirements` (JSONB), `rewards` (JSONB), `responsibilities` (JSONB), `permissions` (JSONB)
- `requires_super_admin_approval` (boolean, default `true`), `active` (boolean)

### `ambassador_program_settings`
Singleton configuration row (`id = 1`, CHECK `id = 1`).
- `applications_open` (boolean, default `true`)
- `response_time_ar`, `response_time_en` (nullable — response time is never promised unless explicitly configured)
- `show_commission_rates_public`, `show_certificates_public`, `show_rewards_public` (booleans, default `false`)
- `faq_commissions_ar`, `faq_commissions_en`, `faq_payouts_ar`, `faq_payouts_en` (nullable admin-configurable FAQ answers)
- `privacy_notice_version`, `program_terms_version`
- `data_retention_days` (CHECK 30..3650, default 365)
- `updated_by` (`FK -> admins.id`), `updated_at`

### `ambassador_applications`
Core recruitment application record.
- `id` (PK), `reference_code` (UNIQUE), `status_token_hash` (UNIQUE SHA-256), `idempotency_key` (UUID UNIQUE)
- `student_id` (`FK -> students.id`), `university_id` (`FK -> campus_universities.id`)
- Personal & academic: `full_name`, `email`, `whatsapp`, `university_name`, `is_other_university`, `faculty`, `department`, `academic_year` (CHECK 6 valid values), `governorate`
- Community & reach: `is_group_admin`, `group_name`, `group_platform`, `group_member_count` (`>= 0`), `in_student_activity`, `activity_name`, `activity_role`, `estimated_reach` (CHECK 5 buckets), `marketing_channels` (`text[]`), `has_experience`, `experience_summary`, `social_links` (JSONB), `weekly_availability` (CHECK 4 buckets)
- Compliance: `agreements` (JSONB snapshot with version & timestamp), `locale`
- Lifecycle: `status` (CHECK 9 valid lifecycle statuses), `interview_scheduled_at`, `interview_notes`, `info_request_message`, `archived_at`, `retention_expires_at`
- Provisioning: `provisioned_at`, `provisioned_by` (`FK -> admins.id`), `ambassador_profile_student_id` (`FK -> campus_profiles.student_id`), `assigned_level_id` (`FK -> ambassador_levels.id`)
- **Duplicate Prevention Constraints**:
  - `ambassador_app_active_email_unique`: `UNIQUE (lower(email)) WHERE status NOT IN ('REJECTED','WITHDRAWN','ARCHIVED')`
  - `ambassador_app_active_whatsapp_unique`: `UNIQUE (whatsapp) WHERE status NOT IN ('REJECTED','WITHDRAWN','ARCHIVED')`
- **Indexes**: `status`, `university_name`, `academic_year`, `submitted_at`, `has_experience`, `student_id`.

### `ambassador_application_answers`
Normalized written responses for Step 3 mindset questions.
- `id` (PK), `application_id` (`FK -> ambassador_applications.id ON DELETE CASCADE`), `question_key`, `answer_text`
- `UNIQUE (application_id, question_key)`

### `ambassador_application_status_history`
Immutable timeline of every status transition.
- `id` (PK), `application_id` (`FK -> ambassador_applications.id ON DELETE CASCADE`), `previous_status`, `new_status`, `changed_by_admin_id` (`FK -> admins.id`), `reason`, `metadata` (JSONB), `created_at`
- Index: `(application_id, created_at)`

### `ambassador_evaluations`
100-point human-assisted scoring rubric (1:1 with `ambassador_applications`).
- `application_id` (PK, `FK -> ambassador_applications.id ON DELETE CASCADE`)
- Provisional structured scores: `provisional_reach_score` (0–30), `provisional_availability_score` (0–20), `provisional_experience_score` (0–10)
- Reviewer-verified & manual scores: `reach_score` (0–30), `marketing_score` (0–30 nullable), `availability_score` (0–20), `motivation_score` (0–10 nullable), `experience_score` (0–10)
- Summary: `total_score` (0–100), `manual_review_completed` (boolean), `classification` (`PENDING_REVIEW | STRONG_CANDIDATE | REQUIRES_REVIEW | LOWER_PRIORITY`), `reviewer_admin_id`, `reviewed_at`

### `ambassador_admin_notes`
Internal staff-only review notes (never returned by public APIs).
- `id` (PK), `application_id` (`FK -> ambassador_applications.id ON DELETE CASCADE`), `admin_id` (`FK -> admins.id`), `note`, `created_at`

### `ambassador_activation_invitations`
One-time hashed onboarding invitations for accepted applicants without a pre-existing verified student account.
- `id` (PK), `application_id` (UNIQUE `FK`), `email`, `token_hash` (UNIQUE SHA-256), `ambassador_uid` (UNIQUE), `promo_code` (UNIQUE)
- `level_id`, `custom_rate_bps` (0–10000), `discount_bps` (0–10000), `eligible_course_ids` (`integer[]`)
- `created_by_admin_id`, `expires_at`, `activated_at`, `activated_student_id` (`FK -> students.id`)

### `ambassador_notifications`
Delivery audit log for all recruitment notifications.
- `id` (PK), `application_id` (`FK`), `student_id` (`FK`), `channel` (`email | in_app`), `template`, `subject`, `body_preview`, `status` (`sent | failed | skipped`), `error_message`, `sent_by_admin_id`, `created_at`
