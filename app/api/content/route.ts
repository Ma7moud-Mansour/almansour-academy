import { asc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { contentMonths, faqs, lectures, testimonials } from "../../../db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const [monthRows, lectureRows, faqRows, testimonialRows] = await Promise.all([
      db.select().from(contentMonths).where(eq(contentMonths.published, true)).orderBy(asc(contentMonths.academicYear), asc(contentMonths.sortOrder), asc(contentMonths.monthNumber)),
      db.select({ id: lectures.id, monthId: lectures.monthId }).from(lectures).where(eq(lectures.published, true)),
      db.select().from(faqs).where(eq(faqs.published, true)).orderBy(asc(faqs.sortOrder), asc(faqs.id)),
      db.select().from(testimonials).where(eq(testimonials.published, true)).orderBy(asc(testimonials.sortOrder), asc(testimonials.id)),
    ]);

    const months = monthRows.map(month => ({ ...month, lectureCount: lectureRows.filter(lecture => lecture.monthId === month.id).length }));
    return Response.json({ months, faqs: faqRows, testimonials: testimonialRows });
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر تحميل المحتوى";
    return Response.json({ error: message }, { status: 503 });
  }
}
