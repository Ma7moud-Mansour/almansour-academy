"use client";
import { useState } from "react";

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
      <button onClick={share}>{en ? "Share profile" : "مشاركة الملف"}</button>
      <button onClick={copy}>{en ? "Copy link" : "نسخ الرابط"}</button>
      <div role="status">{message}</div>
    </>
  );
}
