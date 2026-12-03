import type { Metadata } from "next";
import HomeContent from "./home-content";
import { getHomepageContent } from "./public-content";
import { getStudent } from "./student-session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default async function Home() {
  const [content, student] = await Promise.all([
    getHomepageContent().catch((error) => {
      console.error("Homepage content load failed", error);
      return { courses: [], faqs: [], testimonials: [], preview: null };
    }),
    getStudent().catch((error) => {
      console.error("Homepage session load failed", error);
      return null;
    }),
  ]);
  return <HomeContent {...content} student={student} />;
}
