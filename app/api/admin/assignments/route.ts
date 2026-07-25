import { asc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import {
  lectureAssignmentOptions, lectureAssignmentQuestions, lectureAssignments,
} from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { writeAudit } from "../../../audit";

export const dynamic = "force-dynamic";

type QuestionType = "single_choice" | "multiple_choice" | "true_false" | "short_answer";
type Payload = Record<string, unknown> & { resource?: "assignment" | "question"; id?: number };
type OptionInput = { text?: unknown; correct?: unknown };

export async function GET() {
  const auth = await requireApiAdmin(["super_admin","admin","instructor","content_editor"]);
  if (auth instanceof Response) return auth;
  const db = getDb();
  const [assignments, questions, options] = await Promise.all([
    db.select().from(lectureAssignments).orderBy(asc(lectureAssignments.lectureId), asc(lectureAssignments.sortOrder), asc(lectureAssignments.id)),
    db.select().from(lectureAssignmentQuestions).orderBy(asc(lectureAssignmentQuestions.assignmentId), asc(lectureAssignmentQuestions.sortOrder), asc(lectureAssignmentQuestions.id)),
    db.select().from(lectureAssignmentOptions).orderBy(asc(lectureAssignmentOptions.questionId), asc(lectureAssignmentOptions.sortOrder), asc(lectureAssignmentOptions.id)),
  ]);
  return Response.json({ assignments, questions, options });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin(["super_admin","admin","instructor","content_editor"]);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json() as Payload;
    const db = getDb();
    if (body.resource === "assignment") {
      const lectureId = positiveInt(body.lectureId);
      if (!lectureId || !text(body.title) || !text(body.description)) return invalid();
      if (status(body.status) === "published") return Response.json({ error: "أضف سؤالًا واحدًا على الأقل قبل النشر" }, { status: 400 });
      const [item] = await db.insert(lectureAssignments).values(assignmentValues(body, lectureId)).returning();
      await writeAudit(auth.id,"create","assignment",item.id,{lectureId});
      return Response.json({ item }, { status: 201 });
    }
    if (body.resource === "question") {
      const assignmentId = positiveInt(body.assignmentId);
      const parsed = questionValues(body);
      if (!assignmentId || !parsed) return invalid();
      const item = await db.transaction(async tx => {
        const [question] = await tx.insert(lectureAssignmentQuestions).values({ assignmentId, ...parsed.question }).returning();
        if (parsed.options.length) await tx.insert(lectureAssignmentOptions).values(parsed.options.map((option, sortOrder) => ({ questionId: question.id, ...option, sortOrder })));
        return question;
      });
      await writeAudit(auth.id,"create","assignment_question",item.id,{assignmentId});
      return Response.json({ item }, { status: 201 });
    }
    return invalid();
  } catch (cause) {
    console.error("Admin assignment create failed", cause);
    return serverError();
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
    if (body.resource === "assignment") {
      const lectureId = positiveInt(body.lectureId);
      if (!lectureId || !text(body.title) || !text(body.description)) return invalid();
      if (status(body.status) === "published") {
        const [question] = await db.select({ id: lectureAssignmentQuestions.id }).from(lectureAssignmentQuestions).where(eq(lectureAssignmentQuestions.assignmentId, id)).limit(1);
        if (!question) return Response.json({ error: "أضف سؤالًا واحدًا على الأقل قبل النشر" }, { status: 400 });
      }
      await db.update(lectureAssignments).set({ ...assignmentValues(body, lectureId), updatedAt: new Date() }).where(eq(lectureAssignments.id, id));
      await writeAudit(auth.id,"update","assignment",id,{lectureId,status:status(body.status)});
      return Response.json({ ok: true });
    }
    if (body.resource === "question") {
      const parsed = questionValues(body);
      if (!parsed) return invalid();
      await db.transaction(async tx => {
        await tx.update(lectureAssignmentQuestions).set({ ...parsed.question, updatedAt: new Date() }).where(eq(lectureAssignmentQuestions.id, id));
        await tx.delete(lectureAssignmentOptions).where(eq(lectureAssignmentOptions.questionId, id));
        if (parsed.options.length) await tx.insert(lectureAssignmentOptions).values(parsed.options.map((option, sortOrder) => ({ questionId: id, ...option, sortOrder })));
      });
      await writeAudit(auth.id,"update","assignment_question",id);
      return Response.json({ ok: true });
    }
    return invalid();
  } catch (cause) {
    console.error("Admin assignment update failed", cause);
    return serverError();
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiAdmin(["super_admin","admin","instructor","content_editor"]);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json() as Payload;
    const id = positiveInt(body.id);
    if (!id) return invalid();
    const db = getDb();
    if (body.resource === "assignment") await db.delete(lectureAssignments).where(eq(lectureAssignments.id, id));
    else if (body.resource === "question") await db.delete(lectureAssignmentQuestions).where(eq(lectureAssignmentQuestions.id, id));
    else return invalid();
    await writeAudit(auth.id,"delete",body.resource,id);
    return Response.json({ ok: true });
  } catch (cause) {
    console.error("Admin assignment delete failed", cause);
    return serverError();
  }
}

