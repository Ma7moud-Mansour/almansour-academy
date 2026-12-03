import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "../db";
import { getPreviewMedia } from "./preview-media";
import { admins, courseCategories, courseModules, courseReviews, courses, faqs, lessons, students, testimonials } from "../db/schema";

export const getPublicCourses = cache(async () => {
  const db=getDb();
  const [courseRows,moduleRows,lessonRows]=await Promise.all([
    db.select({
      id:courses.id,categoryId:courses.categoryId,instructorId:courses.instructorId,tag:courses.tag,title:courses.title,slug:courses.slug,
      description:courses.description,thumbnailUrl:courses.thumbnailUrl,trailerUrl:courses.trailerUrl,level:courses.level,language:courses.language,
      pricePiasters:courses.pricePiasters,discountType:courses.discountType,discountValue:courses.discountValue,discountStartsAt:courses.discountStartsAt,
      discountEndsAt:courses.discountEndsAt,featured:courses.featured,sortOrder:courses.sortOrder,updatedAt:courses.updatedAt,
      categoryName:courseCategories.name,instructorName:admins.fullName,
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
    featured:courses.featured,updatedAt:courses.updatedAt,categoryName:courseCategories.name,instructorName:admins.fullName,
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

export const getPublicTestimonials = cache(async () => {
  const rows = await getDb()
    .select({ id: testimonials.id, studentName: testimonials.studentName, studentLevel: testimonials.studentLevel, quote: testimonials.quote })
    .from(testimonials).where(eq(testimonials.published, true)).orderBy(asc(testimonials.sortOrder), asc(testimonials.id));
  return rows.filter((row) => row.quote.trim() && row.studentName.trim());
});

export const getPublicPreview = cache(async (courseSlug?: string) => {
  const rows = await getDb().select({
    title: lessons.title,
    description: lessons.description,
    durationMinutes: lessons.durationMinutes,
    videoUrl: lessons.videoUrl,
    courseTitle: courses.title,
    courseSlug: courses.slug,
    level: courses.level,
    outcomes: courses.outcomes,
    thumbnailUrl: courses.thumbnailUrl,
  }).from(lessons)
    .innerJoin(courseModules, eq(lessons.moduleId, courseModules.id))
    .innerJoin(courses, eq(courseModules.courseId, courses.id))
    .where(and(
      eq(lessons.published, true), eq(lessons.preview, true), eq(lessons.type, "video"), isNotNull(lessons.videoUrl),
      eq(courseModules.published, true), eq(courses.published, true), eq(courses.status, "published"),
      courseSlug ? eq(courses.slug, courseSlug) : undefined,
    ))
    .orderBy(desc(courses.featured), asc(courses.sortOrder), asc(courses.id), asc(courseModules.sortOrder), asc(courseModules.id), asc(lessons.sortOrder), asc(lessons.id));

  for (const { videoUrl, outcomes, ...preview } of rows) {
    const media = videoUrl && getPreviewMedia(videoUrl);
    if (media) return { ...preview, media, outcome: outcomes.find((outcome) => outcome.trim()) };
  }
  return null;
});

export const getHomepageContent = cache(async () => {
  const db = getDb();
  const [courseRows, faqRows, testimonialRows, preview] = await Promise.all([
    getPublicCourses(),
    db.select({ question: faqs.question, answer: faqs.answer }).from(faqs).where(eq(faqs.published, true)).orderBy(asc(faqs.sortOrder), asc(faqs.id)),
    getPublicTestimonials(),
    getPublicPreview(),
  ]);
  return { courses: courseRows, faqs: faqRows, testimonials: testimonialRows, preview };
});
