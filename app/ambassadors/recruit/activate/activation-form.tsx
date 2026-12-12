"use client";

import { useState, type FormEvent } from "react";
import type { RecruitmentLang } from "@/app/recruitment/constants";

type InvitationSummary = {
  valid: boolean;
  alreadyActivated: boolean;
  expired: boolean;
  referenceCode: string;
  fullName: string;
  email: string;
  universityName: string;
  faculty: string;
  ambassadorUid: string;
  promoCode: string;
  expiresAt: string;
};

export default function ActivationForm({
  lang,
  token,
  invitation,
  academyOrigin,
}: {
  lang: RecruitmentLang;
  token: string;
  invitation: InvitationSummary | null;
  academyOrigin: string;
}) {
  const en = lang === "en";
  const t = (ar: string, enText: string) => (en ? enText : ar);

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{
    promoCode: string;
    ambassadorUid: string;
  } | null>(null);

  if (!token || !invitation) {
    return (
      <section className="recruit-form-card">
        <h1>{t("رابط التفعيل غير صالح", "Invalid Activation Link")}</h1>
        <p style={{ color: "var(--ink-muted)" }}>
          {t(
            "تعذر العثور على دعوة تفعيل مطابقة لهذا الرابط. يرجى التحقق من الرابط الكامل المرسل إلى بريدك الإلكتروني.",
            "We could not find an activation invitation matching this link. Please use the full link sent in your acceptance email.",
          )}
        </p>
      </section>
    );
  }

  if (invitation.alreadyActivated) {
    return (
      <section className="recruit-form-card">
        <span
          className="recruit-badge tone-success"
          style={{ marginBottom: 12 }}
        >
          {t("الحساب مفعّل بالفعل", "Account Already Activated")}
        </span>
        <h1 style={{ margin: "0 0 10px" }}>
          {t(
            "تم تفعيل حساب السفير مسبقًا",
            "Your Ambassador Account Is Active",
          )}
        </h1>
        <p style={{ color: "var(--ink-muted)", marginBottom: 20 }}>
          {t(
            "يمكنك تسجيل الدخول مباشرة إلى حسابك والوصول إلى لوحة السفير.",
            "You can sign in directly to El Mansour Academy and open your ambassador dashboard.",
          )}
        </p>
        <a
          className="recruit-btn"
          href={academyOrigin + "/signin?next=/ambassador/dashboard"}
        >
          {t("تسجيل الدخول إلى لوحة السفير", "Sign In to Ambassador Dashboard")}
        </a>
      </section>
    );
  }

  if (invitation.expired) {
    return (
      <section className="recruit-form-card">
        <span
          className="recruit-badge tone-danger"
          style={{ marginBottom: 12 }}
        >
          {t("انتهت صلاحية الرابط", "Link Expired")}
        </span>
        <h1 style={{ margin: "0 0 10px" }}>
          {t("انتهت صلاحية رابط التفعيل", "This Activation Link Has Expired")}
        </h1>
        <p style={{ color: "var(--ink-muted)" }}>
          {t(
            "يرجى التواصل مع فريق إدارة برنامج سفراء أكاديمية المنصور لإصدار رابط تفعيل جديد.",
            "Please contact the El Mansour Academy ambassador team to request a fresh activation invitation.",
          )}
        </p>
      </section>
    );
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (password.length < 8) {
      setError(
        t(
          "يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.",
          "Password must be at least 8 characters long.",
        ),
      );
      return;
    }
    if (password !== confirm) {
      setError(t("كلمتا المرور غير متطابقتين.", "Passwords do not match."));
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/recruitment/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ||
            t(
              "تعذر تفعيل الحساب. حاول مرة أخرى.",
              "Could not activate account. Please try again.",
            ),
        );
        return;
      }
      setDone({
        promoCode: data.promoCode,
        ambassadorUid: data.ambassadorUid,
      });
    } catch {
      setError(
        t("حدث خطأ في الاتصال. حاول مرة أخرى.", "Network error. Please retry."),
      );
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="recruit-form-card" aria-live="polite">
        <span
          className="recruit-badge tone-success"
          style={{ marginBottom: 12 }}
        >
          {t("تم التفعيل بنجاح", "Activated Successfully")}
        </span>
        <h1 style={{ margin: "0 0 10px" }}>
          {t(
            "أهلًا بك في فريق سفراء أكاديمية المنصور!",
            "Welcome to El Mansour Campus Ambassadors!",
          )}
        </h1>
        <div className="recruit-status-box">
          <dl className="recruit-review-dl">
            <div>
              <dt>{t("معرّف السفير", "Ambassador ID")}</dt>
              <dd dir="ltr">{done.ambassadorUid}</dd>
            </div>
            <div>
              <dt>{t("كود الترويج الخاص بك", "Personal Promotional Code")}</dt>
              <dd className="recruit-ref-code" dir="ltr">
                {done.promoCode}
              </dd>
            </div>
          </dl>
        </div>
        <a
          className="recruit-btn"
          href={academyOrigin + "/ambassador/dashboard?lang=" + lang}
        >
          {t("الانتقال إلى لوحة السفير", "Go to Ambassador Dashboard")}
        </a>
      </section>
    );
  }

  return (
    <section className="recruit-form-card">
      <span className="recruit-eyebrow">
        {t("تفعيل حساب السفير", "Ambassador Account Activation")}
      </span>
      <h1
        style={{ fontSize: "clamp(1.6rem, 3vw, 2.1rem)", margin: "0 0 10px" }}
      >
        {t("أكمل إعداد حسابك كسفير", "Activate Your Ambassador Account")}
      </h1>
      <p style={{ color: "var(--ink-muted)", marginBottom: 18 }}>
        {t(
          "تم قبول طلبك بنجاح! أنشئ كلمة مرور قوية لحسابك لتفعيل دور السفير والوصول إلى لوحة الأداء والكود الترويجي الخاص بك.",
          "Your application has been accepted! Set a strong password to activate your ambassador role and access your dashboard.",
        )}
      </p>

      <div className="recruit-status-box">
        <dl className="recruit-review-dl">
          <div>
            <dt>{t("الاسم", "Full Name")}</dt>
            <dd>{invitation.fullName}</dd>
          </div>
          <div>
            <dt>{t("البريد الإلكتروني", "Email")}</dt>
            <dd dir="ltr">{invitation.email}</dd>
          </div>
          <div>
            <dt>{t("معرّف السفير", "Ambassador ID")}</dt>
            <dd dir="ltr">{invitation.ambassadorUid}</dd>
          </div>
          <div>
            <dt>{t("الكود الترويجي المخصص", "Assigned Promo Code")}</dt>
            <dd dir="ltr" style={{ fontWeight: 800 }}>
              {invitation.promoCode}
            </dd>
          </div>
        </dl>
      </div>

      {error && (
        <div className="recruit-alert is-error" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={onSubmit} style={{ display: "grid", gap: 16 }}>
        <div className="recruit-field">
          <label className="recruit-label" htmlFor="newPassword">
            <span>
              {t("كلمة المرور الجديدة", "New Password")}{" "}
              <span className="recruit-req">*</span>
            </span>
          </label>
          <input
            id="newPassword"
            type="password"
            minLength={8}
            maxLength={128}
            required
            autoComplete="new-password"
            className="recruit-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <span className="recruit-help">
            {t("8 أحرف على الأقل.", "At least 8 characters.")}
          </span>
        </div>

        <div className="recruit-field">
          <label className="recruit-label" htmlFor="confirmPassword">
            <span>
              {t("تأكيد كلمة المرور", "Confirm Password")}{" "}
              <span className="recruit-req">*</span>
            </span>
          </label>
          <input
            id="confirmPassword"
            type="password"
            minLength={8}
            maxLength={128}
            required
            autoComplete="new-password"
            className="recruit-input"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>

        <div>
          <button type="submit" className="recruit-btn" disabled={busy}>
            {busy
              ? t("جارٍ التفعيل…", "Activating Account…")
              : t("تفعيل الحساب والبدء", "Activate Account & Continue")}
          </button>
        </div>
      </form>
    </section>
  );
}
