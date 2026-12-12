import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { courseModules, courses, lessons, quizOptions, quizQuestions, quizzes } from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { canManageCourse, canManageQuiz, canManageQuizQuestion, instructorCourseIds } from "../../../admin-course-access";
import type { CourseManager } from "../../../admin-course-access";
import { writeAudit } from "../../../audit";

export const dynamic = "force-dynamic";

type QuestionType = "single_choice" | "multiple_choice" | "true_false" | "short_answer";
type Payload = Record<string, unknown> & { resource?: "quiz" | "question"; id?: number };
type OptionInput = { text?: unknown; correct?: unknown };

export async function GET() {
  const auth = await requireApiAdmin(["super_admin", "admin", "instructor", "content_editor"]);
  if (auth instanceof Response) return auth;
  const db = getDb();
  const [allRows, allQuestions, options] = await Promise.all([
    db.select().from(quizzes).orderBy(asc(quizzes.courseId), asc(quizzes.sortOrder), asc(quizzes.id)),
    db.select().from(quizQuestions).orderBy(asc(quizQuestions.quizId), asc(quizQuestions.sortOrder), asc(quizQuestions.id)),
    db.select().from(quizOptions).orderBy(asc(quizOptions.questionId), asc(quizOptions.sortOrder), asc(quizOptions.id)),
  ]);
  const courseIds=await instructorCourseIds(auth),rows=courseIds?allRows.filter(row=>courseIds.includes(row.courseId)):allRows;
  const quizIds=new Set(rows.map(row=>row.id)),questions=allQuestions.filter(question=>quizIds.has(question.quizId));
  const questionIds=new Set(questions.map(question=>question.id));
  return Response.json({ quizzes: rows, questions, options:options.filter(option=>questionIds.has(option.questionId)) });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin(["super_admin", "admin", "instructor", "content_editor"]);
  if (auth instanceof Response) return auth;
  try {
    const body = await request.json() as Payload;
    const db = getDb();
    if (body.resource === "quiz") {
      const target = await validTarget(body,auth);
      if (!target || !text(body.title) || !text(body.description)) return invalid();
      if (state(body.status) === "published") return Response.json({ error: "أضف سؤالًا واحدًا على الأقل قبل النشر" }, { status: 400 });
      const [item] = await db.insert(quizzes).values({ ...quizValues(body), ...target }).returning();
      await writeAudit(auth.id, "create", "quiz", item.id, target);
      return Response.json({ item }, { status: 201 });
    }
    if (body.resource === "question") {
      const quizId = positiveInt(body.quizId), parsed = questionValues(body);
      if (!quizId || !parsed) return invalid();
      const [parent] = await db.select({ id: quizzes.id }).from(quizzes).where(eq(quizzes.id, quizId)).limit(1);
      if (!parent || !await canManageQuiz(auth,quizId)) return forbidden();
      const item = await db.transaction(async (tx) => {
        const [question] = await tx.insert(quizQuestions).values({ quizId, ...parsed.question }).returning();
        if (parsed.options.length) await tx.insert(quizOptions).values(parsed.options.map((option, sortOrder) => ({ questionId: question.id, ...option, sortOrder })));
        return question;
      });
      await writeAudit(auth.id, "create", "quiz_question", item.id, { quizId });
      return Response.json({ item }, { status: 201 });
    }
    return invalid();
  } catch (cause) {
    console.error("Admin quiz create failed", cause);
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
    if (body.resource === "quiz") {
      if(!await canManageQuiz(auth,id))return forbidden();
      const target = await validTarget(body,auth);
      if (!target || !text(body.title) || !text(body.description)) return invalid();
      if (state(body.status) === "published") {
        const [question] = await db.select({ id: quizQuestions.id }).from(quizQuestions).where(eq(quizQuestions.quizId, id)).limit(1);
        if (!question) return Response.json({ error: "أضف سؤالًا واحدًا على الأقل قبل النشر" }, { status: 400 });
      }
      await db.update(quizzes).set({ ...quizValues(body), ...target, updatedAt: new Date() }).where(eq(quizzes.id, id));
      await writeAudit(auth.id, "update", "quiz", id, { ...target, status: state(body.status) });
      return Response.json({ ok: true });
    }
    if (body.resource === "question") {
      if(!await canManageQuizQuestion(auth,id))return forbidden();
      const parsed = questionValues(body);
      if (!parsed) return invalid();
      await db.transaction(async (tx) => {
        await tx.update(quizQuestions).set({ ...parsed.question, updatedAt: new Date() }).where(eq(quizQuestions.id, id));
        await tx.delete(quizOptions).where(eq(quizOptions.questionId, id));
        if (parsed.options.length) await tx.insert(quizOptions).values(parsed.options.map((option, sortOrder) => ({ questionId: id, ...option, sortOrder })));
      });
      await writeAudit(auth.id, "update", "quiz_question", id);
      return Response.json({ ok: true });
    }
    return invalid();
  } catch (cause) {
    console.error("Admin quiz update failed", cause);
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
    if (body.resource === "quiz") {if(!await canManageQuiz(auth,id))return forbidden();await db.delete(quizzes).where(eq(quizzes.id, id));}
    else if (body.resource === "question") {if(!await canManageQuizQuestion(auth,id))return forbidden();await db.delete(quizQuestions).where(eq(quizQuestions.id, id));}
    else return invalid();
    await writeAudit(auth.id, "delete", body.resource, id);
    return Response.json({ ok: true });
  } catch (cause) {
    console.error("Admin quiz delete failed", cause);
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

function quizValues(body: Payload) {
  const availableFrom = date(body.availableFrom), availableUntil = date(body.availableUntil);
  if (availableFrom && availableUntil && availableUntil <= availableFrom) throw new Error("INVALID_DATES");
  return {
    title: text(body.title), description: text(body.description), instructions: nullableText(body.instructions),
    durationMinutes: optionalPositiveInt(body.durationMinutes), maxAttempts: positiveInt(body.maxAttempts) || 1,
    passingScore: percentage(body.passingScore), shuffleQuestions: bool(body.shuffleQuestions),
    showAnswersAfterSubmit: body.showAnswersAfterSubmit === undefined ? true : bool(body.showAnswersAfterSubmit),
    availableFrom, availableUntil, status: state(body.status), sortOrder: integer(body.sortOrder),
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
function bool(value: unknown) { return value === true || value === "true" || value === "on" || value === 1; }
function date(value: unknown) { const raw = text(value); if (!raw) return null; const parsed = new Date(raw); if(Number.isNaN(parsed.valueOf())||!/(Z|[+-]\d\d:\d\d)$/i.test(raw))throw new Error("INVALID_DATES");return parsed; }
function state(value: unknown): "draft" | "published" | "closed" { return value === "published" || value === "closed" ? value : "draft"; }
function questionType(value: unknown): QuestionType | null { return value === "single_choice" || value === "multiple_choice" || value === "true_false" || value === "short_answer" ? value : null; }
function invalid() { return Response.json({ error: "البيانات غير مكتملة أو اختيارات السؤال غير صحيحة" }, { status: 400 }); }
function forbidden(){return Response.json({error:"لا يمكنك تعديل تقييم تابع لكورس غير مسند إليك"},{status:403});}
function serverError(cause: unknown) {
 if((cause as {cause?:{code?:string}})?.cause?.code==="23514")return Response.json({error:"احفظ الأسئلة قبل النشر. بعد بدء المحاولات أغلق التقييم وأنشئ نسخة جديدة لتغيير الأسئلة."},{status:409});
 return Response.json({ error: cause instanceof Error && cause.message === "INVALID_DATES" ? "تاريخ النهاية يجب أن يكون بعد تاريخ البداية" : "تعذر حفظ الاختبار الآن" }, { status: cause instanceof Error && cause.message === "INVALID_DATES" ? 400 : 500 }); }
