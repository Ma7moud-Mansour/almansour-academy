import test from "node:test";
import assert from "node:assert/strict";
import {
  neutralizeCsvCell,
  validateApplicationPayload,
  validateEvaluationPayload,
  validateOptionalPercentBps,
  validatePromoCode,
  RecruitmentValidationError,
} from "../app/recruitment/validation.ts";
import {
  computeEvaluationSummary,
  computeProvisionalScores,
} from "../app/recruitment/scoring.ts";
import {
  allowedNextStatuses,
  canTransitionStatus,
} from "../app/recruitment/lifecycle.ts";

function buildValidPayload(overrides: Record<string, unknown> = {}) {
  return {
    locale: "ar",
    fullName: "Ahmed Mohamed Ali",
    email: "ahmed.ali@example.edu.eg",
    whatsapp: "+20 101 234 5678",
    universityName: "جامعة القاهرة",
    isOtherUniversity: false,
    faculty: "الحاسبات والذكاء الاصطناعي",
    department: "علوم الحاسب",
    academicYear: "year_3",
    governorate: "الجيزة",
    isGroupAdmin: false,
    inStudentActivity: false,
    estimatedReach: "101_300",
    marketingChannels: ["whatsapp", "telegram", "university_communities"],
    hasExperience: true,
    experienceSummary:
      "Organized campus tech workshops and managed student community announcements for two semesters.",
    socialLinks: ["https://linkedin.com/in/ahmed-ali"],
    weeklyAvailability: "5_7h",
    answers: {
      why_ambassador:
        "I want to represent El Mansour Academy on campus and help peers discover practical courses.",
      promote_programming_course:
        "I would host a quick study-group walkthrough and share structured summaries with classmates.",
      handle_price_objection:
        "I would explain the structured curriculum, assignments, and long-term career value honestly.",
      needed_subjects: "Data structures, algorithms, and web development.",
    },
    agreements: {
      accurateInformation: true,
      noGuaranteedAcceptance: true,
      professionalRepresentation: true,
      noSpamOrMisleadingClaims: true,
      noUnauthorizedPricing: true,
      privacyProcessingConsent: true,
      commercialTermsCommunicated: true,
    },
    ...overrides,
  };
}

test("validates complete 4-step application and normalizes Egyptian WhatsApp", () => {
  const parsed = validateApplicationPayload(buildValidPayload());
  assert.equal(parsed.email, "ahmed.ali@example.edu.eg");
  assert.equal(parsed.whatsapp, "01012345678");
  assert.equal(parsed.marketingChannels.length, 3);
  assert.equal(parsed.socialLinks.length, 1);
});

test("rejects missing required fields, bad email/phone, and unaccepted agreements", () => {
  assert.throws(
    () =>
      validateApplicationPayload(
        buildValidPayload({
          fullName: "Ali",
          email: "not-an-email",
          whatsapp: "123",
          marketingChannels: [],
          agreements: { accurateInformation: true },
        }),
      ),
    (err: unknown) => {
      assert.ok(err instanceof RecruitmentValidationError);
      assert.ok(err.fieldErrors.fullName);
      assert.ok(err.fieldErrors.email);
      assert.ok(err.fieldErrors.whatsapp);
      assert.ok(err.fieldErrors.marketingChannels);
      assert.ok(err.fieldErrors["agreements.noGuaranteedAcceptance"]);
      return true;
    },
  );
});

test("enforces conditional fields for student group admin and student activity", () => {
  assert.throws(
    () =>
      validateApplicationPayload(
        buildValidPayload({
          isGroupAdmin: true,
          groupName: "",
          groupPlatform: "whatsapp",
          groupMemberCount: "",
          inStudentActivity: true,
          activityName: "",
          activityRole: "",
        }),
      ),
    (err: unknown) => {
      assert.ok(err instanceof RecruitmentValidationError);
      assert.ok(err.fieldErrors.groupName);
      assert.ok(err.fieldErrors.groupMemberCount);
      assert.ok(err.fieldErrors.activityName);
      assert.ok(err.fieldErrors.activityRole);
      return true;
    },
  );

  const validConditional = validateApplicationPayload(
    buildValidPayload({
      isGroupAdmin: true,
      groupName: "CS Class 2027",
      groupPlatform: "telegram",
      groupMemberCount: 420,
      inStudentActivity: true,
      activityName: "IEEE Student Branch",
      activityRole: "Marketing Lead",
    }),
  );
  assert.equal(validConditional.groupMemberCount, 420);
  assert.equal(validConditional.activityRole, "Marketing Lead");
});

