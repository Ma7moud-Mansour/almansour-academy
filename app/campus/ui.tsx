import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import "./campus.css";
import { levels } from "./rules";
import { label } from "./labels";
import { campusPublicUrl } from "./public-url";
export function TierBadge({ index, en }: { index: number; en: boolean }) {
  return (
    <span className={"campus-tier tier-" + index}>
      {label(levels[index], en)}
    </span>
  );
}
export type Query = Record<string, string | string[] | undefined>;
export const language = (q: Query) => (q.lang === "en" ? "en" : "ar");
export type Lang = "ar" | "en";
export const translate = (l: Lang) => (ar: string, en: string) =>
  l === "ar" ? ar : en;
export function amount(v: number | string, l: Lang) {
  return new Intl.NumberFormat(l === "ar" ? "ar-EG" : "en-EG", {
    style: "currency",
    currency: "EGP",
  }).format(Number(v) / 100);
}
export function localLink(path: string, l: Lang) {
  return path + (path.includes("?") ? "&" : "?") + "lang=" + l;
}
export function Sections({
  tabs,
  tab,
  href,
  l,
}: {
  tabs: string[][];
  tab: string;
  href: (key: string) => string;
  l: Lang;
}) {
  const t = translate(l),
    active = tabs.find((item) => item[0] === tab) ?? tabs[0];
  const links = tabs.map(([k, a, b]) => (
    <Link
      key={k}
      aria-current={k === tab ? "page" : undefined}
      href={href(k)}
      prefetch={false}
    >
      {t(a, b)}
    </Link>
  ));
  return (
    <nav
      className="campus-tabs"
      aria-label={t("أقسام البرنامج", "Program sections")}
    >
      {links}
      <details key={tab}>
        <summary>
          {t("القسم", "Section")} · {t(active[1], active[2])}
        </summary>
        {links}
      </details>
    </nav>
  );
}
export function Frame({
  l,
  path,
  children,
  academyOrigin = "",
}: {
  l: Lang;
  path: string;
  children: ReactNode;
  academyOrigin?: string;
}) {
  const t = translate(l);
  return (
    <div className="campus" lang={l} dir={l === "ar" ? "rtl" : "ltr"}>
      <header className="campus-head">
        <div>
          <Link
            href={academyOrigin + "/"}
            aria-label={t("الرئيسية", "Academy home")}
          >
            <Image
              src="/almansour-logo.webp"
              width={150}
              height={44}
              alt="El Mansour Academy"
              priority
            />
          </Link>
          <nav>
            <Link
              href={localLink(campusPublicUrl()?.href ?? "/ambassadors", l)}
            >
              {t("برنامج السفراء", "The program")}
            </Link>
            <Link href={localLink(academyOrigin + "/ambassador/dashboard", l)}>
              {t("مساحة السفير", "My workspace")}
            </Link>
            <Link
              href={localLink(path, l === "ar" ? "en" : "ar")}
              hrefLang={l === "ar" ? "en" : "ar"}
            >
              {l === "ar" ? "English" : "العربية"}
            </Link>
          </nav>
        </div>
      </header>
      <main className="campus-main">{children}</main>
    </div>
  );
}
export function Table({
  headers,
  rows,
  empty,
}: {
  headers: string[];
  rows: ReactNode[][];
  empty: string;
}) {
  return rows.length ? (
    <div className="campus-table" tabIndex={0}>
      <table>
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th scope="col" key={i}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="campus-empty">{empty}</p>
  );
}
export function Metrics({ items }: { items: [string, string | number][] }) {
  return (
    <dl className="campus-metrics">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
