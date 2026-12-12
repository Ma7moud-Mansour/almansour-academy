import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { getDb } from "../db";
import {
  announcements,
  assignments,
  courseModules,
  courseReviews,
  courses,
  enrollments,
  lessonProgress,
  lessons,
  quizzes,
} from "../db/schema";
import type { CurrentStudent } from "./student-session";

export async function getStudentCatalog(
  student: CurrentStudent,
  slug?: string,
) {
  const db = getDb();
  const enrolled = inArray(
    courses.id,
    db
      .select({ id: enrollments.courseId })
      .from(enrollments)
      .where(
        and(
          eq(enrollments.studentId, student.id),
          inArray(enrollments.status, ["active", "completed"]),
        ),
      ),
  );
  const courseRows = await db
    .select()
    .from(courses)
    .where(
      slug
        ? and(
            eq(courses.slug, slug),
            or(
              enrolled,
              and(eq(courses.published, true), eq(courses.status, "published")),
            ),
          )
        : enrolled,
    )
    .orderBy(asc(courses.sortOrder), asc(courses.id));
  if (!courseRows.length) return [];
  const courseIds = courseRows.map((course) => course.id);
  const [moduleRows, enrollmentRows] = await Promise.all([
    db
      .select()
      .from(courseModules)
      .where(
        and(
          inArray(courseModules.courseId, courseIds),
          eq(courseModules.published, true),
        ),
      )
      .orderBy(asc(courseModules.sortOrder), asc(courseModules.id)),
    db
      .select()
      .from(enrollments)
      .where(
        and(
          eq(enrollments.studentId, student.id),
          inArray(enrollments.status, ["active", "completed"]),
          inArray(enrollments.courseId, courseIds),
        ),
      ),
  ]);
  const moduleIds = moduleRows.map((module) => module.id);
  const lessonRows = moduleIds.length
    ? await db
        .select({
          id: lessons.id,
          moduleId: lessons.moduleId,
          slug: lessons.slug,
          preview: lessons.preview,
          title: lessons.title,
          type: lessons.type,
          durationMinutes: lessons.durationMinutes,
          description: lessons.description,
        })
        .from(lessons)
        .where(
          and(
            inArray(lessons.moduleId, moduleIds),
            eq(lessons.published, true),
          ),
        )
        .orderBy(asc(lessons.sortOrder), asc(lessons.id))
    : [];
  const lessonIds = lessonRows.map((lesson) => lesson.id);
  const progressRows = lessonIds.length
    ? await db
        .select()
        .from(lessonProgress)
        .where(
          and(
            eq(lessonProgress.studentId, student.id),
            inArray(lessonProgress.lessonId, lessonIds),
          ),
        )
    : [];
  const activeCourseIds = new Set(enrollmentRows.map((row) => row.courseId));
  const completedLessonIds = new Set(
    progressRows.filter((row) => row.completed).map((row) => row.lessonId),
  );

  return courseRows.map((course) => {
    const enrolled = activeCourseIds.has(course.id);
    const modules = moduleRows
      .filter((module) => module.courseId === course.id)
      .map((module) => ({
        ...module,
        lessons: lessonRows
          .filter((lesson) => lesson.moduleId === module.id)
          .map((lesson) => ({
            ...lesson,
            accessible: enrolled || lesson.preview,
            completed: completedLessonIds.has(lesson.id),
          })),
      }));
    const allLessons = modules.flatMap((module) => module.lessons);
    const completedCount = allLessons.filter(
      (lesson) => lesson.completed,
    ).length;
    return {
      ...course,
      enrolled,
      modules,
      lessonCount: allLessons.length,
      completedCount,
      progressPercent: allLessons.length
        ? Math.round((completedCount / allLessons.length) * 100)
        : 0,
    };
  });
}

