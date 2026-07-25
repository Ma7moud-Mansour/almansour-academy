import { asc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { contentMonths, lectures } from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { poundsToPiasters } from "../../../pricing";
import { writeAudit } from "../../../audit";

export const dynamic = "force-dynamic";

type Resource = "month" | "lecture";
type Payload = Record<string, unknown> & { resource?: Resource; id?: number };

export async function GET() {
  const auth = await requireApiAdmin(["super_admin","admin","instructor","content_editor"]);
  if (auth instanceof Response) return auth;
  const db = getDb();
  const [months, lectureRows] = await Promise.all([
    db.select().from(contentMonths).orderBy(asc(contentMonths.academicYear), asc(contentMonths.sortOrder), asc(contentMonths.monthNumber)),
    db.select().from(lectures).orderBy(asc(lectures.monthId), asc(lectures.sortOrder), asc(lectures.id)),
  ]);
  return Response.json({ months, lectures: lectureRows });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin(["super_admin","admin","instructor","content_editor"]);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json() as Payload;
    const db = getDb();
    if (body.resource === "month") {
      if (!text(body.title) || !text(body.description) || !year(body.academicYear) || positiveInt(body.monthNumber) < 1) return invalid();
      const published = bool(body.published);
      const [item] = await db.insert(contentMonths).values({
        academicYear: year(body.academicYear)!, monthNumber: positiveInt(body.monthNumber),
        title: text(body.title), slug: slug(text(body.title)), description: text(body.description),
        thumbnailUrl: nullableText(body.thumbnailUrl), pricePiasters: poundsToPiasters(body.price),
        ...discount(body), sortOrder: integer(body.sortOrder), published,
        publishedAt: published ? new Date() : null,
      }).returning();
      await writeAudit(auth.id,"create","month",item.id,{published:item.published});
      return Response.json({ item }, { status: 201 });
    }
    if (body.resource === "lecture") {
      const monthId = positiveInt(body.monthId);
      if (!monthId || !text(body.title) || !text(body.description)) return invalid();
      const published = bool(body.published);
      const [item] = await db.insert(lectures).values({
        monthId, title: text(body.title), slug: slug(text(body.title)), description: text(body.description),
        content: nullableText(body.content), videoUrl: nullableText(body.videoUrl), attachmentUrl: nullableText(body.attachmentUrl),
        durationMinutes: integer(body.durationMinutes), pricePiasters: poundsToPiasters(body.price),
        ...discount(body), individualPurchaseEnabled: bool(body.individualPurchaseEnabled),
        preview: bool(body.preview), sortOrder: integer(body.sortOrder), published,
        publishedAt: published ? new Date() : null,
      }).returning();
      await writeAudit(auth.id,"create","lecture",item.id,{monthId,published:item.published});
      return Response.json({ item }, { status: 201 });
    }
    return invalid();
  } catch (cause) {
    console.error("Admin content month create failed", cause);
    return conflictOrServer(cause);
  }
}

export async function PUT(request: Request) {
  const auth = await requireApiAdmin(["super_admin","admin","instructor","content_editor"]);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json() as Payload;
    const id = positiveInt(body.id);
    if (!id) return invalid();
    const db = getDb();
    const updatedAt = new Date();
    if (body.resource === "month") {
      if (!text(body.title) || !text(body.description) || !year(body.academicYear) || positiveInt(body.monthNumber) < 1) return invalid();
      const published = bool(body.published);
      await db.update(contentMonths).set({
        academicYear: year(body.academicYear)!, monthNumber: positiveInt(body.monthNumber),
        title: text(body.title), description: text(body.description), thumbnailUrl: nullableText(body.thumbnailUrl),
        pricePiasters: poundsToPiasters(body.price), ...discount(body), sortOrder: integer(body.sortOrder),
        published, publishedAt: published ? new Date() : null, updatedAt,
      }).where(eq(contentMonths.id, id));
    } else if (body.resource === "lecture") {
      if (!text(body.title) || !text(body.description)) return invalid();
      const published = bool(body.published);
      await db.update(lectures).set({
        title: text(body.title), description: text(body.description), content: nullableText(body.content),
        videoUrl: nullableText(body.videoUrl), attachmentUrl: nullableText(body.attachmentUrl),
        durationMinutes: integer(body.durationMinutes), pricePiasters: poundsToPiasters(body.price),
        ...discount(body), individualPurchaseEnabled: bool(body.individualPurchaseEnabled),
        preview: bool(body.preview), sortOrder: integer(body.sortOrder), published,
        publishedAt: published ? new Date() : null, updatedAt,
      }).where(eq(lectures.id, id));
    } else return invalid();
    await writeAudit(auth.id,"update",body.resource,id,{published:bool(body.published)});
    return Response.json({ ok: true });
  } catch (cause) {
    console.error("Admin content month update failed", cause);
    return conflictOrServer(cause);
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiAdmin(["super_admin","admin","instructor","content_editor"]);
  if (auth instanceof Response) return auth;
  const body = await request.json() as Payload;
  const id = positiveInt(body.id);
  if (!id) return invalid();
  const db = getDb();
  if (body.resource === "month") await db.delete(contentMonths).where(eq(contentMonths.id, id));
  else if (body.resource === "lecture") await db.delete(lectures).where(eq(lectures.id, id));
  else return invalid();
  await writeAudit(auth.id,"delete",body.resource,id);
  return Response.json({ ok: true });
}

function discount(body: Payload) {
  const type: "percentage" | "fixed" | null =
    body.discountType === "percentage" || body.discountType === "fixed" ? body.discountType : null;
  return {
    discountType: type,
    discountValue: type === "fixed" ? poundsToPiasters(body.discountValue) : Math.min(100, integer(body.discountValue)),
    discountStartsAt: date(body.discountStartsAt),
    discountEndsAt: date(body.discountEndsAt),
  };
}

const text = (value: unknown) => String(value ?? "").trim();
const nullableText = (value: unknown) => text(value) || null;
const integer = (value: unknown) => Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value))) : 0;
const positiveInt = (value: unknown) => integer(value);
const bool = (value: unknown) => value === true || value === "true" || value === "on" || value === 1;
const year = (value: unknown) => value === "first" || value === "second" ? value : null;
const date = (value: unknown) => text(value) ? new Date(text(value)) : null;
const slug = (value: string) => `${value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "content"}-${Date.now().toString(36)}`;
const invalid = () => Response.json({ error: "البيانات المطلوبة غير مكتملة أو غير صحيحة" }, { status: 400 });
function conflictOrServer(cause: unknown) {
  const message = cause instanceof Error ? cause.message : "";
  if (message.includes("content_months_year_number_unique")) return Response.json({ error: "يوجد شهر بنفس الرقم لهذه السنة الدراسية" }, { status: 409 });
  return Response.json({ error: "تعذر حفظ التغييرات الآن" }, { status: 500 });
}
