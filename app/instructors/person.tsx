import Link from "next/link";
import {
  fields,
  links,
  sections,
  skills,
  type PublicBio,
} from "../teaching/bio";
import s from "./people.module.css";

type Props = { person: PublicBio; en?: boolean };
export function Portrait({
  person: p,
  small = false,
}: {
  person: PublicBio;
  small?: boolean;
}) {
  const size = small ? 120 : 280;
  const src =
    p.photo.startsWith("/") && small ? p.photo + "&size=small" : p.photo;
  return src ? (
    // Dynamic portrait authorization must run even after suspension, bypass the image cache.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={s.photo}
      width={size}
      height={size}
      src={src}
      alt={p.name}
      loading={small ? "lazy" : "eager"}
    />
  ) : (
    <div className={s.initials} aria-hidden="true">
      {p.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("") || "م"}
    </div>
  );
}
function Badges({ person: p, en }: Props) {
  return (
    <>
      {p.founder && (
        <span className="course-tag">
          {en ? "Founder & Instructor" : "المؤسس والمحاضر"}
        </span>
      )}
      {p.featured && (
        <span className={s.featured}>{en ? "Featured" : "محاضر مميز"}</span>
      )}
    </>
  );
}
function Stats({ person: p, en }: Props) {
  return (
    <div className={s.stats}>
      <span>
        <b>{p.courseCount}</b>{" "}
        {en
          ? p.courseCount === 1
            ? "Course"
            : "Courses"
          : p.courseCount >= 3 && p.courseCount <= 10
            ? "كورسات"
            : "كورس"}
      </span>
      {p.students !== null && (
        <span>
          <b>{p.students}</b>{" "}
          {en
            ? p.students === 1
              ? "Student"
              : "Students"
            : p.students >= 3 && p.students <= 10
              ? "طلاب"
              : "طالب"}
        </span>
      )}
    </div>
  );
}
function Skills({
  person: p,
  compact,
}: {
  person: PublicBio;
  compact?: boolean;
}) {
  const items = skills(p.skills);
  return items.length ? (
    <ul className={s.tags}>
      {items.slice(0, compact ? 3 : undefined).map((k) => (
        <li key={k}>
          <bdi>{k}</bdi>
        </li>
      ))}
    </ul>
  ) : null;
}
export function PersonCard({
  person: p,
  en,
  home,
}: { home?: boolean } & Props) {
  const Heading = home ? "h3" : "h2";
  return (
    <article className={s.card}>
      <div className={s.top}>
        <div className={s.avatar}>
          <Portrait person={p} small />
        </div>
        <div className={s.badges}>
          <Badges person={p} en={en} />
        </div>
      </div>
      <Heading>
        <bdi>{p.name}</bdi>
      </Heading>
      <strong>
        <bdi>{p.headline}</bdi>
      </strong>
      <div className={s.field}>
        <bdi>{p.field}</bdi>
      </div>
      <p>
        <bdi>{p.intro}</bdi>
      </p>
      <Skills person={p} compact />
      <Stats person={p} en={en} />
      <Link
        className={s.cta}
        href={"/instructors/" + p.slug + (en ? "?lang=en" : "")}
      >
        {en ? "View Profile" : "عرض الملف الشخصي"}
        <span className="sr-only"> {p.name}</span>
        <span aria-hidden="true">{en ? "→" : "←"}</span>
      </Link>
    </article>
  );
}
export function Byline({ person: p }: Props) {
  return (
    <Link className={s.byline} href={"/instructors/" + p.slug}>
      <div className={s.avatar}>
        <Portrait person={p} small />
      </div>
      <div>
        <bdi>{p.name}</bdi>
        <div>{p.headline}</div>
        <p>{p.intro}</p>
        <b>عرض الملف الشخصي ←</b>
      </div>
    </Link>
  );
}
export function ProfileView({
  person: p,
  en,
  actions,
  children,
  preview = false,
}: Props & {
  actions?: React.ReactNode;
  children?: React.ReactNode;
  preview?: boolean;
}) {
  const i = en ? 1 : 0;
  return (
    <div className={s.profile} dir={en ? "ltr" : "rtl"}>
      <section className={s.hero}>
        <div className={s.portrait}>
          <Portrait person={p} />
        </div>
        <div>
          <div className={s.badges}>
            <Badges person={p} en={en} />
          </div>
          {preview ? (
            <h2>{p.name}</h2>
          ) : (
            <h1>
              <bdi>{p.name}</bdi>
            </h1>
          )}
          <strong>
            <bdi>{p.headline}</bdi>
          </strong>{" "}
          {p.field && (
            <span className={s.special}>
              {" "}
              · <bdi>{p.field}</bdi>
            </span>
          )}
          {p.intro && (
            <p>
              <bdi>{p.intro}</bdi>
            </p>
          )}
          <Stats person={p} en={en} />
          <div className={s.actions}>
            {!!p.courseCount && (
              <a href="#instructor-courses" className={s.cta}>
                {en ? "Explore courses" : "تصفّح الكورسات"} ↓
              </a>
            )}
            {actions}
          </div>
        </div>
      </section>
      <div className={s.bio}>
        {sections.some((k) => p[k]) && (
          <div>
            {sections.map(
              (k) =>
                p[k] && (
                  <section key={k}>
                    <h2>{fields[k][i]}</h2>
                    <p>
                      <bdi>{p[k]}</bdi>
                    </p>
                  </section>
                ),
            )}
          </div>
        )}
        {(p.skills || links.some((k) => p[k])) && (
          <aside>
            {p.skills && (
              <>
                <h2>{en ? "Skills & expertise" : "المهارات والتخصصات"}</h2>
                <Skills person={p} />
              </>
            )}
            {links.some((k) => p[k]) && (
              <>
                <h2>{en ? "Professional links" : "روابط مهنية"}</h2>
                {links.map(
                  (k) =>
                    p[k] && (
                      <a
                        key={k}
                        target="_blank"
                        rel="noopener noreferrer me"
                        href={p[k]}
                      >
                        {fields[k][i]} ↗
                      </a>
                    ),
                )}
              </>
            )}
          </aside>
        )}
      </div>
      {!!p.courseCount && (
        <section id="instructor-courses" className={s.courses}>
          <h2>{en ? "Available courses" : "الكورسات المتاحة"}</h2>
          {children}
        </section>
      )}
    </div>
  );
}
