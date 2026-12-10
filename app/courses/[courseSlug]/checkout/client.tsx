"use client";
import { useState, type FormEvent } from "react";
import { label as localize } from "@/app/campus/labels";
import { post } from "@/app/campus/form";
import { CONTACT_PHONE } from "@/app/seo";
import ConfirmDialog from "@/app/confirm-dialog";
import styles from "./inline-checkout.module.css";

export default function Checkout({
  course,
  title,
  en,
  initial,
  existing,
  inline,
  catalogPrice,
  directEnrollment,
}: {
  course: number;
  title: string;
  en: boolean;
  initial: { base: number; discount: number; due: number };
  existing: { id: number; code: string | null } | null;
  inline: boolean;
  catalogPrice?: number;
  directEnrollment: boolean;
}) {
  const [code, setCode] = useState(existing?.code ?? "");
  const [q, setQ] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [order, setOrder] = useState(existing?.id ?? null);
  const [lastOrder, setLastOrder] = useState(existing?.id ?? null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);

  const f = (n: number) =>
    new Intl.NumberFormat(en ? "en-EG" : "ar-EG", {
      style: "currency",
      currency: "EGP",
    }).format(n / 100);

  const primaryClass = inline ? styles.primary : "campus-btn";
  const alternateClass = inline ? styles.secondary : "campus-alt";
  const canEnrollDirectly =
    directEnrollment &&
    !dirty &&
    !lastOrder &&
    !code.trim() &&
    q.discount === 0 &&
    q.due > 0;

  async function applyPromo() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await post("/api/campus", {
        action: "quote",
        course,
        code,
      });
      setQ(data);
      setDirty(false);
      setOrder(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
      setDirty(true);
    } finally {
      setBusy(false);
    }
  }

  async function createOrder() {
    setConfirmReplace(false);
    setBusy(true);
    setError("");
    try {
      const data = await post("/api/campus", {
        action: "order",
        course,
        code,
        expected: q.due,
        replacing: lastOrder,
      });
      setOrder(data.order);
      setLastOrder(data.order);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
      setDirty(true);
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || order || canEnrollDirectly || (!dirty && !q.due)) return;
    if (dirty) {
      await applyPromo();
      return;
    }
    if (lastOrder) {
      setConfirmReplace(true);
      return;
    }
    await createOrder();
  }

  return (
    <section className={inline ? styles.checkout : "campus-panel"}>
      {!inline && <h2>{title}</h2>}
      <form className={inline ? styles.form : "campus-form"} onSubmit={submit}>
        <label>
          {en ? "Ambassador promo code (optional)" : "كود خصم السفير (اختياري)"}
          <div className={styles.promoRow}>
            <input
              dir="ltr"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={32}
              disabled={busy}
              placeholder={en ? "Enter code" : "اكتب الكود هنا"}
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setDirty(true);
                setOrder(null);
              }}
            />
            {dirty && (
              <button
                type="button"
                className={styles.applyBtn}
                disabled={busy}
                onClick={applyPromo}
              >
                {busy
                  ? "…"
                  : en
                    ? "Apply"
                    : code.trim()
                      ? "تطبيق"
                      : "تحديث"}
              </button>
            )}
          </div>
        </label>

        <div aria-live="polite" className={dirty ? styles.stale : undefined}>
          <dl className={inline ? styles.totals : "campus-metrics"}>
            {catalogPrice !== undefined && catalogPrice > q.base && (
              <div>
                <dt>{en ? "Original price" : "السعر قبل عروض الكورس"}</dt>
                <dd>
                  <s>{f(catalogPrice)}</s>
                </dd>
              </div>
            )}
            {(!inline || q.discount > 0) && (
              <>
                <div>
                  <dt>{en ? "Course price" : "سعر الكورس"}</dt>
                  <dd>{f(q.base)}</dd>
                </div>
                <div>
                  <dt>{en ? "Ambassador discount" : "خصم السفير"}</dt>
                  <dd>{f(q.discount)}</dd>
                </div>
              </>
            )}
            <div>
              <dt>{en ? "Amount due" : "المبلغ المستحق"}</dt>
              <dd>{f(q.due)}</dd>
            </div>
          </dl>
          {dirty && (
            <small className={styles.hint}>
              {en
                ? "Click Apply to recalculate the total with this code."
                : "اضغط «تطبيق» لتحديث الإجمالي بعد تعديل الكود."}
            </small>
          )}
        </div>

        {!order && !dirty && q.due === 0 && (
          <a
            className={alternateClass}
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
        {!order && !canEnrollDirectly && (dirty || q.due > 0) && (
          <button className={primaryClass} disabled={busy}>
            {busy
              ? "…"
              : dirty
                ? en
                  ? "Check price"
                  : code.trim()
                    ? "تطبيق الكود"
                    : "تحديث السعر"
                : en
                  ? "Create payment order"
                  : "إنشاء طلب السداد"}
          </button>
        )}
        {canEnrollDirectly && (
          <a
            className={primaryClass}
            href={`https://wa.me/${CONTACT_PHONE.slice(1)}?text=${encodeURIComponent(`أريد الاشتراك في كورس ${title}`)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            اطلب الاشتراك عبر واتساب
          </a>
        )}
        {error && (
          <p role="alert" className={inline ? styles.error : "campus-error"}>
            {localize(error, en)}
          </p>
        )}
      </form>

      {order && (
        <div className={inline ? styles.order : undefined}>
          <h3 role="status">
            {en ? "Order" : "طلب رقم"} #{order}
          </h3>
          <p>
            {en
              ? "Contact the academy for payment instructions. Staff activate the course after matching the receipt and amount. The order is valid for 24 hours or until the campaign closes."
              : "تواصل مع الأكاديمية لتنسيق السداد. تُفعّل الإدارة الكورس بعد مطابقة الإيصال والمبلغ. يسري الطلب لمدة ٢٤ ساعة أو حتى نهاية الحملة."}
          </p>
          <a
            className={primaryClass}
            href={`https://wa.me/${CONTACT_PHONE.replace("+", "")}?text=${encodeURIComponent(`طلب سداد #${order} · ${title} · EGP ${(q.due / 100).toFixed(2)}`)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {en ? "Arrange payment on WhatsApp" : "تنسيق السداد عبر واتساب"}
          </a>
        </div>
      )}

      <ConfirmDialog
        open={confirmReplace}
        en={en}
        title={en ? "Replace unpaid order?" : "استبدال طلب السداد السابق؟"}
        message={
          en
            ? "Replace the existing unpaid order? If you have already paid, contact the academy first."
            : "هل تريد استبدال طلب السداد السابق بطلب جديد؟ لو دفعت بالفعل تواصل مع الأكاديمية أولًا."
        }
        confirmLabel={en ? "Replace order" : "استبدال الطلب"}
        busy={busy}
        onConfirm={createOrder}
        onCancel={() => setConfirmReplace(false)}
      />
    </section>
  );
}
