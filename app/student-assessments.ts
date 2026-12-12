import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../db";
import {
  assignmentAnswers,
  assignmentAttempts,
  assignmentOptions,
  assignmentQuestions,
  assignments,
  quizAnswers,
  quizAttempts,
  quizOptions,
  quizQuestions,
  quizzes,
} from "../db/schema";
import { canAccessCourse } from "./student-content";
import type { CurrentStudent } from "./student-session";
import { deterministicShuffle, expiresAt } from "./assessment-utils";

export type AssessmentKind = "assignment" | "quiz";
export type SubmittedAnswer = {
  questionId: number;
  selectedOptionIds?: number[];
  textAnswer?: string;
};
type GenericQuestion = {
  id: number;
  type: "single_choice" | "multiple_choice" | "true_false" | "short_answer";
  question: string;
  explanation: string | null;
  points: number;
  sortOrder: number;
};

export async function loadStudentAssessment(
  kind: AssessmentKind,
  id: number,
  student: CurrentStudent,
) {
  const raw = await loadRaw(kind, id, student);
  if (!raw) return null;
  const changed = await expireTimedOut(
    kind,
    raw.attempts,
    raw.assessment.durationMinutes,
    raw.assessment.availableUntil,
  );
  const refreshed = changed ? await loadRaw(kind, id, student) : raw;
  if (!refreshed) return null;
  const active =
    refreshed.attempts.find((attempt) => attempt.status === "in_progress") ??
    null;
  const questionRows = refreshed.questions as GenericQuestion[];
  const ordered =
    active &&
    kind === "quiz" &&
    "shuffleQuestions" in refreshed.assessment &&
    refreshed.assessment.shuffleQuestions
      ? deterministicShuffle(questionRows, active.id)
      : questionRows;
  const showReview =
    kind === "assignment" ||
    ("showAnswersAfterSubmit" in refreshed.assessment &&
      refreshed.assessment.showAnswersAfterSubmit);
  const history = await buildHistory(kind, refreshed, showReview);
  return {
    available: inWindow(refreshed.assessment, new Date()),
    loadedAt: Date.now(),
    assessment: refreshed.assessment,
    attemptsUsed: refreshed.attempts.length,
    questionCount: questionRows.length,
    activeAttempt: active
      ? {
          id: active.id,
          attemptNumber: active.attemptNumber,
          startedAt: active.startedAt,
          expiresAt: expiresAt(
            active.startedAt,
            refreshed.assessment.durationMinutes,
            refreshed.assessment.availableUntil,
          ),
        }
      : null,
    questions: active
      ? ordered.map((question) => ({
          id: question.id,
          type: question.type,
          question: question.question,
          points: question.points,
          options: refreshed.options
            .filter((option) => option.questionId === question.id)
            .map((option) => ({ id: option.id, text: option.optionText })),
        }))
      : [],
    history,
  };
}

export async function startStudentAssessment(
  kind: AssessmentKind,
  id: number,
  student: CurrentStudent,
) {
  const raw = await loadRaw(kind, id, student);
  if (!raw) return { error: "الاختبار غير متاح", status: 404 } as const;
  const changed = await expireTimedOut(
    kind,
    raw.attempts,
    raw.assessment.durationMinutes,
    raw.assessment.availableUntil,
  );
  const latest = changed ? await loadRaw(kind, id, student) : raw;
  if (!latest) return { error: "الاختبار غير متاح", status: 404 } as const;
  if (!latest.questions.length || !inWindow(latest.assessment, new Date()))
    return { error: "التقييم غير متاح الآن", status: 409 } as const;
  const active = latest.attempts.find(
    (attempt) => attempt.status === "in_progress",
  );
  if (active) return { ok: true, attemptId: active.id } as const;
  if (latest.attempts.length >= latest.assessment.maxAttempts)
    return { error: "استخدمت كل المحاولات المتاحة", status: 409 } as const;
  const attemptNumber = latest.attempts.length + 1,
    maxScore = latest.questions.reduce(
      (sum, question) => sum + question.points,
      0,
    ),
    db = getDb();
  try {
    const [attempt] =
      kind === "assignment"
        ? await db
            .insert(assignmentAttempts)
            .values({
              assignmentId: id,
              studentId: student.id,
              attemptNumber,
              status: "in_progress",
              maxScore,
            })
            .returning({ id: assignmentAttempts.id })
        : await db
            .insert(quizAttempts)
            .values({
              quizId: id,
              studentId: student.id,
              attemptNumber,
              status: "in_progress",
              maxScore,
            })
            .returning({ id: quizAttempts.id });
    return { ok: true, attemptId: attempt.id } as const;
  } catch {
    const concurrent = await loadRaw(kind, id, student, true);
    const found = concurrent?.attempts.find(
      (attempt) => attempt.status === "in_progress",
    );
    if (found) return { ok: true, attemptId: found.id } as const;
    return { error: "تعذر بدء المحاولة، حاول مرة أخرى", status: 409 } as const;
  }
}

