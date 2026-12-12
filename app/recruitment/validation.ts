import {
  ACADEMIC_YEARS,
  ESTIMATED_REACH_OPTIONS,
  GROUP_PLATFORMS,
  MARKETING_CHANNELS,
  MINDSET_QUESTIONS,
  REQUIRED_AGREEMENTS,
  WEEKLY_AVAILABILITY_OPTIONS,
  type AcademicYear,
  type AgreementKey,
  type EstimatedReach,
  type MarketingChannel,
  type MindsetQuestionKey,
  type RecruitmentLang,
  type WeeklyAvailability,
} from "./constants.ts";
import { SCORE_LIMITS } from "./scoring.ts";

export class RecruitmentValidationError extends Error {
  fieldErrors: Record<string, string>;
  statusCode: number;

  constructor(
    message: string,
    fieldErrors: Record<string, string> = {},
    statusCode = 400,
  ) {
    super(message);
    this.fieldErrors = fieldErrors;
    this.statusCode = statusCode;
  }
}

export type ValidatedApplicationInput = {
  idempotencyKey: string | null;
  locale: RecruitmentLang;
  fullName: string;
  email: string;
  whatsapp: string;
  universityId: number | null;
  universityName: string;
  isOtherUniversity: boolean;
  faculty: string;
  department: string | null;
  academicYear: AcademicYear;
  governorate: string | null;
  isGroupAdmin: boolean;
  groupName: string | null;
  groupPlatform: string | null;
  groupMemberCount: number | null;
  inStudentActivity: boolean;
  activityName: string | null;
  activityRole: string | null;
  estimatedReach: EstimatedReach;
  marketingChannels: MarketingChannel[];
  hasExperience: boolean;
  experienceSummary: string | null;
  socialLinks: string[];
  weeklyAvailability: WeeklyAvailability;
  answers: Record<MindsetQuestionKey, string>;
  agreements: Record<AgreementKey, boolean>;
};

export function cleanText(value: unknown, maxLen: number): string {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .trim()
    .replace(/[ \t]+/g, " ")
    .slice(0, maxLen);
}

export function cleanMultiline(value: unknown, maxLen: number): string {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, maxLen);
}

export function normalizeWhatsapp(value: unknown): string {
  const raw = String(value ?? "")
    .trim()
    .replace(/[\s().-]/g, "");
  if (raw.startsWith("+20")) return "0" + raw.slice(3);
  if (raw.startsWith("0020")) return "0" + raw.slice(4);
  if (raw.startsWith("20") && raw.length === 12 && /^201[0125]\d{8}$/.test(raw)) {
    return "0" + raw.slice(2);
  }
  return raw;
}

export function isValidWhatsapp(value: string): boolean {
  return /^01[0125]\d{8}$/.test(value) || /^\+\d{10,15}$/.test(value);
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.length <= 255;
}

export function parseSocialLinks(value: unknown): {
  links: string[];
  error?: string;
} {
  let rawItems: string[] = [];
  if (Array.isArray(value)) {
    rawItems = value.map((item) => String(item ?? "").trim()).filter(Boolean);
  } else if (typeof value === "string" && value.trim()) {
    rawItems = value
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (rawItems.length > 5) {
    return { links: [], error: "You may provide up to 5 public links." };
  }
  const links: string[] = [];
  for (const item of rawItems) {
    try {
      const parsed = new URL(item);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return {
          links: [],
          error: "Social or community links must start with https://",
        };
      }
      if (parsed.href.length > 400) {
        return { links: [], error: "Link URL is too long." };
      }
      if (!links.includes(parsed.href)) links.push(parsed.href);
    } catch {
      return {
        links: [],
        error: "Enter valid public URLs (starting with https://).",
      };
    }
  }
  return { links };
}

