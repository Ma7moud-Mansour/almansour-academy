import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { calculatePrice, formatEgp } from "../../pricing";
import { getStudentCourse } from "../../student-content";
import StudentHeader from "../../student-header";
import { getStudent } from "../../student-session";
import CourseReviewForm from "../../course-review-form";
import CourseCheckout from "../../courses/[courseSlug]/course-checkout";

export const dynamic = "force-dynamic";

export default async function LearningCoursePage({
  params,
}: {
  params: Promise<{ courseSlug: string }>;
}) {
  const student = await getStudent();
  if (!student) redirect("/signin");
  const { courseSlug } = await params;
  const course = await getStudentCourse(student, courseSlug);
  if (!course) notFound();

  if (!course.enrolled) {
    const price = calculatePrice(course).finalPrice;
    return (
      <main className="student-area" dir="rtl">
        <StudentHeader student={student} />
        <section className="content-denied">
          <div className={price > 0 ? "course-locked-checkout" : undefined}>
            <span aria-hidden="true">🔒</span>
            <h1>اشترك في {course.title}</h1>
            <p>الاشتراك يفتح لك كل المحاضرات والاختبارات.</p>
            {price > 0 && (
              <CourseCheckout course={course} studentId={student.id} inline />
            )}
            <Link href={`/courses/${course.slug}`}>
              {price > 0
                ? "عرض تفاصيل الكورس"
                : `عرض تفاصيل الكورس · ${formatEgp(price)}`}
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const courseAssignments = course.assignments.filter(
    (item) => !item.moduleId && !item.lessonId,
  );
  const courseQuizzes = course.quizzes.filter(
    (item) => !item.moduleId && !item.lessonId,
  );

  return (
    <main className="student-area" dir="rtl">
      <StudentHeader student={student} />
      <section className="month-detail-hero">
        <div className="container">
          <Link href="/dashboard">← الرجوع لكورساتي</Link>
          <small>محتوى الكورس</small>
          <h1>{course.title}</h1>
          <p>{course.description}</p>
          <div className="month-price">
            أنجزت <b>{course.completedCount}</b> من{" "}
            <b>{course.lessonCount}</b> محاضرة ({course.progressPercent}%)
          </div>
        </div>
      </section>

      <section className="lecture-catalog container">
        <h2>محتوى الكورس</h2>
        {course.modules.map((module, moduleIndex) => (
          <section className="learning-module" key={module.id}>
            <header>
              <span>{String(moduleIndex + 1).padStart(2, "0")}</span>
              <div>
                <h3>{module.title}</h3>
                {module.description && <p>{module.description}</p>}
              </div>
            </header>
            {module.lessons.map((lesson, index) => (
              <article key={lesson.id}>
                <span className="lecture-number">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <small>
                    {lesson.durationMinutes
                      ? `${lesson.durationMinutes} دقيقة`
                      : "مدة مرنة"}{" "}
                    ·{" "}
                    {lesson.type === "video"
                      ? "فيديو"
                      : lesson.type === "article"
                        ? "مقال"
                        : lesson.type === "live"
                          ? "بث مباشر"
                          : "ملف"}
                  </small>
                  <h3>{lesson.title}</h3>
                  <p>{lesson.description}</p>
                </div>
                <Link
                  href={`/learn/${course.slug}/lessons/${lesson.slug}`}
                  className={lesson.completed ? "is-done" : undefined}
                >
                  {lesson.completed
                    ? "مكتملة ✓"
                    : lesson.preview
                      ? "معاينة مجانية"
                      : "فتح المحاضرة"}
                </Link>
              </article>
            ))}
            {!module.lessons.length && (
              <p className="empty-admin-row">
                لا توجد محاضرات منشورة في هذه الوحدة.
              </p>
            )}
            <AssessmentList
              title="تقييمات الوحدة"
              courseSlug={course.slug}
              assignments={course.assignments.filter(
                (item) => item.moduleId === module.id && !item.lessonId,
              )}
              quizzes={course.quizzes.filter(
                (item) => item.moduleId === module.id && !item.lessonId,
              )}
            />
          </section>
        ))}

        {!course.modules.length && (
          <div className="student-empty">
            <h3>سيتم نشر محتوى الكورس قريبًا</h3>
          </div>
        )}

        <AssessmentList
          title="تقييمات الكورس"
          courseSlug={course.slug}
          assignments={courseAssignments}
          quizzes={courseQuizzes}
        />

        {course.announcements.length > 0 && (
          <section className="course-announcements">
            <h2>إعلانات الكورس</h2>
            {course.announcements.map((item) => (
              <article key={item.id}>
                <small>
                  {item.publishedAt
                    ? new Date(item.publishedAt).toLocaleDateString("ar-EG")
                    : "إعلان جديد"}
                </small>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </section>
        )}

        <CourseReviewForm
          courseId={course.id}
          initialReview={course.ownReview}
        />
      </section>
    </main>
  );
}

type AssessmentItem = {
  id: number;
  title: string;
  description: string;
  durationMinutes: number | null;
  maxAttempts: number;
};

function AssessmentList({
  title,
  courseSlug,
  assignments,
  quizzes,
}: {
  title: string;
  courseSlug: string;
  assignments: AssessmentItem[];
  quizzes: AssessmentItem[];
}) {
  if (!assignments.length && !quizzes.length) return null;
  return (
    <section className="month-quizzes">
      <h2>{title}</h2>
      {assignments.map((item) => (
        <AssessmentRow
          key={`a-${item.id}`}
          item={item}
          label="واجب"
          href={`/learn/${courseSlug}/assignments/${item.id}`}
        />
      ))}
      {quizzes.map((item) => (
        <AssessmentRow
          key={`q-${item.id}`}
          item={item}
          label="اختبار"
          href={`/learn/${courseSlug}/quizzes/${item.id}`}
        />
      ))}
    </section>
  );
}

function AssessmentRow({
  item,
  label,
  href,
}: {
  item: AssessmentItem;
  label: string;
  href: string;
}) {
  return (
    <article>
      <div>
        <b>
          {label}: {item.title}
        </b>
        <p>{item.description}</p>
      </div>
      <span>
        {item.durationMinutes ? `${item.durationMinutes} دقيقة` : "بدون وقت محدد"}{" "}
        · {item.maxAttempts} محاولة
      </span>
      <Link href={href}>ابدأ {label}</Link>
    </article>
  );
}
