import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "../db";
import { contentMonths, lectureAssignments, lectures, monthQuizzes, studentLectureAccess, studentMonthAccess } from "../db/schema";
import type { CurrentStudent } from "./student-session";

export async function getStudentCatalog(student: CurrentStudent) {
  const db = getDb();
  const months = await db.select().from(contentMonths).where(and(
    eq(contentMonths.academicYear, student.academicYear), eq(contentMonths.published, true),
  )).orderBy(asc(contentMonths.sortOrder), asc(contentMonths.monthNumber));
  if (!months.length) return [];
  const monthIds = months.map(month => month.id);
  const [lectureRows, monthAccessRows, lectureAccessRows] = await Promise.all([
    db.select().from(lectures).where(and(inArray(lectures.monthId, monthIds), eq(lectures.published, true))).orderBy(asc(lectures.sortOrder), asc(lectures.id)),
    db.select({ monthId: studentMonthAccess.monthId }).from(studentMonthAccess).where(and(eq(studentMonthAccess.studentId, student.id), eq(studentMonthAccess.status, "active"), inArray(studentMonthAccess.monthId, monthIds))),
    db.select({ lectureId: studentLectureAccess.lectureId }).from(studentLectureAccess).where(and(eq(studentLectureAccess.studentId, student.id), eq(studentLectureAccess.status, "active"))),
  ]);
  const ownedMonths = new Set(monthAccessRows.map(row => row.monthId));
  const ownedLectures = new Set(lectureAccessRows.map(row => row.lectureId));
  return months.map(month => ({
    ...month,
    owned: ownedMonths.has(month.id),
    lectures: lectureRows.filter(lecture => lecture.monthId === month.id).map(lecture => ({
      ...lecture,
      accessible: lecture.preview || ownedMonths.has(month.id) || ownedLectures.has(lecture.id),
      accessReason: lecture.preview ? "preview" as const : ownedMonths.has(month.id) ? "month" as const : ownedLectures.has(lecture.id) ? "lecture" as const : null,
    })),
  }));
}

export async function getStudentMonth(student: CurrentStudent, slug: string) {
  const catalog = await getStudentCatalog(student);
  const month = catalog.find(item => item.slug === slug);
  if (!month) return null;
  if (!month.owned) return { ...month, quizzes: [] };
  const now = new Date();
  const rows = await getDb().select().from(monthQuizzes)
    .where(and(eq(monthQuizzes.monthId, month.id), eq(monthQuizzes.status, "published")))
    .orderBy(asc(monthQuizzes.sortOrder), asc(monthQuizzes.id));
  return { ...month, quizzes: rows.filter(item =>
    (!item.availableFrom || item.availableFrom <= now) && (!item.availableUntil || item.availableUntil >= now),
  ) };
}

export async function getStudentLecture(student: CurrentStudent, monthSlug: string, lectureSlug: string) {
  const month = await getStudentMonth(student, monthSlug);
  if (!month) return null;
  const lecture = month.lectures.find(item => item.slug === lectureSlug);
  if (!lecture) return null;
  if (!lecture.accessible) return { month, lecture, assignments: [] };
  const now = new Date();
  const rows = await getDb().select().from(lectureAssignments)
    .where(and(eq(lectureAssignments.lectureId, lecture.id), eq(lectureAssignments.status, "published")))
    .orderBy(asc(lectureAssignments.sortOrder), asc(lectureAssignments.id));
  const assignments = rows.filter(item =>
    (!item.availableFrom || item.availableFrom <= now) && (!item.availableUntil || item.availableUntil >= now),
  );
  return { month, lecture, assignments };
}

export async function canAccessLecture(student: CurrentStudent, lectureId: number) {
  const catalog = await getStudentCatalog(student);
  return catalog.some(month => month.lectures.some(lecture => lecture.id === lectureId && lecture.accessible));
}

export async function canAccessMonth(student: CurrentStudent, monthId: number) {
  const catalog = await getStudentCatalog(student);
  return catalog.some(month => month.id === monthId && month.owned);
}