export function validateApplicationPayload(
  body: Record<string, unknown>,
): ValidatedApplicationInput {
  const errors: Record<string, string> = {};

  // Anti-bot honeypot field must always remain empty.
  const honeypot = String(body.website ?? "").trim();
  if (honeypot.length > 0) {
    throw new RecruitmentValidationError("Unable to process submission.", {}, 400);
  }

  // Optional form start timestamp anti-bot guard (reject impossibly fast < 2s fills if sent).
  if (typeof body.startedAt === "number" && Number.isFinite(body.startedAt)) {
    const elapsedMs = Date.now() - body.startedAt;
    if (elapsedMs >= 0 && elapsedMs < 2000) {
      throw new RecruitmentValidationError(
        "Please take a moment to review your application before submitting.",
        {},
        400,
      );
    }
  }

  const locale: RecruitmentLang = body.locale === "en" ? "en" : "ar";

  let idempotencyKey: string | null = null;
  if (body.idempotencyKey != null && body.idempotencyKey !== "") {
    const rawKey = String(body.idempotencyKey).trim();
    if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(rawKey)) {
      errors.idempotencyKey = "Invalid submission identifier.";
    } else {
      idempotencyKey = rawKey.toLowerCase();
    }
  }

  // Step 1 — Personal Information
  const fullName = cleanText(body.fullName, 160);
  if (fullName.length < 4 || !fullName.includes(" ")) {
    errors.fullName =
      locale === "en"
        ? "Enter your full name (first and last name)."
        : "يرجى كتابة الاسم بالكامل (الاسم الأول والأخير على الأقل).";
  }

  const email = cleanText(body.email, 255).toLowerCase();
  if (!isValidEmail(email)) {
    errors.email =
      locale === "en"
        ? "Enter a valid email address."
        : "يرجى إدخال بريد إلكتروني صحيح.";
  }

  const whatsapp = normalizeWhatsapp(body.whatsapp);
  if (!isValidWhatsapp(whatsapp)) {
    errors.whatsapp =
      locale === "en"
        ? "Enter a valid Egyptian or international WhatsApp number."
        : "يرجى إدخال رقم واتساب مصري أو دولي صحيح.";
  }

  const isOtherUniversity = Boolean(body.isOtherUniversity);
  const universityId =
    !isOtherUniversity &&
    body.universityId != null &&
    body.universityId !== "" &&
    Number.isInteger(Number(body.universityId)) &&
    Number(body.universityId) > 0
      ? Number(body.universityId)
      : null;

  const universityName = cleanText(body.universityName, 180);
  if (universityName.length < 2) {
    errors.universityName =
      locale === "en"
        ? "Select your university or enter its name."
        : "يرجى اختيار الجامعة أو كتابة اسمها.";
  }

  const faculty = cleanText(body.faculty, 180);
  if (faculty.length < 2) {
    errors.faculty =
      locale === "en"
        ? "Select or enter your faculty."
        : "يرجى اختيار أو كتابة اسم الكلية.";
  }

  const departmentRaw = cleanText(body.department, 180);
  const department = departmentRaw.length ? departmentRaw : null;

  const academicYear = String(body.academicYear ?? "") as AcademicYear;
  if (!ACADEMIC_YEARS.some((item) => item.value === academicYear)) {
    errors.academicYear =
      locale === "en"
        ? "Select your academic year."
        : "يرجى اختيار السنة الدراسية.";
  }

  const governorateRaw = cleanText(body.governorate, 100);
  const governorate = governorateRaw.length ? governorateRaw : null;

  // Step 2 — Community & Reach
  const isGroupAdmin = Boolean(body.isGroupAdmin);
  let groupName: string | null = null;
  let groupPlatform: string | null = null;
  let groupMemberCount: number | null = null;

  if (isGroupAdmin) {
    groupName = cleanText(body.groupName, 200);
    if (groupName.length < 2) {
      errors.groupName =
        locale === "en"
          ? "Enter the student group name."
          : "يرجى كتابة اسم الجروب الطلابي.";
    }
    const rawPlatform = cleanText(body.groupPlatform, 80).toLowerCase();
    if (!GROUP_PLATFORMS.some((p) => p.value === rawPlatform)) {
      errors.groupPlatform =
        locale === "en"
          ? "Select the group platform."
          : "يرجى اختيار منصة الجروب.";
    } else {
      groupPlatform = rawPlatform;
    }
    const count = Number(body.groupMemberCount);
    if (
      body.groupMemberCount === "" ||
      body.groupMemberCount == null ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 2_000_000
    ) {
      errors.groupMemberCount =
        locale === "en"
          ? "Enter the approximate number of members."
          : "يرجى إدخال العدد التقريبي لأعضاء الجروب.";
    } else {
      groupMemberCount = count;
    }
  }

  const inStudentActivity = Boolean(body.inStudentActivity);
  let activityName: string | null = null;
  let activityRole: string | null = null;

  if (inStudentActivity) {
    activityName = cleanText(body.activityName, 200);
    activityRole = cleanText(body.activityRole, 120);
    if (activityName.length < 2) {
      errors.activityName =
        locale === "en"
          ? "Enter the student organization or activity name."
          : "يرجى كتابة اسم النشاط الطلابي أو الأسرة.";
    }
    if (activityRole.length < 2) {
      errors.activityRole =
        locale === "en"
          ? "Enter your current role in the organization."
          : "يرجى كتابة دورك الحالي في النشاط الطلابي.";
    }
  }

  const estimatedReach = String(body.estimatedReach ?? "") as EstimatedReach;
  if (!ESTIMATED_REACH_OPTIONS.some((item) => item.value === estimatedReach)) {
    errors.estimatedReach =
      locale === "en"
        ? "Select your approximate student reach."
        : "يرجى اختيار مدى الوصول التقريبي للطلاب.";
  }

  const validChannelValues = new Set<string>(
    MARKETING_CHANNELS.map((c) => c.value),
  );
  const rawChannels = Array.isArray(body.marketingChannels)
    ? body.marketingChannels
    : [];
  const marketingChannels = [
    ...new Set(
      rawChannels
        .map((c) => String(c ?? "").trim())
        .filter((c) => validChannelValues.has(c)),
    ),
  ] as MarketingChannel[];

  if (marketingChannels.length === 0) {
    errors.marketingChannels =
      locale === "en"
        ? "Select at least one marketing channel."
        : "يرجى اختيار قناة تسويق واحدة على الأقل.";
  }

  const hasExperience = Boolean(body.hasExperience);
  const expSummaryRaw = hasExperience
    ? cleanMultiline(body.experienceSummary, 800)
    : "";
  const experienceSummary = expSummaryRaw.length ? expSummaryRaw : null;

  const parsedLinks = parseSocialLinks(body.socialLinks);
  if (parsedLinks.error) {
    errors.socialLinks =
      locale === "en"
        ? parsedLinks.error
        : "يرجى إدخال روابط عامة صحيحة تبدأ بـ https:// (بحد أقصى 5 روابط).";
  }

  // Step 3 — Marketing Mindset
  const rawAnswers =
    body.answers && typeof body.answers === "object"
      ? (body.answers as Record<string, unknown>)
      : {};
  const answers = {} as Record<MindsetQuestionKey, string>;

  for (const question of MINDSET_QUESTIONS) {
    const rawText = String(rawAnswers[question.key] ?? "").trim();
    const cleaned = cleanMultiline(rawText, question.maxLength + 1);
    if (cleaned.length < question.minLength) {
      errors[`answers.${question.key}`] =
        locale === "en"
          ? `Please provide at least ${question.minLength} characters.`
          : `يرجى كتابة إجابة لا تقل عن ${question.minLength} حرفًا.`;
    } else if (rawText.length > question.maxLength) {
      errors[`answers.${question.key}`] =
        locale === "en"
          ? `Please keep your answer within ${question.maxLength} characters.`
          : `يرجى ألا تتجاوز الإجابة ${question.maxLength} حرفًا.`;
    } else {
      answers[question.key] = cleaned;
    }
  }

  const weeklyAvailability = String(
    body.weeklyAvailability ?? "",
  ) as WeeklyAvailability;
  if (
    !WEEKLY_AVAILABILITY_OPTIONS.some(
      (item) => item.value === weeklyAvailability,
    )
  ) {
    errors.weeklyAvailability =
      locale === "en"
        ? "Select your weekly availability."
        : "يرجى اختيار الوقت المتاح أسبوعيًا.";
  }

  // Step 4 — Agreements (all must be explicitly true; never preselected)
  const rawAgreements =
    body.agreements && typeof body.agreements === "object"
      ? (body.agreements as Record<string, unknown>)
      : {};
  const agreements = {} as Record<AgreementKey, boolean>;
  for (const item of REQUIRED_AGREEMENTS) {
    const accepted = rawAgreements[item.key] === true;
    agreements[item.key] = accepted;
    if (!accepted) {
      errors[`agreements.${item.key}`] =
        locale === "en"
          ? "This acknowledgment is required."
          : "الموافقة على هذا البند مطلوبة.";
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new RecruitmentValidationError(
      locale === "en"
        ? "Please review the highlighted fields and complete all required information."
        : "يرجى مراجعة الحقول المحددة واستكمال البيانات المطلوبة.",
      errors,
      400,
    );
  }

  return {
    idempotencyKey,
    locale,
    fullName,
    email,
    whatsapp,
    universityId,
    universityName,
    isOtherUniversity,
    faculty,
    department,
    academicYear,
    governorate,
    isGroupAdmin,
    groupName,
    groupPlatform,
    groupMemberCount,
    inStudentActivity,
    activityName,
    activityRole,
    estimatedReach,
    marketingChannels,
    hasExperience,
    experienceSummary,
    socialLinks: parsedLinks.links,
    weeklyAvailability,
    answers,
    agreements,
  };
}

