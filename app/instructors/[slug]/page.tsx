import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import SiteHeader from "../../site-header";
import SiteFooter from "../../site-footer";
import { getStudent } from "../../student-session";
import { getPublicCourses } from "../../public-content";
import { absoluteUrl, truncateDescription } from "../../seo";
import CourseCard from "../../courses/course-card";
import { links, skills } from "../../teaching/bio";
import { lookup } from "../data";
import { ProfileView } from "../person";
import Share from "../share";
import s from "../people.module.css";

export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    lang?: string;
    q?: string;
    field?: string;
    page?: string;
  }>;
};
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const row = await lookup((await params).slug);
  if (!row)
    return {
      title: "الملف غير موجود",
      robots: { index: false, follow: false },
    };
  const p = row.person,
    title = p.name + " | " + p.headline,
    description = truncateDescription(p.intro),
    url = absoluteUrl("/instructors/" + p.slug);
  const images = [absoluteUrl(p.photo || "/opengraph-image")];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "profile", images },
    twitter: { title, description, card: "summary", images },
  };
}
export default async function Page({ params, searchParams }: Props) {
  const { slug } = await params,
    en = (await searchParams).lang === "en";
  const query = await searchParams;
  const context = new URLSearchParams();
  for (const key of ["q", "field", "page"] as const) {
    const v = query[key];
    if (typeof v === "string" && v) context.set(key, v.slice(0, 100));
  }
  const returning = context.size > 0;
  function suffix(english: boolean) {
    const p = new URLSearchParams(context);
    if (english) p.set("lang", "en");
    return p.size ? "?" + p : "";
  }
  const row = await lookup(slug);
  if (!row) notFound();
  const p = row.person,
    path = "/instructors/" + p.slug;
  if (p.slug !== slug) redirect(path + suffix(en));
  const [student, courses, request] = await Promise.all([
    getStudent(),
    getPublicCourses(row.teacher),
    headers(),
  ]);
  const url = absoluteUrl(path);
  const data = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: p.name,
    jobTitle: p.headline,
    description: p.intro,
    url,
    image: p.photo ? absoluteUrl(p.photo) : undefined,
    knowsAbout: [p.field, ...skills(p.skills)],
    sameAs: links.map((k) => p[k]).filter(Boolean),
  };
  return (
    <main
      className={s.profilePage}
      dir={en ? "ltr" : "rtl"}
      lang={en ? "en" : "ar"}
    >
      <SiteHeader student={student} en={en} />
      <script
        nonce={request.get("x-nonce") || undefined}
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(data).replace(/</g, "\\u003c"),
        }}
      />
      <div className={`container ${s.catalogSection}`}>
        <div className={s.toolbar}>
          <Link
            href={
              "/instructors" +
              suffix(en) +
              (returning ? "#person-" + p.slug : "")
            }
          >
            {returning
              ? en
                ? "← Back to results"
                : "→ رجوع للنتائج"
              : en
                ? "← All instructors"
                : "→ كل المحاضرين"}
          </Link>
          <Link href={path + suffix(!en)}>{en ? "العربية" : "English"}</Link>
        </div>
        <ProfileView
          alternatives={!p.courseCount && (await getPublicCourses(undefined, 1)).length > 0}
          person={p}
          en={en}
          actions={<Share en={en} name={p.name} url={url} />}
        >
          <div className="course-grid">
            {courses.map((course, index) => (
              <CourseCard
                key={course.id}
                course={course}
                index={index}
                en={en}
                onProfile
              />
            ))}
          </div>
        </ProfileView>
      </div>
      <SiteFooter en={en} />
    </main>
  );
}
