import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../../../../db";
import {
  admins,
  assignments,
  quizzes,
  courseCategories,
  courseModules,
  courses,
  lessons,
} from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { writeAudit } from "../../../audit";
import { poundsToPiasters } from "../../../pricing";

export const dynamic = "force-dynamic";

type Resource = "category" | "course" | "module" | "lesson";
type Payload = Record<string, unknown> & { resource?: Resource; id?: number };

export async function GET(request: Request) {
  const legacy = new URL(request.url).searchParams.get("editor") === "legacy";
  const auth = await requireApiAdmin([
    "super_admin",
    "admin",
    "instructor",
    "content_editor",
  ]);
  if (auth instanceof Response) return auth;
  const db = getDb();
  const params = new URL(request.url).searchParams;
  const page = Math.min(
    100000,
    Math.max(1, parseInt(params.get("page") || "1", 10) || 1),
  );
  const owner =
    auth.role === "instructor" ? eq(courses.instructorId, auth.id) : undefined;
  if (!legacy) {
    const target = params.get("targets");
    const assessment =
      target === "quiz"
        ? quizzes
        : target === "assignment"
          ? assignments
          : null;
    const courseId = params.has("courseId")
      ? Number(params.get("courseId"))
      : null;
    if (
      courseId !== null &&
      (!Number.isSafeInteger(courseId) ||
        courseId <= 0 ||
        courseId > 2147483647)
    )
      return Response.json({ error: "Invalid course" }, { status: 400 });
    const list = await db
      .select({
        id: courses.id,
        title: courses.title,
        published: courses.published,
      })
      .from(courses)
      .where(
        and(owner, courseId === null ? undefined : eq(courses.id, courseId)),
      )
      .orderBy(asc(courses.sortOrder), asc(courses.id));
    if (params.has("titles")) return Response.json({ courses: list });
    const modules = await db
      .select({
        id: courseModules.id,
        title: courseModules.title,
        courseId: courseModules.courseId,
      })
      .from(courseModules)
      .where(
        and(
          inArray(
            courseModules.courseId,
            list.map((c) => c.id),
          ),
          assessment
            ? inArray(
                courseModules.id,
                db.select({ id: assessment.moduleId }).from(assessment),
              )
            : undefined,
        ),
      )
      .orderBy(asc(courseModules.sortOrder));
    const items = await db
      .select({
        id: lessons.id,
        title: lessons.title,
        moduleId: lessons.moduleId,
      })
      .from(lessons)
      .where(
        and(
          inArray(
            lessons.moduleId,
            modules.map((m) => m.id),
          ),
          assessment
            ? inArray(
                lessons.id,
                db.select({ id: assessment.lessonId }).from(assessment),
              )
            : undefined,
        ),
      )
      .orderBy(asc(lessons.sortOrder));
    return Response.json({ courses: list, modules, lessons: items });
  }
  const [categories, rows, instructors] = await Promise.all([
    db
      .select()
      .from(courseCategories)
      .orderBy(asc(courseCategories.sortOrder), asc(courseCategories.name)),
    db
      .select()
      .from(courses)
      .where(
        and(
          owner,
          sql`not exists(select 1 from teaching_courses where course=${courses.id})`,
        ),
      )
      .orderBy(asc(courses.sortOrder), asc(courses.id))
      .limit(26)
      .offset((page - 1) * 25),
    auth.role === "super_admin"
      ? db
          .select({
            id: admins.id,
            fullName: admins.fullName,
            role: admins.role,
          })
          .from(admins)
          .where(eq(admins.active, true))
          .orderBy(asc(admins.fullName))
      : [],
  ]);
  const list = rows.slice(0, 25);
  const modules = await db
    .select()
    .from(courseModules)
    .where(
      inArray(
        courseModules.courseId,
        list.map((c) => c.id),
      ),
    )
    .orderBy(asc(courseModules.sortOrder), asc(courseModules.id));
  const items = await db
    .select()
    .from(lessons)
    .where(
      inArray(
        lessons.moduleId,
        modules.map((m) => m.id),
      ),
    )
    .orderBy(asc(lessons.sortOrder), asc(lessons.id));
  return Response.json({
    categories,
    courses: list,
    modules,
    lessons: items,
    instructors,
    hasMore: rows.length > 25,
  });
}