export function validateEvaluationPayload(body: Record<string, unknown>) {
  const errors: Record<string, string> = {};
  const reachScore = parseScoreInt(body.reachScore, 0, SCORE_LIMITS.reach);
  const availabilityScore = parseScoreInt(
    body.availabilityScore,
    0,
    SCORE_LIMITS.availability,
  );
  const experienceScore = parseScoreInt(
    body.experienceScore,
    0,
    SCORE_LIMITS.experience,
  );
  const marketingScore =
    body.marketingScore === null ||
    body.marketingScore === "" ||
    body.marketingScore === undefined
      ? null
      : parseScoreInt(body.marketingScore, 0, SCORE_LIMITS.marketing);
  const motivationScore =
    body.motivationScore === null ||
    body.motivationScore === "" ||
    body.motivationScore === undefined
      ? null
      : parseScoreInt(body.motivationScore, 0, SCORE_LIMITS.motivation);

  if (reachScore === undefined)
    errors.reachScore = `Reach score must be 0–${SCORE_LIMITS.reach}.`;
  if (availabilityScore === undefined)
    errors.availabilityScore = `Availability score must be 0–${SCORE_LIMITS.availability}.`;
  if (experienceScore === undefined)
    errors.experienceScore = `Experience score must be 0–${SCORE_LIMITS.experience}.`;
  if (marketingScore === undefined)
    errors.marketingScore = `Marketing score must be 0–${SCORE_LIMITS.marketing}.`;
  if (motivationScore === undefined)
    errors.motivationScore = `Motivation score must be 0–${SCORE_LIMITS.motivation}.`;

  if (Object.keys(errors).length > 0) {
    throw new RecruitmentValidationError("Invalid evaluation scores.", errors);
  }

  return {
    reachScore: reachScore!,
    marketingScore: marketingScore ?? null,
    availabilityScore: availabilityScore!,
    motivationScore: motivationScore ?? null,
    experienceScore: experienceScore!,
  };
}

