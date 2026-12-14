import Link from "next/link";
import { getClient } from "@/db";
import { getPublicCourses } from "../public-content";
import CourseCard from "../courses/course-card";
import { getWorkspace } from "./public-profile";
import type { Actor } from "./service";
import Editor from "./profile-editor";

export default async function ProfilePanel({
  actor,
  teacher,
  en,
  page,
  from = "",
}: {
  actor: Actor;
  teacher?: number;
  en: boolean;
  page?: unknown;
  from?: string;
}) {
  const lang = en ? "en" : "ar",
    path = actor.admin ? "/control/teaching/" + teacher : "/instructor";
  const href = (page: number, next = lang) => {
    const q = new URLSearchParams(from);
    q.set("lang", next);
    q.set("tab", "public");
    q.set(actor.admin ? "history" : "page", String(page));
    return path + "?" + q;
  };
  const n =
    typeof page === "string" && /^\d{1,5}$/.test(page)
      ? Math.max(1, Number(page))
      : 1;
  const data = await getClient()
    .begin("isolation level repeatable read", (tx) =>
      getWorkspace(tx, actor, { teacher, page: n }),
    )
    .catch(() => null);
  if (!data)
    return (
      <p role="alert">
        {en
          ? "Profile unavailable. Check your session."
          : "تعذّر تحميل الملف. راجع حالة الحساب."}{" "}
        <Link href={href(1)}>{en ? "Retry" : "إعادة المحاولة"}</Link>
      </p>
    );
  const courses = await getPublicCourses(data.teacher);
  return (
    <section
      className="campus-admin teaching teaching-public"
      dir={en ? "ltr" : "rtl"}
      lang={lang}
    >
      <header className="teaching-header">
        <div className="teaching-header-copy">
          <span className="teaching-eyebrow">{data.content.name}</span>
          <h1>{en ? "Public Profile" : "الملف الشخصي العام"}</h1>
        </div>
        <div className="teaching-header-links">
          <Link
            className="teaching-ghost-btn"
            href={path + "?" + (from || "lang=" + lang)}
          >
            {en ? "Back to dashboard" : "العودة للوحة التحكم"}
          </Link>
          <Link className="teaching-ghost-btn" href={href(n, en ? "ar" : "en")}>
            {en ? "العربية" : "English"}
          </Link>
        </div>
      </header>
      <Editor
        key={data.teacher + "-" + data.version}
        data={data}
        en={en}
        courseCount={courses.length}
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
      </Editor>
      <nav className="campus-pager">
        {n > 1 && <Link href={href(n - 1)}>{en ? "Newer" : "الأحدث"}</Link>}
        {data.hasNext && (
          <Link href={href(n + 1)}>{en ? "Older" : "الأقدم"}</Link>
        )}
      </nav>
    </section>
  );
}
