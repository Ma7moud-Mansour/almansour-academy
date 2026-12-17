import Link from "next/link";
import { calculatePrice, formatEgp } from "../pricing";
import type { getPublicCourses } from "../public-content";

type Course = Awaited<ReturnType<typeof getPublicCourses>>[number];

export default function CourseCard({
  course,
  index,
  en = false,
  onProfile = false,
}: {
  course: Course;
  index: number;
  en?: boolean;
  onProfile?: boolean;
}) {
  const Heading = onProfile ? "h3" : "h2";
  const price = calculatePrice(course);
  const discountPercent =
    price.discountActive && price.originalPrice > 0
      ? Math.round(
          ((price.originalPrice - price.finalPrice) / price.originalPrice) *
            100,
        )
      : 0;
  return (
    <article className="course-card">
      {course.thumbnailUrl ? (
        <div
          className="course-thumb"
          role="img"
          aria-label={
            en ? `Cover for ${course.title}` : `غلاف كورس ${course.title}`
          }
        >
          {/* External covers keep their existing URLs and fixed crop. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={course.thumbnailUrl}
            alt=""
            loading={index < 3 ? "eager" : "lazy"}
            decoding="async"
          />
          {discountPercent > 0 && (
            <span className="discount-badge">
              {en ? `${discountPercent}% off` : `خصم ${discountPercent}%`}
            </span>
          )}
        </div>
      ) : (
        <div className={`course-icon c${index % 3}`}>
          {String(index + 1).padStart(2, "0")}
          {discountPercent > 0 && (
            <span className="discount-badge">
              {en ? `${discountPercent}% off` : `خصم ${discountPercent}%`}
            </span>
          )}
        </div>
      )}
      <span className="course-tag">
        {course.categoryName || course.tag || course.level}
      </span>
      <Heading>{course.title}</Heading>
      {!onProfile && course.instructorSlug && (
        <Link
          prefetch={false}
          className="course-author"
          href={`/instructors/${course.instructorSlug}`}
        >
          {course.instructorName}
        </Link>
      )}
      <p>{course.description}</p>
      <div className="course-meta">
        <span>
          {course.lessonCount} {en ? "lessons" : "محاضرة"}
        </span>
        <span>
          {en
            ? course.totalDurationMinutes
              ? `${course.totalDurationMinutes} min`
              : "Self-paced"
            : formatDuration(course.totalDurationMinutes)}
        </span>
      </div>
      <div className="catalog-card-price">
        {price.discountActive && <s>{formatEgp(price.originalPrice)}</s>}
        <b>{formatEgp(price.finalPrice)}</b>
      </div>
      <Link
        prefetch={false}
        className="course-details-link"
        href={`/courses/${course.slug}`}
      >
        {en ? "Course details" : "عرض تفاصيل الكورس"}{" "}
        <span aria-hidden="true">{en ? "→" : "←"}</span>
      </Link>
    </article>
  );
}

function formatDuration(minutes: number) {
  if (!minutes) return "مدة مرنة";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours} س${rest ? ` و${rest} د` : ""}` : `${rest} دقيقة`;
}
