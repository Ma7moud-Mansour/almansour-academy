"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  STATUS_LABELS,
  type ApplicationStatus,
  type RecruitmentLang,
} from "@/app/recruitment/constants";

type VerifiedStatusData = {
  referenceCode: string;
  firstName: string;
  universityName: string;
  faculty: string;
  status: ApplicationStatus;
  submittedAt: string;
  updatedAt: string;
  interviewScheduledAt: string | null;
  infoRequestMessage: string | null;
  accountProvisioned: boolean;
  pendingAccountActivation: boolean;
  promoCode: string | null;
  ambassadorUid: string | null;
  responseTimeAr: string | null;
  responseTimeEn: string | null;
  timeline: { status: ApplicationStatus; at: string }[];
};

export default function StatusChecker({
  lang,
  initialToken,
  academyOrigin,
}: {
  lang: RecruitmentLang;
  initialToken: string;
  academyOrigin: string;
}) {
  const en = lang === "en";
  const t = (ar: string, enText: string) => (en ? enText : ar);

  const [token, setToken] = useState(initialToken);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<VerifiedStatusData | null>(null);

  async function verify(targetToken: string) {
    const clean = targetToken.trim();
    if (!clean) {
      setError(
        t(
          "أدخل رمز المتابعة السري الذي استلمته عند التقديم أو في بريدك الإلكتروني.",
          "Enter the private verification token from your confirmation page or email.",
        ),
      );
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/recruitment/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: clean }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setData(null);
        setError(
          t(
            "رمز المتابعة غير صالح أو غير موجود. تأكد من استخدام الرابط الكامل المرسل إلى بريدك الإلكتروني.",
            json.error || "Verification token not recognized.",
          ),
        );
        return;
      }
      setData(json.application);
    } catch {
      setError(
        t(
          "تعذر التحقق من الحالة حاليًا. حاول مرة أخرى.",
          "Could not verify status right now. Please try again.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialToken) {
      const timer = setTimeout(() => void verify(initialToken), 0);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken]);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void verify(token);
  }

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString(en ? "en-GB" : "ar-EG", {
      timeZone: "Africa/Cairo",
      dateStyle: "medium",
      timeStyle: "short",
    });

  return (
    <section className="recruit-form-card">
      <span className="recruit-eyebrow">
        {t("تحقق آمن من الحالة", "Secure Status Verification")}
      </span>
      <h1 style={{ fontSize: "clamp(1.6rem, 3vw, 2.1rem)", margin: "0 0 8px" }}>
        {t("متابعة حالة طلب السفير", "Check Your Application Status")}
      </h1>
      <p style={{ color: "var(--ink-muted)", fontSize: 15, marginBottom: 22 }}>
        {t(
          "لحماية خصوصية بياناتك، لا يمكن عرض حالة الطلب بالرقم المرجعي وحده. استخدم رمز المتابعة الآمن المرسل إلى بريدك الإلكتروني.",
          "To protect your privacy, application details are never exposed using reference numbers alone. Enter your private verification token below.",
        )}
      </p>

      <form onSubmit={onSubmit} style={{ display: "grid", gap: 14 }}>
        <div className="recruit-field">
          <label className="recruit-label" htmlFor="statusToken">
            <span>{t("رمز المتابعة الآمن", "Private Status Token")}</span>
          </label>
          <input
            id="statusToken"
            type="text"
            dir="ltr"
            className="recruit-input"
            value={token}
            placeholder={t(
              "الصق رمز المتابعة هنا...",
              "Paste your private verification token...",
            )}
            onChange={(e) => setToken(e.target.value)}
          />
        </div>
        <div>
          <button type="submit" className="recruit-btn" disabled={loading}>
            {loading
              ? t("جارٍ التحقق…", "Checking…")
              : t("عرض حالة الطلب", "Verify Status")}
          </button>
        </div>
      </form>

      {error && (
        <div
          className="recruit-alert is-error"
          role="alert"
          style={{ marginTop: 18 }}
        >
          {error}
        </div>
      )}

      {data && (
        <div style={{ marginTop: 24 }} aria-live="polite">
          <div className="recruit-status-box">
            <div className="recruit-review-dl">
              <div>
                <dt>{t("مقدم الطلب", "Applicant")}</dt>
                <dd>{data.firstName}</dd>
              </div>
              <div>
                <dt>{t("الرقم المرجعي", "Reference Number")}</dt>
                <dd className="recruit-ref-code" dir="ltr">
                  {data.referenceCode}
                </dd>
              </div>
              <div>
                <dt>{t("الجامعة والكلية", "University & Faculty")}</dt>
                <dd>
                  {data.universityName} — {data.faculty}
                </dd>
              </div>
              <div>
                <dt>{t("الحالة الحالية", "Current Status")}</dt>
                <dd style={{ marginTop: 4 }}>
                  <span
                    className={`recruit-badge tone-${STATUS_LABELS[data.status].tone}`}
                  >
                    {STATUS_LABELS[data.status][lang]}
                  </span>
                </dd>
              </div>
            </div>
          </div>

          {data.status === "ADDITIONAL_INFORMATION_REQUIRED" &&
            data.infoRequestMessage && (
              <div className="recruit-alert is-info">
                <strong>
                  {t(
                    "مطلوب معلومات إضافية من فريق المراجعة:",
                    "Additional information requested:",
                  )}
                </strong>
                <p style={{ margin: "6px 0 0", fontWeight: 500 }}>
                  {data.infoRequestMessage}
                </p>
              </div>
            )}

          {data.status === "INTERVIEW_REQUIRED" &&
            data.interviewScheduledAt && (
              <div className="recruit-alert is-info">
                <strong>
                  {t("موعد المقابلة المحدد:", "Scheduled Interview:")}
                </strong>{" "}
                {formatDate(data.interviewScheduledAt)}{" "}
                {t("(بتوقيت القاهرة)", "(Cairo time)")}
              </div>
            )}

          {data.status === "ACCEPTED" && (
            <div className="recruit-alert is-success">
              <strong>
                {t(
                  "مبروك! تم قبولك في برنامج سفراء أكاديمية المنصور.",
                  "Congratulations! Your application has been accepted.",
                )}
              </strong>
              {data.promoCode && (
                <p style={{ margin: "8px 0 0" }}>
                  {t("كود الترويج الخاص بك:", "Your Promo Code:")}{" "}
                  <code dir="ltr" style={{ fontWeight: 800 }}>
                    {data.promoCode}
                  </code>
                </p>
              )}
              {data.accountProvisioned ? (
                <p style={{ margin: "10px 0 0" }}>
                  <a
                    className="recruit-btn"
                    href={academyOrigin + "/ambassador/dashboard"}
                  >
                    {t("الدخول إلى لوحة السفير", "Open Ambassador Dashboard")}
                  </a>
                </p>
              ) : data.pendingAccountActivation ? (
                <p style={{ margin: "8px 0 0", fontWeight: 500 }}>
                  {t(
                    "راجع بريدك الإلكتروني لفتح رابط تفعيل حساب السفير وإعداد كلمة المرور.",
                    "Please check your email for your secure account activation link to set your password.",
                  )}
                </p>
              ) : null}
            </div>
          )}

          <div className="recruit-review-block" style={{ marginTop: 18 }}>
            <div className="recruit-review-head">
              <h3>{t("سجل مراحل الطلب", "Application Progress Timeline")}</h3>
            </div>
            <ul className="recruit-timeline">
              {data.timeline.map((step, index) => (
                <li key={`${step.status}-${index}`}>
                  <span
                    className={`recruit-badge tone-${STATUS_LABELS[step.status].tone}`}
                  >
                    {STATUS_LABELS[step.status][lang]}
                  </span>
                  <small style={{ color: "var(--ink-soft)" }}>
                    {formatDate(step.at)}
                  </small>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
