import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { admins, students } from "./schema";
import { campusProfiles, campusUniversities } from "./campus";

const time = (name: string) => timestamp(name, { withTimezone: true });

export const ambassadorLevels = pgTable(
  "ambassador_levels",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    nameAr: text("name_ar").notNull(),
    nameEn: text("name_en").notNull(),
    rankOrder: integer("rank_order").notNull().unique(),
    defaultCommissionBps: integer("default_commission_bps"),
    defaultDiscountBps: integer("default_discount_bps"),
    requirements: jsonb("requirements")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    rewards: jsonb("rewards")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    responsibilities: jsonb("responsibilities")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    permissions: jsonb("permissions")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    requiresSuperAdminApproval: boolean("requires_super_admin_approval")
      .notNull()
      .default(true),
    active: boolean("active").notNull().default(true),
    createdAt: time("created_at").notNull().defaultNow(),
    updatedAt: time("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "ambassador_levels_bps_bounds",
      sql`(${t.defaultCommissionBps} is null or ${t.defaultCommissionBps} between 0 and 10000) and (${t.defaultDiscountBps} is null or ${t.defaultDiscountBps} between 0 and 10000) and ${t.rankOrder} >= 1`,
    ),
  ],
);

export const ambassadorProgramSettings = pgTable(
  "ambassador_program_settings",
  {
    id: integer("id").primaryKey().default(1),
    applicationsOpen: boolean("applications_open").notNull().default(true),
    responseTimeAr: text("response_time_ar"),
    responseTimeEn: text("response_time_en"),
    showCommissionRatesPublic: boolean("show_commission_rates_public")
      .notNull()
      .default(false),
    showCertificatesPublic: boolean("show_certificates_public")
      .notNull()
      .default(false),
    showRewardsPublic: boolean("show_rewards_public").notNull().default(false),
    faqCommissionsAr: text("faq_commissions_ar"),
    faqCommissionsEn: text("faq_commissions_en"),
    faqPayoutsAr: text("faq_payouts_ar"),
    faqPayoutsEn: text("faq_payouts_en"),
    privacyNoticeVersion: text("privacy_notice_version")
      .notNull()
      .default("2026-v1"),
    programTermsVersion: text("program_terms_version")
      .notNull()
      .default("2026-v1"),
    dataRetentionDays: integer("data_retention_days").notNull().default(365),
    updatedBy: integer("updated_by").references(() => admins.id, {
      onDelete: "set null",
    }),
    updatedAt: time("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "ambassador_program_settings_singleton",
      sql`${t.id} = 1 and ${t.dataRetentionDays} between 30 and 3650`,
    ),
  ],
);

