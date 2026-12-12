import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import { students, studentSessions } from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { writeAudit } from "../../../audit";
import { parseStudentProfile } from "../../../student-profile";

export const dynamic = "force-dynamic";

const publicFields = {
  id: students.id, fullName: students.fullName, email: students.email, phone: students.phone,
  studyYear: students.studyYear, faculty: students.faculty, university: students.university,
  active: students.active, createdAt: students.createdAt,
};

export async function GET(request:Request) {
  const auth = await requireApiAdmin();
  if (auth instanceof Response) return auth;
  const params=new URL(request.url).searchParams;
  const page=Math.min(100000,Math.max(1,parseInt(params.get("page")||"1",10)||1));
  const q=params.get("q")?.trim()||"";
  const rows=await getDb().select(publicFields).from(students).where(q?sql`strpos(lower(concat_ws(' ',${students.fullName},${students.email},${students.phone},${students.faculty},${students.university})),lower(${q}))>0`:undefined).orderBy(desc(students.createdAt),desc(students.id)).limit(26).offset((page-1)*25);
  return Response.json({students:rows.slice(0,25),hasMore:rows.length>25});
}

export async function PUT(request: Request) {
  const auth = await requireApiAdmin();
  if (auth instanceof Response) return auth;
  const body = await request.json() as Record<string, unknown>;
  const id = Number(body.id);
  if (!id) return Response.json({ error: "طالب غير صالح" }, { status: 400 });
  const profile = parseStudentProfile(body);
  if ("error" in profile) return Response.json({ error: profile.error }, { status: 400 });
  try {
    const active = body.active === true;
    const updated = await getDb().transaction(async (tx) => {
      const [current] = await tx.select({ active: students.active })
        .from(students).where(eq(students.id, id)).for("update");
      if (!current) return false;
      await tx.update(students).set({ ...profile, active, updatedAt: new Date() })
        .where(eq(students.id, id));
      // Also clear sessions left behind by accounts disabled before this release.
      if (!active || !current.active) {
        await tx.delete(studentSessions).where(eq(studentSessions.studentId, id));
      }
      return true;
    });
    if (!updated) return Response.json({ error: "الطالب غير موجود" }, { status: 404 });
    await writeAudit(auth.id,"update","student",id,{active:body.active===true,studyYear:profile.studyYear,faculty:profile.faculty,university:profile.university});
    return Response.json({ ok: true });
  } catch (cause) {
    if (databaseCode(cause) === "23505") return Response.json({ error: "رقم الموبايل مستخدم في حساب آخر" }, { status: 409 });
    console.error("Admin student update failed", cause);
    return Response.json({ error: "تعذر حفظ بيانات الطالب" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiAdmin();
  if (auth instanceof Response) return auth;
  const body = await request.json() as { id?: number };
  if (!body.id) return Response.json({ error: "طالب غير صالح" }, { status: 400 });
  const [deleted] = await getDb().delete(students).where(eq(students.id, body.id)).returning({ id: students.id });
  if (!deleted) return Response.json({ error: "الطالب غير موجود" }, { status: 404 });
  await writeAudit(auth.id,"delete","student",body.id);
  return Response.json({ ok: true });
}

function databaseCode(cause: unknown): string {
  if (!cause || typeof cause !== "object") return "";
  if ("code" in cause) return String(cause.code);
  return "cause" in cause ? databaseCode(cause.cause) : "";
}