function assignmentValues(body: Payload, lectureId: number) {
  const from = date(body.availableFrom);
  const until = date(body.availableUntil);
  if (from && until && until <= from) throw new Error("INVALID_DATES");
  return {
    lectureId,
    title: text(body.title),
    description: text(body.description),
    instructions: nullableText(body.instructions),
    durationMinutes: optionalPositiveInt(body.durationMinutes),
    maxAttempts: positiveInt(body.maxAttempts) || 1,
    passingScore: percentage(body.passingScore),
    availableFrom: from,
    availableUntil: until,
    status: status(body.status),
    sortOrder: integer(body.sortOrder),
  };
}

function questionValues(body: Payload) {
  const type = questionType(body.type);
  const question = text(body.question);
  const points = positiveNumber(body.points);
  if (!type || !question || !points) return null;
  const rawOptions = Array.isArray(body.options) ? body.options as OptionInput[] : [];
  const options = rawOptions.map(option => ({ optionText: text(option.text), correct: option.correct === true })).filter(option => option.optionText);
  if (type !== "short_answer") {
    if (options.length < 2 || !options.some(option => option.correct)) return null;
    if ((type === "single_choice" || type === "true_false") && options.filter(option => option.correct).length !== 1) return null;
  }
  return {
    question: { type, question, explanation: nullableText(body.explanation), points, sortOrder: integer(body.sortOrder) },
    options: type === "short_answer" ? [] : options,
  };
}

function text(value: unknown) { return typeof value === "string" ? value.trim() : ""; }
function nullableText(value: unknown) { return text(value) || null; }
function integer(value: unknown) { const parsed = Number(value); return Number.isInteger(parsed) ? parsed : 0; }
function positiveInt(value: unknown) { const parsed = integer(value); return parsed > 0 ? parsed : 0; }
function optionalPositiveInt(value: unknown) { return text(value) ? positiveInt(value) || null : null; }
function positiveNumber(value: unknown) { const parsed = Number(value); return Number.isFinite(parsed) && parsed > 0 ? parsed : 0; }
function percentage(value: unknown) { const parsed = Number(value); return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 50; }
function date(value: unknown) { const raw = text(value); if (!raw) return null; const parsed = new Date(raw); return Number.isNaN(parsed.valueOf()) ? null : parsed; }
function status(value: unknown): "draft" | "published" | "closed" { return value === "published" || value === "closed" ? value : "draft"; }
function questionType(value: unknown): QuestionType | null { return value === "single_choice" || value === "multiple_choice" || value === "true_false" || value === "short_answer" ? value : null; }
function invalid() { return Response.json({ error: "البيانات غير مكتملة أو اختيارات السؤال غير صحيحة" }, { status: 400 }); }
function serverError() { return Response.json({ error: "تعذر حفظ الواجب الآن" }, { status: 500 }); }