export async function POST(request: Request) {
  const auth = await requireApiAdmin([
    "super_admin",
    "admin",
    "instructor",
    "content_editor",
  ]);
  if (auth instanceof Response) return auth;

  try {
    const body = (await request.json()) as Payload;
    if (!canWriteLegacy(auth.role, body, request.method)) return forbidden();
    const db = getDb();
    if (body.resource === "category") {
      if (auth.role === "instructor") return forbidden();
      const name = clean(body.name);
      if (name.length < 2) return invalid("اكتب اسم التصنيف");
      const [item] = await db
        .insert(courseCategories)
        .values({
          name,
          slug: await uniqueCategorySlug(slug(body.slug) || slug(name)),
          description: nullable(body.description),
          sortOrder: integer(body.sortOrder),
        })
        .returning();
      await writeAudit(auth.id, "create", "course_category", item.id);
      return Response.json({ item }, { status: 201 });
    }
    if (body.resource === "course") {
      if (auth.role === "instructor") return forbidden();
      const values = await courseValues(body);
      if (values instanceof Response) return values;
      const [item] = await db.insert(courses).values(values).returning();
      await writeAudit(auth.id, "create", "course", item.id, {
        published: item.published,
      });
      return Response.json({ item }, { status: 201 });
    }
    if (body.resource === "module") {
      const courseId = positiveInt(body.courseId);
      const title = clean(body.title);
      if (!courseId || title.length < 2) return invalid();
      if (!(await canManageCourse(auth, courseId))) return forbidden();
      const [item] = await db
        .insert(courseModules)
        .values({
          courseId,
          title,
          description: nullable(body.description),
          sortOrder: integer(body.sortOrder),
          published: bool(body.published),
        })
        .returning();
      await writeAudit(auth.id, "create", "course_module", item.id, {
        courseId,
      });
      return Response.json({ item }, { status: 201 });
    }
    if (body.resource === "lesson") {
      const moduleId = positiveInt(body.moduleId);
      const title = clean(body.title);
      if (!moduleId || title.length < 2 || clean(body.description).length < 5)
        return invalid();
      if (!(await canManageModule(auth, moduleId))) return forbidden();
      const [item] = await db
        .insert(lessons)
        .values({
          moduleId,
          title,
          slug: await uniqueLessonSlug(slug(body.slug) || slug(title)),
          description: clean(body.description),
          type: lessonType(body.type),
          content: nullable(body.content),
          videoUrl: safeUrl(body.videoUrl),
          attachmentUrl: safeUrl(body.attachmentUrl),
          durationMinutes: nonnegativeInt(body.durationMinutes),
          sortOrder: integer(body.sortOrder),
          preview: bool(body.preview),
          published: bool(body.published),
          publishedAt: bool(body.published) ? new Date() : null,
        })
        .returning();
      await writeAudit(auth.id, "create", "lesson", item.id, {
        moduleId,
        published: item.published,
      });
      return Response.json({ item }, { status: 201 });
    }
    return invalid();
  } catch (cause) {
    console.error("Create course content failed", cause);
    return Response.json(
      { error: "تعذر الحفظ؛ تأكد أن الرابط المختصر غير مستخدم" },
      { status: 409 },
    );
  }
}

