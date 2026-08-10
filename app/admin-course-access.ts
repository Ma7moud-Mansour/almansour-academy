import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { assignmentQuestions, assignments, courses, quizQuestions, quizzes } from "../db/schema";
import type { AdminRole } from "./admin-auth";

export type CourseManager = { id: number; role: AdminRole };

export async function canManageCourse(manager: CourseManager, courseId: number) {
  if (manager.role !== "instructor") return true;
  const [course] = await getDb().select({ instructorId: courses.instructorId }).from(courses).where(eq(courses.id, courseId)).limit(1);
  return course?.instructorId === manager.id;
}

export async function instructorCourseIds(manager: CourseManager) {
  if (manager.role !== "instructor") return null;
  const rows = await getDb().select({ id: courses.id }).from(courses).where(eq(courses.instructorId, manager.id));
  return rows.map((row) => row.id);
}

export async function canManageAssignment(manager: CourseManager, assignmentId: number) {
  const [row] = await getDb().select({ courseId: assignments.courseId }).from(assignments).where(eq(assignments.id, assignmentId)).limit(1);
  return Boolean(row && await canManageCourse(manager, row.courseId));
}

export async function canManageAssignmentQuestion(manager: CourseManager, questionId: number) {
  const [row] = await getDb().select({ courseId: assignments.courseId }).from(assignmentQuestions)
    .innerJoin(assignments, eq(assignmentQuestions.assignmentId, assignments.id)).where(eq(assignmentQuestions.id, questionId)).limit(1);
  return Boolean(row && await canManageCourse(manager, row.courseId));
}

export async function canManageQuiz(manager: CourseManager, quizId: number) {
  const [row] = await getDb().select({ courseId: quizzes.courseId }).from(quizzes).where(eq(quizzes.id, quizId)).limit(1);
  return Boolean(row && await canManageCourse(manager, row.courseId));
}

export async function canManageQuizQuestion(manager: CourseManager, questionId: number) {
  const [row] = await getDb().select({ courseId: quizzes.courseId }).from(quizQuestions)
    .innerJoin(quizzes, eq(quizQuestions.quizId, quizzes.id)).where(eq(quizQuestions.id, questionId)).limit(1);
  return Boolean(row && await canManageCourse(manager, row.courseId));
}
