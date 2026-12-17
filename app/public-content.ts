import { groupBy } from "./group-by";
import { sql, and, asc, eq, inArray } from "drizzle-orm";
import { timed } from "./performance";
import { cache } from "react";
import { getDb } from "../db";
import { admins, courseCategories, courseModules, courseReviews, courses, faqs, lessons, students, testimonials } from "../db/schema";

// Unmapped legacy courses keep their existing publication policy.
const available=sql`not exists (select 1 from teaching_courses m where m.course=${courses.id}
  and not exists (select 1 from teaching_listed_courses l join teaching_profiles p on p.id=l.teacher
    where l.course=m.course and p.status='active'))`;

// One mapping per course. Bound this lookup so planning the directory joins
// stays independent of the lesson and catalog filters.
const instructor = sql`lateral (
 select d.content->>'name' as display_name, d.slug
 from teaching_courses m join teaching_directory d on d.teacher=m.teacher
 where m.course=${courses.id} limit 1
) public_teacher`;
const attribution={
  instructorName:sql<string|null>`coalesce(public_teacher.display_name,${admins.fullName})`,
  instructorSlug:sql<string|null>`public_teacher.slug`
};

// Keep JS locale-aware substring matching on the original fields. No lesson
// aggregates, author directory joins or pricing are needed to find page IDs.
export function catalogKeys(searching: boolean) {
  return timed("catalog", async () => getDb().select({
    id: courses.id, categoryName: courseCategories.name,
    title: searching ? courses.title : sql<string>`''`,
    description: searching ? courses.description : sql<string>`''`,
    tag: searching ? courses.tag : sql<string>`''`,
  }).from(courses)
    .leftJoin(courseCategories,eq(courses.categoryId,courseCategories.id))
    .where(and(eq(courses.published,true),eq(courses.status,"published"),available))
    .orderBy(asc(courses.sortOrder),asc(courses.id)));
}

export const getPublicCourses = cache(async (teacher?:number, limit?:number, pageIds?:number[]) => {
  // A teacher list already excludes legacy courses. Apply listing and activity
  // together instead of repeating the generic availability check for each row.
  const scope=teacher?sql`${courses.id} in (
    select l.course from teaching_listed_courses l join teaching_profiles p on p.id=l.teacher
    where l.teacher=${teacher} and p.status='active'
  )`:available;
  // Keep the published curriculum in PostgreSQL. The lateral aggregate also
  // lets a short homepage or teacher list use the existing module/lesson indexes.
  const rows=getDb().select({
      id:courses.id,categoryId:courses.categoryId,tag:courses.tag,title:courses.title,slug:courses.slug,
      description:courses.description,thumbnailUrl:courses.thumbnailUrl,trailerUrl:courses.trailerUrl,level:courses.level,language:courses.language,
      pricePiasters:courses.pricePiasters,discountType:courses.discountType,discountValue:courses.discountValue,discountStartsAt:courses.discountStartsAt,
      discountEndsAt:courses.discountEndsAt,featured:courses.featured,sortOrder:courses.sortOrder,updatedAt:courses.updatedAt,
      categoryName:courseCategories.name,...attribution,
      lessonCount:sql<number>`stats.n`.mapWith(Number),
      totalDurationMinutes:sql<number>`stats.minutes`.mapWith(Number),
    }).from(courses).leftJoin(courseCategories,eq(courses.categoryId,courseCategories.id)).leftJoin(admins,eq(courses.instructorId,admins.id))
      .leftJoin(instructor,sql`true`)
      .innerJoin(sql`lateral (
        select count(*) n, coalesce(sum(l.duration_minutes),0) minutes
        from course_modules m join lessons l on l.module_id=m.id and l.published
        where m.course_id=${courses.id} and m.published
      ) stats`,sql`true`)
      .where(and(eq(courses.published,true),eq(courses.status,"published"),scope,pageIds ? inArray(courses.id,pageIds) : undefined)).orderBy(asc(courses.sortOrder),asc(courses.id));
  return timed("catalog", async () => limit ? rows.limit(limit) : rows);
});

