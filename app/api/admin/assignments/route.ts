import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import {
  assignmentOptions, assignmentQuestions, assignments, courseModules, courses, lessons,
} from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { canManageAssignment, canManageAssignmentQuestion, canManageCourse, instructorCourseIds } from "../../../admin-course-access";
import type { CourseManager } from "../../../admin-course-access";
import { writeAudit } from "../../../audit";

export const dynamic = "force-dynamic";

type QuestionType = "single_choice" | "multiple_choice" | "true_false" | "short_answer";
type Payload = Record<string, unknown> & { resource?: "assignment" | "question"; id?: number };
type OptionInput = { text?: unknown; correct?: unknown };

export async function GET() {
  const auth = await requireApiAdmin(["super_admin", "admin", "instructor", "content_editor"]);
  if (auth instanceof Response) return auth;
  const db = getDb();
  const [allRows, allQuestions, options] = await Promise.all([
    db.select().from(assignments).orderBy(asc(assignments.courseId), asc(assignments.sortOrder), asc(assignments.id)),
    db.select().from(assignmentQuestions).orderBy(asc(assignmentQuestions.assignmentId), asc(assignmentQuestions.sortOrder), asc(assignmentQuestions.id)),
    db.select().from(assignmentOptions).orderBy(asc(assignmentOptions.questionId), asc(assignmentOptions.sortOrder), asc(assignmentOptions.id)),
  ]);
  const courseIds=await instructorCourseIds(auth),rows=courseIds?allRows.filter(row=>courseIds.includes(row.courseId)):allRows;
  const assignmentIds=new Set(rows.map(row=>row.id)),questions=allQuestions.filter(question=>assignmentIds.has(question.assignmentId));
  const questionIds=new Set(questions.map(question=>question.id));
  return Response.json({ assignments: rows, questions, options:options.filter(option=>questionIds.has(option.questionId)) });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin(["super_admin", "admin", "instructor", "content_editor"]);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json() as Payload;
    const db = getDb();
    if (body.resource === "assignment") {
      const target = await validTarget(body,auth);
      if (!target || !text(body.title) || !text(body.description)) return invalid();
      if (state(body.status) === "published") return Response.json({ error: "أضف سؤالًا واحدًا على الأقل قبل النشر" }, { status: 400 });
      const [item] = await db.insert(assignments).values({ ...assignmentValues(body), ...target }).returning();
      await writeAudit(auth.id, "create", "assignment", item.id, target);
      return Response.json({ item }, { status: 201 });
    }
    if (body.resource === "question") {
      const assignmentId = positiveInt(body.assignmentId);
      const parsed = questionValues(body);
      if (!assignmentId || !parsed) return invalid();
      const [parent] = await db.select({ id: assignments.id }).from(assignments).where(eq(assignments.id, assignmentId)).limit(1);
      if (!parent || !await canManageAssignment(auth,assignmentId)) return forbidden();
      const item = await db.transaction(async (tx) => {
        const [question] = await tx.insert(assignmentQuestions).values({ assignmentId, ...parsed.question }).returning();
        if (parsed.options.length) await tx.insert(assignmentOptions).values(parsed.options.map((option, sortOrder) => ({ questionId: question.id, ...option, sortOrder })));
        return question;
      });
      await writeAudit(auth.id, "create", "assignment_question", item.id, { assignmentId });
      return Response.json({ item }, { status: 201 });
    }
    return invalid();
  } catch (cause) {
    console.error("Admin assignment create failed", cause);
    return serverError(cause);
  }
}

export async function PUT(request: Request) {
  const auth = await requireApiAdmin(["super_admin", "admin", "instructor", "content_editor"]);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json() as Payload;
    const id = positiveInt(body.id);
    if (!id) return invalid();
    const db = getDb();
    if (body.resource === "assignment") {
      if(!await canManageAssignment(auth,id))return forbidden();
      const target = await validTarget(body,auth);
      if (!target || !text(body.title) || !text(body.description)) return invalid();
      if (state(body.status) === "published") {
        const [question] = await db.select({ id: assignmentQuestions.id }).from(assignmentQuestions).where(eq(assignmentQuestions.assignmentId, id)).limit(1);
        if (!question) return Response.json({ error: "أضف سؤالًا واحدًا على الأقل قبل النشر" }, { status: 400 });
      }
      await db.update(assignments).set({ ...assignmentValues(body), ...target, updatedAt: new Date() }).where(eq(assignments.id, id));
      await writeAudit(auth.id, "update", "assignment", id, { ...target, status: state(body.status) });
      return Response.json({ ok: true });
    }
    if (body.resource === "question") {
      if(!await canManageAssignmentQuestion(auth,id))return forbidden();
      const parsed = questionValues(body);
      if (!parsed) return invalid();
      await db.transaction(async (tx) => {
        await tx.update(assignmentQuestions).set({ ...parsed.question, updatedAt: new Date() }).where(eq(assignmentQuestions.id, id));
        await tx.delete(assignmentOptions).where(eq(assignmentOptions.questionId, id));
        if (parsed.options.length) await tx.insert(assignmentOptions).values(parsed.options.map((option, sortOrder) => ({ questionId: id, ...option, sortOrder })));
      });
      await writeAudit(auth.id, "update", "assignment_question", id);
      return Response.json({ ok: true });
    }
    return invalid();
  } catch (cause) {
    console.error("Admin assignment update failed", cause);
    return serverError(cause);
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiAdmin(["super_admin", "admin", "instructor", "content_editor"]);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json() as Payload;
    const id = positiveInt(body.id);
    if (!id) return invalid();
    const db = getDb();
    if (body.resource === "assignment") {if(!await canManageAssignment(auth,id))return forbidden();await db.delete(assignments).where(eq(assignments.id, id));}
    else if (body.resource === "question") {if(!await canManageAssignmentQuestion(auth,id))return forbidden();await db.delete(assignmentQuestions).where(eq(assignmentQuestions.id, id));}
    else return invalid();
    await writeAudit(auth.id, "delete", body.resource, id);
    return Response.json({ ok: true });
  } catch (cause) {
    console.error("Admin assignment delete failed", cause);
    return serverError(cause);
  }
}

