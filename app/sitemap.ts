import type { MetadataRoute } from "next";
import { getPublishedMonthsForSitemap } from "./public-content";
import { absoluteUrl } from "./seo";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "weekly", priority: 1 },
    { url: absoluteUrl("/terms"), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/privacy"), changeFrequency: "yearly", priority: 0.2 },
  ];

  try {
    const months = await getPublishedMonthsForSitemap();
    return [
      ...staticPages,
      ...months.map((month) => ({
        url: absoluteUrl(`/programs/${month.slug}`),
        lastModified: month.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      })),
    ];
  } catch {
    // The static URLs remain available during builds that intentionally have no database.
    return staticPages;
  }
}
