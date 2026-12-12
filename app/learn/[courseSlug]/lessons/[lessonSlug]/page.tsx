import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import LessonCompleteButton from "../../../../lesson-complete-button";
import { getStudentLesson } from "../../../../student-content";
import StudentHeader from "../../../../student-header";
import { getStudent } from "../../../../student-session";

export const dynamic = "force-dynamic";

export default async function LessonPage({
  params,
}: {
  params: Promise<{ courseSlug: string; lessonSlug: string }>;
}) {
  const student = await getStudent();
  if (!student) redirect("/signin");
  const { courseSlug, lessonSlug } = await params;
  const result = await getStudentLesson(student, courseSlug, lessonSlug);
  if (!result) notFound();
  const { course, module: currentModule, lesson, assignments, quizzes } = result;

  if (!lesson.accessible) {
    return (
      <main className="student-area" dir="rtl">
        <StudentHeader student={student} />
        <section className="content-denied">
          <div>
            <span aria-hidden="true">🔒</span>
            <h1>المحاضرة غير متاحة لحسابك</h1>
            <p>اشترك في الكورس لفتح هذه المحاضرة وباقي المحتوى.</p>
            <Link href={`/courses/${course.slug}`}>عرض تفاصيل الكورس</Link>
          </div>
        </section>
      </main>
    );
  }

  const orderedLessons = course.modules.flatMap((mod) =>
    mod.lessons.map((item) => ({ ...item, moduleTitle: mod.title })),
  );
  const currentIndex = orderedLessons.findIndex((item) => item.id === lesson.id);
  const prevLesson =
    currentIndex > 0 ? orderedLessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex >= 0 && currentIndex < orderedLessons.length - 1
      ? orderedLessons[currentIndex + 1]
      : null;

  const prevAccessible = prevLesson && prevLesson.accessible ? prevLesson : null;
  const nextAccessible = nextLesson && nextLesson.accessible ? nextLesson : null;

  const curriculumTree = (
    <>
      <div className="player-sidebar-head">
        <h2>محتوى الكورس</h2>
        <small>
          أنجزت {course.completedCount} من {course.lessonCount} محاضرة (
          {course.progressPercent}%)
        </small>
        <div
          className="course-progress" role="progressbar" aria-valuenow={course.progressPercent} aria-valuemin={0} aria-valuemax={100}
          aria-label={`نسبة الإنجاز ${course.progressPercent}%`}
        >
          <span style={{ width: `${course.progressPercent}%` }} />
        </div>
      </div>

      {course.modules.map((mod, modIndex) => (
        <section className="player-module" key={mod.id}>
          <h3>
            {String(modIndex + 1).padStart(2, "0")} · {mod.title}
          </h3>
          <ul>
            {mod.lessons.map((item, idx) => {
              const isCurrent = item.id === lesson.id;
              const statusIcon = item.completed
                ? "✓"
                : !item.accessible
                  ? "🔒"
                  : String(idx + 1);
              const classes = [
                "player-lesson-link",
                isCurrent ? "current" : "",
                item.completed ? "done" : "",
                !item.accessible ? "locked" : "",
              ]
                .filter(Boolean)
                .join(" ");

              if (!item.accessible) {
                return (
                  <li key={item.id}>
                    <span className={classes} aria-disabled="true">
                      <span className="player-lesson-status" aria-hidden="true">
                        {statusIcon}
                      </span>
                      <span className="player-lesson-title">
                        {item.title}
                        <span className="player-lesson-meta">مغلقة</span>
                      </span>
                    </span>
                  </li>
                );
              }

              return (
                <li key={item.id}>
                  <Link
                    href={`/learn/${course.slug}/lessons/${item.slug}`}
                    className={classes}
                    aria-current={isCurrent ? "page" : undefined}
                  >
                    <span className="player-lesson-status" aria-hidden="true">
                      {statusIcon}
                    </span>
                    <span className="player-lesson-title">
                      {item.title}
                      <span className="player-lesson-meta">
                        {item.durationMinutes
                          ? `${item.durationMinutes} دقيقة`
                          : "مدة مرنة"}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );

  return (
    <main className="student-area" dir="rtl">
      <StudentHeader student={student} />
      <div className="container course-player-layout">
        <section className="course-player-main">
          <Link href={`/learn/${course.slug}`}>← الرجوع إلى {course.title}</Link>
          <small>
            {currentModule.title} ·{" "}
            {lesson.preview && !course.enrolled
              ? "معاينة مجانية"
              : `المحاضرة ${currentIndex + 1} من ${orderedLessons.length}`}
          </small>
          <h1>{lesson.title}</h1>
          {lesson.description && <p>{lesson.description}</p>}

          {lesson.type === "video" && lesson.videoUrl ? (
            <div className="student-video">
              <iframe
                src={lesson.videoUrl}
                title={lesson.title}
                allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          ) : lesson.type === "video" ? (
            <div className="student-video-placeholder">
              سيتم إضافة فيديو المحاضرة قريبًا
            </div>
          ) : null}

          {lesson.type === "live" && lesson.videoUrl && (
            <a
              className="lecture-attachment"
              href={lesson.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              الدخول إلى البث المباشر ↗
            </a>
          )}

          {lesson.content && (
            <article className="lecture-content">{lesson.content}</article>
          )}

          {lesson.attachmentUrl && (
            <a
              className="lecture-attachment"
              href={lesson.attachmentUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              تحميل مرفقات المحاضرة ↓
            </a>
          )}

          {course.enrolled && (
            <LessonCompleteButton
              lessonId={lesson.id}
              initialCompleted={lesson.completed}
              nextLessonHref={
                nextAccessible
                  ? `/learn/${course.slug}/lessons/${nextAccessible.slug}`
                  : null
              }
              nextLessonTitle={nextAccessible?.title ?? null}
            />
          )}

          <nav className="lesson-nav-bar" aria-label="التنقل بين المحاضرات">
            {prevAccessible && (
              <Link
                className="lesson-nav-btn"
                href={`/learn/${course.slug}/lessons/${prevAccessible.slug}`}
              >
                → السابقة: {prevAccessible.title}
              </Link>
            )}
            {nextAccessible ? (
              <Link
                className="lesson-nav-btn next-lesson"
                href={`/learn/${course.slug}/lessons/${nextAccessible.slug}`}
              >
                التالية: {nextAccessible.title} ←
              </Link>
            ) : (
              <Link
                className="lesson-nav-btn next-lesson"
                href={`/learn/${course.slug}`}
              >
                الرجوع لصفحة الكورس ←
              </Link>
            )}
          </nav>

          <details className="player-curriculum-mobile">
            <summary>
              قائمة محاضرات الكورس ({course.completedCount}/{course.lessonCount})
            </summary>
            <div>{curriculumTree}</div>
          </details>

          {course.enrolled && (
            <section className="lecture-assignments">
              <h2>تقييمات المحاضرة</h2>
              {assignments.map((item) => (
                <AssessmentRow
                  key={`a-${item.id}`}
                  title={`واجب: ${item.title}`}
                  description={item.description}
                  meta={`${item.durationMinutes ? `${item.durationMinutes} دقيقة` : "بدون وقت محدد"} · ${item.maxAttempts} محاولة`}
                  href={`/learn/${course.slug}/assignments/${item.id}`}
                />
              ))}
              {quizzes.map((item) => (
                <AssessmentRow
                  key={`q-${item.id}`}
                  title={`اختبار: ${item.title}`}
                  description={item.description}
                  meta={`${item.durationMinutes ? `${item.durationMinutes} دقيقة` : "بدون وقت محدد"} · ${item.maxAttempts} محاولة`}
                  href={`/learn/${course.slug}/quizzes/${item.id}`}
                />
              ))}
              {!assignments.length && !quizzes.length && (
                <p>لا توجد تقييمات منشورة لهذه المحاضرة حاليًا.</p>
              )}
            </section>
          )}
        </section>

        <aside
          className="course-player-sidebar"
          aria-label="فهرس محاضرات الكورس"
        >
          {curriculumTree}
        </aside>
      </div>
    </main>
  );
}

function AssessmentRow({
  title,
  description,
  meta,
  href,
}: {
  title: string;
  description: string;
  meta: string;
  href: string;
}) {
  return (
    <article>
      <div>
        <b>{title}</b>
        <p>{description}</p>
      </div>
      <span>{meta}</span>
      <Link href={href}>ابدأ الآن</Link>
    </article>
  );
}
