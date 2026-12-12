import { sql, and, asc, eq, inArray } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "../db";
import { admins, courseCategories, courseModules, courseReviews, courses, faqs, lessons, students, testimonials } from "../db/schema";

export const getPublicCourses = cache(async () => {
  const db=getDb();
  const [courseRows,moduleRows,lessonRows]=await Promise.all([
    db.select({
      id:courses.id,categoryId:courses.categoryId,instructorId:courses.instructorId,tag:courses.tag,title:courses.title,slug:courses.slug,
      description:courses.description,thumbnailUrl:courses.thumbnailUrl,trailerUrl:courses.trailerUrl,level:courses.level,language:courses.language,
      pricePiasters:courses.pricePiasters,discountType:courses.discountType,discountValue:courses.discountValue,discountStartsAt:courses.discountStartsAt,
      discountEndsAt:courses.discountEndsAt,featured:courses.featured,sortOrder:courses.sortOrder,updatedAt:courses.updatedAt,
      categoryName:courseCategories.name,instructorName:sql<string|null>`coalesce((select p.name from teaching_courses m join teaching_profiles p on p.id=m.teacher where m.course=${courses.id}),${admins.fullName})`,
    }).from(courses).leftJoin(courseCategories,eq(courses.categoryId,courseCategories.id)).leftJoin(admins,eq(courses.instructorId,admins.id))
      .where(and(eq(courses.published,true),eq(courses.status,"published"))).orderBy(asc(courses.sortOrder),asc(courses.id)),
    db.select({id:courseModules.id,courseId:courseModules.courseId}).from(courseModules).where(eq(courseModules.published,true)),
    db.select({id:lessons.id,moduleId:lessons.moduleId,durationMinutes:lessons.durationMinutes}).from(lessons).where(eq(lessons.published,true)),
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
    id:courses.id,categoryId:courses.categoryId,instructorId:courses.instructorId,tag:courses.tag,title:courses.title,slug:courses.slug,
    description:courses.description,longDescription:courses.longDescription,requirements:courses.requirements,outcomes:courses.outcomes,
    thumbnailUrl:courses.thumbnailUrl,trailerUrl:courses.trailerUrl,level:courses.level,language:courses.language,pricePiasters:courses.pricePiasters,
    discountType:courses.discountType,discountValue:courses.discountValue,discountStartsAt:courses.discountStartsAt,discountEndsAt:courses.discountEndsAt,
    featured:courses.featured,updatedAt:courses.updatedAt,categoryName:courseCategories.name,instructorName:sql<string|null>`coalesce((select p.name from teaching_courses m join teaching_profiles p on p.id=m.teacher where m.course=${courses.id}),${admins.fullName})`,
  }).from(courses).leftJoin(courseCategories,eq(courses.categoryId,courseCategories.id)).leftJoin(admins,eq(courses.instructorId,admins.id))
    .where(and(eq(courses.slug,slug),eq(courses.published,true),eq(courses.status,"published"))).limit(1);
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
  return getDb().select({slug:courses.slug,updatedAt:courses.updatedAt}).from(courses).where(and(eq(courses.published,true),eq(courses.status,"published"))).orderBy(asc(courses.sortOrder),asc(courses.id));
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
