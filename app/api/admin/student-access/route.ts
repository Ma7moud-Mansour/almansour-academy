import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import {
  auditLogs,
  courses,
  enrollments,
  students,
} from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";

import { enforceAccountLimit } from "@/app/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireApiAdmin(["super_admin", "admin"]);
  if (auth instanceof Response) return auth;
  const studentId = positiveInt(
    new URL(request.url).searchParams.get("studentId"),
  );
  if (!studentId) return invalid();
  const db = getDb();
  const [student] = await db
    .select({
      id: students.id,
      fullName: students.fullName,
      studyYear: students.studyYear,
      faculty: students.faculty,
      university: students.university,
    })
    .from(students)
    .where(eq(students.id, studentId))
    .limit(1);
  if (!student)
    return Response.json({ error: "الطالب غير موجود" }, { status: 404 });
  const [courseRows, accessRows] = await Promise.all([
    db.select().from(courses).orderBy(asc(courses.sortOrder), asc(courses.id)),
    db.select().from(enrollments).where(eq(enrollments.studentId, studentId)),
  ]);
  return Response.json({
    student,
    courses: courseRows,
    enrollments: accessRows,
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin(["super_admin", "admin"]);
  if (auth instanceof Response) return auth;
  const limited = enforceAccountLimit("enrollment-write", String(auth.id), 100);
  if (limited) return limited;
  const body = (await request.json()) as Record<string, unknown>;
  const studentId = positiveInt(body.studentId),
    courseId = positiveInt(body.courseId);
  if (!studentId || !courseId) return invalid();
  const db = getDb(),
    now = new Date(),
    note = clean(body.note) || null;
  const [[student], [course]] = await Promise.all([
    db
      .select({ id: students.id })
      .from(students)
      .where(eq(students.id, studentId))
      .limit(1),
    db
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.id, courseId))
      .limit(1),
  ]);
  if (!student || !course) return invalid();
  if (body.freeGrant !== true) return invalid();
  return db.transaction(async (tx) => {
    const [grant] = await tx
      .insert(enrollments)
      .values({
        studentId,
        courseId,
        source: "admin",
        grantedBy: auth.id,
        note,
      })
      .onConflictDoUpdate({
        target: [enrollments.studentId, enrollments.courseId],
        set: {
          source: "admin",
          status: "active",
          grantedBy: auth.id,
          note,
          revokedAt: null,
          completedAt: null,
          updatedAt: now,
        },
        setWhere: inArray(enrollments.status, ["suspended", "cancelled"]),
      })
      .returning({ id: enrollments.id });
    if (!grant)
      return Response.json({ error: "الاشتراك نشط بالفعل" }, { status: 409 });
    await tx.execute(sql`select refresh_completion(${courseId},${studentId})`);
    await tx
      .insert(auditLogs)
      .values({
        adminId: auth.id,
        action: "grant_student_access",
        entityType: "course",
        entityId: String(courseId),
        metadata: { studentId, freeGrant: true },
      });
    return Response.json({ ok: true });
  });
}

export async function DELETE(request: Request) {
  const auth = await requireApiAdmin(["super_admin", "admin"]);
  if (auth instanceof Response) return auth;
  const limited = enforceAccountLimit("enrollment-write", String(auth.id), 100);
  if (limited) return limited;
  const body = (await request.json()) as Record<string, unknown>;
  const studentId = positiveInt(body.studentId),
    courseId = positiveInt(body.courseId);
  if (!studentId || !courseId) return invalid();
  const now = new Date(),
    db = getDb();
  const [updated] = await db
    .update(enrollments)
    .set({ status: "suspended", revokedAt: now, updatedAt: now })
    .where(
      and(
        eq(enrollments.studentId, studentId),
        eq(enrollments.courseId, courseId),
      ),
    )
    .returning({ id: enrollments.id });
  if (!updated)
    return Response.json(
      { error: "لا توجد صلاحية لهذا الطالب على الكورس" },
      { status: 404 },
    );
  await db
    .insert(auditLogs)
    .values({
      adminId: auth.id,
      action: "revoke_student_access",
      entityType: "course",
      entityId: String(courseId),
      metadata: { studentId },
    });
  return Response.json({ ok: true });
}

function positiveInt(value: unknown) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}
function clean(value: unknown) {
  return String(value ?? "")
    .trim()
    .slice(0, 500);
}
function invalid() {
  return Response.json({ error: "بيانات الصلاحية غير صحيحة" }, { status: 400 });
}
