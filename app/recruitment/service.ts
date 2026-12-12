import { createHash, randomBytes } from "node:crypto";
import type postgres from "postgres";
import { getClient } from "@/db";
import {
  academicYearToStudyYear,
  MINDSET_QUESTIONS,
  STATUS_LABELS,
  type ApplicationStatus,
  type RecruitmentLang,
} from "./constants.ts";
import { canTransitionStatus, isApplicationStatus } from "./lifecycle.ts";
import {
  computeEvaluationSummary,
  computeProvisionalScores,
} from "./scoring.ts";
import {
  cleanMultiline,
  cleanText,
  neutralizeCsvCell,
  RecruitmentValidationError,
  validateApplicationPayload,
  validateEvaluationPayload,
  validateOptionalPercentBps,
  validatePromoCode,
} from "./validation.ts";
import {
  hashPassword,
  hashToken,
  randomToken,
  verifyPassword,
} from "../student-auth.ts";

export { neutralizeCsvCell };
export type DbClient = ReturnType<typeof getClient>;
export type Tx = postgres.TransactionSql;
export type SqlExecutor = postgres.ISql;

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function generateReferenceCode(): string {
  const year = new Date().getFullYear();
  const suffix = randomBytes(4).toString("hex").toUpperCase();
  return `EMA-${year}-${suffix}`;
}

export function generateAmbassadorUid(): string {
  const year = new Date().getFullYear();
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `AMB-${year}-${suffix}`;
}

export function generatePromoCodeCandidate(fullName: string): string {
  const asciiPrefix = fullName
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase()
    .slice(0, 4);
  const prefix = asciiPrefix.length >= 2 ? asciiPrefix : "EM";
  return `${prefix}${randomBytes(3).toString("hex").toUpperCase()}`;
}

export type PublicProgramSettings = {
  applicationsOpen: boolean;
  responseTimeAr: string | null;
  responseTimeEn: string | null;
  showCommissionRatesPublic: boolean;
  showCertificatesPublic: boolean;
  showRewardsPublic: boolean;
  faqCommissionsAr: string | null;
  faqCommissionsEn: string | null;
  faqPayoutsAr: string | null;
  faqPayoutsEn: string | null;
  privacyNoticeVersion: string;
  programTermsVersion: string;
  dataRetentionDays: number;
};

export async function getPublicProgramSettings(
  db: SqlExecutor = getClient(),
): Promise<PublicProgramSettings> {
  const [row] =
    await db`select applications_open,response_time_ar,response_time_en,show_commission_rates_public,show_certificates_public,show_rewards_public,faq_commissions_ar,faq_commissions_en,faq_payouts_ar,faq_payouts_en,privacy_notice_version,program_terms_version,data_retention_days from ambassador_program_settings where id=1`;
  if (!row) {
    return {
      applicationsOpen: true,
      responseTimeAr: null,
      responseTimeEn: null,
      showCommissionRatesPublic: false,
      showCertificatesPublic: false,
      showRewardsPublic: false,
      faqCommissionsAr: null,
      faqCommissionsEn: null,
      faqPayoutsAr: null,
      faqPayoutsEn: null,
      privacyNoticeVersion: "2026-v1",
      programTermsVersion: "2026-v1",
      dataRetentionDays: 365,
    };
  }
  return {
    applicationsOpen: Boolean(row.applications_open),
    responseTimeAr: row.response_time_ar ?? null,
    responseTimeEn: row.response_time_en ?? null,
    showCommissionRatesPublic: Boolean(row.show_commission_rates_public),
    showCertificatesPublic: Boolean(row.show_certificates_public),
    showRewardsPublic: Boolean(row.show_rewards_public),
    faqCommissionsAr: row.faq_commissions_ar ?? null,
    faqCommissionsEn: row.faq_commissions_en ?? null,
    faqPayoutsAr: row.faq_payouts_ar ?? null,
    faqPayoutsEn: row.faq_payouts_en ?? null,
    privacyNoticeVersion: String(row.privacy_notice_version),
    programTermsVersion: String(row.program_terms_version),
    dataRetentionDays: Number(row.data_retention_days),
  };
}

export type UniversityDirectoryItem = {
  id: number;
  name: string;
  nameEn: string | null;
  category: string;
  governorate: string | null;
  faculties: string[];
  active: boolean;
};

export async function listUniversities(
  options: { search?: string; includeInactive?: boolean } = {},
  db: SqlExecutor = getClient(),
): Promise<UniversityDirectoryItem[]> {
  const search = options.search?.trim() ?? "";
  const like = `%${search}%`;
  const rows = options.includeInactive
    ? search
      ? await db`select id,name,name_en,category,governorate,faculties,active from campus_universities where name ilike ${like} or coalesce(name_en,'') ilike ${like} order by category, name`
      : await db`select id,name,name_en,category,governorate,faculties,active from campus_universities order by category, name`
    : search
      ? await db`select id,name,name_en,category,governorate,faculties,active from campus_universities where active=true and (name ilike ${like} or coalesce(name_en,'') ilike ${like}) order by category, name`
      : await db`select id,name,name_en,category,governorate,faculties,active from campus_universities where active=true order by category, name`;

  return rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    nameEn: r.name_en ? String(r.name_en) : null,
    category: String(r.category ?? "public"),
    governorate: r.governorate ? String(r.governorate) : null,
    faculties: Array.isArray(r.faculties) ? r.faculties.map(String) : [],
    active: r.active !== false,
  }));
}

export type SubmitApplicationResult = {
  applicationId: number;
  referenceCode: string;
  status: ApplicationStatus;
  firstName: string;
  email: string;
  locale: RecruitmentLang;
  statusToken: string | null;
  duplicateIdempotent: boolean;
  responseTimeAr: string | null;
  responseTimeEn: string | null;
};