async function validTarget(body: Payload,auth:CourseManager) {
  const courseId = positiveInt(body.courseId), requestedModuleId = positiveInt(body.moduleId), lessonId = positiveInt(body.lessonId);
  if (!courseId) return null;
  if(!await canManageCourse(auth,courseId))return null;
  const db = getDb();
  const [course] = await db.select({ id: courses.id }).from(courses).where(eq(courses.id, courseId)).limit(1);
  if (!course) return null;
  if (lessonId) {
    const [lesson] = await db.select({ id: lessons.id, moduleId: lessons.moduleId }).from(lessons)
      .innerJoin(courseModules, eq(lessons.moduleId, courseModules.id))
      .where(and(eq(lessons.id, lessonId), eq(courseModules.courseId, courseId))).limit(1);
    return lesson ? { courseId, moduleId: lesson.moduleId, lessonId } : null;
  }
  if (requestedModuleId) {
    const [module] = await db.select({ id: courseModules.id }).from(courseModules).where(and(eq(courseModules.id, requestedModuleId), eq(courseModules.courseId, courseId))).limit(1);
    return module ? { courseId, moduleId: requestedModuleId, lessonId: null } : null;
  }
  return { courseId, moduleId: null, lessonId: null };
}

function assignmentValues(body: Payload) {
  const availableFrom = date(body.availableFrom), availableUntil = date(body.availableUntil);
  if (availableFrom && availableUntil && availableUntil <= availableFrom) throw new Error("INVALID_DATES");
  return {
    title: text(body.title), description: text(body.description), instructions: nullableText(body.instructions),
    durationMinutes: optionalPositiveInt(body.durationMinutes), maxAttempts: positiveInt(body.maxAttempts) || 1,
    passingScore: percentage(body.passingScore), availableFrom, availableUntil, status: state(body.status), sortOrder: integer(body.sortOrder),
  };
}

function questionValues(body: Payload) {
  const type = questionType(body.type), question = text(body.question), points = positiveNumber(body.points);
  if (!type || !question || !points) return null;
  const rawOptions = Array.isArray(body.options) ? body.options as OptionInput[] : [];
  const options = rawOptions.map((option) => ({ optionText: text(option.text), correct: option.correct === true })).filter((option) => option.optionText);
  if (type !== "short_answer") {
    if (options.length < 2 || !options.some((option) => option.correct)) return null;
    if ((type === "single_choice" || type === "true_false") && options.filter((option) => option.correct).length !== 1) return null;
  }
  return { question: { type, question, explanation: nullableText(body.explanation), points, sortOrder: integer(body.sortOrder) }, options: type === "short_answer" ? [] : options };
}

function text(value: unknown) { return typeof value === "string" ? value.trim() : ""; }
function nullableText(value: unknown) { return text(value) || null; }
function integer(value: unknown) { const parsed = Number(value); return Number.isInteger(parsed) ? parsed : 0; }
function positiveInt(value: unknown) { const parsed = integer(value); return parsed > 0 ? parsed : 0; }
function optionalPositiveInt(value: unknown) { return text(value) ? positiveInt(value) || null : null; }
function positiveNumber(value: unknown) { const parsed = Number(value); return Number.isFinite(parsed) && parsed > 0 ? parsed : 0; }
function percentage(value: unknown) { const parsed = Number(value); return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 50; }
function date(value: unknown) { const raw = text(value); if (!raw) return null; const parsed = new Date(raw); if(Number.isNaN(parsed.valueOf())||!/(Z|[+-]\d\d:\d\d)$/i.test(raw))throw new Error("INVALID_DATES");return parsed; }
function state(value: unknown): "draft" | "published" | "closed" { return value === "published" || value === "closed" ? value : "draft"; }
function questionType(value: unknown): QuestionType | null { return value === "single_choice" || value === "multiple_choice" || value === "true_false" || value === "short_answer" ? value : null; }
function invalid() { return Response.json({ error: "البيانات غير مكتملة أو اختيارات السؤال غير صحيحة" }, { status: 400 }); }
function forbidden(){return Response.json({error:"لا يمكنك تعديل تقييم تابع لكورس غير مسند إليك"},{status:403});}
function serverError(cause: unknown) {
 if((cause as {cause?:{code?:string}})?.cause?.code==="23514")return Response.json({error:"احفظ الأسئلة قبل النشر. بعد بدء المحاولات أغلق التقييم وأنشئ نسخة جديدة لتغيير الأسئلة."},{status:409});
 return Response.json({ error: cause instanceof Error && cause.message === "INVALID_DATES" ? "تاريخ النهاية يجب أن يكون بعد تاريخ البداية" : "تعذر حفظ الواجب الآن" }, { status: cause instanceof Error && cause.message === "INVALID_DATES" ? 400 : 500 }); }
