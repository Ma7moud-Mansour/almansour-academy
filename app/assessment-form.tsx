"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState, useTransition } from "react";
import { secondsUntil } from "./assessment-utils";
import ConfirmDialog from "./confirm-dialog";

type Question = {
  id: number;
  type: "single_choice" | "multiple_choice" | "true_false" | "short_answer";
  question: string;
  points: number;
  options: { id: number; text: string }[];
};
type Assessment = {
  id: number;
  title: string;
  description: string;
  instructions: string | null;
  durationMinutes: number | null;
  maxAttempts: number;
  passingScore: number;
};
type Answer = {
  questionId: number;
  selectedOptionIds: number[];
  textAnswer: string;
};
type Review = {
  questionId: number;
  question: string;
  explanation: string | null;
  awardedPoints: number;
  points: number;
  textAnswer: string | null;
  selectedOptions: string[];
  correctOptions: string[];
};
type History = {
  id: number;
  attemptNumber: number;
  status: string;
  score: number | null;
  maxScore: number;
  percentage: number | null;
  passed: boolean | null;
  startedAt: Date | string;
  submittedAt: Date | string | null;
  review: Review[];
};
type Active = {
  id: number;
  attemptNumber: number;
  startedAt: Date | string;
  expiresAt: Date | string | null;
};

