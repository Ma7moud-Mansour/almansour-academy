import type {
  EstimatedReach,
  WeeklyAvailability,
} from "./constants.ts";

export const SCORE_LIMITS = {
  reach: 30,
  marketing: 30,
  availability: 20,
  motivation: 10,
  experience: 10,
  total: 100,
} as const;

export type EvaluationClassification =
  | "PENDING_REVIEW"
  | "STRONG_CANDIDATE"
  | "REQUIRES_REVIEW"
  | "LOWER_PRIORITY";

export type ProvisionalInput = {
  estimatedReach: EstimatedReach;
  isGroupAdmin: boolean;
  groupMemberCount: number | null;
  inStudentActivity: boolean;
  marketingChannels: string[];
  weeklyAvailability: WeeklyAvailability;
  hasExperience: boolean;
  experienceSummary: string | null;
};

export type ProvisionalScores = {
  provisionalReachScore: number;
  provisionalAvailabilityScore: number;
  provisionalExperienceScore: number;
  provisionalTotal: number;
};

/**
 * Calculates provisional scores ONLY for objectively structured fields.
 * Written answers (marketing mindset & motivation) are never auto-scored.
 * Self-reported reach and experience remain provisional until verified by a reviewer.
 */
export function computeProvisionalScores(
  input: ProvisionalInput,
): ProvisionalScores {
  const reachBaseMap: Record<EstimatedReach, number> = {
    under_50: 6,
    "50_100": 10,
    "101_300": 15,
    "301_500": 19,
    over_500: 22,
  };
  let reach = reachBaseMap[input.estimatedReach] ?? 6;
  if (input.isGroupAdmin) {
    reach += input.groupMemberCount && input.groupMemberCount >= 200 ? 4 : 2;
  }
  if (input.inStudentActivity) reach += 2;
  if (input.marketingChannels.length >= 3) reach += 2;
  const provisionalReachScore = clamp(reach, 0, SCORE_LIMITS.reach);

  const availabilityMap: Record<WeeklyAvailability, number> = {
    under_2h: 6,
    "2_4h": 12,
    "5_7h": 17,
    "8h_plus": 20,
  };
  const provisionalAvailabilityScore = clamp(
    availabilityMap[input.weeklyAvailability] ?? 6,
    0,
    SCORE_LIMITS.availability,
  );

  let experience = 0;
  if (input.hasExperience) {
    experience =
      input.experienceSummary && input.experienceSummary.trim().length >= 30
        ? 8
        : 5;
  }
  const provisionalExperienceScore = clamp(
    experience,
    0,
    SCORE_LIMITS.experience,
  );

  return {
    provisionalReachScore,
    provisionalAvailabilityScore,
    provisionalExperienceScore,
    provisionalTotal:
      provisionalReachScore +
      provisionalAvailabilityScore +
      provisionalExperienceScore,
  };
}

export type EvaluationScoreInput = {
  reachScore: number;
  marketingScore: number | null;
  availabilityScore: number;
  motivationScore: number | null;
  experienceScore: number;
};

export function computeEvaluationSummary(scores: EvaluationScoreInput): {
  totalScore: number;
  manualReviewCompleted: boolean;
  classification: EvaluationClassification;
} {
  const reach = clamp(Math.round(scores.reachScore), 0, SCORE_LIMITS.reach);
  const availability = clamp(
    Math.round(scores.availabilityScore),
    0,
    SCORE_LIMITS.availability,
  );
  const experience = clamp(
    Math.round(scores.experienceScore),
    0,
    SCORE_LIMITS.experience,
  );
  const marketing =
    scores.marketingScore === null
      ? null
      : clamp(Math.round(scores.marketingScore), 0, SCORE_LIMITS.marketing);
  const motivation =
    scores.motivationScore === null
      ? null
      : clamp(Math.round(scores.motivationScore), 0, SCORE_LIMITS.motivation);

  const totalScore = clamp(
    reach + availability + experience + (marketing ?? 0) + (motivation ?? 0),
    0,
    SCORE_LIMITS.total,
  );

  const manualReviewCompleted = marketing !== null && motivation !== null;

  let classification: EvaluationClassification = "PENDING_REVIEW";
  if (manualReviewCompleted) {
    if (totalScore >= 80) classification = "STRONG_CANDIDATE";
    else if (totalScore >= 60) classification = "REQUIRES_REVIEW";
    else classification = "LOWER_PRIORITY";
  }

  return { totalScore, manualReviewCompleted, classification };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
