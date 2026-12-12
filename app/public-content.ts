import { sql, and, asc, eq, inArray } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "../db";
import { admins, courseCategories, courseModules, courseReviews, courses, faqs, lessons, students, testimonials } from "../db/schema";

// Unmapped legacy courses keep their existing publication policy.
const available=sql`not exists (select 1 from teaching_courses m where m.course=${courses.id}
  and not exists (select 1 from teaching_listed_courses l join teaching_profiles p on p.id=l.teacher
    where l.course=m.course and p.status='active'))`;

const attribution={
  instructorName:sql<string|null>`coalesce((select d.content->>'name' from teaching_courses m join teaching_directory d on d.teacher=m.teacher where m.course=${courses.id}),${admins.fullName})`,
  instructorSlug:sql<string|null>`(select d.slug from teaching_courses m join teaching_directory d on d.teacher=m.teacher where m.course=${courses.id})`
};

export const getPublicCourses = cache(async (teacher?:number) => {
  const scope=teacher?sql`${courses.id} in (select course from teaching_listed_courses where teacher=${teacher})`:undefined;
  const moduleScope=teacher?sql`${courseModules.courseId} in (select course from teaching_listed_courses where teacher=${teacher})`:undefined;
  const db=getDb();
  const [courseRows,moduleRows,lessonRows]=await Promise.all([
    db.select({
      id:courses.id,categoryId:courses.categoryId,tag:courses.tag,title:courses.title,slug:courses.slug,
      description:courses.description,thumbnailUrl:courses.thumbnailUrl,trailerUrl:courses.trailerUrl,level:courses.level,language:courses.language,
      pricePiasters:courses.pricePiasters,discountType:courses.discountType,discountValue:courses.discountValue,discountStartsAt:courses.discountStartsAt,
      discountEndsAt:courses.discountEndsAt,featured:courses.featured,sortOrder:courses.sortOrder,updatedAt:courses.updatedAt,
      categoryName:courseCategories.name,...attribution,
    }).from(courses).leftJoin(courseCategories,eq(courses.categoryId,courseCategories.id)).leftJoin(admins,eq(courses.instructorId,admins.id))
      .where(and(eq(courses.published,true),eq(courses.status,"published"),available,scope)).orderBy(asc(courses.sortOrder),asc(courses.id)),
    db.select({id:courseModules.id,courseId:courseModules.courseId}).from(courseModules).where(and(eq(courseModules.published,true),moduleScope)),
    db.select({id:lessons.id,moduleId:lessons.moduleId,durationMinutes:lessons.durationMinutes}).from(lessons).innerJoin(courseModules,eq(courseModules.id,lessons.moduleId)).where(and(eq(lessons.published,true),moduleScope)),
  ]);
  return courseRows.map(course=>{
    const moduleIds=new Set(moduleRows.filter(module=>module.courseId===course.id).map(module=>module.id));
    const courseLessons=lessonRows.filter(lesson=>moduleIds.has(lesson.moduleId));
    return {...course,lessonCount:courseLessons.length,totalDurationMinutes:courseLessons.reduce((sum,lesson)=>sum+lesson.durationMinutes,0)};
  });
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
    .where(and(eq(courses.slug,slug),eq(courses.published,true),eq(courses.status,"published"),available)).limit(1);
  if(!course)return null;
  const modules=await db.select({id:courseModules.id,title:courseModules.title,description:courseModules.description,sortOrder:courseModules.sortOrder})
    .from(courseModules).where(and(eq(courseModules.courseId,course.id),eq(courseModules.published,true))).orderBy(asc(courseModules.sortOrder),asc(courseModules.id));
  const moduleIds=modules.map(module=>module.id);
  const filteredLessons=moduleIds.length?await db.select({id:lessons.id,moduleId:lessons.moduleId,title:lessons.title,slug:lessons.slug,description:lessons.description,type:lessons.type,durationMinutes:lessons.durationMinutes,preview:lessons.preview,sortOrder:lessons.sortOrder,updatedAt:lessons.updatedAt})
    .from(lessons).where(and(eq(lessons.published,true),inArray(lessons.moduleId,moduleIds))).orderBy(asc(lessons.sortOrder),asc(lessons.id)):[];
  const reviews=await db.select({id:courseReviews.id,rating:courseReviews.rating,comment:courseReviews.comment,studentName:students.fullName,createdAt:courseReviews.createdAt})
    .from(courseReviews).innerJoin(students,eq(courseReviews.studentId,students.id)).where(and(eq(courseReviews.courseId,course.id),eq(courseReviews.status,"approved"))).orderBy(asc(courseReviews.id));
  return {...course,modules:modules.map(module=>({...module,lessons:filteredLessons.filter(lesson=>lesson.moduleId===module.id)})),reviews,
    lessonCount:filteredLessons.length,totalDurationMinutes:filteredLessons.reduce((sum,lesson)=>sum+lesson.durationMinutes,0),
    rating:reviews.length?reviews.reduce((sum,review)=>sum+review.rating,0)/reviews.length:null};
});

export async function getPublishedCoursesForSitemap(){
  return getDb().select({slug:courses.slug,updatedAt:courses.updatedAt}).from(courses).where(and(eq(courses.published,true),eq(courses.status,"published"),available)).orderBy(asc(courses.sortOrder),asc(courses.id));
}

export const getHomepageContent = cache(async () => {
  const db = getDb();
  const [courseRows, faqRows, testimonialRows] = await Promise.all([
    getPublicCourses(),
    db.select({ question: faqs.question, answer: faqs.answer }).from(faqs).where(eq(faqs.published, true)).orderBy(asc(faqs.sortOrder), asc(faqs.id)),
    db.select({ studentName: testimonials.studentName, studentLevel: testimonials.studentLevel, quote: testimonials.quote }).from(testimonials).where(eq(testimonials.published, true)).orderBy(asc(testimonials.sortOrder), asc(testimonials.id)),
  ]);
  return { courses: courseRows, faqs: faqRows, testimonials: testimonialRows };
});
