import type { Metadata } from "next";
import { headers } from "next/headers";
import RecruitmentLanding, {
  generateMetadata as recruitmentMetadata,
} from "./ambassadors/recruit/page";
import { isRecruitmentHost } from "./recruitment/public-url";
import Featured from "./instructors/featured";
import HomeClient from "./home-client";
import { getHomepageContent } from "./public-content";
import { getStudent } from "./student-session";
import CampusLanding, {
  generateMetadata as campusMetadata,
} from "./ambassadors/page";
import { isCampusHost, requestHost } from "./campus/public-url";
import type { Query } from "./campus/ui";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  if (isRecruitmentHost(requestHost(await headers())))
    return recruitmentMetadata();
  if (isCampusHost(requestHost(await headers()))) return campusMetadata();
  return { alternates: { canonical: "/" } };
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  if (isRecruitmentHost(requestHost(await headers())))
    return <RecruitmentLanding searchParams={searchParams} />;
  if (isCampusHost(requestHost(await headers())))
    return <CampusLanding searchParams={searchParams} />;
  const [content, student] = await Promise.all([
    getHomepageContent(6).catch((error) => {
      console.error("Homepage content load failed", error);
      return { courses: [], faqs: [], testimonials: [] };
    }),
    getStudent().catch((error) => {
      console.error("Homepage session load failed", error);
      return null;
    }),
  ]);
  return <HomeClient featured={<Featured/>} {...content} student={student} />;
}