test("blocks honeypot bots, impossible fast fills, and unsafe social URLs", () => {
  assert.throws(
    () => validateApplicationPayload(buildValidPayload({ website: "http://spam.bot" })),
    RecruitmentValidationError,
  );
  assert.throws(
    () => validateApplicationPayload(buildValidPayload({ startedAt: Date.now() - 500 })),
    RecruitmentValidationError,
  );
  assert.throws(
    () =>
      validateApplicationPayload(
        buildValidPayload({ socialLinks: ["javascript:alert(1)"] }),
      ),
    RecruitmentValidationError,
  );
});

test("computes provisional scores only for structured fields and classifies only after manual review", () => {
  const provisional = computeProvisionalScores({
    estimatedReach: "over_500",
    isGroupAdmin: true,
    groupMemberCount: 400,
    inStudentActivity: true,
    marketingChannels: ["whatsapp", "telegram", "facebook"],
    weeklyAvailability: "8h_plus",
    hasExperience: true,
    experienceSummary:
      "Led campus ambassador outreach across 4 faculties with measurable results.",
  });
  assert.equal(provisional.provisionalReachScore, 30);
  assert.equal(provisional.provisionalAvailabilityScore, 20);
  assert.equal(provisional.provisionalExperienceScore, 8);
  assert.equal(provisional.provisionalTotal, 58);

  const pending = computeEvaluationSummary({
    reachScore: 25,
    marketingScore: null,
    availabilityScore: 18,
    motivationScore: null,
    experienceScore: 8,
  });
  assert.equal(pending.manualReviewCompleted, false);
  assert.equal(pending.classification, "PENDING_REVIEW");

  const strong = computeEvaluationSummary({
    reachScore: 25,
    marketingScore: 26,
    availabilityScore: 18,
    motivationScore: 9,
    experienceScore: 8,
  });
  assert.equal(strong.totalScore, 86);
  assert.equal(strong.manualReviewCompleted, true);
  assert.equal(strong.classification, "STRONG_CANDIDATE");

  const review = computeEvaluationSummary({
    reachScore: 18,
    marketingScore: 20,
    availabilityScore: 14,
    motivationScore: 7,
    experienceScore: 5,
  });
  assert.equal(review.totalScore, 64);
  assert.equal(review.classification, "REQUIRES_REVIEW");

  const low = computeEvaluationSummary({
    reachScore: 10,
    marketingScore: 15,
    availabilityScore: 10,
    motivationScore: 5,
    experienceScore: 2,
  });
  assert.equal(low.totalScore, 42);
  assert.equal(low.classification, "LOWER_PRIORITY");
});

test("validates evaluation score bounds and rejects out-of-range values", () => {
  const valid = validateEvaluationPayload({
    reachScore: 24,
    marketingScore: 28,
    availabilityScore: 16,
    motivationScore: 9,
    experienceScore: 7,
  });
  assert.equal(valid.marketingScore, 28);

  assert.throws(
    () =>
      validateEvaluationPayload({
        reachScore: 31,
        marketingScore: 20,
        availabilityScore: 15,
        motivationScore: 8,
        experienceScore: 5,
      }),
    RecruitmentValidationError,
  );
});

test("enforces valid and invalid application status transitions", () => {
  assert.equal(canTransitionStatus("SUBMITTED", "UNDER_REVIEW"), true);
  assert.equal(canTransitionStatus("SUBMITTED", "ACCEPTED"), false);
  assert.equal(canTransitionStatus("UNDER_REVIEW", "SHORTLISTED"), true);
  assert.equal(canTransitionStatus("SHORTLISTED", "ACCEPTED"), true);
  assert.equal(canTransitionStatus("INTERVIEW_REQUIRED", "ACCEPTED"), true);
  assert.equal(canTransitionStatus("ACCEPTED", "REJECTED"), false);
  assert.equal(canTransitionStatus("ACCEPTED", "ARCHIVED"), true);
  assert.deepEqual(allowedNextStatuses("ARCHIVED"), []);
});

test("validates promo codes, percentages, and neutralizes CSV formulas", () => {
  assert.equal(validatePromoCode("mansour_2026"), "MANSOUR_2026");
  assert.throws(() => validatePromoCode("ab"), RecruitmentValidationError);
  assert.equal(validateOptionalPercentBps("12.5", "commission"), 1250);
  assert.throws(
    () => validateOptionalPercentBps("120", "commission"),
    RecruitmentValidationError,
  );
  assert.equal(neutralizeCsvCell("=CMD|' /C calc'!A0"), `"'=CMD|' /C calc'!A0"`);
  assert.equal(neutralizeCsvCell("+SUM(A1:A2)"), `"'` + `+SUM(A1:A2)"`);
});
