import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "./constants.ts";

/**
 * Enforced backend state transition matrix for ambassador applications.
 * Prevents invalid status jumps and guarantees a consistent audit history.
 */
export const VALID_STATUS_TRANSITIONS: Record<
  ApplicationStatus,
  readonly ApplicationStatus[]
> = {
  SUBMITTED: [
    "UNDER_REVIEW",
    "SHORTLISTED",
    "ADDITIONAL_INFORMATION_REQUIRED",
    "INTERVIEW_REQUIRED",
    "REJECTED",
    "WITHDRAWN",
    "ARCHIVED",
  ],
  UNDER_REVIEW: [
    "SHORTLISTED",
    "ADDITIONAL_INFORMATION_REQUIRED",
    "INTERVIEW_REQUIRED",
    "ACCEPTED",
    "REJECTED",
    "WITHDRAWN",
    "ARCHIVED",
  ],
  SHORTLISTED: [
    "UNDER_REVIEW",
    "ADDITIONAL_INFORMATION_REQUIRED",
    "INTERVIEW_REQUIRED",
    "ACCEPTED",
    "REJECTED",
    "WITHDRAWN",
    "ARCHIVED",
  ],
  ADDITIONAL_INFORMATION_REQUIRED: [
    "UNDER_REVIEW",
    "SHORTLISTED",
    "INTERVIEW_REQUIRED",
    "REJECTED",
    "WITHDRAWN",
    "ARCHIVED",
  ],
  INTERVIEW_REQUIRED: [
    "UNDER_REVIEW",
    "SHORTLISTED",
    "ADDITIONAL_INFORMATION_REQUIRED",
    "ACCEPTED",
    "REJECTED",
    "WITHDRAWN",
    "ARCHIVED",
  ],
  ACCEPTED: ["ARCHIVED"],
  REJECTED: ["UNDER_REVIEW", "ARCHIVED"],
  WITHDRAWN: ["ARCHIVED"],
  ARCHIVED: [],
};

export function isApplicationStatus(value: unknown): value is ApplicationStatus {
  return (
    typeof value === "string" &&
    (APPLICATION_STATUSES as readonly string[]).includes(value)
  );
}

export function canTransitionStatus(
  from: ApplicationStatus,
  to: ApplicationStatus,
): boolean {
  return VALID_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}

export function allowedNextStatuses(
  from: ApplicationStatus,
): readonly ApplicationStatus[] {
  return VALID_STATUS_TRANSITIONS[from] ?? [];
}