export async function PUT(request: Request) {
  const auth = await requireApiAdmin([
    "super_admin",
    "admin",
    "instructor",
    "content_editor",
  ]);
  if (auth instanceof Response) return auth;

  try {
    const body = (await request.json()) as Payload;
    if (!canWriteLegacy(auth.role, body, request.method)) return forbidden();
    const id = positiveInt(body.id);
    if (!id) return invalid();
    const db = getDb();
    if (body.resource === "category") {
      if (auth.role === "instructor") return forbidden();
      const name = clean(body.name);
      if (name.length < 2) return invalid();
      await db
        .update(courseCategories)
        .set({
          name,
          slug: await uniqueCategorySlug(slug(body.slug) || slug(name), id),
          description: nullable(body.description),
          sortOrder: integer(body.sortOrder),
          updatedAt: new Date(),
        })
        .where(eq(courseCategories.id, id));
    } else if (body.resource === "course") {
      if (!(await canManageCourse(auth, id))) return forbidden();
      const values = await courseValues(body, id);
      if (values instanceof Response) return values;
      await db
        .update(courses)
        .set({
          ...values,
          ...(auth.role === "instructor" ? { instructorId: auth.id } : {}),
          updatedAt: new Date(),
        })
        .where(eq(courses.id, id));
    } else if (body.resource === "module") {
      const courseId = positiveInt(body.courseId),
        title = clean(body.title);
      if (!courseId || title.length < 2) return invalid();
      if (
        !(await canManageModule(auth, id)) ||
        !(await canManageCourse(auth, courseId))
      )
        return forbidden();
      await db
        .update(courseModules)
        .set({
          courseId,
          title,
          description: nullable(body.description),
          sortOrder: integer(body.sortOrder),
          published: bool(body.published),
          updatedAt: new Date(),
        })
        .where(eq(courseModules.id, id));
    } else if (body.resource === "lesson") {
      const moduleId = positiveInt(body.moduleId),
        title = clean(body.title);
      if (!moduleId || title.length < 2 || clean(body.description).length < 5)
        return invalid();
      if (
        !(await canManageLesson(auth, id)) ||
        !(await canManageModule(auth, moduleId))
      )
        return forbidden();
      const published = bool(body.published);
      await db
        .update(lessons)
        .set({
          moduleId,
          title,
          slug: await uniqueLessonSlug(slug(body.slug) || slug(title), id),
          description: clean(body.description),
          type: lessonType(body.type),
          content: nullable(body.content),
          videoUrl: safeUrl(body.videoUrl),
          attachmentUrl: safeUrl(body.attachmentUrl),
          durationMinutes: nonnegativeInt(body.durationMinutes),
          sortOrder: integer(body.sortOrder),
          preview: bool(body.preview),
          published,
          publishedAt: published ? new Date() : null,
          updatedAt: new Date(),
        })
        .where(eq(lessons.id, id));
    } else return invalid();
    await writeAudit(auth.id, "update", body.resource, id, {
      published: bool(body.published),
    });
    return Response.json({ ok: true });
  } catch (cause) {
    console.error("Update course content failed", cause);
    return Response.json(
      { error: "تعذر الحفظ؛ تأكد من البيانات والرابط المختصر" },
      { status: 409 },
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireApiAdmin([
    "super_admin",
    "admin",
    "instructor",
    "content_editor",
  ]);
  if (auth instanceof Response) return auth;

  const body = (await request.json()) as Payload;
  if (!canWriteLegacy(auth.role, body, request.method)) return forbidden();
  const id = positiveInt(body.id);
  if (!id) return invalid();
  const db = getDb();
  if (body.resource === "category") {
    if (auth.role === "instructor") return forbidden();
    await db.delete(courseCategories).where(eq(courseCategories.id, id));
  } else if (body.resource === "course") {
    if (auth.role === "instructor" || !(await canManageCourse(auth, id)))
      return forbidden();
    await db.delete(courses).where(eq(courses.id, id));
  } else if (body.resource === "module") {
    if (!(await canManageModule(auth, id))) return forbidden();
    await db.delete(courseModules).where(eq(courseModules.id, id));
  } else if (body.resource === "lesson") {
    if (!(await canManageLesson(auth, id))) return forbidden();
    await db.delete(lessons).where(eq(lessons.id, id));
  } else return invalid();
  await writeAudit(auth.id, "delete", body.resource, id);
  return Response.json({ ok: true });
}

async function courseValues(body: Payload, currentId?: number) {
  const title = clean(body.title),
    description = clean(body.description);
  if (title.length < 3 || description.length < 10)
    return invalid("اكتب اسمًا ووصفًا واضحين للكورس");
  const baseSlug = slug(body.slug) || slug(title);
  const published = bool(body.published);
  const discountType: "percentage" | "fixed" | null =
    body.discountType === "percentage" || body.discountType === "fixed"
      ? body.discountType
      : null;
  const discountValue =
    discountType === "fixed"
      ? poundsToPiasters(body.discountValue)
      : nonnegativeInt(body.discountValue);
  const discountStartsAt = date(body.discountStartsAt),
    discountEndsAt = date(body.discountEndsAt);
  if (discountStartsAt && discountEndsAt && discountStartsAt >= discountEndsAt)
    return invalid("نهاية الخصم يجب أن تكون بعد بدايته");
  return {
    categoryId: positiveInt(body.categoryId) || null,
    instructorId: positiveInt(body.instructorId) || null,
    tag: clean(body.tag),
    title,
    slug: await uniqueCourseSlug(baseSlug, currentId),
    description,
    longDescription: nullable(body.longDescription),
    requirements: nullable(body.requirements),
    outcomes: lines(body.outcomes),
    thumbnailUrl: safeUrl(body.thumbnailUrl),
    trailerUrl: safeUrl(body.trailerUrl),
    level: clean(body.level) || "مبتدئ",
    language: clean(body.language) || "العربية",
    pricePiasters: poundsToPiasters(body.price),
    discountType,
    discountValue,
    discountStartsAt,
    discountEndsAt,
    featured: bool(body.featured),
    status:
      body.status === "archived"
        ? ("archived" as const)
        : published
          ? ("published" as const)
          : ("draft" as const),
    published,
    publishedAt: published ? new Date() : null,
    sortOrder: integer(body.sortOrder),
  };
}

async function uniqueCourseSlug(value: string, currentId?: number) {
  const db = getDb();
  const rows = await db
    .select({ id: courses.id, slug: courses.slug })
    .from(courses);
  const used = new Set(
    rows.filter((row) => row.id !== currentId).map((row) => row.slug),
  );
  return availableSlug(value || "course", used);
}
async function uniqueCategorySlug(value: string, currentId?: number) {
  const rows = await getDb()
    .select({ id: courseCategories.id, slug: courseCategories.slug })
    .from(courseCategories);
  return availableSlug(
    value || "category",
    new Set(rows.filter((row) => row.id !== currentId).map((row) => row.slug)),
  );
}
async function uniqueLessonSlug(value: string, currentId?: number) {
  const rows = await getDb()
    .select({ id: lessons.id, slug: lessons.slug })
    .from(lessons);
  return availableSlug(
    value || "lesson",
    new Set(rows.filter((row) => row.id !== currentId).map((row) => row.slug)),
  );
}
function availableSlug(base: string, used: Set<string>) {
  let value = base,
    suffix = 2;
  while (used.has(value)) value = `${base}-${suffix++}`;
  return value;
}
function slug(value: unknown) {
  return clean(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 200);
}
function clean(value: unknown) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
}
function nullable(value: unknown) {
  const result = clean(value);
  return result || null;
}
function lines(value: unknown) {
  return String(value ?? "")
    .split(/\r?\n/)
    .map(clean)
    .filter(Boolean)
    .slice(0, 30);
}
function bool(value: unknown) {
  return value === true || value === "true" || value === "on" || value === 1;
}
function integer(value: unknown) {
  const result = Number(value);
  return Number.isInteger(result) ? result : 0;
}
function positiveInt(value: unknown) {
  const result = integer(value);
  return result > 0 ? result : 0;
}
function nonnegativeInt(value: unknown) {
  return Math.max(0, integer(value));
}
function date(value: unknown) {
  const text = clean(value);
  if (!text) return null;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
function safeUrl(value: unknown) {
  const text = clean(value);
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
function lessonType(value: unknown): "video" | "article" | "live" | "file" {
  return new Set(["video", "article", "live", "file"]).has(String(value))
    ? (String(value) as "video" | "article" | "live" | "file")
    : "video";
}
function invalid(error = "البيانات المطلوبة غير مكتملة") {
  return Response.json({ error }, { status: 400 });
}
// Managed courses, modules and lessons also have database review guards.
function canWriteLegacy(role: string, body: Payload, method: string) {
  if (role === "super_admin") return true;
  if (role === "instructor") return false;
  return (
    body.resource === "category" ||
    (body.resource === "course" &&
      method === "POST" &&
      !body.id &&
      !bool(body.published) &&
      !positiveInt(body.instructorId))
  );
}
function forbidden() {
  return Response.json(
    { error: "لا يمكنك تعديل محتوى كورس غير مسند إليك" },
    { status: 403 },
  );
}
async function canManageCourse(
  auth: { id: number; role: string },
  courseId: number,
) {
  return auth.role !== "instructor" || isOwnedCourse(auth.id, courseId);
}
async function canManageModule(
  auth: { id: number; role: string },
  moduleId: number,
) {
  if (auth.role !== "instructor") return true;
  const [row] = await getDb()
    .select({ courseId: courseModules.courseId })
    .from(courseModules)
    .where(eq(courseModules.id, moduleId))
    .limit(1);
  return Boolean(row && (await isOwnedCourse(auth.id, row.courseId)));
}
async function canManageLesson(
  auth: { id: number; role: string },
  lessonId: number,
) {
  if (auth.role !== "instructor") return true;
  const [row] = await getDb()
    .select({ courseId: courseModules.courseId })
    .from(lessons)
    .innerJoin(courseModules, eq(lessons.moduleId, courseModules.id))
    .where(eq(lessons.id, lessonId))
    .limit(1);
  return Boolean(row && (await isOwnedCourse(auth.id, row.courseId)));
}
async function isOwnedCourse(adminId: number, courseId: number) {
  const [row] = await getDb()
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.instructorId, adminId)))
    .limit(1);
  return Boolean(row);
}