export const ambassadorApplications = pgTable(
  "ambassador_applications",
  {
    id: serial("id").primaryKey(),
    referenceCode: text("reference_code").notNull().unique(),
    statusTokenHash: text("status_token_hash").notNull().unique(),
    idempotencyKey: uuid("idempotency_key").unique(),
    studentId: integer("student_id").references(() => students.id, {
      onDelete: "set null",
    }),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    whatsapp: varchar("whatsapp", { length: 24 }).notNull(),
    universityId: integer("university_id").references(
      () => campusUniversities.id,
      { onDelete: "set null" },
    ),
    universityName: varchar("university_name", { length: 180 }).notNull(),
    isOtherUniversity: boolean("is_other_university").notNull().default(false),
    faculty: varchar("faculty", { length: 180 }).notNull(),
    department: varchar("department", { length: 180 }),
    academicYear: text("academic_year").notNull(),
    governorate: varchar("governorate", { length: 100 }),
    isGroupAdmin: boolean("is_group_admin").notNull().default(false),
    groupName: varchar("group_name", { length: 200 }),
    groupPlatform: varchar("group_platform", { length: 80 }),
    groupMemberCount: integer("group_member_count"),
    inStudentActivity: boolean("in_student_activity").notNull().default(false),
    activityName: varchar("activity_name", { length: 200 }),
    activityRole: varchar("activity_role", { length: 120 }),
    estimatedReach: text("estimated_reach").notNull(),
    marketingChannels: text("marketing_channels").array().notNull(),
    hasExperience: boolean("has_experience").notNull().default(false),
    experienceSummary: text("experience_summary"),
    socialLinks: jsonb("social_links")
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    weeklyAvailability: text("weekly_availability").notNull(),
    agreements: jsonb("agreements")
      .$type<Record<string, unknown>>()
      .notNull(),
    locale: text("locale").notNull().default("ar"),
    status: text("status").notNull().default("SUBMITTED"),
    interviewScheduledAt: time("interview_scheduled_at"),
    interviewNotes: text("interview_notes"),
    infoRequestMessage: text("info_request_message"),
    archivedAt: time("archived_at"),
    retentionExpiresAt: time("retention_expires_at"),
    provisionedAt: time("provisioned_at"),
    provisionedBy: integer("provisioned_by").references(() => admins.id, {
      onDelete: "set null",
    }),
    ambassadorProfileStudentId: integer(
      "ambassador_profile_student_id",
    ).references(() => campusProfiles.studentId, { onDelete: "set null" }),
    assignedLevelId: integer("assigned_level_id").references(
      () => ambassadorLevels.id,
      { onDelete: "set null" },
    ),
    submittedAt: time("submitted_at").notNull().defaultNow(),
    updatedAt: time("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "ambassador_applications_status_valid",
      sql`${t.status} in ('SUBMITTED','UNDER_REVIEW','SHORTLISTED','ADDITIONAL_INFORMATION_REQUIRED','INTERVIEW_REQUIRED','ACCEPTED','REJECTED','WITHDRAWN','ARCHIVED')`,
    ),
    check(
      "ambassador_applications_academic_year_valid",
      sql`${t.academicYear} in ('foundation','year_1','year_2','year_3','year_4','year_5_plus')`,
    ),
    check(
      "ambassador_applications_reach_valid",
      sql`${t.estimatedReach} in ('under_50','50_100','101_300','301_500','over_500')`,
    ),
    check(
      "ambassador_applications_availability_valid",
      sql`${t.weeklyAvailability} in ('under_2h','2_4h','5_7h','8h_plus')`,
    ),
    check(
      "ambassador_applications_group_members_valid",
      sql`${t.groupMemberCount} is null or ${t.groupMemberCount} >= 0`,
    ),
    uniqueIndex("ambassador_app_active_email_unique")
      .on(sql`lower(${t.email})`)
      .where(sql`${t.status} not in ('REJECTED','WITHDRAWN','ARCHIVED')`),
    uniqueIndex("ambassador_app_active_whatsapp_unique")
      .on(t.whatsapp)
      .where(sql`${t.status} not in ('REJECTED','WITHDRAWN','ARCHIVED')`),
    index("ambassador_app_status_idx").on(t.status),
    index("ambassador_app_university_idx").on(t.universityName),
    index("ambassador_app_year_idx").on(t.academicYear),
    index("ambassador_app_submitted_idx").on(t.submittedAt),
    index("ambassador_app_experience_idx").on(t.hasExperience),
    index("ambassador_app_student_idx").on(t.studentId),
  ],
);

export const ambassadorApplicationAnswers = pgTable(
  "ambassador_application_answers",
  {
    id: serial("id").primaryKey(),
    applicationId: integer("application_id")
      .notNull()
      .references(() => ambassadorApplications.id, { onDelete: "cascade" }),
    questionKey: text("question_key").notNull(),
    answerText: text("answer_text").notNull(),
    createdAt: time("created_at").notNull().defaultNow(),
    updatedAt: time("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("ambassador_app_answers_unique").on(
      t.applicationId,
      t.questionKey,
    ),
    index("ambassador_app_answers_app_idx").on(t.applicationId),
  ],
);

