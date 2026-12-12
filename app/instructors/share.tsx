"use client";
import { useState } from "react";
import s from "./people.module.css";

export default function Share({
  en,
  name,
  url,
}: {
  en: boolean;
  name: string;
  url: string;
}) {
  const [message, setMessage] = useState("");
  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: name, url });
        return;
      }
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
    }
    await copy();
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage(en ? "Copied" : "تم النسخ");
    } catch {
      setMessage(url);
    }
  }
  return (
    <>
      <button type="button" onClick={share}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98" />
        </svg>
        {en ? "Share profile" : "مشاركة الملف"}
      </button>
      <button type="button" onClick={copy}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="9" y="9" width="13" height="13" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
        {en ? "Copy link" : "نسخ الرابط"}
      </button>
      <div className={s.shareStatus} role="status">
        {message}
      </div>
    </>
  );
}
