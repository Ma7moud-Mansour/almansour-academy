import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { auditLogs, contentMonths, lectures, studentLectureAccess, studentMonthAccess, students } from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireApiAdmin();
  if (auth instanceof Response) return auth;
  const studentId = Number(new URL(request.url).searchParams.get("studentId"));
  if (!studentId) return invalid();
  const db = getDb();
  const [student] = await db.select({ id: students.id, fullName: students.fullName, academicYear: students.academicYear }).from(students).where(eq(students.id, studentId)).limit(1);
  if (!student) return Response.json({ error: "الطالب غير موجود" }, { status: 404 });
  const [months, lectureRows, monthAccess, lectureAccess] = await Promise.all([
    db.select().from(contentMonths).orderBy(asc(contentMonths.academicYear), asc(contentMonths.sortOrder)),
    db.select().from(lectures).orderBy(asc(lectures.monthId), asc(lectures.sortOrder)),
    db.select().from(studentMonthAccess).where(eq(studentMonthAccess.studentId, studentId)),
    db.select().from(studentLectureAccess).where(eq(studentLectureAccess.studentId, studentId)),
  ]);
  return Response.json({ student, months, lectures: lectureRows, monthAccess, lectureAccess });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin();
  if (auth instanceof Response) return auth;
  const body = await request.json() as Record<string, unknown>;
  const studentId = Number(body.studentId);
  const resourceId = Number(body.resourceId);
  const resource = body.resource;
  if (!studentId || !resourceId || (resource !== "month" && resource !== "lecture")) return invalid();
  const db = getDb();
  const now = new Date();
  if (resource === "month") {
    await db.insert(studentMonthAccess).values({ studentId, monthId: resourceId, source: "admin", grantedBy: auth.id, note: clean(body.note) || null })
      .onConflictDoUpdate({ target: [studentMonthAccess.studentId, studentMonthAccess.monthId], set: { source: "admin", status: "active", grantedBy: auth.id, note: clean(body.note) || null, grantedAt: now, revokedAt: null, updatedAt: now } });
  } else {
    await db.insert(studentLectureAccess).values({ studentId, lectureId: resourceId, source: "admin", grantedBy: auth.id, note: clean(body.note) || null })
      .onConflictDoUpdate({ target: [studentLectureAccess.studentId, studentLectureAccess.lectureId], set: { source: "admin", status: "active", grantedBy: auth.id, note: clean(body.note) || null, grantedAt: now, revokedAt: null, updatedAt: now } });
  }
  await db.insert(auditLogs).values({ adminId: auth.id, action: "grant_student_access", entityType: resource, entityId: String(resourceId), metadata: { studentId } });
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await requireApiAdmin();
  if (auth instanceof Response) return auth;
  const body = await request.json() as Record<string, unknown>;
  const studentId = Number(body.studentId);
  const resourceId = Number(body.resourceId);
  const resource = body.resource;
  if (!studentId || !resourceId || (resource !== "month" && resource !== "lecture")) return invalid();
  const db = getDb();
  const now = new Date();
  if (resource === "month") await db.update(studentMonthAccess).set({ status: "revoked", revokedAt: now, updatedAt: now }).where(and(eq(studentMonthAccess.studentId, studentId), eq(studentMonthAccess.monthId, resourceId)));
  else await db.update(studentLectureAccess).set({ status: "revoked", revokedAt: now, updatedAt: now }).where(and(eq(studentLectureAccess.studentId, studentId), eq(studentLectureAccess.lectureId, resourceId)));
  await db.insert(auditLogs).values({ adminId: auth.id, action: "revoke_student_access", entityType: resource, entityId: String(resourceId), metadata: { studentId } });
  return Response.json({ ok: true });
}

const clean = (value: unknown) => String(value ?? "").trim();
const invalid = () => Response.json({ error: "بيانات الصلاحية غير صحيحة" }, { status: 400 });
