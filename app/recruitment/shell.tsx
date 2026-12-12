import Link from "next/link";
import type { ReactNode } from "react";
import BrandLogo from "@/app/brand-logo";
import CampusNavigation from "@/app/campus/navigation";
import { CONTACT_PHONE, SITE_URL } from "@/app/seo";
import { withLang, type RecruitmentLang } from "./constants";
import "./recruitment.css";
import "../campus/campus.css";

export { withLang };

export function RecruitmentShell({
  lang,
  currentPath,
  basePath,
  onRecruitmentHost,
  children,
}: {
  lang: RecruitmentLang;
  currentPath: string;
  basePath: string;
  onRecruitmentHost: boolean;
  children: ReactNode;
}) {
  const en = lang === "en";
  const t = (ar: string, enText: string) => (en ? enText : ar);
  const academyOrigin = onRecruitmentHost ? SITE_URL : "";
  const homeHref = basePath || "/";
  const applyHref = `${basePath}/apply`;
  const statusHref = `${basePath}/status`;
  const switchLang: RecruitmentLang = en ? "ar" : "en";
  const year = new Date().getFullYear();

  return (
    <div className="recruit" lang={lang} dir={en ? "ltr" : "rtl"}>
      <header className="recruit-header campus-head">
        <div className="recruit-wrap recruit-header-inner">
          <Link
            href={withLang(homeHref, lang)}
            className="brand"
            aria-label={t(
              "أكاديمية المنصور — سفراء الجامعات",
              "El Mansour Academy — Campus Ambassadors",
            )}
          >
            <BrandLogo
              en={en}
              subtitle={en ? "Campus Ambassadors" : "سفراء الجامعات"}
            />
          </Link>

          <CampusNavigation en={en}>
            <Link href={withLang(homeHref + "#about", lang)}>
              {t("عن البرنامج", "About the Program")}
            </Link>
            <Link href={withLang(homeHref + "#benefits", lang)}>
              {t("المزايا", "Benefits")}
            </Link>
            <Link href={withLang(homeHref + "#how-it-works", lang)}>
              {t("كيف يعمل", "How It Works")}
            </Link>
            <Link href={withLang(homeHref + "#faq", lang)}>
              {t("الأسئلة الشائعة", "FAQ")}
            </Link>
            <Link
              className="recruit-nav-cta"
              href={withLang(applyHref, lang)}
            >
              {t("قدّم الآن", "Apply Now")}
            </Link>
            <Link
              className="recruit-lang-btn"
              href={withLang(currentPath, switchLang)}
              hrefLang={switchLang}
            >
              {en ? "العربية" : "English"}
            </Link>
          </CampusNavigation>
        </div>
      </header>

      <main className="recruit-main">{children}</main>

      <footer className="site-footer campus-footer">
        <div className="container footer-grid">
          <div className="footer-brand">
            <a
              href={academyOrigin + "/"}
              className="brand"
              aria-label={t("أكاديمية المنصور", "El Mansour Academy")}
            >
              <BrandLogo
                en={en}
                subtitle={en ? "El Mansour Academy" : "منصة المنصور"}
              />
            </a>
            <p>
              {t(
                "البوابة الرسمية لتوظيف سفراء أكاديمية المنصور في الجامعات المصرية.",
                "The official Campus Ambassador recruitment platform for El Mansour Academy across Egyptian universities.",
              )}
            </p>
          </div>

          <div>
            <h4>{t("برنامج السفراء", "Ambassador Program")}</h4>
            <Link href={withLang(applyHref, lang)}>
              {t("تقديم طلب سفير", "Apply Now")}
            </Link>
            <Link href={withLang(statusHref, lang)}>
              {t("متابعة حالة الطلب", "Check Application Status")}
            </Link>
            <a href={academyOrigin + "/ambassador/dashboard"}>
              {t("بوابة السفراء الحاليين", "Ambassador Dashboard")}
            </a>
            <a href={academyOrigin + "/"}>
              {t("الموقع الرئيسي للأكاديمية", "El Mansour Academy Website")}
            </a>
          </div>

          <div>
            <h4>{t("السياسات والتواصل", "Legal & Contact")}</h4>
            <a href={academyOrigin + "/privacy"}>
              {t("سياسة الخصوصية", "Privacy Policy")}
            </a>
            <a href={academyOrigin + "/terms"}>
              {t("شروط البرنامج والاستخدام", "Ambassador Program Terms")}
            </a>
            <a
              href={`https://wa.me/${CONTACT_PHONE.replace("+", "")}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("الدعم عبر واتساب", "WhatsApp Support")}
            </a>
          </div>
        </div>

        <div className="copyright container">
          <span>
            © {year}{" "}
            {t(
              "أكاديمية المنصور — جميع الحقوق محفوظة",
              "El Mansour Academy — All rights reserved",
            )}
          </span>
          <span>
            {t(
              "برنامج سفراء الجامعات المصريّة",
              "Egyptian University Campus Ambassador Program",
            )}
          </span>
        </div>
      </footer>
    </div>
  );
}