export default function AssessmentForm({
  kind,
  assessment,
  questions,
  questionCount,
  attemptsUsed,
  activeAttempt,
  history,
  backHref,
  available,
  loadedAt,
}: {
  kind: "assignment" | "quiz";
  assessment: Assessment;
  questions: Question[];
  questionCount: number;
  attemptsUsed: number;
  activeAttempt: Active | null;
  history: History[];
  backHref: string;
  available: boolean;
  loadedAt: number;
}) {
  const router = useRouter();
  const draftKey = activeAttempt
    ? `almansour:draft:${kind}:${assessment.id}:${activeAttempt.id}`
    : null;

  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [message, setMessage] = useState("");
  const [saving, setBusy] = useState(false);
  const [refreshing, transition] = useTransition();
  const busy = saving || refreshing;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const draftSaved = Boolean(draftKey && Object.keys(answers).length > 0);

  const expirationTime = activeAttempt?.expiresAt
    ? new Date(activeAttempt.expiresAt).getTime()
    : null;
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    expirationTime === null ? null : secondsUntil(expirationTime, loadedAt),
  );

  // Restore saved draft for active attempt after hydration
  useEffect(() => {
    if (!draftKey) return;
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<number, Answer>;
        if (parsed && typeof parsed === "object") {
          // Restoring client-only localStorage draft after hydration.
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setAnswers(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [draftKey]);

  // Persist draft whenever answers change
  useEffect(() => {
    if (!draftKey || !Object.keys(answers).length) return;
    try {
      window.localStorage.setItem(draftKey, JSON.stringify(answers));
    } catch {
      // Ignore storage quota errors
    }
  }, [draftKey, answers]);

  useEffect(() => {
    if (expirationTime === null) return;
    const start = performance.now();
    const timer = setInterval(
      () =>
        setRemainingSeconds(
          secondsUntil(expirationTime, loadedAt + performance.now() - start),
        ),
      1000,
    );
    return () => clearInterval(timer);
  }, [expirationTime, loadedAt]);

  useEffect(() => {
    if (remainingSeconds !== 0) return;
    const timeout = setTimeout(() => router.refresh(), 1200);
    return () => clearTimeout(timeout);
  }, [remainingSeconds, router]);

  const remainingAttempts = assessment.maxAttempts - attemptsUsed;
  const answeredCount = questions.filter((q) => {
    const ans = answers[q.id];
    if (!ans) return false;
    return q.type === "short_answer"
      ? ans.textAnswer.trim().length > 0
      : ans.selectedOptionIds.length > 0;
  }).length;
  const unansweredCount = Math.max(0, questions.length - answeredCount);
  const progressPercent = questions.length
    ? Math.round((answeredCount / questions.length) * 100)
    : 0;

  async function start() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/student/assessments/${kind}/${assessment.id}`,
        { method: "PATCH" },
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage(data.error || "تعذر بدء المحاولة");
        setBusy(false);
        return;
      }
      transition(() => router.refresh());
      setBusy(false);
    } catch {
      setMessage("حدث خطأ في الاتصال، حاول مرة تانية");
      setBusy(false);
    }
  }

  function select(question: Question, optionId: number, checked: boolean) {
    setAnswers((current) => {
      const old = current[question.id] ?? {
        questionId: question.id,
        selectedOptionIds: [],
        textAnswer: "",
      };
      const selected =
        question.type === "multiple_choice"
          ? checked
            ? [...new Set([...old.selectedOptionIds, optionId])]
            : old.selectedOptionIds.filter((id) => id !== optionId)
          : [optionId];
      return {
        ...current,
        [question.id]: { ...old, selectedOptionIds: selected },
      };
    });
  }

  function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy || !questions.length || remainingSeconds === 0) return;
    setConfirmOpen(true);
  }

  async function submitConfirmed() {
    setConfirmOpen(false);
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/student/assessments/${kind}/${assessment.id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            attemptId: activeAttempt?.id,
            answers: questions.map(
              (question) =>
                answers[question.id] ?? {
                  questionId: question.id,
                  selectedOptionIds: [],
                  textAnswer: "",
                },
            ),
          }),
        },
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage(data.error || "تعذر التسليم");
        if (response.status === 409) router.refresh();
        setBusy(false);
        return;
      }
      if (draftKey) {
        try {
          window.localStorage.removeItem(draftKey);
        } catch {
          // ignore
        }
      }
      transition(() => router.refresh());
      setBusy(false);
    } catch {
      setMessage("حدث خطأ في الاتصال أثناء التسليم، إجاباتك ما زالت محفوظة");
      setBusy(false);
    }
  }

  return (
    <main className="student-area assessment-page" dir="rtl">
      <section className="assessment-shell container">
        <Link href={backHref}>← الرجوع للمحتوى</Link>
        <header>
          <span>{kind === "quiz" ? "اختبار الكورس" : "واجب الكورس"}</span>
          <h1>{assessment.title}</h1>
          <p>{assessment.description}</p>
          {assessment.instructions && <aside>{assessment.instructions}</aside>}
          <div>
            <b>{questionCount} سؤال</b>
            <b>
              {assessment.durationMinutes
                ? `${assessment.durationMinutes} دقيقة`
                : "بدون وقت محدد"}
            </b>
            <b>المتبقي {Math.max(0, remainingAttempts)} محاولة</b>
            <b>النجاح من {assessment.passingScore}%</b>
          </div>
        </header>

        {message && (
          <div className="assessment-result" role="alert">
            {message}
          </div>
        )}

        {!activeAttempt &&
          remainingAttempts > 0 &&
          (!available || !questionCount ? (
            <p>لا توجد محاولة متاحة حاليًا</p>
          ) : (
            <section className="assessment-start">
              <h2>جاهز تبدأ؟</h2>
              <p>
                المحاولة والوقت هيبدأوا بمجرد الضغط على الزر. إجاباتك هتتحفظ
                تلقائيًا كمسودة أثناء الحل.
              </p>
              <button type="button" onClick={start} disabled={busy}>
                {busy ? "جاري البدء..." : "بدء محاولة جديدة"}
              </button>
            </section>
          ))}

        {activeAttempt && (
          <form onSubmit={handleFormSubmit}>
            <div className="assessment-progress">
              <div className="assessment-progress-meta">
                <b>
                  أجبت على {answeredCount} من {questions.length} سؤال
                </b>
                <div
                  className="assessment-progress-bar"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progressPercent}
                  aria-label={`تمت الإجابة على ${progressPercent}% من الأسئلة`}
                >
                  <span style={{ width: `${progressPercent}%` }} />
                </div>
              </div>
              {draftSaved && (
                <span className="assessment-draft-badge">مسودة محفوظة ✓</span>
              )}
              {remainingSeconds !== null && (
                <div
                  className={`assessment-timer ${remainingSeconds < 60 ? "danger" : ""}`}
                >
                  الوقت المتبقي: {formatTime(remainingSeconds)}
                </div>
              )}
            </div>

            {questions.map((question, index) => (
              <article className="assessment-question" key={question.id}>
                <small>
                  السؤال {index + 1} · {question.points} درجة
                </small>
                <h2>{question.question}</h2>
                {question.type === "short_answer" ? (
                  <textarea
                    value={answers[question.id]?.textAnswer ?? ""}
                    onChange={(event) =>
                      setAnswers((current) => ({
                        ...current,
                        [question.id]: {
                          questionId: question.id,
                          selectedOptionIds: [],
                          textAnswer: event.target.value,
                        },
                      }))
                    }
                    placeholder="اكتب إجابتك هنا"
                  />
                ) : (
                  <div className="assessment-options">
                    {question.options.map((option) => (
                      <label key={option.id}>
                        <input
                          type={
                            question.type === "multiple_choice"
                              ? "checkbox"
                              : "radio"
                          }
                          name={`question-${question.id}`}
                          checked={
                            answers[question.id]?.selectedOptionIds.includes(
                              option.id,
                            ) ?? false
                          }
                          onChange={(event) =>
                            select(question, option.id, event.target.checked)
                          }
                        />
                        <span>{option.text}</span>
                      </label>
                    ))}
                  </div>
                )}
              </article>
            ))}

            <button
              className="assessment-submit"
              type="submit"
              disabled={busy || !questions.length || remainingSeconds === 0}
            >
              {busy
                ? "جاري التسليم..."
                : remainingSeconds === 0
                  ? "انتهى الوقت"
                  : "تسليم الإجابات"}
            </button>
          </form>
        )}

        {!activeAttempt && remainingAttempts <= 0 && (
          <div className="assessment-result">
            استخدمت كل المحاولات المتاحة لهذا{" "}
            {kind === "quiz" ? "الاختبار" : "الواجب"}.
          </div>
        )}

        <section className="assessment-history">
          <h2>سجل المحاولات</h2>
          {history.map((attempt) => (
            <article key={attempt.id}>
              <header>
                <b>المحاولة {attempt.attemptNumber}</b>
                <Status attempt={attempt} />
              </header>
              <p>
                {attempt.status === "expired"
                  ? "انتهى الوقت قبل التسليم"
                  : attempt.status === "submitted"
                    ? "في انتظار التصحيح"
                    : attempt.score === null
                      ? "—"
                      : `${attempt.score} من ${attempt.maxScore} · ${Math.round(attempt.percentage ?? 0)}%`}
              </p>
              {attempt.review.length > 0 && (
                <details>
                  <summary>مراجعة الإجابات</summary>
                  {attempt.review.map((item) => (
                    <div className="answer-review" key={item.questionId}>
                      <b>{item.question}</b>
                      <span>
                        {item.awardedPoints} / {item.points}
                      </span>
                      {item.textAnswer && <p>إجابتك: {item.textAnswer}</p>}
                      {item.selectedOptions.length > 0 && (
                        <p>اختيارك: {item.selectedOptions.join("، ")}</p>
                      )}
                      {item.correctOptions.length > 0 && (
                        <p className="correct">
                          الصحيح: {item.correctOptions.join("، ")}
                        </p>
                      )}
                      {item.explanation && <small>{item.explanation}</small>}
                    </div>
                  ))}
                </details>
              )}
            </article>
          ))}
          {!history.length && <p>لا توجد محاولات سابقة.</p>}
        </section>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title="تأكيد تسليم الإجابات"
        message={
          unansweredCount > 0
            ? `ما زال عندك ${unansweredCount} سؤال بدون إجابة من أصل ${questions.length}. هل أنت متأكد إنك عايز تسلّم دلوقتي؟`
            : `أجبت على كل الأسئلة (${questions.length} من ${questions.length}). هل أنت متأكد من تسليم الإجابات الآن؟`
        }
        confirmLabel="تسليم الآن"
        busy={busy}
        onConfirm={submitConfirmed}
        onCancel={() => setConfirmOpen(false)}
      />
    </main>
  );
}

function Status({ attempt }: { attempt: History }) {
  return (
    <span
      className={
        attempt.passed
          ? "passed"
          : attempt.status === "submitted"
            ? "pending"
            : "failed"
      }
    >
      {attempt.status === "expired"
        ? "منتهية"
        : attempt.status === "submitted"
          ? "بانتظار التصحيح"
          : attempt.passed
            ? "ناجح"
            : "غير ناجح"}
    </span>
  );
}

function formatTime(total: number) {
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
