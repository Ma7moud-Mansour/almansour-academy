"use client";
import { useState, type FormEvent } from "react";
import { label as localize } from "@/app/campus/labels";
import { post } from "@/app/campus/form";
import { CONTACT_PHONE } from "@/app/seo";
export default function Checkout({
  course,
  title,
  en,
  initial,
  existing,
}: {
  course: number;
  title: string;
  en: boolean;
  initial: { base: number; discount: number; due: number };
  existing: number | null;
}) {
  const [code, setCode] = useState(""),
    [q, setQ] = useState(initial),
    [dirty, setDirty] = useState(false),
    [order, setOrder] = useState(existing),
    [lastOrder, setLastOrder] = useState(existing),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const f = (n: number) =>
    new Intl.NumberFormat(en ? "en-EG" : "ar-EG", {
      style: "currency",
      currency: "EGP",
    }).format(n / 100);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || order || (!dirty && !q.due)) return;
    if (
      !dirty &&
      lastOrder &&
      !window.confirm(
        en
          ? "Replace the existing unpaid order? If you have already paid, contact the academy first."
          : "استبدال طلب السداد السابق؟ إذا تم السداد، تواصل مع الأكاديمية أولًا.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      if (dirty) {
        const data = await post("/api/campus", {
          action: "quote",
          course,
          code,
        });
        setQ(data);
        setDirty(false);
        setOrder(null);
      } else {
        const data = await post("/api/campus", {
          action: "order",
          course,
          code,
          expected: q.due,
          replacing: lastOrder,
        });
        setOrder(data.order);
        setLastOrder(data.order);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
      setDirty(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="campus-panel">
      <h2>{title}</h2>
      <form className="campus-form" onSubmit={submit}>
        <label>
          {en ? "Ambassador promo code (optional)" : "كود السفير (اختياري)"}
          <input
            dir="ltr"
            autoComplete="off"
            maxLength={32}
            disabled={busy}
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setDirty(true);
              setOrder(null);
            }}
          />
        </label>
        {!dirty && (
          <dl className="campus-metrics">
            {[
              [en ? "Course price" : "سعر الكورس", q.base],
              [en ? "Ambassador discount" : "خصم السفير", q.discount],
              [en ? "Amount due" : "المبلغ المستحق", q.due],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{f(Number(v))}</dd>
              </div>
            ))}
          </dl>
        )}
        {!order && !dirty && q.due === 0 && (
          <a
            className="campus-alt"
            href={
              "https://wa.me/" +
              CONTACT_PHONE.slice(1) +
              "?text=" +
              encodeURIComponent(title + " · " + code)
            }
          >
            {en
              ? "Contact staff for free access"
              : "تواصل مع الإدارة لتفعيل الاشتراك المجاني"}
          </a>
        )}
        {!order && (dirty || q.due > 0) && (
          <button className="campus-btn" disabled={busy}>
            {busy
              ? "…"
              : dirty
                ? en
                  ? "Check price"
                  : "تحقق من السعر"
                : en
                  ? "Create payment order"
                  : "إنشاء طلب السداد"}
          </button>
        )}
        {error && (
          <p role="alert" className="campus-error">
            {localize(error, en)}
          </p>
        )}
      </form>
      {order && (
        <div role="status">
          <h3>
            {en ? "Order" : "طلب رقم"} #{order}
          </h3>
          <p>
            {en
              ? "Contact the academy for payment instructions. Staff activate the course after matching the receipt and amount. The order is valid for 24 hours or until the campaign closes."
              : "تواصل مع الأكاديمية لتنسيق السداد. تُفعّل الإدارة الكورس بعد مطابقة الإيصال والمبلغ. يسري الطلب لمدة ٢٤ ساعة أو حتى نهاية الحملة."}
          </p>
          <a
            className="campus-btn"
            href={`https://wa.me/${CONTACT_PHONE.replace("+", "")}?text=${encodeURIComponent(`طلب سداد #${order} · ${title} · EGP ${(q.due / 100).toFixed(2)}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            {en ? "Arrange payment on WhatsApp" : "تنسيق السداد عبر واتساب"}
          </a>
        </div>
      )}
    </section>
  );
}