export async function submitApplication(
  tx: Tx,
  rawBody: Record<string, unknown>,
): Promise<SubmitApplicationResult> {
  const settings = await getPublicProgramSettings(tx);
  if (!settings.applicationsOpen) {
    throw new RecruitmentValidationError(
      rawBody.locale === "en"
        ? "Ambassador applications are currently closed. Please check back later."
        : "التقديم في برنامج السفراء مغلق حاليًا. يرجى المحاولة لاحقًا.",
      {},
      403,
    );
  }

  const input = validateApplicationPayload(rawBody);

  // Idempotent retry handling: if same idempotencyKey already succeeded, return safe confirmation without duplicating.
  if (input.idempotencyKey) {
    const [existingByKey] =
      await tx`select id,reference_code,status,full_name,email,locale from ambassador_applications where idempotency_key=${input.idempotencyKey}`;
    if (existingByKey) {
      return {
        applicationId: Number(existingByKey.id),
        referenceCode: String(existingByKey.reference_code),
        status: existingByKey.status as ApplicationStatus,
        firstName: String(existingByKey.full_name).split(/\s+/)[0] ?? "",
        email: String(existingByKey.email),
        locale: existingByKey.locale === "en" ? "en" : "ar",
        statusToken: null,
        duplicateIdempotent: true,
        responseTimeAr: settings.responseTimeAr,
        responseTimeEn: settings.responseTimeEn,
      };
    }
  }

  // Prevent active duplicate submissions by email or WhatsApp.
  const [duplicate] = await tx`
    select id from ambassador_applications
    where status not in ('REJECTED','WITHDRAWN','ARCHIVED')
      and (lower(email)=${input.email} or whatsapp=${input.whatsapp})
    limit 1
  `;
  if (duplicate) {
    throw new RecruitmentValidationError(
      input.locale === "en"
        ? "An active application already exists for this email address or WhatsApp number."
        : "يوجد طلب تقديم نشط مسجّل بالفعل بهذا البريد الإلكتروني أو رقم الواتساب.",
      {
        email:
          input.locale === "en"
            ? "Active application already exists."
            : "يوجد طلب نشط مسجل بهذه البيانات.",
      },
      409,
    );
  }

  // Resolve optional university reference cleanly.
  let resolvedUniversityId: number | null = null;
  let resolvedUniversityName = input.universityName;
  if (!input.isOtherUniversity && input.universityId) {
    const [uni] =
      await tx`select id,name from campus_universities where id=${input.universityId} and active=true`;
    if (uni) {
      resolvedUniversityId = Number(uni.id);
      resolvedUniversityName = String(uni.name);
    }
  }

  // Link to an existing verified student account if available (never duplicate users!).
  const [existingStudent] = await tx`
    select id from students
    where lower(email)=${input.email} and active=true and email_verified_at is not null
    limit 1
  `;
  const linkedStudentId = existingStudent ? Number(existingStudent.id) : null;

  const statusToken = randomBytes(32).toString("base64url");
  const statusTokenHash = sha256Hex(statusToken);
  const referenceCode = generateReferenceCode();
  const retentionExpiresAt = new Date(
    Date.now() + settings.dataRetentionDays * 24 * 60 * 60 * 1000,
  );

  const agreementSnapshot = {
    ...input.agreements,
    privacyNoticeVersion: settings.privacyNoticeVersion,
    programTermsVersion: settings.programTermsVersion,
    acceptedAt: new Date().toISOString(),
  };

  const [created] = await tx`
    insert into ambassador_applications(
      reference_code,
      status_token_hash,
      idempotency_key,
      student_id,
      full_name,
      email,
      whatsapp,
      university_id,
      university_name,
      is_other_university,
      faculty,
      department,
      academic_year,
      governorate,
      is_group_admin,
      group_name,
      group_platform,
      group_member_count,
      in_student_activity,
      activity_name,
      activity_role,
      estimated_reach,
      marketing_channels,
      has_experience,
      experience_summary,
      social_links,
      weekly_availability,
      agreements,
      locale,
      status,
      retention_expires_at
    ) values (
      ${referenceCode},
      ${statusTokenHash},
      ${input.idempotencyKey},
      ${linkedStudentId},
      ${input.fullName},
      ${input.email},
      ${input.whatsapp},
      ${resolvedUniversityId},
      ${resolvedUniversityName},
      ${input.isOtherUniversity},
      ${input.faculty},
      ${input.department},
      ${input.academicYear},
      ${input.governorate},
      ${input.isGroupAdmin},
      ${input.groupName},
      ${input.groupPlatform},
      ${input.groupMemberCount},
      ${input.inStudentActivity},
      ${input.activityName},
      ${input.activityRole},
      ${input.estimatedReach},
      ${input.marketingChannels},
      ${input.hasExperience},
      ${input.experienceSummary},
      ${tx.json(input.socialLinks)},
      ${input.weeklyAvailability},
      ${tx.json(agreementSnapshot)},
      ${input.locale},
      'SUBMITTED',
      ${retentionExpiresAt}
    ) returning id, reference_code, status, full_name, email, locale
  `;

  const applicationId = Number(created.id);

  for (const question of MINDSET_QUESTIONS) {
    await tx`
      insert into ambassador_application_answers(application_id, question_key, answer_text)
      values (${applicationId}, ${question.key}, ${input.answers[question.key]})
    `;
  }

  await tx`
    insert into ambassador_application_status_history(application_id, previous_status, new_status, reason)
    values (${applicationId}, null, 'SUBMITTED', 'Application submitted by candidate')
  `;

  const provisional = computeProvisionalScores({
    estimatedReach: input.estimatedReach,
    isGroupAdmin: input.isGroupAdmin,
    groupMemberCount: input.groupMemberCount,
    inStudentActivity: input.inStudentActivity,
    marketingChannels: input.marketingChannels,
    weeklyAvailability: input.weeklyAvailability,
    hasExperience: input.hasExperience,
    experienceSummary: input.experienceSummary,
  });

  await tx`
    insert into ambassador_evaluations(
      application_id,
      provisional_reach_score,
      provisional_availability_score,
      provisional_experience_score,
      reach_score,
      marketing_score,
      availability_score,
      motivation_score,
      experience_score,
      total_score,
      manual_review_completed,
      classification
    ) values (
      ${applicationId},
      ${provisional.provisionalReachScore},
      ${provisional.provisionalAvailabilityScore},
      ${provisional.provisionalExperienceScore},
      ${provisional.provisionalReachScore},
      null,
      ${provisional.provisionalAvailabilityScore},
      null,
      ${provisional.provisionalExperienceScore},
      ${provisional.provisionalTotal},
      false,
      'PENDING_REVIEW'
    )
  `;

  return {
    applicationId,
    referenceCode: String(created.reference_code),
    status: created.status as ApplicationStatus,
    firstName: String(created.full_name).split(/\s+/)[0] ?? "",
    email: String(created.email),
    locale: created.locale === "en" ? "en" : "ar",
    statusToken,
    duplicateIdempotent: false,
    responseTimeAr: settings.responseTimeAr,
    responseTimeEn: settings.responseTimeEn,
  };
}

export async function verifyApplicationStatusByToken(
  rawToken: string,
  db: SqlExecutor = getClient(),
) {
  const token = rawToken.trim();
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) {
    return null;
  }
  const tokenHash = sha256Hex(token);
  const [app] = await db`
    select
      a.id,
      a.reference_code,
      a.full_name,
      a.university_name,
      a.faculty,
      a.status,
      a.submitted_at,
      a.updated_at,
      a.interview_scheduled_at,
      a.info_request_message,
      a.ambassador_profile_student_id,
      p.code as promo_code,
      p.ambassador_uid,
      inv.activated_at as invite_activated_at,
      inv.expires_at as invite_expires_at
    from ambassador_applications a
    left join campus_profiles p on p.student_id = a.ambassador_profile_student_id
    left join ambassador_activation_invitations inv on inv.application_id = a.id
    where a.status_token_hash = ${tokenHash}
    limit 1
  `;
  if (!app) return null;

  // Never expose internal admin notes, internal reasons, or evaluation scores!
  const history = await db`
    select new_status, created_at
    from ambassador_application_status_history
    where application_id = ${app.id}
    order by created_at asc
  `;

  const settings = await getPublicProgramSettings(db);

  return {
    referenceCode: String(app.reference_code),
    firstName: String(app.full_name).split(/\s+/)[0] ?? "",
    universityName: String(app.university_name),
    faculty: String(app.faculty),
    status: app.status as ApplicationStatus,
    submittedAt: app.submitted_at,
    updatedAt: app.updated_at,
    interviewScheduledAt: app.interview_scheduled_at ?? null,
    infoRequestMessage:
      app.status === "ADDITIONAL_INFORMATION_REQUIRED"
        ? (app.info_request_message ?? null)
        : null,
    accountProvisioned: Boolean(app.ambassador_profile_student_id),
    pendingAccountActivation:
      app.status === "ACCEPTED" &&
      !app.ambassador_profile_student_id &&
      !app.invite_activated_at &&
      Boolean(app.invite_expires_at),
    promoCode:
      app.status === "ACCEPTED" && app.promo_code
        ? String(app.promo_code)
        : null,
    ambassadorUid:
      app.status === "ACCEPTED" && app.ambassador_uid
        ? String(app.ambassador_uid)
        : null,
    responseTimeAr: settings.responseTimeAr,
    responseTimeEn: settings.responseTimeEn,
    timeline: history.map((h) => ({
      status: h.new_status as ApplicationStatus,
      at: h.created_at,
    })),
  };
}

export async function recordNotification(
  db: SqlExecutor,
  params: {
    applicationId: number;
    studentId?: number | null;
    channel: "email" | "in_app";
    template: string;
    subject: string;
    bodyPreview: string;
    status: "sent" | "failed" | "skipped";
    errorMessage?: string | null;
    sentByAdminId?: number | null;
  },
) {
  await db`
    insert into ambassador_notifications(
      application_id,student_id,channel,template,subject,body_preview,status,error_message,sent_by_admin_id
    ) values (
      ${params.applicationId},
      ${params.studentId ?? null},
      ${params.channel},
      ${params.template},
      ${params.subject.slice(0, 200)},
      ${params.bodyPreview.slice(0, 500)},
      ${params.status},
      ${params.errorMessage ? params.errorMessage.slice(0, 300) : null},
      ${params.sentByAdminId ?? null}
    )
  `;
}

export async function writeRecruitmentAudit(
  tx: Tx,
  adminId: number,
  action: string,
  entityId: string | number,
  metadata: Record<string, unknown>,
) {
  await tx`
    insert into audit_logs(admin_id, action, entity_type, entity_id, metadata)
    values (${adminId}, ${"recruitment_" + action}, 'ambassador_application', ${String(entityId)}, ${tx.json(JSON.parse(JSON.stringify(metadata)))}::jsonb)
  `;
}

export type ApplicationListFilters = {
  search?: string;
  university?: string;
  academicYear?: string;
  hasExperience?: "yes" | "no" | "";
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?:
    | "submitted_at"
    | "total_score"
    | "full_name"
    | "university_name"
    | "status";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
};

export async function getRecruitmentOverview(db: SqlExecutor = getClient()) {
  const [[counts], byUniversity, byAcademicYear, overTime] = await Promise.all([
    db`
      select
        count(*)::int as total,
        count(*) filter (where status = 'SUBMITTED')::int as submitted,
        count(*) filter (where status = 'UNDER_REVIEW')::int as under_review,
        count(*) filter (where status = 'SHORTLISTED')::int as shortlisted,
        count(*) filter (where status = 'ADDITIONAL_INFORMATION_REQUIRED')::int as info_required,
        count(*) filter (where status = 'INTERVIEW_REQUIRED')::int as interview_required,
        count(*) filter (where status = 'ACCEPTED')::int as accepted,
        count(*) filter (where status = 'REJECTED')::int as rejected,
        count(*) filter (where status = 'WITHDRAWN')::int as withdrawn,
        count(*) filter (where status = 'ARCHIVED')::int as archived
      from ambassador_applications
    `,
    db`
      select university_name, count(*)::int as total
      from ambassador_applications
      group by university_name
      order by total desc, university_name asc
      limit 15
    `,
    db`
      select academic_year, count(*)::int as total
      from ambassador_applications
      group by academic_year
      order by total desc
    `,
    db`
      select to_char(date_trunc('day', submitted_at at time zone 'Africa/Cairo'), 'YYYY-MM-DD') as day,
             count(*)::int as total
      from ambassador_applications
      where submitted_at >= now() - interval '30 days'
      group by 1
      order by 1 asc
    `,
  ]);

  const total = Number(counts?.total ?? 0);
  const accepted = Number(counts?.accepted ?? 0);
  const decided = accepted + Number(counts?.rejected ?? 0);
  const acceptanceRate =
    decided > 0 ? Math.round((accepted / decided) * 1000) / 10 : 0;

  return {
    counts: {
      total,
      submitted: Number(counts?.submitted ?? 0),
      underReview: Number(counts?.under_review ?? 0),
      shortlisted: Number(counts?.shortlisted ?? 0),
      infoRequired: Number(counts?.info_required ?? 0),
      interviewRequired: Number(counts?.interview_required ?? 0),
      accepted,
      rejected: Number(counts?.rejected ?? 0),
      withdrawn: Number(counts?.withdrawn ?? 0),
      archived: Number(counts?.archived ?? 0),
      acceptanceRate,
    },
    byUniversity: byUniversity.map((r) => ({
      universityName: String(r.university_name),
      total: Number(r.total),
    })),
    byAcademicYear: byAcademicYear.map((r) => ({
      academicYear: String(r.academic_year),
      total: Number(r.total),
    })),
    overTime: overTime.map((r) => ({
      day: String(r.day),
      total: Number(r.total),
    })),
  };
}