export const ambassadorApplicationStatusHistory = pgTable(
  "ambassador_application_status_history",
  {
    id: serial("id").primaryKey(),
    applicationId: integer("application_id")
      .notNull()
      .references(() => ambassadorApplications.id, { onDelete: "cascade" }),
    previousStatus: text("previous_status"),
    newStatus: text("new_status").notNull(),
    changedByAdminId: integer("changed_by_admin_id").references(
      () => admins.id,
      { onDelete: "set null" },
    ),
    reason: text("reason"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("ambassador_status_history_app_idx").on(t.applicationId, t.createdAt),
  ],
);

export const ambassadorEvaluations = pgTable(
  "ambassador_evaluations",
  {
    applicationId: integer("application_id")
      .primaryKey()
      .references(() => ambassadorApplications.id, { onDelete: "cascade" }),
    provisionalReachScore: integer("provisional_reach_score")
      .notNull()
      .default(0),
    provisionalAvailabilityScore: integer("provisional_availability_score")
      .notNull()
      .default(0),
    provisionalExperienceScore: integer("provisional_experience_score")
      .notNull()
      .default(0),
    reachScore: integer("reach_score").notNull().default(0),
    marketingScore: integer("marketing_score"),
    availabilityScore: integer("availability_score").notNull().default(0),
    motivationScore: integer("motivation_score"),
    experienceScore: integer("experience_score").notNull().default(0),
    totalScore: integer("total_score").notNull().default(0),
    manualReviewCompleted: boolean("manual_review_completed")
      .notNull()
      .default(false),
    classification: text("classification").notNull().default("PENDING_REVIEW"),
    reviewerAdminId: integer("reviewer_admin_id").references(() => admins.id, {
      onDelete: "set null",
    }),
    reviewedAt: time("reviewed_at"),
    updatedAt: time("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "ambassador_eval_bounds",
      sql`${t.provisionalReachScore} between 0 and 30 and ${t.provisionalAvailabilityScore} between 0 and 20 and ${t.provisionalExperienceScore} between 0 and 10 and ${t.reachScore} between 0 and 30 and (${t.marketingScore} is null or ${t.marketingScore} between 0 and 30) and ${t.availabilityScore} between 0 and 20 and (${t.motivationScore} is null or ${t.motivationScore} between 0 and 10) and ${t.experienceScore} between 0 and 10 and ${t.totalScore} between 0 and 100`,
    ),
    check(
      "ambassador_eval_classification_valid",
      sql`${t.classification} in ('PENDING_REVIEW','STRONG_CANDIDATE','REQUIRES_REVIEW','LOWER_PRIORITY')`,
    ),
  ],
);

export const ambassadorAdminNotes = pgTable(
  "ambassador_admin_notes",
  {
    id: serial("id").primaryKey(),
    applicationId: integer("application_id")
      .notNull()
      .references(() => ambassadorApplications.id, { onDelete: "cascade" }),
    adminId: integer("admin_id").references(() => admins.id, {
      onDelete: "set null",
    }),
    note: text("note").notNull(),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [index("ambassador_admin_notes_app_idx").on(t.applicationId, t.createdAt)],
);

export const ambassadorActivationInvitations = pgTable(
  "ambassador_activation_invitations",
  {
    id: serial("id").primaryKey(),
    applicationId: integer("application_id")
      .notNull()
      .unique()
      .references(() => ambassadorApplications.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }).notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    ambassadorUid: text("ambassador_uid").notNull().unique(),
    promoCode: text("promo_code").notNull().unique(),
    levelId: integer("level_id").references(() => ambassadorLevels.id, {
      onDelete: "set null",
    }),
    customRateBps: integer("custom_rate_bps"),
    discountBps: integer("discount_bps"),
    eligibleCourseIds: integer("eligible_course_ids")
      .array()
      .notNull()
      .default(sql`'{}'::integer[]`),
    createdByAdminId: integer("created_by_admin_id").references(
      () => admins.id,
      { onDelete: "set null" },
    ),
    expiresAt: time("expires_at").notNull(),
    activatedAt: time("activated_at"),
    activatedStudentId: integer("activated_student_id").references(
      () => students.id,
      { onDelete: "set null" },
    ),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "ambassador_activation_bps_bounds",
      sql`(${t.customRateBps} is null or ${t.customRateBps} between 0 and 10000) and (${t.discountBps} is null or ${t.discountBps} between 0 and 10000)`,
    ),
  ],
);

export const ambassadorNotifications = pgTable(
  "ambassador_notifications",
  {
    id: serial("id").primaryKey(),
    applicationId: integer("application_id")
      .notNull()
      .references(() => ambassadorApplications.id, { onDelete: "cascade" }),
    studentId: integer("student_id").references(() => students.id, {
      onDelete: "set null",
    }),
    channel: text("channel").notNull(),
    template: text("template").notNull(),
    subject: text("subject").notNull(),
    bodyPreview: text("body_preview").notNull(),
    status: text("status").notNull().default("sent"),
    errorMessage: text("error_message"),
    sentByAdminId: integer("sent_by_admin_id").references(() => admins.id, {
      onDelete: "set null",
    }),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("ambassador_notifications_app_idx").on(t.applicationId, t.createdAt),
    check(
      "ambassador_notifications_channel_valid",
      sql`${t.channel} in ('email','in_app')`,
    ),
    check(
      "ambassador_notifications_status_valid",
      sql`${t.status} in ('sent','failed','skipped')`,
    ),
  ],
);