export async function submitStudentAssessment(
  kind: AssessmentKind,
  id: number,
  student: CurrentStudent,
  submitted: SubmittedAnswer[],
  attemptId?: number,
) {
  const raw = await loadRaw(kind, id, student);
  if (!raw) return { error: "الاختبار غير متاح", status: 404 } as const;
  const changed = await expireTimedOut(
    kind,
    raw.attempts,
    raw.assessment.durationMinutes,
    raw.assessment.availableUntil,
  );
  const latest = changed ? await loadRaw(kind, id, student) : raw;
  if (!latest) return { error: "الاختبار غير متاح", status: 404 } as const;
  if (!latest.questions.length || !inWindow(latest.assessment, new Date()))
    return { error: "التقييم غير متاح الآن", status: 409 } as const;
  const attempt = latest.attempts.find((item) => item.status === "in_progress");
  if (!attempt || attemptId !== attempt.id)
    return {
      error: "لا توجد محاولة نشطة أو انتهى الوقت",
      status: 409,
    } as const;
  const deadline = expiresAt(
    attempt.startedAt,
    latest.assessment.durationMinutes,
    latest.assessment.availableUntil,
  );
  const onTime = deadline
    ? sql`clock_timestamp() < ${deadline.toISOString()}::timestamptz`
    : undefined;
  const answerMap = new Map(
    submitted.map((answer) => [answer.questionId, answer]),
  );
  const questionIds = new Set(latest.questions.map((question) => question.id));
  if (submitted.some((answer) => !questionIds.has(answer.questionId)))
    return { error: "الإجابات غير صحيحة", status: 400 } as const;
  if (
    submitted.some((answer) =>
      (answer.selectedOptionIds ?? []).some(
        (optionId) =>
          !latest.options.some(
            (option) =>
              option.questionId === answer.questionId && option.id === optionId,
          ),
      ),
    )
  )
    return { error: "أحد الاختيارات غير صالح", status: 400 } as const;
  const maxScore = latest.questions.reduce(
    (sum, question) => sum + question.points,
    0,
  );
  const pendingManual = latest.questions.some(
    (question) => question.type === "short_answer",
  );
  let score = 0;
  const graded = latest.questions.map((question) => {
    const answer = answerMap.get(question.id),
      selected = [
        ...new Set((answer?.selectedOptionIds ?? []).filter(Number.isInteger)),
      ].sort((a, b) => a - b);
    if (question.type === "short_answer")
      return {
        questionId: question.id,
        selectedOptionIds: [],
        textAnswer: (answer?.textAnswer ?? "").trim() || null,
        correct: null,
        awardedPoints: null,
      };
    const allowed = latest.options.filter(
        (option) => option.questionId === question.id,
      ),
      correctIds = allowed
        .filter((option) => option.correct)
        .map((option) => option.id)
        .sort((a, b) => a - b);
    const correct =
        selected.length === correctIds.length &&
        selected.every((value, index) => value === correctIds[index]),
      awardedPoints = correct ? question.points : 0;
    score += awardedPoints;
    return {
      questionId: question.id,
      selectedOptionIds: selected,
      textAnswer: null,
      correct,
      awardedPoints,
    };
  });
  const percentage = maxScore ? (score / maxScore) * 100 : 0,
    passed = !pendingManual && percentage >= latest.assessment.passingScore,
    now = new Date(),
    db = getDb();
  const status = pendingManual ? "submitted" : "graded";
  if (kind === "assignment") {
    await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(assignmentAttempts)
        .set({
          status,
          score: pendingManual ? null : score,
          maxScore,
          percentage: pendingManual ? null : percentage,
          passed: pendingManual ? null : passed,
          submittedAt: now,
          gradedAt: pendingManual ? null : now,
        })
        .where(
          and(
            eq(assignmentAttempts.id, attempt.id),
            eq(assignmentAttempts.status, "in_progress"),
            onTime,
          ),
        )
        .returning({ id: assignmentAttempts.id });
      if (!claimed) throw new Error("ATTEMPT_ALREADY_CLOSED");
      if (graded.length)
        await tx
          .insert(assignmentAnswers)
          .values(
            graded.map((answer) => ({ attemptId: attempt.id, ...answer })),
          );
    });
  } else {
    await db.transaction(async (tx) => {
      const [claimed] = await tx
        .update(quizAttempts)
        .set({
          status,
          score: pendingManual ? null : score,
          maxScore,
          percentage: pendingManual ? null : percentage,
          passed: pendingManual ? null : passed,
          submittedAt: now,
          gradedAt: pendingManual ? null : now,
        })
        .where(
          and(
            eq(quizAttempts.id, attempt.id),
            eq(quizAttempts.status, "in_progress"),
            onTime,
          ),
        )
        .returning({ id: quizAttempts.id });
      if (!claimed) throw new Error("ATTEMPT_ALREADY_CLOSED");
      if (graded.length)
        await tx
          .insert(quizAnswers)
          .values(
            graded.map((answer) => ({ attemptId: attempt.id, ...answer })),
          );
    });
  }
  return {
    ok: true,
    pendingManual,
    score: pendingManual ? null : score,
    maxScore,
    percentage: pendingManual ? null : percentage,
    passed: pendingManual ? null : passed,
    attemptNumber: attempt.attemptNumber,
  } as const;
}

