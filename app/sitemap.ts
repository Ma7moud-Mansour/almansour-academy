import type { MetadataRoute } from "next";
import { getPublishedCoursesForSitemap } from "./public-content";
import { absoluteUrl } from "./seo";

import { getClient } from "@/db";
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "weekly", priority: 1 },
    {
      url: absoluteUrl("/instructors"),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    { url: absoluteUrl("/courses"), changeFrequency: "daily", priority: 0.9 },
    {
      url: absoluteUrl("/ambassadors"),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    { url: absoluteUrl("/terms"), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/privacy"), changeFrequency: "yearly", priority: 0.2 },
  ];

  try {
    const [courses, people] = await Promise.all([
      getPublishedCoursesForSitemap(),
      getClient()`select slug,updated from teaching_directory order by slug`,
    ]);
    return [
      ...staticPages,
      ...people.map((p) => ({
        url: absoluteUrl("/instructors/" + p.slug),
        lastModified: p.updated,
      })),
      ...courses.map((course) => ({
        url: absoluteUrl(`/courses/${course.slug}`),
        lastModified: course.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      })),
    ];
  } catch {
    // The static URLs remain available during builds that intentionally have no database.
    return staticPages;
  }
}
