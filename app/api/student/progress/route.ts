import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import {
  courseModules,
  enrollments,
  lessonProgress,
  lessons,
} from "../../../../db/schema";
import { getStudent } from "../../../student-session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const student = await getStudent();
  if (!student)
    return Response.json({ error: "سجل الدخول أولًا" }, { status: 401 });
  const body = (await request.json()) as {
      lessonId?: unknown;
      completed?: unknown;
    },
    lessonId = Number(body.lessonId),
    completed = body.completed === true;
  if (!Number.isInteger(lessonId) || lessonId < 1)
    return Response.json({ error: "المحاضرة غير صحيحة" }, { status: 400 });
  return getDb().transaction(async (db) => {
    const [target] = await db
      .select({ lessonId: lessons.id, courseId: courseModules.courseId })
      .from(lessons)
      .innerJoin(courseModules, eq(lessons.moduleId, courseModules.id))
      .where(
        and(
          eq(lessons.id, lessonId),
          eq(lessons.published, true),
          eq(courseModules.published, true),
        ),
      )
      .limit(1);
    if (!target)
      return Response.json({ error: "المحاضرة غير موجودة" }, { status: 404 });
    const [enrollment] = await db
      .select({ id: enrollments.id })
      .from(enrollments)
      .where(
        and(
          eq(enrollments.studentId, student.id),
          eq(enrollments.courseId, target.courseId),
          inArray(enrollments.status, ["active", "completed"]),
        ),
      )
      .limit(1)
      .for("update");
    if (!enrollment)
      return Response.json(
        { error: "الكورس غير متاح لحسابك" },
        { status: 403 },
      );
    const now = new Date();
    await db
      .insert(lessonProgress)
      .values({
        studentId: student.id,
        lessonId,
        completed,
        completedAt: completed ? now : null,
      })
      .onConflictDoUpdate({
        target: [lessonProgress.studentId, lessonProgress.lessonId],
        set: { completed, completedAt: completed ? now : null, updatedAt: now },
      });
    await db.execute(
      sql`select refresh_completion(${target.courseId},${student.id})`,
    );
    const [record] = await db
      .select({ progressPercent: enrollments.progressPercent })
      .from(enrollments)
      .where(eq(enrollments.id, enrollment.id));
    return Response.json({ ok: true, completed, ...record });
  });
}
