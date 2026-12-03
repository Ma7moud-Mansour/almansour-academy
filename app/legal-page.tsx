import Link from "next/link";
import type { ReactNode } from "react";
import { CONTACT_PHONE } from "./seo";

export type LegalSearchParams = Promise<{ from?: string | string[] }>;

export default function LegalPage({ title, from, children }: { title: string; from?: string | string[]; children: ReactNode }) {
  const returnPath = from === "signup" ? "/signup" : from === "signin" ? "/signin" : "/";
  const returnLabel = from === "signup" ? "الرجوع لإنشاء الحساب" : from === "signin" ? "الرجوع لتسجيل الدخول" : "الرجوع للرئيسية";

  return (
    <main className="legal-page" dir="rtl">
      <article>
        <Link href={returnPath}>← {returnLabel}</Link>
        <h1>{title}</h1>
        <p>آخر تحديث: أغسطس 2026</p>
        {children}
        <h2>التواصل</h2>
        <p>لأي استفسار تواصل معنا على <a href={`tel:${CONTACT_PHONE}`}><bdi>01099602388</bdi></a>.</p>
      </article>
    </main>
  );
}