export async function getStudentCourse(student: CurrentStudent, slug: string) {
  const catalog = await getStudentCatalog(student, slug);
  const course = catalog.find((item) => item.slug === slug);
  if (!course) return null;
  if (!course.enrolled)
    return {
      ...course,
      assignments: [],
      quizzes: [],
      announcements: [],
      ownReview: null,
    };
  const now = new Date(),
    db = getDb();
  const [assignmentRows, quizRows, announcementRows, reviewRows] =
    await Promise.all([
      db
        .select()
        .from(assignments)
        .where(
          and(
            eq(assignments.courseId, course.id),
            eq(assignments.status, "published"),
          ),
        )
        .orderBy(asc(assignments.sortOrder), asc(assignments.id)),
      db
        .select()
        .from(quizzes)
        .where(
          and(eq(quizzes.courseId, course.id), eq(quizzes.status, "published")),
        )
        .orderBy(asc(quizzes.sortOrder), asc(quizzes.id)),
      db
        .select({
          id: announcements.id,
          title: announcements.title,
          body: announcements.body,
          publishedAt: announcements.publishedAt,
        })
        .from(announcements)
        .where(
          and(
            eq(announcements.published, true),
            or(
              isNull(announcements.courseId),
              eq(announcements.courseId, course.id),
            ),
          ),
        )
        .orderBy(desc(announcements.publishedAt), desc(announcements.id)),
      db
        .select({
          rating: courseReviews.rating,
          comment: courseReviews.comment,
          status: courseReviews.status,
        })
        .from(courseReviews)
        .where(
          and(
            eq(courseReviews.courseId, course.id),
            eq(courseReviews.studentId, student.id),
          ),
        )
        .limit(1),
    ]);
  return {
    ...course,
    assignments: assignmentRows.filter((item) => inWindow(item, now)),
    quizzes: quizRows.filter((item) => inWindow(item, now)),
    announcements: announcementRows,
    ownReview: reviewRows[0] ?? null,
  };
}

export async function getStudentAnnouncements(student: CurrentStudent) {
  const db = getDb(),
    enrollmentRows = await db
      .select({ courseId: enrollments.courseId })
      .from(enrollments)
      .where(
        and(
          eq(enrollments.studentId, student.id),
          inArray(enrollments.status, ["active", "completed"]),
        ),
      ),
    courseIds = enrollmentRows.map((row) => row.courseId);
  const audience = courseIds.length
    ? or(
        isNull(announcements.courseId),
        inArray(announcements.courseId, courseIds),
      )
    : isNull(announcements.courseId);
  return db
    .select({
      id: announcements.id,
      title: announcements.title,
      body: announcements.body,
      publishedAt: announcements.publishedAt,
      courseTitle: courses.title,
    })
    .from(announcements)
    .leftJoin(courses, eq(announcements.courseId, courses.id))
    .where(and(eq(announcements.published, true), audience))
    .orderBy(desc(announcements.publishedAt), desc(announcements.id))
    .limit(20);
}

export async function getStudentLesson(
  student: CurrentStudent,
  courseSlug: string,
  lessonSlug: string,
) {
  const course = await getStudentCourse(student, courseSlug);
  if (!course) return null;
  const courseModule = course.modules.find((item) =>
    item.lessons.some((lesson) => lesson.slug === lessonSlug),
  );
  const lesson = courseModule?.lessons.find((item) => item.slug === lessonSlug);
  if (!courseModule || !lesson) return null;
  const assignments = course.assignments.filter(
    (item) => item.lessonId === lesson.id,
  );
  const quizzes = course.quizzes.filter((item) => item.lessonId === lesson.id);
  const [media] = lesson.accessible
    ? await getDb()
        .select({
          content: lessons.content,
          videoUrl: lessons.videoUrl,
          attachmentUrl: lessons.attachmentUrl,
        })
        .from(lessons)
        .where(
          and(
            eq(lessons.id, lesson.id),
            eq(lessons.moduleId, courseModule.id),
            eq(lessons.published, true),
            course.enrolled ? undefined : eq(lessons.preview, true),
          ),
        )
        .limit(1)
    : [];
  if (lesson.accessible && !media) return null;
  return {
    course,
    module: courseModule,
    lesson: {
      ...lesson,
      content: media?.content ?? null,
      videoUrl: media?.videoUrl ?? null,
      attachmentUrl: media?.attachmentUrl ?? null,
    },
    assignments,
    quizzes,
  };
}

export async function canAccessCourse(
  student: CurrentStudent,
  courseId: number,
) {
  const [row] = await getDb()
    .select({ id: enrollments.id })
    .from(enrollments)
    .where(
      and(
        eq(enrollments.studentId, student.id),
        eq(enrollments.courseId, courseId),
        inArray(enrollments.status, ["active", "completed"]),
      ),
    )
    .limit(1);
  return Boolean(row);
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