export const getPublicCourse = cache(async (slug:string) => {
  const db=getDb();
  const [course]=await db.select({
    id:courses.id,categoryId:courses.categoryId,tag:courses.tag,title:courses.title,slug:courses.slug,
    description:courses.description,longDescription:courses.longDescription,requirements:courses.requirements,outcomes:courses.outcomes,
    thumbnailUrl:courses.thumbnailUrl,trailerUrl:courses.trailerUrl,level:courses.level,language:courses.language,pricePiasters:courses.pricePiasters,
    discountType:courses.discountType,discountValue:courses.discountValue,discountStartsAt:courses.discountStartsAt,discountEndsAt:courses.discountEndsAt,
    featured:courses.featured,updatedAt:courses.updatedAt,categoryName:courseCategories.name,...attribution,
  }).from(courses).leftJoin(courseCategories,eq(courses.categoryId,courseCategories.id)).leftJoin(admins,eq(courses.instructorId,admins.id))
    .leftJoin(instructor,sql`true`)
    .where(and(eq(courses.slug,slug),eq(courses.published,true),eq(courses.status,"published"),available)).limit(1);
  if(!course)return null;
  const modules=await db.select({id:courseModules.id,title:courseModules.title,description:courseModules.description,sortOrder:courseModules.sortOrder})
    .from(courseModules).where(and(eq(courseModules.courseId,course.id),eq(courseModules.published,true))).orderBy(asc(courseModules.sortOrder),asc(courseModules.id));
  const moduleIds=modules.map(module=>module.id);
  const filteredLessons=moduleIds.length?await db.select({id:lessons.id,moduleId:lessons.moduleId,title:lessons.title,slug:lessons.slug,description:lessons.description,type:lessons.type,durationMinutes:lessons.durationMinutes,preview:lessons.preview,sortOrder:lessons.sortOrder,updatedAt:lessons.updatedAt})
    .from(lessons).where(and(eq(lessons.published,true),inArray(lessons.moduleId,moduleIds))).orderBy(asc(lessons.sortOrder),asc(lessons.id)):[];
  const reviews=await db.select({id:courseReviews.id,rating:courseReviews.rating,comment:courseReviews.comment,studentName:students.fullName,createdAt:courseReviews.createdAt})
    .from(courseReviews).innerJoin(students,eq(courseReviews.studentId,students.id)).where(and(eq(courseReviews.courseId,course.id),eq(courseReviews.status,"approved"))).orderBy(asc(courseReviews.id));
  const byModule = groupBy(filteredLessons,lesson=>lesson.moduleId);
  return {...course,modules:modules.map(module=>({...module,lessons:byModule.get(module.id) ?? []})),reviews,
    lessonCount:filteredLessons.length,totalDurationMinutes:filteredLessons.reduce((sum,lesson)=>sum+lesson.durationMinutes,0),
    rating:reviews.length?reviews.reduce((sum,review)=>sum+review.rating,0)/reviews.length:null};
});

export async function getPublishedCoursesForSitemap(){
  return getDb().select({slug:courses.slug,updatedAt:courses.updatedAt}).from(courses).where(and(eq(courses.published,true),eq(courses.status,"published"),available)).orderBy(asc(courses.sortOrder),asc(courses.id));
}

export const getHomepageContent = cache(async (limit?:number) => {
  const db = getDb();
  const [courseRows, faqRows, testimonialRows] = await Promise.all([
    getPublicCourses(undefined,limit),
    db.select({ question: faqs.question, answer: faqs.answer }).from(faqs).where(eq(faqs.published, true)).orderBy(asc(faqs.sortOrder), asc(faqs.id)),
    db.select({ studentName: testimonials.studentName, studentLevel: testimonials.studentLevel, quote: testimonials.quote }).from(testimonials).where(eq(testimonials.published, true)).orderBy(asc(testimonials.sortOrder), asc(testimonials.id)),
  ]);
  return { courses: courseRows, faqs: faqRows, testimonials: testimonialRows };
});
