import { cache } from "react";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "../db";
import { contentMonths, lectures } from "../db/schema";

export const getPublicMonth = cache(async (slug: string) => {
  const db = getDb();
  const [month] = await db
    .select()
    .from(contentMonths)
    .where(and(eq(contentMonths.slug, slug), eq(contentMonths.published, true)))
    .limit(1);

  if (!month) return null;

  const lectureRows = await db
    .select({
      id: lectures.id,
      title: lectures.title,
      slug: lectures.slug,
      description: lectures.description,
      durationMinutes: lectures.durationMinutes,
      pricePiasters: lectures.pricePiasters,
      discountType: lectures.discountType,
      discountValue: lectures.discountValue,
      discountStartsAt: lectures.discountStartsAt,
      discountEndsAt: lectures.discountEndsAt,
      individualPurchaseEnabled: lectures.individualPurchaseEnabled,
      preview: lectures.preview,
      sortOrder: lectures.sortOrder,
      updatedAt: lectures.updatedAt,
    })
    .from(lectures)
    .where(and(eq(lectures.monthId, month.id), eq(lectures.published, true)))
    .orderBy(asc(lectures.sortOrder), asc(lectures.id));

  return { ...month, lectures: lectureRows };
});

export async function getPublishedMonthsForSitemap() {
  return getDb()
    .select({
      slug: contentMonths.slug,
      updatedAt: contentMonths.updatedAt,
    })
    .from(contentMonths)
    .where(eq(contentMonths.published, true))
    .orderBy(asc(contentMonths.sortOrder), asc(contentMonths.monthNumber));
}