function parseScoreInt(
  value: unknown,
  min: number,
  max: number,
): number | undefined {
  if (typeof value === "boolean" || value === null || value === "") return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return undefined;
  return n;
}

export function validatePromoCode(raw: unknown): string | null {
  if (raw == null || String(raw).trim() === "") return null;
  const code = String(raw).trim().toUpperCase();
  if (!/^[A-Z0-9_-]{4,32}$/.test(code)) {
    throw new RecruitmentValidationError(
      "Promotional code must be 4–32 uppercase letters, digits, hyphens, or underscores.",
      { promoCode: "Invalid promotional code format." },
    );
  }
  return code;
}

export function validateOptionalPercentBps(
  raw: unknown,
  fieldName: string,
): number | null {
  if (raw == null || String(raw).trim() === "") return null;
  const s = String(raw).trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) {
    throw new RecruitmentValidationError(
      `Invalid percentage for ${fieldName}.`,
      { [fieldName]: "Enter a valid percentage between 0 and 100." },
    );
  }
  const bps = Math.round(Number(s) * 100);
  if (bps < 0 || bps > 10000) {
    throw new RecruitmentValidationError(
      `${fieldName} must be between 0% and 100%.`,
      { [fieldName]: "Percentage must be between 0 and 100." },
    );
  }
  return bps;
}

export function neutralizeCsvCell(value: unknown): string {
  const str = String(value ?? "").replace(/\r\n|\r|\n/g, " ");
  const safe = /^[=+\-@\t\r]/.test(str) ? "'" + str : str;
  return `"${safe.replaceAll('"', '""')}"`;
}