async function loadRaw(
  kind: AssessmentKind,
  id: number,
  student: CurrentStudent,
  enforceWindow = false,
) {
  const db = getDb(),
    now = new Date();
  if (kind === "assignment") {
    const [assessment] = await db
      .select()
      .from(assignments)
      .where(and(eq(assignments.id, id), eq(assignments.status, "published")))
      .limit(1);
    if (
      !assessment ||
      !(await canAccessCourse(student, assessment.courseId)) ||
      (enforceWindow && !inWindow(assessment, now))
    )
      return null;
    const [questions, allOptions, attempts] = await Promise.all([
      db
        .select()
        .from(assignmentQuestions)
        .where(eq(assignmentQuestions.assignmentId, id))
        .orderBy(
          asc(assignmentQuestions.sortOrder),
          asc(assignmentQuestions.id),
        ),
      db
        .select()
        .from(assignmentOptions)
        .where(
          inArray(
            assignmentOptions.questionId,
            db
              .select({ id: assignmentQuestions.id })
              .from(assignmentQuestions)
              .where(eq(assignmentQuestions.assignmentId, id)),
          ),
        )
        .orderBy(asc(assignmentOptions.sortOrder), asc(assignmentOptions.id)),
      db
        .select()
        .from(assignmentAttempts)
        .where(
          and(
            eq(assignmentAttempts.assignmentId, id),
            eq(assignmentAttempts.studentId, student.id),
          ),
        )
        .orderBy(asc(assignmentAttempts.attemptNumber)),
    ]);
    return { assessment, questions, options: allOptions, attempts };
  }
  const [assessment] = await db
    .select()
    .from(quizzes)
    .where(and(eq(quizzes.id, id), eq(quizzes.status, "published")))
    .limit(1);
  if (
    !assessment ||
    !(await canAccessCourse(student, assessment.courseId)) ||
    (enforceWindow && !inWindow(assessment, now))
  )
    return null;
  const [questions, allOptions, attempts] = await Promise.all([
    db
      .select()
      .from(quizQuestions)
      .where(eq(quizQuestions.quizId, id))
      .orderBy(asc(quizQuestions.sortOrder), asc(quizQuestions.id)),
    db
      .select()
      .from(quizOptions)
      .where(
        inArray(
          quizOptions.questionId,
          db
            .select({ id: quizQuestions.id })
            .from(quizQuestions)
            .where(eq(quizQuestions.quizId, id)),
        ),
      )
      .orderBy(asc(quizOptions.sortOrder), asc(quizOptions.id)),
    db
      .select()
      .from(quizAttempts)
      .where(
        and(
          eq(quizAttempts.quizId, id),
          eq(quizAttempts.studentId, student.id),
        ),
      )
      .orderBy(asc(quizAttempts.attemptNumber)),
  ]);
  return { assessment, questions, options: allOptions, attempts };
}

