import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "../../db";
import {
  assignmentAttempts,
  assignments,
  courses,
  quizAttempts,
  quizzes,
} from "../../db/schema";
import StudentHeader from "../student-header";
import { getStudent } from "../student-session";

export const dynamic = "force-dynamic";

export default async function ResultsPage() {
  const student = await getStudent();
  if (!student) redirect("/signin");
  const db = getDb();

  const [assignmentRows, quizRows] = await Promise.all([
    db
      .select({
        id: assignmentAttempts.id,
        assessmentId: assignments.id,
        title: assignments.title,
        courseTitle: courses.title,
        courseSlug: courses.slug,
        attemptNumber: assignmentAttempts.attemptNumber,
        status: assignmentAttempts.status,
        score: assignmentAttempts.score,
        maxScore: assignmentAttempts.maxScore,
        percentage: assignmentAttempts.percentage,
        passed: assignmentAttempts.passed,
        submittedAt: assignmentAttempts.submittedAt,
      })
      .from(assignmentAttempts)
      .innerJoin(assignments, eq(assignmentAttempts.assignmentId, assignments.id))
      .innerJoin(courses, eq(assignments.courseId, courses.id))
      .where(eq(assignmentAttempts.studentId, student.id))
      .orderBy(desc(assignmentAttempts.startedAt)),
    db
      .select({
        id: quizAttempts.id,
        assessmentId: quizzes.id,
        title: quizzes.title,
        courseTitle: courses.title,
        courseSlug: courses.slug,
        attemptNumber: quizAttempts.attemptNumber,
        status: quizAttempts.status,
        score: quizAttempts.score,
        maxScore: quizAttempts.maxScore,
        percentage: quizAttempts.percentage,
        passed: quizAttempts.passed,
        submittedAt: quizAttempts.submittedAt,
      })
      .from(quizAttempts)
      .innerJoin(quizzes, eq(quizAttempts.quizId, quizzes.id))
      .innerJoin(courses, eq(quizzes.courseId, courses.id))
      .where(eq(quizAttempts.studentId, student.id))
      .orderBy(desc(quizAttempts.startedAt)),
  ]);

  const items = [
    ...assignmentRows.map((item) => ({
      ...item,
      kind: "واجب" as const,
      routeSegment: "assignments" as const,
    })),
    ...quizRows.map((item) => ({
      ...item,
      kind: "اختبار" as const,
      routeSegment: "quizzes" as const,
    })),
  ].sort(
    (a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0),
  );

  return (
    <main className="student-area" dir="rtl">
      <StudentHeader student={student} />
      <section className="results-page container">
        <span>متابعة المستوى</span>
        <h1>نتائجي ومحاولاتي</h1>
        <div className="results-grid">
          {items.map((item) => (
            <Link
              key={`${item.kind}-${item.id}`}
              href={`/learn/${item.courseSlug}/${item.routeSegment}/${item.assessmentId}`}
              className="result-card-link"
            >
              <header>
                <small>
                  {item.kind} · المحاولة {item.attemptNumber}
                </small>
                <ResultStatus item={item} />
              </header>
              <h2>{item.title}</h2>
              <p className="result-course-name">{item.courseTitle}</p>
              <b className="result-score">
                {item.status === "graded"
                  ? `${item.score} / ${item.maxScore}`
                  : item.status === "submitted"
                    ? "بانتظار التصحيح"
                    : item.status === "expired"
                      ? "انتهى الوقت"
                      : "محاولة جارية"}
              </b>
              {item.percentage !== null && (
                <div className="result-progress-row">
                  <div className="result-progress-track">
                    <i style={{ width: `${Math.min(100, item.percentage)}%` }} />
                  </div>
                  <span>{Math.round(item.percentage)}%</span>
                </div>
              )}
              <span className="result-review-cta">
                {item.status === "in_progress"
                  ? "استكمال المحاولة ←"
                  : "عرض تفاصيل ومراجعة المحاولة ←"}
              </span>
            </Link>
          ))}
          {!items.length && (
            <div className="student-empty">
              <h2>لا توجد نتائج حتى الآن</h2>
              <p>ابدأ أول واجب أو اختبار وهتظهر النتيجة هنا.</p>
              <Link href="/dashboard">الانتقال إلى كورساتي</Link>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function ResultStatus({
  item,
}: {
  item: { status: string; passed: boolean | null };
}) {
  return (
    <span
      className={
        item.passed
          ? "passed"
          : item.status === "submitted" || item.status === "in_progress"
            ? "pending"
            : "failed"
      }
    >
      {item.status === "graded"
        ? item.passed
          ? "ناجح"
          : "غير ناجح"
        : item.status === "submitted"
          ? "قيد التصحيح"
          : item.status === "expired"
            ? "منتهية"
            : "جارية"}
    </span>
  );
}
