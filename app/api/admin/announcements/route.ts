import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { admins, announcements, courses } from "../../../../db/schema";
import { canManageCourse } from "../../../admin-course-access";
import { requireApiAdmin } from "../../../admin-auth";
import { writeAudit } from "../../../audit";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireApiAdmin(["super_admin", "admin", "instructor", "content_editor"]);
  if (auth instanceof Response) return auth;
  const rows = await getDb().select({
    id: announcements.id, courseId: announcements.courseId, courseTitle: courses.title, authorName: admins.fullName,
    title: announcements.title, body: announcements.body, published: announcements.published,
    publishedAt: announcements.publishedAt, createdAt: announcements.createdAt,
  }).from(announcements).leftJoin(courses, eq(announcements.courseId, courses.id)).leftJoin(admins, eq(announcements.authorId, admins.id)).orderBy(desc(announcements.createdAt));
  if (auth.role !== "instructor") return Response.json({ items: rows });
  const visible=[];
  for(const row of rows)if(row.courseId&&await canManageCourse(auth,row.courseId))visible.push(row);
  return Response.json({ items: visible });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin(["super_admin", "admin", "instructor", "content_editor"]);
  if (auth instanceof Response) return auth;
  const body = await request.json() as Record<string, unknown>, values = announcementValues(body), courseId = positiveInt(body.courseId) || null;
  if (!values) return invalid();
  if (auth.role === "instructor" && !courseId) return forbidden();
  if (courseId && !await canManageCourse(auth, courseId)) return forbidden();
  const [item] = await getDb().insert(announcements).values({ ...values, courseId, authorId: auth.id }).returning();
  await writeAudit(auth.id, "create", "announcement", item.id, { courseId, published: item.published });
  return Response.json({ item }, { status: 201 });
}

export async function PUT(request: Request) {
  const auth = await requireApiAdmin(["super_admin", "admin", "instructor", "content_editor"]);
  if (auth instanceof Response) return auth;
  const body = await request.json() as Record<string, unknown>, id = positiveInt(body.id), values = announcementValues(body), courseId = positiveInt(body.courseId) || null;
  if (!id || !values) return invalid();
  const [existing] = await getDb().select({ courseId: announcements.courseId }).from(announcements).where(eq(announcements.id, id)).limit(1);
  if (!existing) return invalid();
  if (auth.role === "instructor" && (!existing.courseId || !courseId)) return forbidden();
  if (existing.courseId && !await canManageCourse(auth, existing.courseId)) return forbidden();
  if (courseId && !await canManageCourse(auth, courseId)) return forbidden();
  await getDb().update(announcements).set({ ...values, courseId, authorId: auth.id, updatedAt: new Date() }).where(eq(announcements.id, id));
  await writeAudit(auth.id, "update", "announcement", id, { courseId, published: values.published });
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await requireApiAdmin(["super_admin", "admin", "instructor", "content_editor"]);
  if (auth instanceof Response) return auth;
  const body = await request.json() as Record<string, unknown>, id = positiveInt(body.id);
  if (!id) return invalid();
  const [existing] = await getDb().select({ courseId: announcements.courseId }).from(announcements).where(eq(announcements.id, id)).limit(1);
  if (!existing || (existing.courseId && !await canManageCourse(auth, existing.courseId)) || (auth.role === "instructor" && !existing.courseId)) return forbidden();
  await getDb().delete(announcements).where(eq(announcements.id, id));
  await writeAudit(auth.id, "delete", "announcement", id);
  return Response.json({ ok: true });
}

function announcementValues(body: Record<string, unknown>) {
  const title = text(body.title).slice(0, 220), content = text(body.body).slice(0, 10_000), published = bool(body.published);
  if (title.length < 3 || content.length < 5) return null;
  return { title, body: content, published, publishedAt: published ? new Date() : null };
}
function text(value: unknown) { return String(value ?? "").trim(); }
function positiveInt(value: unknown) { const parsed=Number(value);return Number.isInteger(parsed)&&parsed>0?parsed:0; }
function bool(value: unknown) { return value===true||value==="true"||value==="on"||value===1; }
function invalid(){return Response.json({error:"اكتب عنوان الإعلان ومحتواه"},{status:400});}
function forbidden(){return Response.json({error:"لا يمكنك إدارة هذا الإعلان"},{status:403});}