async function expireTimedOut(
  kind: AssessmentKind,
  attempts: { id: number; status: string; startedAt: Date }[],
  duration: number | null,
  close: Date | null,
) {
  let changed = false;
  const db = getDb(),
    now = Date.now();
  for (const attempt of attempts.filter(
    (item) =>
      item.status === "in_progress" &&
      (expiresAt(item.startedAt, duration, close)?.getTime() ?? Infinity) <=
        now,
  )) {
    changed = true;
    if (kind === "assignment")
      await db
        .update(assignmentAttempts)
        .set({ status: "expired", submittedAt: new Date() })
        .where(
          and(
            eq(assignmentAttempts.id, attempt.id),
            eq(assignmentAttempts.status, "in_progress"),
          ),
        );
    else
      await db
        .update(quizAttempts)
        .set({ status: "expired", submittedAt: new Date() })
        .where(
          and(
            eq(quizAttempts.id, attempt.id),
            eq(quizAttempts.status, "in_progress"),
          ),
        );
  }
  return changed;
}

async function buildHistory(
  kind: AssessmentKind,
  raw: Awaited<ReturnType<typeof loadRaw>> extends infer T
    ? NonNullable<T>
    : never,
  showReview: boolean,
) {
  const db = getDb(),
    history = [];
  const completed = raw.attempts
    .filter((a) => a.status !== "in_progress")
    .reverse();
  const ids = completed.filter((a) => a.status === "graded").map((a) => a.id);
  const all =
    !showReview || !ids.length
      ? []
      : kind === "assignment"
        ? await db
            .select()
            .from(assignmentAnswers)
            .where(inArray(assignmentAnswers.attemptId, ids))
        : await db
            .select()
            .from(quizAnswers)
            .where(inArray(quizAnswers.attemptId, ids));
  for (const attempt of completed) {
    const answers = all.filter((a) => a.attemptId === attempt.id);
    history.push({
      id: attempt.id,
      attemptNumber: attempt.attemptNumber,
      status: attempt.status,
      score: attempt.score,
      maxScore: attempt.maxScore,
      percentage: attempt.percentage,
      passed: attempt.passed,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      review:
        showReview && attempt.status === "graded"
          ? raw.questions.map((question) => {
              const answer = answers.find(
                (item) => item.questionId === question.id,
              );
              return {
                questionId: question.id,
                question: question.question,
                explanation: question.explanation,
                awardedPoints: answer?.awardedPoints ?? 0,
                points: question.points,
                textAnswer: answer?.textAnswer ?? null,
                selectedOptions: raw.options
                  .filter((option) =>
                    answer?.selectedOptionIds.includes(option.id),
                  )
                  .map((option) => option.optionText),
                correctOptions: raw.options
                  .filter(
                    (option) =>
                      option.questionId === question.id && option.correct,
                  )
                  .map((option) => option.optionText),
              };
            })
          : [],
    });
  }
  return history;
}
function inWindow(
  item: { availableFrom: Date | null; availableUntil: Date | null },
  now: Date,
) {
  return (
    (!item.availableFrom || item.availableFrom <= now) &&
    (!item.availableUntil || item.availableUntil > now)
  );
}
