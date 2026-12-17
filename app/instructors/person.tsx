import { CONTACT_PHONE } from "../seo";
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
  if (!p.founder && !p.featured) return null;
  return (
    <div className={s.badges}>
      {p.founder && (
        <span className={s.founderBadge}>
          {en ? "Founder & Instructor" : "المؤسس والمحاضر"}
        </span>
      )}
      {p.featured && (
        <span className={s.featured}>{en ? "Featured" : "محاضر مميز"}</span>
      )}
    </div>
  );
}

function Stats({ person: p, en }: Props) {
  return (
    <div className={s.stats}>
      {!p.courseCount ? (
        <span>
          {en ? "No published courses yet" : "لا توجد كورسات منشورة حاليًا"}
        </span>
      ) : (
        <span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
          </svg>
          <b>{p.courseCount}</b>{" "}
          {en
            ? p.courseCount === 1
              ? "Course"
              : "Courses"
            : p.courseCount >= 3 && p.courseCount <= 10
              ? "كورسات"
              : "كورس"}
        </span>
      )}
      {p.students !== null && (
        <span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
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
  query,
}: { home?: boolean; query?: string } & Props) {
  const Heading = home ? "h3" : "h2";
  const target =
    "/instructors/" + p.slug + (query ? "?" + query : en ? "?lang=en" : "");
  if (home)
    return (
      <article className={s.highlight}>
        <div className={s.avatar}>
          <Portrait person={p} small />
        </div>
        <div>
          <h3>
            <bdi>{p.name}</bdi>
          </h3>
          <strong>
            <bdi>{p.headline}</bdi>
          </strong>
          <p>
            <bdi>{p.field}</bdi>
          </p>
          <small>
            <bdi>
              {p.intro.length > 85 ? p.intro.slice(0, 82) + "…" : p.intro}
            </bdi>
          </small>
          {p.founder && <span className={s.founderBadge}>المؤسس والمحاضر</span>}
        </div>
        <Link className={s.cta} href={target}>
          عرض الملف الشخصي<span className="sr-only"> {p.name}</span>
        </Link>
      </article>
    );
  return (
    <article className={s.card}>
      <div
        className={
          p.founder || p.featured
            ? `${s.cardBanner} ${s.cardBannerFounder}`
            : s.cardBanner
        }
      >
        <Badges person={p} en={en} />
      </div>

      <div className={s.cardBody}>
        <div className={s.top}>
          <div className={s.avatar}>
            <Portrait person={p} small />
          </div>
        </div>

        <Heading>
          <bdi>{p.name}</bdi>
        </Heading>
        <strong className={s.cardHeadline}>
          <bdi>{p.headline}</bdi>
        </strong>
        {p.field && (
          <div className={s.field}>
            <bdi>{p.field}</bdi>
          </div>
        )}

        <p>
          <bdi>{p.intro}</bdi>
        </p>

        <Skills person={p} compact />
        <Stats person={p} en={en} />

        <Link prefetch={false} className={s.cta} id={"person-" + p.slug} href={target}>
          <span>
            {en ? "View Profile" : "عرض الملف الشخصي"}
            <span className="sr-only"> {p.name}</span>
          </span>
          <span className={s.ctaArrow} aria-hidden="true">
            {en ? "→" : "←"}
          </span>
        </Link>
      </div>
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
  alternatives = false,
}: Props & {
  actions?: React.ReactNode;
  children?: React.ReactNode;
  preview?: boolean;
  alternatives?: boolean;
}) {
  const i = en ? 1 : 0;
  const groups = [
    { id: "about", title: fields.about[i], items: sections.slice(0, 1) },
    {
      id: "education",
      title: en ? "Education and qualifications" : "التعليم والمؤهلات",
      items: sections.slice(1, 3),
    },
    {
      id: "experience",
      title: en ? "Experience" : "الخبرات",
      items: sections.slice(3),
    },
  ].filter((g) => g.items.some((k) => p[k]));
  return (
    <div className={s.profile} dir={en ? "ltr" : "rtl"}>
      <section className={s.hero}>
        <div className={s.portrait}>
          <Portrait person={p} />
        </div>
        <div>
          <Badges person={p} en={en} />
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
          <div className={s.leadSkills}>
            <Skills person={p} compact />
          </div>
          <Stats person={p} en={en} />
          <div className={s.actions}>
            {!!p.courseCount && (
              <a href="#instructor-courses" className={s.cta}>
                {en ? "Explore courses" : "تصفّح الكورسات"} ↓
              </a>
            )}
            {!p.courseCount &&
              !preview &&
              (alternatives ? (
                <Link className={s.cta} href="/courses">
                  {en ? "Explore other courses" : "استكشف كورسات أخرى"}
                </Link>
              ) : (
                <a
                  className={s.cta}
                  href={"https://wa.me/" + CONTACT_PHONE.slice(1)}
                >
                  {en ? "Ask about availability" : "اسأل عن موعد الإتاحة"}
                </a>
              ))}
            {actions}
          </div>
        </div>
      </section>

      {(sections.some((k) => p[k]) || p.skills || links.some((k) => p[k])) && (
        <div className={s.bio}>
          {sections.some((k) => p[k]) && (
            <div>
              {groups.map((g) => (
                <section key={g.id} id={"bio-" + g.id}>
                  <h2>{g.title}</h2>
                  {g.items.map(
                    (k) =>
                      p[k] &&
                      (k === "about" && p[k].length <= 520 ? (
                        <p key={k}>
                          <bdi>{p[k]}</bdi>
                        </p>
                      ) : (
                        <details key={k} open={k === "about"}>
                          <summary>
                            {k === "about"
                              ? en
                                ? "Biography"
                                : "السيرة"
                              : fields[k][i]}
                          </summary>
                          <p>
                            <bdi>{p[k]}</bdi>
                          </p>
                        </details>
                      )),
                  )}
                </section>
              ))}
            </div>
          )}
          {(groups.length > 1 || p.skills || links.some((k) => p[k])) && (
            <aside>
              {groups.length > 1 && (
                <nav
                  className={s.bioIndex}
                  aria-label={en ? "Profile sections" : "أقسام الملف"}
                >
                  {groups.map((g) => (
                    <a href={"#bio-" + g.id} key={g.id}>
                      {g.title}
                    </a>
                  ))}
                </nav>
              )}
              {p.skills && (
                <div>
                  <h2>{en ? "Skills & expertise" : "المهارات والتخصصات"}</h2>
                  <Skills person={p} />
                </div>
              )}
              {links.some((k) => p[k]) && (
                <div>
                  <h2>{en ? "Professional links" : "روابط مهنية"}</h2>
                  <div className={s.linkList}>
                    {links.map(
                      (k) =>
                        p[k] && (
                          <a
                            key={k}
                            target="_blank"
                            rel="noopener noreferrer me"
                            href={p[k]}
                          >
                            <span>{fields[k][i]}</span>
                            <span aria-hidden="true">↗</span>
                          </a>
                        ),
                    )}
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {!!p.courseCount && (
        <section id="instructor-courses" className={s.courses}>
          <h2>{en ? "Available courses" : "الكورسات المتاحة"}</h2>
          {children}
        </section>
      )}
    </div>
  );
}
