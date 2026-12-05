"use client";
import Image from "next/image";
import { useState } from "react";
import { Copy } from "@/app/campus/form";
export default function Share({
  code,
  origin,
  courses,
  en,
}: {
  code: string;
  origin: string;
  courses: { slug: string; title: string }[];
  en: boolean;
}) {
  const [course, setCourse] = useState(""),
    [feedback, setFeedback] = useState("");
  const url =
    origin +
    (course ? "/courses/" + encodeURIComponent(course) : "/") +
    "?ref=" +
    encodeURIComponent(code);
  const qr =
    "/api/campus/qr" + (course ? "?course=" + encodeURIComponent(course) : "");
  return (
    <section className="campus-card">
      <h2>{en ? "Share your referral" : "شارك إحالتك"}</h2>
      <p>
        <b dir="ltr">{code}</b>{" "}
        <Copy value={code} label={en ? "Copy code" : "نسخ الكود"} />
      </p>
      <label>
        {en ? "Referral destination" : "وجهة الرابط"}
        <select value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="">{en ? "Academy home" : "الرئيسية"}</option>
          {courses.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      <p dir="ltr" className="campus-address">
        {url}
      </p>
      <div className="campus-actions">
        <Copy value={url} label={en ? "Copy link" : "نسخ الرابط"} />
        <a
          href={"https://wa.me/?text=" + encodeURIComponent(url)}
          target="_blank"
          rel="noreferrer"
        >
          WhatsApp
        </a>
        <button
          className="campus-link"
          onClick={async () => {
            try {
              if (navigator.share) await navigator.share({ url });
              else {
                await navigator.clipboard.writeText(url);
                setFeedback(en ? "Copied" : "تم النسخ");
              }
            } catch {
              setFeedback(en ? "Use the link above." : "استخدم الرابط أعلاه.");
            }
          }}
        >
          {en ? "Share" : "مشاركة"}
        </button>
        <span role="status">{feedback}</span>
      </div>
      <div className="campus-actions">
        {/* QR comes from the authenticated server endpoint. */}
        <Image
          unoptimized
          src={qr}
          alt={en ? "Referral QR code" : "رمز الإحالة"}
          width="128"
          height="128"
        />
        <a href={qr} download="campus-referral.png">
          {en ? "Download QR" : "تنزيل رمز QR"}
        </a>
      </div>
    </section>
  );
}
