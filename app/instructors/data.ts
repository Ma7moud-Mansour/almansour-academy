import { cache } from "react";
import { getClient } from "@/db";
import { getPublicCourses } from "../public-content";
import { publicFields, type PublicBio } from "../teaching/bio";

export const pageSize = 12;
type Filters = {
  q?: string;
  field?: string;
  featured?: boolean;
  page?: number;
};
export function filters(params: URLSearchParams): Filters {
  const clean = (key: string) =>
    (params.get(key) || "").trim().replaceAll("\0", "").slice(0, 100);
  return {
    q: clean("q"),
    field: clean("field"),
    featured: clean("featured") === "1",
    page: Math.min(100000, Math.max(1, Math.floor(Number(clean("page"))) || 1)),
  };
}

async function list(
  { q = "", field = "", featured = false, page = 1 }: Filters,
  slug?: string,
  limit = pageSize,
) {
  const sql = getClient();
  const rows = await sql`select d.*,stats.* from (
 select v.*,count(*) over()::int total from teaching_directory v
 where ${slug !== undefined ? sql`v.teacher=(select teacher from teaching_slugs where slug=${slug})` : sql`true`}
 and (${!featured} or v.featured) and (${!field} or v.content->>'field'=${field})
 and (${!q} or strpos(lower(concat_ws(' ',v.content->>'name',v.content->>'field',v.content->>'skills')),lower(${q}))>0)
 order by v.featured desc,v.priority,v.teacher limit ${limit} offset ${(page - 1) * limit}
 ) d cross join lateral (
 select count(distinct m.course)::int courses,case when d.show_students then count(distinct e.student_id)::int end students
 from teaching_listed_courses m left join enrollments e on d.show_students and e.course_id=m.course and e.status in ('active','completed') and e.revoked_at is null
 where m.teacher=d.teacher
 ) stats order by d.featured desc,d.priority,d.teacher`;
  return rows.map((row) => {
    const person: PublicBio = {
      ...publicFields(row.content, row.show_links),
      slug: row.slug,
      founder: row.founder,
      featured: row.featured,
      students: row.students,
      courseCount: row.courses,
      photo: row.portrait
        ? "/instructors/" + row.slug + "/photo?v=" + row.portrait
        : "",
    };
    return { person, teacher: Number(row.teacher), total: Number(row.total) };
  });
}
export async function directory(input: Filters) {
  const [rows, fields] = await Promise.all([
    list(input),
    getClient()`select content->>'field' as field,count(*)::int n from teaching_directory group by 1 order by 1`,
  ]);
  const total =
    rows[0]?.total ??
    (input.page && input.page > 1
      ? ((await list({ ...input, page: 1 }, undefined, 1))[0]?.total ?? 0)
      : 0);
  return {
    items: rows.map((r) => r.person),
    total,
    page: input.page || 1,
    fields: fields.map((r) => String(r.field)),
    available: fields.reduce((n, r) => n + Number(r.n), 0),
  };
}
export async function featuredPeople() {
  return (await list({ featured: true }, undefined, 3)).map((r) => r.person);
}
export const lookup = cache(async (slug: string) => {
  if (!slug || slug.length > 96 || slug.includes("\0")) return null;
  return (await list({}, slug, 1))[0] ?? null;
});
export async function publicDetail(slug: string) {
  const row = await lookup(slug);
  if (!row) return null;
  const courses = await getPublicCourses(row.teacher);
  return {
    instructor: row.person,
    courses: courses.map((c) => ({
      title: c.title,
      slug: c.slug,
      description: c.description,
      thumbnailUrl: c.thumbnailUrl,
      categoryName: c.categoryName,
      pricePiasters: c.pricePiasters,
      discountType: c.discountType,
      discountValue: c.discountValue,
      discountStartsAt: c.discountStartsAt,
      discountEndsAt: c.discountEndsAt,
      lessonCount: c.lessonCount,
      totalDurationMinutes: c.totalDurationMinutes,
    })),
  };
}
