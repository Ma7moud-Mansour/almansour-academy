import { timed, markRole } from "../performance";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  getStudentAnnouncements,
  getDashboardCourses,
} from "../student-content";
import StudentHeader from "../student-header";
import { getStudent } from "../student-session";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const student = await getStudent();
  if (!student) redirect("/signin");
  markRole("student");
  const [enrolled, announcements] = await timed("student.dashboard", () =>
    Promise.all([
      getDashboardCourses(student),
      getStudentAnnouncements(student),
    ]),
  );
  const recentAnnouncements = announcements.slice(0, 2);
  const olderAnnouncements = announcements.slice(2);

  return (
    <main className="student-area" dir="rtl">
      <StudentHeader student={student} />
      <section className="student-hero container">
        <span>حساب الطالب</span>
        <h1>كورساتي</h1>
        <p>
          {student.faculty} · الفرقة {student.studyYear} · {student.university}
        </p>
      </section>

      {recentAnnouncements.length > 0 && (
        <section className="dashboard-announcements container">
          <h2>آخر الإعلانات</h2>
          <div>
            {recentAnnouncements.map((item) => (
              <article key={item.id}>
                <small>{item.courseTitle || "إعلان عام"}</small>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
          {olderAnnouncements.length > 0 && (
            <details className="announcements-more">
              <summary>عرض {olderAnnouncements.length} إعلانات أقدم</summary>
              <div>
                {olderAnnouncements.map((item) => (
                  <article key={item.id}>
                    <small>{item.courseTitle || "إعلان عام"}</small>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                  </article>
                ))}
              </div>
            </details>
          )}
        </section>
      )}

      <section className="student-month-grid container">
        {enrolled.map((course) => {
          const nextLesson = course.nextSlug;
          const resumeHref = nextLesson
            ? `/learn/${course.slug}/lessons/${nextLesson}`
            : `/learn/${course.slug}`;
          return (
            <article className="student-month-card" key={course.id}>
              <div className="student-access-badge owned">مشترك في الكورس</div>
              <small>{course.level}</small>
              <h2>{course.title}</h2>
              <p>{course.description}</p>
              <div className="student-card-meta">
                <span>
                  أنجزت {course.completedCount} من {course.lessonCount} محاضرة
                </span>
                <b>{course.progressPercent}%</b>
              </div>
              <div
                className="course-progress"
                role="progressbar"
                aria-valuenow={course.progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`نسبة الإنجاز ${course.progressPercent}%`}
              >
                <span style={{ width: `${course.progressPercent}%` }} />
              </div>
              <div className="student-card-actions">
                <Link prefetch={false} href={resumeHref}>
                  {course.lessonCount > 0 &&
                  course.completedCount === course.lessonCount
                    ? "مراجعة الكورس"
                    : !nextLesson
                      ? "عرض الفهرس"
                      : course.completedCount
                        ? "أكمل من حيث توقفت"
                        : "ابدأ التعلم"}
                </Link>
                <Link
                  prefetch={false}
                  href={`/learn/${course.slug}`}
                  className="secondary-btn"
                >
                  محتوى الكورس
                </Link>
              </div>
            </article>
          );
        })}

        {!enrolled.length && (
          <div className="student-empty">
            <h2>لم تشترك في أي كورس بعد</h2>
            <p>تصفح الكورسات واختار المسار المناسب ليك عشان تبدأ.</p>
            <Link href="/courses">تصفح الكورسات</Link>
          </div>
        )}
      </section>
    </main>
  );
}
