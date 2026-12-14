"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";
import BrandLogo from "./brand-logo";
import { EGYPTIAN_UNIVERSITIES, STUDY_YEARS } from "./student-profile";

export default function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const signup = mode === "signup";
  const router = useRouter();
  const next = useSearchParams().get("next");
  const instructor = !signup && next === "/instructor";
  const returnTo =
    next &&
    /^\/(?:instructor|ambassadors(?:\/apply)?|ambassador\/dashboard|courses\/[^/?#]+(?:\/checkout)?|learn\/[^/?#]+(?:\/lessons\/[^/?#]+)?)(?:\?[^#]*)?$/.test(
      next,
    ) &&
    !next.includes("\\")
      ? next
      : "";
  const nextQuery = returnTo ? "next=" + encodeURIComponent(returnTo) : "";
  const [show, setShow] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");
  const [resetStep, setResetStep] = useState<"email" | "code" | null>(null);
  const [resetEmail, setResetEmail] = useState("");

  const passwordHasLength = passwordDraft.length >= 10;
  const passwordHasMix =
    /[A-Za-z\u0600-\u06FF]/.test(passwordDraft) && /\d/.test(passwordDraft);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setMessage("");
    setError("");
    setLoading(true);
    try {
      const values = Object.fromEntries(new FormData(form));
      const response = await fetch(
        signup ? "/api/auth/signup" : "/api/auth/signin",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...values, instructor }),
        },
      );
      const data = (await response.json()) as {
        message?: string;
        error?: string;
        email?: string;
        instructor?: boolean;
        verificationRequired?: boolean;
      };
      if (!response.ok) throw new Error(data.error || "تعذر تنفيذ الطلب");
      setMessage(`${data.message} ✓`);
      if (signup && data.verificationRequired && data.email)
        setVerificationEmail(data.email);
      if (!signup) {
        router.replace(data.instructor ? "/instructor" : returnTo || "/");
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع");
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");
    setError("");
    setLoading(true);
    try {
      const code = String(new FormData(e.currentTarget).get("code") ?? "");
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: verificationEmail, code }),
      });
      const data = (await response.json()) as {
        message?: string;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "تعذر تأكيد البريد");
      router.replace("/signin?verified=1" + (nextQuery ? "&" + nextQuery : ""));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع");
    } finally {
      setLoading(false);
    }
  };

  const resendCode = async () => {
    setMessage("");
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: verificationEmail }),
      });
      const data = (await response.json()) as {
        message?: string;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "تعذر إرسال كود جديد");
      setMessage(`${data.message} ✓`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع");
    } finally {
      setLoading(false);
    }
  };

  const requestPasswordReset = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");
    setError("");
    setLoading(true);
    try {
      const email = String(new FormData(e.currentTarget).get("email") ?? "")
        .trim()
        .toLowerCase();
      const response = await fetch("/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, instructor }),
      });
      const data = (await response.json()) as {
        message?: string;
        error?: string;
      };
      if (!response.ok)
        throw new Error(data.error || "تعذر إرسال كود إعادة التعيين");
      setResetEmail(email);
      setResetStep("code");
      setPasswordDraft("");
      setMessage(data.message || "راجع بريدك الإلكتروني");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع");
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");
    setError("");
    setLoading(true);
    try {
      const values = Object.fromEntries(new FormData(e.currentTarget));
      if (values.password !== values.confirmPassword)
        throw new Error("كلمتا المرور غير متطابقتين");
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: resetEmail,
          instructor,
          code: values.code,
          password: values.password,
        }),
      });
      const data = (await response.json()) as {
        message?: string;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "تعذر تغيير كلمة المرور");
      setResetStep(null);
      setResetEmail("");
      setPasswordDraft("");
      setMessage(`${data.message} ✓ سجّل دخولك بكلمة المرور الجديدة.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page" dir="rtl">
      <section className="auth-visual">
        <Link href="/" className="auth-brand">
          <BrandLogo subtitle="أكاديمية البرمجة" />
        </Link>
        <div className="auth-copy">
          <span className="auth-kicker">ابدأ رحلتك</span>
          <h1>
            {signup ? (
              <>
                خطوتك الأولى نحو
                <br />
                <em>مستقبل في البرمجة.</em>
              </>
            ) : (
              <>
                أهلاً بيك تاني
                <br />
                <em>كمّل من مكانك.</em>
              </>
            )}
          </h1>
          <p>
            {instructor
              ? "سجّل الدخول لإدارة دوراتك ومتابعة مستحقاتك."
              : signup
                ? "اعمل حسابك وابدأ تتعلم البرمجة والذكاء الاصطناعي بخطة واضحة ومتابعة مستمرة."
                : "سجّل دخولك وارجع لدروسك، تدريباتك، وكل اللي وصلتله."}
          </p>
        </div>
        <div className="auth-code">
          <div>
            <i />
            <i />
            <i />
          </div>
          <pre>
            <b>{instructor ? "instructor" : "student"}</b> = {`{\n`}{" "}
            <span>&quot;goal&quot;</span>: <em>&quot;مبرمج&quot;</em>,{`\n`}{" "}
            <span>&quot;status&quot;</span>: <em>&quot;جاهز يبدأ&quot;</em>
            {`\n`}
            {`}`}
          </pre>
        </div>
        <div className="auth-quote">
          “كل expert كان في يوم من الأيام مبتدئ.”
        </div>
      </section>

      <section className="auth-form-side">
        <div className="auth-form-wrap">
          <Link href="/" className="back-home">
            ← الرجوع للرئيسية
          </Link>
          <div className="auth-heading">
            <span>
              {signup
                ? "حساب جديد"
                : resetStep
                  ? "استرجاع الحساب"
                  : "تسجيل الدخول"}
            </span>
            <h2>
              {signup
                ? "يلا نبدأ!"
                : resetStep
                  ? "غيّر كلمة المرور"
                  : instructor
                    ? "مساحة المحاضر"
                    : "نورت المنصة"}
            </h2>
            <p>
              {signup
                ? "اكتب بياناتك عشان تنضم لطلاب المنصور."
                : resetStep
                  ? "هنأكد ملكية بريدك بكود من 6 أرقام."
                  : instructor
                    ? "استخدم حساب التدريس أو حساب الطالب المرتبط به. أول مرة؟ افتح دعوة التدريس من بريدك أولًا."
                    : "اكتب بياناتك عشان تدخل على حسابك."}
            </p>
          </div>

          {!signup && resetStep === "email" ? (
            <form onSubmit={requestPasswordReset}>
              <label>
                البريد الإلكتروني
                <input
                  name="email"
                  required
                  maxLength={255}
                  type="email"
                  placeholder="name@example.com"
                  autoComplete="email"
                />
              </label>
              <button className="auth-submit" type="submit" disabled={loading}>
                {loading ? "جاري الإرسال..." : "إرسال كود الاسترجاع"}
                <span>←</span>
              </button>
              <button
                className="auth-secondary"
                type="button"
                disabled={loading}
                onClick={() => {
                  setResetStep(null);
                  setMessage("");
                  setError("");
                }}
              >
                الرجوع لتسجيل الدخول
              </button>
              {message && (
                <p className="success-message" role="status">
                  {message}
                </p>
              )}
              {error && (
                <p className="error-message" role="alert">
                  {error}
                </p>
              )}
            </form>
          ) : !signup && resetStep === "code" ? (
            <form onSubmit={resetPassword}>
              <p>
                أرسلنا كود الاسترجاع إلى <b dir="ltr">{resetEmail}</b>.
              </p>
              <label>
                كود الاسترجاع
                <input
                  name="code"
                  required
                  minLength={6}
                  maxLength={6}
                  pattern="[0-9]{6}"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  dir="ltr"
                />
              </label>
              <label>
                كلمة المرور الجديدة
                <div className="password-field">
                  <input
                    name="password"
                    required
                    minLength={10}
                    maxLength={256}
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="10 حروف على الأقل"
                    onChange={(e) => setPasswordDraft(e.target.value)}
                  />
                  <button type="button" onClick={() => setShow(!show)}>
                    {show ? "إخفاء" : "إظهار"}
                  </button>
                </div>
                <ul className="password-rules" aria-live="polite">
                  <li className={passwordHasLength ? "ok" : undefined}>
                    {passwordHasLength ? "✓" : "•"} 10 حروف على الأقل
                  </li>
                  <li className={passwordHasMix ? "ok" : undefined}>
                    {passwordHasMix ? "✓" : "•"} حروف وأرقام لقوة أعلى
                  </li>
                </ul>
              </label>
              <label>
                تأكيد كلمة المرور
                <div className="password-field">
                  <input
                    name="confirmPassword"
                    required
                    minLength={10}
                    maxLength={256}
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                  >
                    {showConfirm ? "إخفاء" : "إظهار"}
                  </button>
                </div>
              </label>
              <button className="auth-submit" type="submit" disabled={loading}>
                {loading ? "جاري التغيير..." : "تغيير كلمة المرور"}
                <span>←</span>
              </button>
              <button
                className="auth-secondary"
                type="button"
                disabled={loading}
                onClick={() => {
                  setResetStep("email");
                  setMessage("");
                  setError("");
                }}
              >
                طلب كود جديد أو تغيير البريد
              </button>
              {message && (
                <p className="success-message" role="status">
                  {message}
                </p>
              )}
              {error && (
                <p className="error-message" role="alert">
                  {error}
                </p>
              )}
            </form>
          ) : signup && verificationEmail ? (
            <form onSubmit={verifyCode}>
              <label>
                كود التأكيد
                <input
                  name="code"
                  required
                  minLength={6}
                  maxLength={6}
                  pattern="[0-9]{6}"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  dir="ltr"
                />
              </label>
              <p className="full-field">
                أرسلنا الكود إلى <b dir="ltr">{verificationEmail}</b>. راجع
                الرسائل غير المرغوب فيها لو مش ظاهر.
              </p>
              <button
                className="auth-submit full-field"
                type="submit"
                disabled={loading}
              >
                {loading ? "جاري التأكيد..." : "تأكيد وإنشاء الحساب"}
                <span>←</span>
              </button>
              <button
                className="auth-secondary full-field"
                type="button"
                disabled={loading}
                onClick={resendCode}
              >
                إرسال كود جديد
              </button>
              <button
                className="auth-secondary full-field"
                type="button"
                disabled={loading}
                onClick={() => {
                  setVerificationEmail("");
                  setMessage("");
                  setError("");
                }}
              >
                تعديل البيانات أو البريد
              </button>
              {message && (
                <p className="success-message full-field" role="status">
                  {message}
                </p>
              )}
              {error && (
                <p className="error-message full-field" role="alert">
                  {error}
                </p>
              )}
            </form>
          ) : (
            <form className={signup ? "signup-form" : ""} onSubmit={submit}>
              {signup && (
                <label className="full-field">
                  الاسم بالكامل
                  <input
                    name="fullName"
                    required
                    minLength={5}
                    maxLength={160}
                    type="text"
                    placeholder="الاسم الأول واسم العائلة"
                    autoComplete="name"
                  />
                </label>
              )}
              <label>
                البريد الإلكتروني
                <input
                  name="email"
                  required
                  maxLength={255}
                  type="email"
                  placeholder="name@example.com"
                  autoComplete="email"
                />
              </label>
              {signup && (
                <label>
                  رقم موبايل الطالب
                  <input
                    name="phone"
                    required
                    pattern="01[0125][0-9]{8}"
                    inputMode="numeric"
                    type="tel"
                    placeholder="01xxxxxxxxx"
                    autoComplete="tel"
                    dir="ltr"
                  />
                </label>
              )}
              {signup && (
                <label>
                  السنة الجامعية
                  <select name="studyYear" required defaultValue="">
                    <option value="" disabled>
                      اختر السنة الجامعية
                    </option>
                    {STUDY_YEARS.map((year) => (
                      <option value={year} key={year}>
                        الفرقة {year}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {signup && (
                <label>
                  اسم الكلية
                  <input
                    name="faculty"
                    required
                    minLength={2}
                    maxLength={180}
                    type="text"
                    placeholder="مثال: كلية الهندسة"
                    autoComplete="organization-title"
                  />
                </label>
              )}
              {signup && (
                <label className="full-field">
                  اسم الجامعة
                  <input
                    name="university"
                    required
                    minLength={2}
                    maxLength={180}
                    type="text"
                    placeholder="مثال: جامعة القاهرة"
                    autoComplete="organization"
                    list="universities"
                  />
                </label>
              )}
              {signup && (
                <datalist id="universities">
                  {EGYPTIAN_UNIVERSITIES.map((university) => (
                    <option value={university} key={university} />
                  ))}
                </datalist>
              )}
              <label className={signup ? "full-field" : ""}>
                كلمة المرور
                <div className="password-field">
                  <input
                    name="password"
                    required
                    minLength={signup ? 10 : 1}
                    maxLength={256}
                    type={show ? "text" : "password"}
                    placeholder={signup ? "10 حروف على الأقل" : "كلمة المرور"}
                    autoComplete={signup ? "new-password" : "current-password"}
                    onChange={
                      signup
                        ? (e) => setPasswordDraft(e.target.value)
                        : undefined
                    }
                  />
                  <button type="button" onClick={() => setShow(!show)}>
                    {show ? "إخفاء" : "إظهار"}
                  </button>
                </div>
                {signup && (
                  <ul className="password-rules" aria-live="polite">
                    <li className={passwordHasLength ? "ok" : undefined}>
                      {passwordHasLength ? "✓" : "•"} 10 حروف على الأقل
                    </li>
                    <li className={passwordHasMix ? "ok" : undefined}>
                      {passwordHasMix ? "✓" : "•"} حروف وأرقام لقوة أعلى
                    </li>
                  </ul>
                )}
              </label>
              {!signup && (
                <div className="form-options">
                  <label>
                    <input type="checkbox" name="rememberMe" /> تذكرني على هذا
                    الجهاز
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep("email");
                      setMessage("");
                      setError("");
                    }}
                  >
                    نسيت كلمة المرور؟
                  </button>
                </div>
              )}
              <button
                className="auth-submit full-field"
                type="submit"
                disabled={loading}
              >
                {loading
                  ? "جاري الحفظ..."
                  : signup
                    ? "إنشاء حساب"
                    : "تسجيل الدخول"}
                <span>←</span>
              </button>
              {message && (
                <p className="success-message" role="status">
                  {message}
                </p>
              )}
              {error && (
                <p className="error-message" role="alert">
                  {error}
                </p>
              )}
            </form>
          )}

          {instructor ? (
            <div className="auth-switch">
              أول مرة؟ افتح رابط الدعوة المرسل لبريدك.
            </div>
          ) : (
            <div className="auth-switch">
              {signup ? "عندك حساب بالفعل؟" : "لسه معندكش حساب؟"}{" "}
              <Link
                href={
                  (signup ? "/signin" : "/signup") +
                  (nextQuery ? "?" + nextQuery : "")
                }
              >
                {signup ? "سجّل دخول" : "اعمل حساب جديد"}
              </Link>
            </div>
          )}
          <p className="terms">
            بالمتابعة أنت موافق على <Link href="/terms">شروط الاستخدام</Link> و
            <Link href="/privacy">سياسة الخصوصية</Link>.
          </p>
        </div>
      </section>
    </main>
  );
}
