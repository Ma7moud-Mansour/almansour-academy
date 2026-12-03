import Link from "next/link";
import { whatsappBookingLink } from "./cohort";
import LessonPreviewPlayer from "./lesson-preview-player";
import type { getPublicPreview } from "./public-content";

type Preview = NonNullable<Awaited<ReturnType<typeof getPublicPreview>>>;

export default function LessonPreview({ preview, onHome = false }: { preview: Preview; onHome?: boolean }) {
  return (
    <section className="lesson-preview" id="sample-lesson" aria-labelledby="sample-title">
      <header>
        <p>معاينة مجانية</p>
        <h2 id="sample-title">{preview.title}</h2>
        {preview.durationMinutes > 0 && <span>{preview.durationMinutes} دقيقة</span>}
      </header>
      <LessonPreviewPlayer media={preview.media} title={preview.title} poster={preview.thumbnailUrl} />
      <div className="preview-copy">
        <div>
          <strong>{preview.courseTitle} · {preview.level}</strong>
          {(preview.outcome || preview.description) && <p>{preview.outcome || preview.description}</p>}
        </div>
        <div className="preview-actions">
          <a className="primary" href={whatsappBookingLink(preview.courseTitle)} target="_blank" rel="noopener noreferrer">اسأل عن حجز الدفعة</a>
          {onHome && <Link href={`/courses/${preview.courseSlug}`}>تفاصيل الكورس</Link>}
        </div>
      </div>
    </section>
  );
}
