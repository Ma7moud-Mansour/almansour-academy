import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { whatsappBookingLink } from "../../cohort";
import LessonPreview from "../../lesson-preview";
import { calculatePrice, formatEgp } from "../../pricing";
import { getPublicCourse, getPublicPreview, getPublicTestimonials } from "../../public-content";
import { absoluteUrl, SITE_NAME, truncateDescription } from "../../seo";
import SiteFooter from "../../site-footer";
import SiteHeader from "../../site-header";
import { canAccessCourse } from "../../student-content";
import { getStudent } from "../../student-session";

export const dynamic="force-dynamic";
type Props={params:Promise<{courseSlug:string}>};

export async function generateMetadata({params}:Props):Promise<Metadata>{
  const {courseSlug}=await params,course=await getPublicCourse(courseSlug);if(!course)return {title:"الكورس غير موجود"};
  const description=truncateDescription(course.description),canonical=`/courses/${course.slug}`,image=course.thumbnailUrl||"/opengraph-image";
  return {title:course.title,description,alternates:{canonical},openGraph:{title:course.title,description,url:canonical,type:"website",images:[{url:image,alt:course.title}]},twitter:{card:"summary_large_image",title:course.title,description,images:[image]}};
}

export default async function CoursePage({params}:Props){
  const {courseSlug}=await params,course=await getPublicCourse(courseSlug);if(!course)notFound();
  const [student, nonce, preview, testimonials] = await Promise.all([
    getStudent(), headers().then((value) => value.get("x-nonce") || undefined), getPublicPreview(courseSlug), getPublicTestimonials(),
  ]);
  const enrolled = student ? await canAccessCourse(student, course.id) : false;
  const price = calculatePrice(course), canonical = absoluteUrl(`/courses/${course.slug}`);
  const structuredData={"@context":"https://schema.org","@type":"Course","@id":`${canonical}#course`,name:course.title,description:course.description,url:canonical,inLanguage:course.language,provider:{"@type":"Organization",name:SITE_NAME,url:absoluteUrl("/")},educationalLevel:course.level,offers:{"@type":"Offer",price:(price.finalPrice/100).toFixed(2),priceCurrency:"EGP",availability:"https://schema.org/InStock",url:canonical}};
  return <main dir="rtl"><SiteHeader student={student} showReviews={testimonials.length > 0}/><script nonce={nonce} type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData).replace(/</g,"\\u003c")}}/>
    <section className="course-detail-hero"><div className="container course-detail-grid"><div><Link href="/courses">← كل الكورسات</Link><span className="course-tag">{course.categoryName||course.tag||course.level}</span><h1>{course.title}</h1><p>{course.description}</p><div className="course-facts"><span>{course.lessonCount} محاضرة</span><span>{formatDuration(course.totalDurationMinutes)}</span><span>{course.level}</span><span>{course.language}</span></div>{course.instructorName&&<small>تقديم: {course.instructorName}</small>}</div><aside className="course-enroll-card">{course.thumbnailUrl?<div className="course-cover" role="img" aria-label={`صورة ${course.title}`} style={{backgroundImage:`url(${JSON.stringify(course.thumbnailUrl)})`}}/>:<div className="course-cover fallback">{course.title.slice(0,1)}</div>}<div className="course-price">{price.discountActive&&<s>{formatEgp(price.originalPrice)}</s>}<b>{formatEgp(price.finalPrice)}</b></div>{enrolled?<Link href={`/learn/${course.slug}`}>متابعة الكورس</Link>:<a href={whatsappBookingLink(course.title)} target="_blank" rel="noopener noreferrer">اسأل عن حجز الدفعة</a>}<small>وصول إلى كل المحاضرات والواجبات والاختبارات</small></aside></div></section>
    <section className="course-detail-body container"><div className="course-main-copy">{preview && <LessonPreview preview={preview} />}{course.longDescription&&<section><h2>عن الكورس</h2><p className="preserve-lines">{course.longDescription}</p></section>}{course.outcomes.length>0&&<section><h2>ماذا ستتعلم؟</h2><ul className="course-outcomes">{course.outcomes.map(outcome=><li key={outcome}>✓ {outcome}</li>)}</ul></section>}{course.requirements&&<section><h2>متطلبات الكورس</h2><p className="preserve-lines">{course.requirements}</p></section>}
      <section><h2>محتوى الكورس</h2><div className="public-curriculum">{course.modules.map((module,index)=><details key={module.id} open={index===0}><summary><span>{String(index+1).padStart(2,"0")}</span><div><b>{module.title}</b><small>{module.lessons.length} محاضرة</small></div></summary><div>{module.description&&<p>{module.description}</p>}{module.lessons.map(lesson=><article key={lesson.id}><span>{lesson.type==="video"?"▶":lesson.type==="article"?"▤":lesson.type==="live"?"●":"↓"}</span><div><b>{lesson.title}</b><small>{lesson.durationMinutes?`${lesson.durationMinutes} دقيقة`:"مدة مرنة"}</small></div>{lesson.preview&&<em>معاينة مجانية</em>}</article>)}</div></details>)}</div>{!course.modules.length&&<p>سيتم نشر خطة محتوى الكورس قريبًا.</p>}</section>
      {course.reviews.length>0&&<section><h2>آراء الطلاب</h2><div className="course-review-list">{course.reviews.map(review=><article key={review.id}><div><b>{review.studentName}</b><span>{"★".repeat(review.rating)}{"☆".repeat(5-review.rating)}</span></div>{review.comment&&<p>{review.comment}</p>}</article>)}</div></section>}
    </div><aside className="course-side-summary"><h3>الكورس يشمل</h3><span>✓ {course.lessonCount} محاضرة منظمة</span><span>✓ واجبات واختبارات حسب خطة الكورس</span><span>✓ متابعة التقدم والنتائج</span><span>✓ وصول من الهاتف والكمبيوتر</span>{course.rating&&<span>★ {course.rating.toFixed(1)} من 5</span>}</aside></section><SiteFooter/></main>;
}

function formatDuration(minutes:number){if(!minutes)return "مدة مرنة";const hours=Math.floor(minutes/60),rest=minutes%60;return hours?`${hours} ساعة${rest?` و${rest} دقيقة`:""}`:`${rest} دقيقة`;}