export async function listApplications(
  filters: ApplicationListFilters,
  db: SqlExecutor = getClient(),
) {
  const page = Math.max(1, Math.min(10000, Number(filters.page) || 1));
  const pageSize = Math.max(5, Math.min(100, Number(filters.pageSize) || 25));
  const offset = (page - 1) * pageSize;

  const search = (filters.search ?? "").trim().slice(0, 120);
  const like = `%${search}%`;
  const university = (filters.university ?? "").trim().slice(0, 180);
  const academicYear = (filters.academicYear ?? "").trim();
  const status = (filters.status ?? "").trim();
  const hasExp =
    filters.hasExperience === "yes"
      ? true
      : filters.hasExperience === "no"
        ? false
        : null;
  const dateFrom =
    filters.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateFrom)
      ? filters.dateFrom
      : null;
  const dateTo =
    filters.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)
      ? filters.dateTo
      : null;

  const sortColMap: Record<string, string> = {
    submitted_at: "a.submitted_at",
    total_score: "coalesce(e.total_score, 0)",
    full_name: "a.full_name",
    university_name: "a.university_name",
    status: "a.status",
  };
  const sortExpr =
    sortColMap[filters.sortBy ?? "submitted_at"] ?? "a.submitted_at";
  const sortDir = filters.sortDir === "asc" ? "ASC" : "DESC";

  const [countRow] = await db`
    select count(*)::int as total
    from ambassador_applications a
    where (${search} = '' or a.full_name ilike ${like} or a.email ilike ${like} or a.reference_code ilike ${like} or a.university_name ilike ${like} or a.faculty ilike ${like})
      and (${university} = '' or a.university_name = ${university})
      and (${academicYear} = '' or a.academic_year = ${academicYear})
      and (${status} = '' or a.status = ${status})
      and (${hasExp}::boolean is null or a.has_experience = ${hasExp})
      and (${dateFrom}::text is null or a.submitted_at >= (${dateFrom}::date at time zone 'Africa/Cairo'))
      and (${dateTo}::text is null or a.submitted_at < ((${dateTo}::date + 1) at time zone 'Africa/Cairo'))
  `;

  // Safe static ORDER BY switch (no raw untrusted string concatenation).
  const orderFragment =
    sortExpr === "coalesce(e.total_score, 0)"
      ? sortDir === "ASC"
        ? db`order by coalesce(e.total_score, 0) asc, a.id desc`
        : db`order by coalesce(e.total_score, 0) desc, a.id desc`
      : sortExpr === "a.full_name"
        ? sortDir === "ASC"
          ? db`order by a.full_name asc, a.id desc`
          : db`order by a.full_name desc, a.id desc`
        : sortExpr === "a.university_name"
          ? sortDir === "ASC"
            ? db`order by a.university_name asc, a.id desc`
            : db`order by a.university_name desc, a.id desc`
          : sortExpr === "a.status"
            ? sortDir === "ASC"
              ? db`order by a.status asc, a.id desc`
              : db`order by a.status desc, a.id desc`
            : sortDir === "ASC"
              ? db`order by a.submitted_at asc, a.id asc`
              : db`order by a.submitted_at desc, a.id desc`;

  const rows = await db`
    select
      a.id,
      a.reference_code,
      a.full_name,
      a.email,
      a.whatsapp,
      a.university_name,
      a.faculty,
      a.academic_year,
      a.estimated_reach,
      a.has_experience,
      a.weekly_availability,
      a.status,
      a.submitted_at,
      coalesce(e.total_score, 0)::int as total_score,
      coalesce(e.manual_review_completed, false) as manual_review_completed,
      coalesce(e.classification, 'PENDING_REVIEW') as classification
    from ambassador_applications a
    left join ambassador_evaluations e on e.application_id = a.id
    where (${search} = '' or a.full_name ilike ${like} or a.email ilike ${like} or a.reference_code ilike ${like} or a.university_name ilike ${like} or a.faculty ilike ${like})
      and (${university} = '' or a.university_name = ${university})
      and (${academicYear} = '' or a.academic_year = ${academicYear})
      and (${status} = '' or a.status = ${status})
      and (${hasExp}::boolean is null or a.has_experience = ${hasExp})
      and (${dateFrom}::text is null or a.submitted_at >= (${dateFrom}::date at time zone 'Africa/Cairo'))
      and (${dateTo}::text is null or a.submitted_at < ((${dateTo}::date + 1) at time zone 'Africa/Cairo'))
    ${orderFragment}
    limit ${pageSize} offset ${offset}
  `;

  const total = Number(countRow?.total ?? 0);
  return {
    items: rows.map((r) => ({
      id: Number(r.id),
      referenceCode: String(r.reference_code),
      fullName: String(r.full_name),
      email: String(r.email),
      whatsapp: String(r.whatsapp),
      universityName: String(r.university_name),
      faculty: String(r.faculty),
      academicYear: String(r.academic_year),
      estimatedReach: String(r.estimated_reach),
      hasExperience: Boolean(r.has_experience),
      weeklyAvailability: String(r.weekly_availability),
      status: r.status as ApplicationStatus,
      submittedAt: r.submitted_at,
      totalScore: Number(r.total_score),
      manualReviewCompleted: Boolean(r.manual_review_completed),
      classification: String(r.classification),
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function getApplicationDetail(
  applicationId: number,
  db: SqlExecutor = getClient(),
) {
  const [app] = await db`
    select a.*,
           s.full_name as linked_student_name,
           s.email as linked_student_email,
           s.email_verified_at as linked_student_verified_at,
           p.code as profile_promo_code,
           p.ambassador_uid as profile_ambassador_uid,
           p.status as profile_status,
           p.custom_rate as profile_custom_rate,
           p.discount as profile_discount,
           p.level_id as profile_level_id
    from ambassador_applications a
    left join students s on s.id = a.student_id
    left join campus_profiles p on p.student_id = a.ambassador_profile_student_id
    where a.id = ${applicationId}
    limit 1
  `;
  if (!app) return null;

  const [
    answers,
    [evaluation],
    notes,
    history,
    notifications,
    [invitation],
    levels,
    courses,
  ] = await Promise.all([
    db`select question_key, answer_text, updated_at from ambassador_application_answers where application_id = ${applicationId} order by id asc`,
    db`select e.*, ad.full_name as reviewer_name from ambassador_evaluations e left join admins ad on ad.id = e.reviewer_admin_id where e.application_id = ${applicationId}`,
    db`select n.id, n.note, n.created_at, ad.full_name as admin_name, ad.role as admin_role from ambassador_admin_notes n left join admins ad on ad.id = n.admin_id where n.application_id = ${applicationId} order by n.created_at desc`,
    db`select h.id, h.previous_status, h.new_status, h.reason, h.metadata, h.created_at, ad.full_name as admin_name from ambassador_application_status_history h left join admins ad on ad.id = h.changed_by_admin_id where h.application_id = ${applicationId} order by h.created_at desc`,
    db`select n.id, n.channel, n.template, n.subject, n.body_preview, n.status, n.error_message, n.created_at, ad.full_name as admin_name from ambassador_notifications n left join admins ad on ad.id = n.sent_by_admin_id where n.application_id = ${applicationId} order by n.created_at desc`,
    db`select id, email, ambassador_uid, promo_code, level_id, custom_rate_bps, discount_bps, eligible_course_ids, expires_at, activated_at, activated_student_id, created_at from ambassador_activation_invitations where application_id = ${applicationId}`,
    db`select id, slug, name_ar, name_en, rank_order, default_commission_bps, default_discount_bps, requires_super_admin_approval, active from ambassador_levels where active = true order by rank_order asc`,
    db`select id, title, slug, published from courses order by sort_order asc, id asc limit 200`,
  ]);

  return {
    application: {
      id: Number(app.id),
      referenceCode: String(app.reference_code),
      studentId: app.student_id ? Number(app.student_id) : null,
      fullName: String(app.full_name),
      email: String(app.email),
      whatsapp: String(app.whatsapp),
      universityId: app.university_id ? Number(app.university_id) : null,
      universityName: String(app.university_name),
      isOtherUniversity: Boolean(app.is_other_university),
      faculty: String(app.faculty),
      department: app.department ? String(app.department) : null,
      academicYear: String(app.academic_year),
      governorate: app.governorate ? String(app.governorate) : null,
      isGroupAdmin: Boolean(app.is_group_admin),
      groupName: app.group_name ? String(app.group_name) : null,
      groupPlatform: app.group_platform ? String(app.group_platform) : null,
      groupMemberCount:
        app.group_member_count != null ? Number(app.group_member_count) : null,
      inStudentActivity: Boolean(app.in_student_activity),
      activityName: app.activity_name ? String(app.activity_name) : null,
      activityRole: app.activity_role ? String(app.activity_role) : null,
      estimatedReach: String(app.estimated_reach),
      marketingChannels: Array.isArray(app.marketing_channels)
        ? app.marketing_channels.map(String)
        : [],
      hasExperience: Boolean(app.has_experience),
      experienceSummary: app.experience_summary
        ? String(app.experience_summary)
        : null,
      socialLinks: Array.isArray(app.social_links)
        ? app.social_links.map(String)
        : [],
      weeklyAvailability: String(app.weekly_availability),
      agreements: (app.agreements ?? {}) as Record<string, unknown>,
      locale: app.locale === "en" ? ("en" as const) : ("ar" as const),
      status: app.status as ApplicationStatus,
      interviewScheduledAt: app.interview_scheduled_at ?? null,
      interviewNotes: app.interview_notes ? String(app.interview_notes) : null,
      infoRequestMessage: app.info_request_message
        ? String(app.info_request_message)
        : null,
      archivedAt: app.archived_at ?? null,
      provisionedAt: app.provisioned_at ?? null,
      ambassadorProfileStudentId: app.ambassador_profile_student_id
        ? Number(app.ambassador_profile_student_id)
        : null,
      assignedLevelId: app.assigned_level_id
        ? Number(app.assigned_level_id)
        : null,
      submittedAt: app.submitted_at,
      updatedAt: app.updated_at,
      linkedStudent: app.student_id
        ? {
            id: Number(app.student_id),
            fullName: String(app.linked_student_name ?? ""),
            email: String(app.linked_student_email ?? ""),
            verified: Boolean(app.linked_student_verified_at),
          }
        : null,
      provisionedProfile: app.ambassador_profile_student_id
        ? {
            studentId: Number(app.ambassador_profile_student_id),
            promoCode: String(app.profile_promo_code ?? ""),
            ambassadorUid: app.profile_ambassador_uid
              ? String(app.profile_ambassador_uid)
              : null,
            status: String(app.profile_status ?? "active"),
            customRateBps:
              app.profile_custom_rate != null
                ? Number(app.profile_custom_rate)
                : null,
            discountBps:
              app.profile_discount != null
                ? Number(app.profile_discount)
                : null,
            levelId: app.profile_level_id ? Number(app.profile_level_id) : null,
          }
        : null,
    },
    answers: answers.map((row) => ({
      questionKey: String(row.question_key),
      answerText: String(row.answer_text),
      updatedAt: row.updated_at,
    })),
    evaluation: evaluation
      ? {
          provisionalReachScore: Number(evaluation.provisional_reach_score),
          provisionalAvailabilityScore: Number(
            evaluation.provisional_availability_score,
          ),
          provisionalExperienceScore: Number(
            evaluation.provisional_experience_score,
          ),
          reachScore: Number(evaluation.reach_score),
          marketingScore:
            evaluation.marketing_score != null
              ? Number(evaluation.marketing_score)
              : null,
          availabilityScore: Number(evaluation.availability_score),
          motivationScore:
            evaluation.motivation_score != null
              ? Number(evaluation.motivation_score)
              : null,
          experienceScore: Number(evaluation.experience_score),
          totalScore: Number(evaluation.total_score),
          manualReviewCompleted: Boolean(evaluation.manual_review_completed),
          classification: String(evaluation.classification),
          reviewerName: evaluation.reviewer_name
            ? String(evaluation.reviewer_name)
            : null,
          reviewedAt: evaluation.reviewed_at ?? null,
        }
      : null,
    notes: notes.map((n) => ({
      id: Number(n.id),
      note: String(n.note),
      adminName: n.admin_name ? String(n.admin_name) : "Admin",
      adminRole: n.admin_role ? String(n.admin_role) : "",
      createdAt: n.created_at,
    })),
    history: history.map((h) => ({
      id: Number(h.id),
      previousStatus: h.previous_status
        ? (h.previous_status as ApplicationStatus)
        : null,
      newStatus: h.new_status as ApplicationStatus,
      reason: h.reason ? String(h.reason) : null,
      metadata: (h.metadata ?? {}) as Record<string, unknown>,
      adminName: h.admin_name ? String(h.admin_name) : "System",
      createdAt: h.created_at,
    })),
    notifications: notifications.map((n) => ({
      id: Number(n.id),
      channel: String(n.channel),
      template: String(n.template),
      subject: String(n.subject),
      bodyPreview: String(n.body_preview),
      status: String(n.status),
      errorMessage: n.error_message ? String(n.error_message) : null,
      adminName: n.admin_name ? String(n.admin_name) : "System",
      createdAt: n.created_at,
    })),
    invitation: invitation
      ? {
          id: Number(invitation.id),
          email: String(invitation.email),
          ambassadorUid: String(invitation.ambassador_uid),
          promoCode: String(invitation.promo_code),
          levelId: invitation.level_id ? Number(invitation.level_id) : null,
          customRateBps:
            invitation.custom_rate_bps != null
              ? Number(invitation.custom_rate_bps)
              : null,
          discountBps:
            invitation.discount_bps != null
              ? Number(invitation.discount_bps)
              : null,
          eligibleCourseIds: Array.isArray(invitation.eligible_course_ids)
            ? invitation.eligible_course_ids.map(Number)
            : [],
          expiresAt: invitation.expires_at,
          activatedAt: invitation.activated_at ?? null,
          activatedStudentId: invitation.activated_student_id
            ? Number(invitation.activated_student_id)
            : null,
        }
      : null,
    levels: levels.map((lvl) => ({
      id: Number(lvl.id),
      slug: String(lvl.slug),
      nameAr: String(lvl.name_ar),
      nameEn: String(lvl.name_en),
      rankOrder: Number(lvl.rank_order),
      defaultCommissionBps:
        lvl.default_commission_bps != null
          ? Number(lvl.default_commission_bps)
          : null,
      defaultDiscountBps:
        lvl.default_discount_bps != null
          ? Number(lvl.default_discount_bps)
          : null,
      requiresSuperAdminApproval: Boolean(lvl.requires_super_admin_approval),
    })),
    courses: courses.map((c) => ({
      id: Number(c.id),
      title: String(c.title),
      slug: String(c.slug),
      published: Boolean(c.published),
    })),
  };
}

export async function transitionApplicationStatus(
  tx: Tx,
  applicationId: number,
  adminId: number,
  input: {
    status: string;
    reason?: string;
    infoRequestMessage?: string;
    interviewScheduledAt?: string;
    interviewNotes?: string;
  },
) {
  if (!isApplicationStatus(input.status)) {
    throw new RecruitmentValidationError("Invalid target application status.");
  }
  if (input.status === "ACCEPTED") {
    throw new RecruitmentValidationError(
      "Use the dedicated acceptance & provisioning workflow to accept an applicant.",
    );
  }

  const [app] = await tx`
    select id, status, full_name, email, locale, student_id, reference_code
    from ambassador_applications
    where id = ${applicationId}
    for update
  `;
  if (!app) {
    throw new RecruitmentValidationError("Application not found.", {}, 404);
  }

  const previousStatus = app.status as ApplicationStatus;
  if (!canTransitionStatus(previousStatus, input.status)) {
    throw new RecruitmentValidationError(
      `Invalid status transition from ${previousStatus} to ${input.status}.`,
      { status: "Transition not permitted." },
      409,
    );
  }

  const reason = cleanMultiline(input.reason ?? "", 500) || null;
  let infoRequestMessage: string | null = null;
  let interviewScheduledAt: Date | null = null;
  let interviewNotes: string | null = null;

  if (input.status === "ADDITIONAL_INFORMATION_REQUIRED") {
    infoRequestMessage = cleanMultiline(input.infoRequestMessage ?? "", 1000);
    if (infoRequestMessage.length < 5) {
      throw new RecruitmentValidationError(
        "Specify what additional information is requested.",
        {
          infoRequestMessage:
            "Required when requesting additional information.",
        },
      );
    }
  }

  if (input.status === "INTERVIEW_REQUIRED") {
    if (input.interviewScheduledAt) {
      const parsed = new Date(input.interviewScheduledAt);
      if (Number.isNaN(parsed.getTime())) {
        throw new RecruitmentValidationError("Invalid interview date/time.", {
          interviewScheduledAt: "Enter a valid date and time.",
        });
      }
      interviewScheduledAt = parsed;
    }
    interviewNotes = cleanMultiline(input.interviewNotes ?? "", 800) || null;
  }

  await tx`
    update ambassador_applications
    set status = ${input.status},
        info_request_message = coalesce(${infoRequestMessage}, info_request_message),
        interview_scheduled_at = coalesce(${interviewScheduledAt}, interview_scheduled_at),
        interview_notes = coalesce(${interviewNotes}, interview_notes),
        archived_at = case when ${input.status} = 'ARCHIVED' then now() else archived_at end,
        updated_at = now()
    where id = ${applicationId}
  `;

  await tx`
    insert into ambassador_application_status_history(
      application_id, previous_status, new_status, changed_by_admin_id, reason, metadata
    ) values (
      ${applicationId},
      ${previousStatus},
      ${input.status},
      ${adminId},
      ${reason},
      ${tx.json({
        infoRequestMessage,
        interviewScheduledAt: interviewScheduledAt?.toISOString() ?? null,
      })}
    )
  `;

  if (app.student_id) {
    const label = STATUS_LABELS[input.status].ar;
    await tx`
      insert into campus_notices(student_id, message)
      values (${app.student_id}, ${"تحديث حالة طلب السفير (" + app.reference_code + "): " + label})
    `;
  }

  await writeRecruitmentAudit(tx, adminId, "status_transition", applicationId, {
    previousStatus,
    newStatus: input.status,
    reason,
  });

  return {
    applicationId,
    referenceCode: String(app.reference_code),
    fullName: String(app.full_name),
    email: String(app.email),
    locale: app.locale === "en" ? ("en" as const) : ("ar" as const),
    studentId: app.student_id ? Number(app.student_id) : null,
    previousStatus,
    newStatus: input.status,
    infoRequestMessage,
    interviewScheduledAt: interviewScheduledAt?.toISOString() ?? null,
  };
}

export type AcceptProvisionInput = {
  promoCode?: string | null;
  commissionRatePercent?: string | number | null;
  discountPercent?: string | number | null;
  levelId?: number | null;
  eligibleCourseIds?: number[];
  reason?: string;
};

export type AcceptProvisionResult = {
  applicationId: number;
  referenceCode: string;
  fullName: string;
  email: string;
  locale: RecruitmentLang;
  alreadyProvisioned: boolean;
  provisioningMode: "linked_existing_account" | "activation_invitation";
  ambassadorUid: string;
  promoCode: string;
  studentId: number | null;
  activationToken: string | null;
  activationExpiresAt: string | null;
};

async function reserveUniquePromoCode(
  tx: Tx,
  preferred: string | null,
  fullName: string,
): Promise<string> {
  if (preferred) {
    const [usedProfile] =
      await tx`select 1 from campus_profiles where upper(code) = ${preferred} union all select 1 from teaching_promos where upper(code) = ${preferred} limit 1`;
    const [usedInvite] =
      await tx`select 1 from ambassador_activation_invitations where upper(promo_code) = ${preferred} and activated_at is null limit 1`;
    if (usedProfile || usedInvite) {
      throw new RecruitmentValidationError(
        "This promotional code is already in use. Choose another unique code.",
        { promoCode: "Promotional code already exists." },
        409,
      );
    }
    return preferred;
  }

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = generatePromoCodeCandidate(fullName);
    const [usedProfile] =
      await tx`select 1 from campus_profiles where upper(code) = ${candidate} union all select 1 from teaching_promos where upper(code) = ${candidate} limit 1`;
    const [usedInvite] =
      await tx`select 1 from ambassador_activation_invitations where upper(promo_code) = ${candidate} limit 1`;
    if (!usedProfile && !usedInvite) return candidate;
  }
  return "EM" + randomBytes(5).toString("hex").toUpperCase();
}

/**
 * Transactional and idempotent acceptance + ambassador provisioning.
 * - Links to an existing verified student account if one matches the applicant email.
 * - Otherwise issues a secure, hashed, single-use account activation invitation.
 * - Repeated calls return the existing provisioned profile or invitation without duplicating records.
 */
export async function acceptAndProvisionApplication(
  tx: Tx,
  applicationId: number,
  adminId: number,
  rawInput: AcceptProvisionInput,
): Promise<AcceptProvisionResult> {
  const [app] = await tx`
    select * from ambassador_applications
    where id = ${applicationId}
    for update
  `;
  if (!app) {
    throw new RecruitmentValidationError("Application not found.", {}, 404);
  }

  const currentStatus = app.status as ApplicationStatus;

  // Idempotent replay: already ACCEPTED and provisioned!
  if (currentStatus === "ACCEPTED" && app.provisioned_at) {
    if (app.ambassador_profile_student_id) {
      const [profile] = await tx`
        select student_id, code, ambassador_uid
        from campus_profiles
        where student_id = ${app.ambassador_profile_student_id}
      `;
      return {
        applicationId,
        referenceCode: String(app.reference_code),
        fullName: String(app.full_name),
        email: String(app.email),
        locale: app.locale === "en" ? "en" : "ar",
        alreadyProvisioned: true,
        provisioningMode: "linked_existing_account",
        ambassadorUid: String(profile?.ambassador_uid ?? ""),
        promoCode: String(profile?.code ?? ""),
        studentId: Number(app.ambassador_profile_student_id),
        activationToken: null,
        activationExpiresAt: null,
      };
    }

    const [existingInvite] = await tx`
      select ambassador_uid, promo_code, expires_at, activated_student_id
      from ambassador_activation_invitations
      where application_id = ${applicationId}
    `;
    if (existingInvite) {
      return {
        applicationId,
        referenceCode: String(app.reference_code),
        fullName: String(app.full_name),
        email: String(app.email),
        locale: app.locale === "en" ? "en" : "ar",
        alreadyProvisioned: true,
        provisioningMode: existingInvite.activated_student_id
          ? "linked_existing_account"
          : "activation_invitation",
        ambassadorUid: String(existingInvite.ambassador_uid),
        promoCode: String(existingInvite.promo_code),
        studentId: existingInvite.activated_student_id
          ? Number(existingInvite.activated_student_id)
          : null,
        activationToken: null,
        activationExpiresAt: existingInvite.expires_at
          ? new Date(existingInvite.expires_at).toISOString()
          : null,
      };
    }
  }

  if (
    currentStatus !== "ACCEPTED" &&
    !canTransitionStatus(currentStatus, "ACCEPTED")
  ) {
    throw new RecruitmentValidationError(
      `Cannot accept an application in ${currentStatus} status. Move it to UNDER_REVIEW or SHORTLISTED first.`,
      { status: "Transition to ACCEPTED not allowed from current status." },
      409,
    );
  }

  const preferredCode = validatePromoCode(rawInput.promoCode);
  let customRateBps = validateOptionalPercentBps(
    rawInput.commissionRatePercent,
    "commissionRatePercent",
  );
  let discountBps = validateOptionalPercentBps(
    rawInput.discountPercent,
    "discountPercent",
  );

  // Resolve ambassador level (default to rank_order = 1 Campus Ambassador if not specified).
  let resolvedLevelId: number | null = null;
  if (rawInput.levelId) {
    const [lvl] =
      await tx`select id, default_commission_bps, default_discount_bps from ambassador_levels where id = ${rawInput.levelId} and active = true`;
    if (!lvl) {
      throw new RecruitmentValidationError(
        "Selected ambassador level is invalid.",
      );
    }
    resolvedLevelId = Number(lvl.id);
    if (customRateBps === null && lvl.default_commission_bps != null) {
      customRateBps = Number(lvl.default_commission_bps);
    }
    if (discountBps === null && lvl.default_discount_bps != null) {
      discountBps = Number(lvl.default_discount_bps);
    }
  } else {
    const [defaultLvl] =
      await tx`select id from ambassador_levels where slug = 'campus_ambassador' limit 1`;
    resolvedLevelId = defaultLvl ? Number(defaultLvl.id) : null;
  }

  // Validate eligible courses if specified.
  const rawCourseIds = Array.isArray(rawInput.eligibleCourseIds)
    ? [
        ...new Set(
          rawInput.eligibleCourseIds
            .map(Number)
            .filter((n) => Number.isInteger(n) && n > 0),
        ),
      ]
    : [];
  if (rawCourseIds.length > 0) {
    const validCourses =
      await tx`select id from courses where id = any(${rawCourseIds}::int[])`;
    if (validCourses.length !== rawCourseIds.length) {
      throw new RecruitmentValidationError(
        "One or more selected courses do not exist.",
      );
    }
  }

  // Check for an existing verified student account by email.
  const [student] = await tx`
    select id, full_name, email
    from students
    where lower(email) = ${String(app.email).toLowerCase()}
      and active = true
      and email_verified_at is not null
    for update
  `;

  const reason =
    cleanMultiline(rawInput.reason ?? "", 500) ||
    "Application accepted and ambassador account provisioned";

  if (student) {
    const studentId = Number(student.id);
    const [existingProfile] = await tx`
      select student_id, code, ambassador_uid, status, enabled
      from campus_profiles
      where student_id = ${studentId}
      for update
    `;

    let finalCode: string;
    let finalUid: string;

    if (existingProfile) {
      if (!existingProfile.enabled || existingProfile.status !== "active") {
        throw new RecruitmentValidationError(
          "Review the inactive ambassador profile before linking this application.",
          {},
          409,
        );
      }
      finalCode = String(existingProfile.code);
      finalUid = existingProfile.ambassador_uid
        ? String(existingProfile.ambassador_uid)
        : generateAmbassadorUid();
      await tx`
        update campus_profiles
        set ambassador_uid = coalesce(ambassador_uid, ${finalUid}),
            level_id = coalesce(${resolvedLevelId}, level_id),
            custom_rate = coalesce(${customRateBps}, custom_rate),
            discount = coalesce(${discountBps}, discount)
        where student_id = ${studentId}
      `;
    } else {
      finalCode = await reserveUniquePromoCode(
        tx,
        preferredCode,
        String(app.full_name),
      );
      finalUid = generateAmbassadorUid();
      await tx`
        insert into campus_profiles(
          student_id, ambassador_uid, level_id, code, university, status, enabled, discount, custom_rate
        ) values (
          ${studentId}, ${finalUid}, ${resolvedLevelId}, ${finalCode}, ${String(app.university_name)}, 'active', true, ${discountBps}, ${customRateBps}
        )
      `;
      await tx`
        insert into campus_ledger(ambassador_id, event_key, kind)
        values (${studentId}, ${"opening:" + studentId}, 'opening')
        on conflict (event_key) do nothing
      `;
    }

    if (rawCourseIds.length > 0) {
      await tx`delete from campus_code_courses where ambassador_id = ${studentId}`;
      for (const courseId of rawCourseIds) {
        await tx`
          insert into campus_code_courses(ambassador_id, course_id)
          values (${studentId}, ${courseId})
          on conflict (ambassador_id, course_id) do nothing
        `;
      }
    }

    await tx`
      insert into campus_notices(student_id, message)
      values (${studentId}, ${"تم قبولك في برنامج سفراء المنصور · كودك الشخصي جاهز: " + finalCode})
    `;

    await tx`
      update ambassador_applications
      set status = 'ACCEPTED',
          student_id = ${studentId},
          ambassador_profile_student_id = ${studentId},
          assigned_level_id = ${resolvedLevelId},
          provisioned_at = now(),
          provisioned_by = ${adminId},
          updated_at = now()
      where id = ${applicationId}
    `;

    await tx`
      insert into ambassador_application_status_history(
        application_id, previous_status, new_status, changed_by_admin_id, reason, metadata
      ) values (
        ${applicationId}, ${currentStatus}, 'ACCEPTED', ${adminId}, ${reason},
        ${tx.json({
          provisioningMode: "linked_existing_account",
          studentId,
          ambassadorUid: finalUid,
          promoCode: finalCode,
        })}
      )
    `;

    await writeRecruitmentAudit(
      tx,
      adminId,
      "accept_and_provision",
      applicationId,
      {
        previousStatus: currentStatus,
        provisioningMode: "linked_existing_account",
        studentId,
        ambassadorUid: finalUid,
        promoCode: finalCode,
        customRateBps,
        discountBps,
        levelId: resolvedLevelId,
        eligibleCourseIds: rawCourseIds,
      },
    );

    return {
      applicationId,
      referenceCode: String(app.reference_code),
      fullName: String(app.full_name),
      email: String(app.email),
      locale: app.locale === "en" ? "en" : "ar",
      alreadyProvisioned: false,
      provisioningMode: "linked_existing_account",
      ambassadorUid: finalUid,
      promoCode: finalCode,
      studentId,
      activationToken: null,
      activationExpiresAt: null,
    };
  }

  // No existing verified student account: create a secure activation invitation!
  const finalCode = await reserveUniquePromoCode(
    tx,
    preferredCode,
    String(app.full_name),
  );
  const finalUid = generateAmbassadorUid();
  const activationToken = randomBytes(32).toString("base64url");
  const activationTokenHash = sha256Hex(activationToken);
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  await tx`
    insert into ambassador_activation_invitations(
      application_id,
      email,
      token_hash,
      ambassador_uid,
      promo_code,
      level_id,
      custom_rate_bps,
      discount_bps,
      eligible_course_ids,
      created_by_admin_id,
      expires_at
    ) values (
      ${applicationId},
      ${String(app.email).toLowerCase()},
      ${activationTokenHash},
      ${finalUid},
      ${finalCode},
      ${resolvedLevelId},
      ${customRateBps},
      ${discountBps},
      ${rawCourseIds},
      ${adminId},
      ${expiresAt}
    )
  `;

  await tx`
    update ambassador_applications
    set status = 'ACCEPTED',
        assigned_level_id = ${resolvedLevelId},
        provisioned_at = now(),
        provisioned_by = ${adminId},
        updated_at = now()
    where id = ${applicationId}
  `;

  await tx`
    insert into ambassador_application_status_history(
      application_id, previous_status, new_status, changed_by_admin_id, reason, metadata
    ) values (
      ${applicationId}, ${currentStatus}, 'ACCEPTED', ${adminId}, ${reason},
      ${tx.json({
        provisioningMode: "activation_invitation",
        ambassadorUid: finalUid,
        promoCode: finalCode,
        expiresAt: expiresAt.toISOString(),
      })}
    )
  `;

  await writeRecruitmentAudit(
    tx,
    adminId,
    "accept_and_provision",
    applicationId,
    {
      previousStatus: currentStatus,
      provisioningMode: "activation_invitation",
      ambassadorUid: finalUid,
      promoCode: finalCode,
      customRateBps,
      discountBps,
      levelId: resolvedLevelId,
      eligibleCourseIds: rawCourseIds,
    },
  );

  return {
    applicationId,
    referenceCode: String(app.reference_code),
    fullName: String(app.full_name),
    email: String(app.email),
    locale: app.locale === "en" ? "en" : "ar",
    alreadyProvisioned: false,
    provisioningMode: "activation_invitation",
    ambassadorUid: finalUid,
    promoCode: finalCode,
    studentId: null,
    activationToken,
    activationExpiresAt: expiresAt.toISOString(),
  };
}

export async function lookupActivationInvitation(
  rawToken: string,
  db: SqlExecutor = getClient(),
) {
  const token = rawToken.trim();
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) return null;
  const tokenHash = sha256Hex(token);

  const [inv] = await db`
    select inv.id, inv.application_id, inv.email, inv.ambassador_uid, inv.promo_code,
           inv.expires_at, inv.activated_at,
           a.full_name, a.university_name, a.faculty, a.reference_code
    from ambassador_activation_invitations inv
    join ambassador_applications a on a.id = inv.application_id
    where inv.token_hash = ${tokenHash}
    limit 1
  `;
  if (!inv) return null;

  const expired = new Date(inv.expires_at).getTime() <= Date.now();
  return {
    valid: !inv.activated_at && !expired,
    alreadyActivated: Boolean(inv.activated_at),
    expired,
    referenceCode: String(inv.reference_code),
    fullName: String(inv.full_name),
    email: String(inv.email),
    universityName: String(inv.university_name),
    faculty: String(inv.faculty),
    ambassadorUid: String(inv.ambassador_uid),
    promoCode: String(inv.promo_code),
    expiresAt: inv.expires_at,
  };
}

/**
 * Completes secure account activation for an accepted applicant.
 * Hashes password with PBKDF2-SHA256 (600,000 iterations), creates or links
 * the verified student account, provisions campus_profiles & ledger atomically,
 * and issues a real student_sessions token.
 */
export async function completeAccountActivation(
  tx: Tx,
  rawToken: string,
  password: string,
  meta: { ipAddress?: string | null; userAgent?: string | null } = {},
) {
  const token = rawToken.trim();
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) {
    throw new RecruitmentValidationError("Invalid activation link.", {}, 400);
  }
  if (
    typeof password !== "string" ||
    password.length < 8 ||
    password.length > 128
  ) {
    throw new RecruitmentValidationError(
      "Choose a password between 8 and 128 characters.",
      { password: "Password must be at least 8 characters." },
      400,
    );
  }

  const tokenHash = sha256Hex(token);
  const [inv] = await tx`
    select inv.*, a.full_name, a.whatsapp, a.university_name, a.faculty, a.academic_year
    from ambassador_activation_invitations inv
    join ambassador_applications a on a.id = inv.application_id
    where inv.token_hash = ${tokenHash} and a.status='ACCEPTED'
    for update of inv, a
  `;
  if (!inv) {
    throw new RecruitmentValidationError("Activation link not found.", {}, 404);
  }
  if (inv.activated_at) {
    throw new RecruitmentValidationError(
      "This ambassador account has already been activated. Sign in to continue.",
      {},
      409,
    );
  }
  if (new Date(inv.expires_at).getTime() <= Date.now()) {
    throw new RecruitmentValidationError(
      "This activation link has expired. Contact El Mansour Academy to issue a new one.",
      {},
      410,
    );
  }

  const email = String(inv.email).toLowerCase();
  const [existingStudent] = await tx`
    select id,active,email_verified_at,password_hash,password_salt from students where lower(email) = ${email} for update
  `;

  let studentId: number;
  if (existingStudent) {
    if (
      !existingStudent.active ||
      !existingStudent.email_verified_at ||
      !(
        await verifyPassword(
          password,
          existingStudent.password_salt,
          existingStudent.password_hash,
        )
      ).valid
    ) {
      throw new RecruitmentValidationError(
        "An account already exists. Use its current password or contact support.",
        {},
        409,
      );
    }
    studentId = Number(existingStudent.id);
  } else {
    const { hash, salt } = await hashPassword(password);
    const studyYear = academicYearToStudyYear(
      inv.academic_year as
        | "foundation"
        | "year_1"
        | "year_2"
        | "year_3"
        | "year_4"
        | "year_5_plus",
    );

    // Ensure phone uniqueness against students table gracefully.
    const phone = String(inv.whatsapp).slice(0, 24);
    const [phoneTaken] =
      await tx`select id from students where phone = ${phone} limit 1`;
    if (phoneTaken) {
      throw new RecruitmentValidationError(
        "This phone number belongs to another student. Contact support.",
        {},
        409,
      );
    }

    const [createdStudent] = await tx`
      insert into students(
        full_name, email, phone, study_year, faculty, university,
        password_hash, password_salt, active, email_verified_at
      ) values (
        ${String(inv.full_name)},
        ${email},
        ${phone},
        ${studyYear},
        ${String(inv.faculty)},
        ${String(inv.university_name)},
        ${hash},
        ${salt},
        true,
        now()
      ) returning id
    `;
    studentId = Number(createdStudent.id);
  }

  // Provision campus_profiles idempotently!
  const [existingProfile] = await tx`
    select student_id from campus_profiles where student_id = ${studentId} for update
  `;
  if (existingProfile) {
    throw new RecruitmentValidationError(
      "An ambassador profile already exists. Contact support to reconcile the invitation.",
      {},
      409,
    );
  }
  {
    await tx`
      insert into campus_profiles(
        student_id, ambassador_uid, level_id, code, university, status, enabled, discount, custom_rate
      ) values (
        ${studentId},
        ${String(inv.ambassador_uid)},
        ${inv.level_id ?? null},
        ${String(inv.promo_code)},
        ${String(inv.university_name)},
        'active',
        true,
        ${inv.discount_bps ?? null},
        ${inv.custom_rate_bps ?? null}
      )
    `;
  }

  await tx`
    insert into campus_ledger(ambassador_id, event_key, kind)
    values (${studentId}, ${"opening:" + studentId}, 'opening')
    on conflict (event_key) do nothing
  `;

  const courseIds: number[] = Array.isArray(inv.eligible_course_ids)
    ? inv.eligible_course_ids.map(Number)
    : [];
  for (const courseId of courseIds) {
    await tx`
      insert into campus_code_courses(ambassador_id, course_id)
      values (${studentId}, ${courseId})
      on conflict (ambassador_id, course_id) do nothing
    `;
  }

  await tx`
    insert into campus_notices(student_id, message)
    values (${studentId}, ${"مرحبًا بك في برنامج سفراء المنصور · كودك الشخصي: " + String(inv.promo_code)})
  `;

  await tx`
    update ambassador_activation_invitations
    set activated_at = now(),
        activated_student_id = ${studentId}
    where id = ${inv.id}
  `;

  await tx`
    update ambassador_applications
    set student_id = ${studentId},
        ambassador_profile_student_id = ${studentId},
        updated_at = now()
    where id = ${inv.application_id}
  `;

  // Issue standard student_sessions token so the new ambassador lands directly in /ambassador/dashboard.
  const sessionToken = randomToken(32);
  const sessionHash = await hashToken(sessionToken);
  const sessionExpires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  await tx`
    insert into student_sessions(student_id, token_hash, expires_at, ip_address, user_agent)
    values (${studentId}, ${sessionHash}, ${sessionExpires}, ${meta.ipAddress ?? null}, ${meta.userAgent ?? null})
  `;

  return {
    studentId,
    promoCode: String(inv.promo_code),
    ambassadorUid: String(inv.ambassador_uid),
    sessionToken,
    sessionExpires,
  };
}

export async function saveApplicationEvaluation(
  tx: Tx,
  applicationId: number,
  adminId: number,
  rawBody: Record<string, unknown>,
) {
  const [app] =
    await tx`select id from ambassador_applications where id = ${applicationId} for update`;
  if (!app) {
    throw new RecruitmentValidationError("Application not found.", {}, 404);
  }

  const scores = validateEvaluationPayload(rawBody);
  const summary = computeEvaluationSummary(scores);

  await tx`
    insert into ambassador_evaluations(
      application_id,
      reach_score,
      marketing_score,
      availability_score,
      motivation_score,
      experience_score,
      total_score,
      manual_review_completed,
      classification,
      reviewer_admin_id,
      reviewed_at,
      updated_at
    ) values (
      ${applicationId},
      ${scores.reachScore},
      ${scores.marketingScore},
      ${scores.availabilityScore},
      ${scores.motivationScore},
      ${scores.experienceScore},
      ${summary.totalScore},
      ${summary.manualReviewCompleted},
      ${summary.classification},
      ${adminId},
      now(),
      now()
    )
    on conflict (application_id) do update set
      reach_score = excluded.reach_score,
      marketing_score = excluded.marketing_score,
      availability_score = excluded.availability_score,
      motivation_score = excluded.motivation_score,
      experience_score = excluded.experience_score,
      total_score = excluded.total_score,
      manual_review_completed = excluded.manual_review_completed,
      classification = excluded.classification,
      reviewer_admin_id = excluded.reviewer_admin_id,
      reviewed_at = now(),
      updated_at = now()
  `;

  await writeRecruitmentAudit(
    tx,
    adminId,
    "evaluation_updated",
    applicationId,
    {
      ...scores,
      ...summary,
    },
  );

  return { ...scores, ...summary };
}

export async function addInternalAdminNote(
  tx: Tx,
  applicationId: number,
  adminId: number,
  rawNote: unknown,
) {
  const note = cleanMultiline(rawNote, 2000);
  if (note.length < 2) {
    throw new RecruitmentValidationError("Enter a note before saving.", {
      note: "Note cannot be empty.",
    });
  }
  const [app] =
    await tx`select id from ambassador_applications where id = ${applicationId}`;
  if (!app) {
    throw new RecruitmentValidationError("Application not found.", {}, 404);
  }

  const [created] = await tx`
    insert into ambassador_admin_notes(application_id, admin_id, note)
    values (${applicationId}, ${adminId}, ${note})
    returning id, note, created_at
  `;

  await writeRecruitmentAudit(tx, adminId, "note_added", applicationId, {
    noteId: created.id,
  });

  return {
    id: Number(created.id),
    note: String(created.note),
    createdAt: created.created_at,
  };
}

export async function updateProgramSettings(
  tx: Tx,
  adminId: number,
  body: Record<string, unknown>,
) {
  const retentionDays = Number(body.dataRetentionDays ?? 365);
  if (
    !Number.isInteger(retentionDays) ||
    retentionDays < 30 ||
    retentionDays > 3650
  ) {
    throw new RecruitmentValidationError(
      "Data retention days must be between 30 and 3650.",
      { dataRetentionDays: "Must be between 30 and 3650 days." },
    );
  }

  const [updated] = await tx`
    update ambassador_program_settings
    set applications_open = ${Boolean(body.applicationsOpen)},
        response_time_ar = ${cleanText(body.responseTimeAr ?? "", 240) || null},
        response_time_en = ${cleanText(body.responseTimeEn ?? "", 240) || null},
        show_commission_rates_public = ${Boolean(body.showCommissionRatesPublic)},
        show_certificates_public = ${Boolean(body.showCertificatesPublic)},
        show_rewards_public = ${Boolean(body.showRewardsPublic)},
        faq_commissions_ar = ${cleanMultiline(body.faqCommissionsAr ?? "", 1500) || null},
        faq_commissions_en = ${cleanMultiline(body.faqCommissionsEn ?? "", 1500) || null},
        faq_payouts_ar = ${cleanMultiline(body.faqPayoutsAr ?? "", 1500) || null},
        faq_payouts_en = ${cleanMultiline(body.faqPayoutsEn ?? "", 1500) || null},
        data_retention_days = ${retentionDays},
        updated_by = ${adminId},
        updated_at = now()
    where id = 1
    returning *
  `;

  await writeRecruitmentAudit(tx, adminId, "settings_updated", 1, {
    applicationsOpen: Boolean(body.applicationsOpen),
    showCommissionRatesPublic: Boolean(body.showCommissionRatesPublic),
    showCertificatesPublic: Boolean(body.showCertificatesPublic),
    showRewardsPublic: Boolean(body.showRewardsPublic),
    dataRetentionDays: retentionDays,
  });

  return updated;
}

export async function upsertUniversityDirectory(
  tx: Tx,
  adminId: number,
  body: Record<string, unknown>,
) {
  const name = cleanText(body.name, 180);
  if (name.length < 2) {
    throw new RecruitmentValidationError("University name is required.", {
      name: "Required",
    });
  }
  const nameEn = cleanText(body.nameEn ?? "", 180) || null;
  const category = cleanText(body.category ?? "public", 40);
  if (
    !["public", "national", "private", "technological", "institute"].includes(
      category,
    )
  ) {
    throw new RecruitmentValidationError("Invalid university category.");
  }
  const governorate = cleanText(body.governorate ?? "", 100) || null;
  const facultiesRaw = Array.isArray(body.faculties)
    ? body.faculties.map((f) => cleanText(f, 120)).filter(Boolean)
    : String(body.faculties ?? "")
        .split(/[,،\n]+/)
        .map((f) => cleanText(f, 120))
        .filter(Boolean);
  if (facultiesRaw.length === 0) {
    throw new RecruitmentValidationError("Provide at least one faculty.", {
      faculties: "At least one faculty is required.",
    });
  }
  const active = body.active !== false;

  const [saved] = await tx`
    insert into campus_universities(name, name_en, category, governorate, faculties, active)
    values (${name}, ${nameEn}, ${category}, ${governorate}, ${facultiesRaw}, ${active})
    on conflict (name) do update set
      name_en = excluded.name_en,
      category = excluded.category,
      governorate = excluded.governorate,
      faculties = excluded.faculties,
      active = excluded.active
    returning *
  `;

  await writeRecruitmentAudit(tx, adminId, "university_saved", saved.id, {
    name,
    category,
    active,
    facultyCount: facultiesRaw.length,
  });

  return saved;
}

export async function listAmbassadorLevels(db: SqlExecutor = getClient()) {
  const rows =
    await db`select * from ambassador_levels order by rank_order asc`;
  return rows.map((r) => ({
    id: Number(r.id),
    slug: String(r.slug),
    nameAr: String(r.name_ar),
    nameEn: String(r.name_en),
    rankOrder: Number(r.rank_order),
    defaultCommissionBps:
      r.default_commission_bps != null
        ? Number(r.default_commission_bps)
        : null,
    defaultDiscountBps:
      r.default_discount_bps != null ? Number(r.default_discount_bps) : null,
    requirements: (r.requirements ?? {}) as Record<string, unknown>,
    rewards: Array.isArray(r.rewards) ? r.rewards.map(String) : [],
    responsibilities: Array.isArray(r.responsibilities)
      ? r.responsibilities.map(String)
      : [],
    permissions: Array.isArray(r.permissions) ? r.permissions.map(String) : [],
    requiresSuperAdminApproval: Boolean(r.requires_super_admin_approval),
    active: Boolean(r.active),
  }));
}

export async function updateAmbassadorLevel(
  tx: Tx,
  adminId: number,
  body: Record<string, unknown>,
) {
  const levelId = Number(body.id);
  if (!Number.isInteger(levelId) || levelId <= 0) {
    throw new RecruitmentValidationError("Invalid ambassador level ID.");
  }
  const commissionBps = validateOptionalPercentBps(
    body.defaultCommissionPercent,
    "defaultCommissionPercent",
  );
  const discountBps = validateOptionalPercentBps(
    body.defaultDiscountPercent,
    "defaultDiscountPercent",
  );
  const nameAr = cleanText(body.nameAr, 120);
  const nameEn = cleanText(body.nameEn, 120);
  if (nameAr.length < 2 || nameEn.length < 2) {
    throw new RecruitmentValidationError(
      "Level names in Arabic and English are required.",
    );
  }
  const toList = (v: unknown) =>
    Array.isArray(v)
      ? v.map((x) => cleanText(x, 200)).filter(Boolean)
      : String(v ?? "")
          .split("\n")
          .map((x) => cleanText(x, 200))
          .filter(Boolean);

  const rewards = toList(body.rewards);
  const responsibilities = toList(body.responsibilities);
  const permissions = toList(body.permissions);
  const requirements =
    body.requirements && typeof body.requirements === "object"
      ? (body.requirements as Record<string, unknown>)
      : {};

  const [updated] = await tx`
    update ambassador_levels
    set name_ar = ${nameAr},
        name_en = ${nameEn},
        default_commission_bps = ${commissionBps},
        default_discount_bps = ${discountBps},
        requirements = ${tx.json(JSON.parse(JSON.stringify(requirements)))},
        rewards = ${tx.json(rewards)},
        responsibilities = ${tx.json(responsibilities)},
        permissions = ${tx.json(permissions)},
        requires_super_admin_approval = ${body.requiresSuperAdminApproval !== false},
        active = ${body.active !== false},
        updated_at = now()
    where id = ${levelId}
    returning *
  `;
  if (!updated) {
    throw new RecruitmentValidationError(
      "Ambassador level not found.",
      {},
      404,
    );
  }

  await writeRecruitmentAudit(tx, adminId, "level_updated", levelId, {
    nameEn,
    commissionBps,
    discountBps,
    requiresSuperAdminApproval: body.requiresSuperAdminApproval !== false,
  });

  return updated;
}

export async function purgeExpiredApplications(tx: Tx, adminId: number) {
  const deleted = await tx`
    delete from ambassador_applications
    where status in ('REJECTED', 'WITHDRAWN', 'ARCHIVED')
      and retention_expires_at is not null
      and retention_expires_at <= now()
    returning id, reference_code
  `;

  await writeRecruitmentAudit(tx, adminId, "retention_purge", "batch", {
    deletedCount: deleted.length,
  });

  return { deletedCount: deleted.length };
}

export async function exportApplicationsCsv(
  filters: ApplicationListFilters,
  db: SqlExecutor = getClient(),
): Promise<string> {
  const result = await listApplications(
    { ...filters, page: 1, pageSize: 100 },
    db,
  );
  // Fetch up to 5000 rows for export safely using same filter logic.
  const search = (filters.search ?? "").trim().slice(0, 120);
  const like = `%${search}%`;
  const university = (filters.university ?? "").trim().slice(0, 180);
  const academicYear = (filters.academicYear ?? "").trim();
  const status = (filters.status ?? "").trim();
  const hasExp =
    filters.hasExperience === "yes"
      ? true
      : filters.hasExperience === "no"
        ? false
        : null;
  const dateFrom =
    filters.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateFrom)
      ? filters.dateFrom
      : null;
  const dateTo =
    filters.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)
      ? filters.dateTo
      : null;

  const rows =
    result.pagination.total <= 100
      ? result.items
      : (
          await db`
            select
              a.reference_code,
              a.full_name,
              a.email,
              a.whatsapp,
              a.university_name,
              a.faculty,
              a.academic_year,
              a.estimated_reach,
              a.has_experience,
              a.weekly_availability,
              a.status,
              a.submitted_at,
              coalesce(e.total_score, 0)::int as total_score,
              coalesce(e.classification, 'PENDING_REVIEW') as classification
            from ambassador_applications a
            left join ambassador_evaluations e on e.application_id = a.id
            where (${search} = '' or a.full_name ilike ${like} or a.email ilike ${like} or a.reference_code ilike ${like} or a.university_name ilike ${like} or a.faculty ilike ${like})
              and (${university} = '' or a.university_name = ${university})
              and (${academicYear} = '' or a.academic_year = ${academicYear})
              and (${status} = '' or a.status = ${status})
              and (${hasExp}::boolean is null or a.has_experience = ${hasExp})
              and (${dateFrom}::text is null or a.submitted_at >= (${dateFrom}::date at time zone 'Africa/Cairo'))
              and (${dateTo}::text is null or a.submitted_at < ((${dateTo}::date + 1) at time zone 'Africa/Cairo'))
            order by a.submitted_at desc
            limit 5000
          `
        ).map((r) => ({
          referenceCode: String(r.reference_code),
          fullName: String(r.full_name),
          email: String(r.email),
          whatsapp: String(r.whatsapp),
          universityName: String(r.university_name),
          faculty: String(r.faculty),
          academicYear: String(r.academic_year),
          estimatedReach: String(r.estimated_reach),
          hasExperience: Boolean(r.has_experience),
          weeklyAvailability: String(r.weekly_availability),
          status: String(r.status),
          submittedAt: r.submitted_at,
          totalScore: Number(r.total_score),
          classification: String(r.classification),
        }));

  const headers = [
    "Reference",
    "Full Name",
    "Email",
    "WhatsApp",
    "University",
    "Faculty",
    "Academic Year",
    "Estimated Reach",
    "Previous Experience",
    "Weekly Availability",
    "Evaluation Score",
    "Classification",
    "Status",
    "Submitted At",
  ];

  const lines = [
    headers.map(neutralizeCsvCell).join(","),
    ...rows.map((row) =>
      [
        row.referenceCode,
        row.fullName,
        row.email,
        row.whatsapp,
        row.universityName,
        row.faculty,
        row.academicYear,
        row.estimatedReach,
        row.hasExperience ? "Yes" : "No",
        row.weeklyAvailability,
        row.totalScore,
        row.classification,
        row.status,
        row.submittedAt instanceof Date
          ? row.submittedAt.toISOString()
          : String(row.submittedAt),
      ]
        .map(neutralizeCsvCell)
        .join(","),
    ),
  ];

  return "\uFEFF" + lines.join("\r\n");
}
