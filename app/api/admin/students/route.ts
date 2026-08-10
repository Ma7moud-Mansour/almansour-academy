import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { students } from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { writeAudit } from "../../../audit";

export const dynamic = "force-dynamic";

const publicFields = {
  id: students.id, fullName: students.fullName, email: students.email, phone: students.phone,
  studyYear: students.studyYear, faculty: students.faculty, university: students.university,
  active: students.active, createdAt: students.createdAt,
};

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth instanceof Response) return auth;
  const rows = await getDb().select(publicFields).from(students).orderBy(desc(students.createdAt), desc(students.id));
  return Response.json({ students: rows });
}

export async function PUT(request: Request) {
  const auth = await requireApiAdmin();
  if (auth instanceof Response) return auth;
  const body = await request.json() as Record<string, unknown>;
  const id = Number(body.id);
  if (!id) return Response.json({ error: "طالب غير صالح" }, { status: 400 });
  const studyYear = Number(body.studyYear);
  const faculty = clean(body.faculty);
  const university = clean(body.university);
  if (!Number.isInteger(studyYear) || studyYear < 1 || studyYear > 7) return Response.json({ error: "السنة الجامعية غير صحيحة" }, { status: 400 });
  if (faculty.length < 2 || university.length < 2) return Response.json({ error: "اكتب اسم الكلية والجامعة" }, { status: 400 });

  await getDb().update(students).set({
    fullName: clean(body.fullName), phone: phone(body.phone), studyYear, faculty, university,
    active: body.active === true, updatedAt: new Date(),
  }).where(eq(students.id, id));
  await writeAudit(auth.id,"update","student",id,{active:body.active===true,studyYear,faculty,university});
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await requireApiAdmin();
  if (auth instanceof Response) return auth;
  const body = await request.json() as { id?: number };
  if (!body.id) return Response.json({ error: "طالب غير صالح" }, { status: 400 });
  await getDb().delete(students).where(eq(students.id, body.id));
  await writeAudit(auth.id,"delete","student",body.id);
  return Response.json({ ok: true });
}

const clean = (value: unknown) => String(value ?? "").trim().replace(/\s+/g, " ");
const phone = (value: unknown) => clean(value).replace(/[\s()-]/g, "").replace(/^\+20/, "0");
