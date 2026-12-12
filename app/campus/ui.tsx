import CampusNavigation from "./navigation";
import Link from "next/link";
import type { ReactNode } from "react";
import BrandLogo from "@/app/brand-logo";
import { CONTACT_PHONE } from "@/app/seo";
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
  const en = l === "en";
  const year = new Date().getFullYear();
  return (
    <div className="campus" lang={l} dir={en ? "ltr" : "rtl"}>
      <header className="campus-head">
        <div>
          <Link
            href={academyOrigin + "/"}
            className="brand"
            aria-label={t("منصة المنصور — الرئيسية", "El Mansour Academy home")}
          >
            <BrandLogo
              en={en}
              subtitle={en ? "Campus Ambassadors" : "سفراء المنصور"}
            />
          </Link>
          <CampusNavigation en={en}>
            <Link href={academyOrigin + "/"}>{t("الرئيسية", "Academy")}</Link>
            <Link href={academyOrigin + "/courses"}>
              {t("الكورسات", "Courses")}
            </Link>
            <Link
              href={localLink(campusPublicUrl()?.href ?? "/ambassadors", l)}
            >
              {t("برنامج السفراء", "The program")}
            </Link>
            <Link
              className="campus-nav-cta"
              href={localLink(academyOrigin + "/ambassador/dashboard", l)}
            >
              {t("مساحة السفير", "My workspace")}
            </Link>
            <Link
              className="campus-lang-toggle"
              href={localLink(path, en ? "ar" : "en")}
              hrefLang={en ? "ar" : "en"}
            >
              {en ? "العربية" : "English"}
            </Link>
          </CampusNavigation>
        </div>
      </header>
      <main className="campus-main">{children}</main>
      <footer className="site-footer campus-footer">
        <div className="container footer-grid">
          <div className="footer-brand">
            <Link
              href={academyOrigin + "/"}
              className="brand"
              aria-label={t("الرئيسية", "Academy home")}
            >
              <BrandLogo en={en} />
            </Link>
            <p>
              {t(
                "كورسات عملية لطلاب الجامعات تساعدك تبني مهارات حقيقية وتشاركها مع زملائك في الجامعة.",
                "Practical university courses designed to build real skills and grow with your campus community.",
              )}
            </p>
          </div>
          <div>
            <h4>{t("روابط سريعة", "Quick links")}</h4>
            <Link href={academyOrigin + "/courses"}>
              {t("الكورسات", "Courses")}
            </Link>
            <Link
              href={localLink(campusPublicUrl()?.href ?? "/ambassadors", l)}
            >
              {t("برنامج السفراء", "Ambassadors program")}
            </Link>
            <Link href={academyOrigin + "/terms"}>
              {t("شروط الاستخدام", "Terms of use")}
            </Link>
            <Link href={academyOrigin + "/privacy"}>
              {t("سياسة الخصوصية", "Privacy policy")}
            </Link>
          </div>
          <div>
            <h4>{t("تواصل معنا", "Contact us")}</h4>
            <a href={`tel:${CONTACT_PHONE}`} dir="ltr">
              {CONTACT_PHONE.replace("+2", "")}
            </a>
            <a
              href={`https://wa.me/${CONTACT_PHONE.replace("+", "")}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("تواصل عبر واتساب", "WhatsApp")}
            </a>
          </div>
        </div>
        <div className="copyright container">
          <span>
            © {year}{" "}
            {t(
              "منصة المنصور — كل الحقوق محفوظة",
              "El Mansour Academy — All rights reserved",
            )}
          </span>
          <span>
            {t(
              "تعلم بخطوات واضحة ونتائج قابلة للقياس",
              "Learn with clear steps and measurable results",
            )}
          </span>
        </div>
      </footer>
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
