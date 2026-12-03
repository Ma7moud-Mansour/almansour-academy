"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import Brand from "./brand";

export default function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const signup = mode === "signup";
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");
  const [resetStep, setResetStep] = useState<"email" | "code" | null>(null);
  const [resetEmail, setResetEmail] = useState("");
  const [submittedSignup, setSubmittedSignup] = useState({ fullName: "", email: "" });
  const authForm = useRef<HTMLFormElement>(null);
  const draftKey = `almansour:auth-draft:${mode}`;

  useEffect(() => {
    const form = authForm.current;
    if (!form) return;
    try {
      const saved = sessionStorage.getItem(draftKey);
      if (!saved) return;
      sessionStorage.removeItem(draftKey);
      const draft = JSON.parse(saved) as { fullName?: unknown; email?: unknown };
      for (const name of ["fullName", "email"] as const) {
        const field = form.elements.namedItem(name);
        if (field instanceof HTMLInputElement && typeof draft[name] === "string") field.value = draft[name];
      }
    } catch {
      // The return link also works when browser storage is unavailable.
    }
  }, [draftKey]);

  function saveDraft() {
    if (!authForm.current) return;
    const data = new FormData(authForm.current);
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ fullName: data.get("fullName"), email: data.get("email") }));
    } catch {
      // The legal pages stay available even when browser storage is unavailable.
    }
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setMessage(""); setError(""); setLoading(true);
    try {
      const values = Object.fromEntries(new FormData(form));
      const response = await fetch(signup ? "/api/auth/signup" : "/api/auth/signin", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
      });
      const data = await response.json() as { message?: string; error?: string; email?: string; verificationRequired?: boolean };
      if (!response.ok) throw new Error(data.error || "تعذر تنفيذ الطلب");
      setMessage(`${data.message} ✓`);
      if (signup && data.verificationRequired && data.email) {
        setSubmittedSignup({ fullName: String(values.fullName ?? ""), email: data.email });
        setVerificationEmail(data.email);
      }
      if (!signup) {
        router.replace("/");
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع");
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setMessage(""); setError(""); setLoading(true);
    try {
      const code = String(new FormData(e.currentTarget).get("code") ?? "");
      const response = await fetch("/api/auth/verify-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: verificationEmail, code }) });
      const data = await response.json() as { message?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "تعذر تأكيد البريد");
      router.replace("/signin?verified=1");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع"); }
    finally { setLoading(false); }
  };

  const resendCode = async () => {
    setMessage(""); setError(""); setLoading(true);
    try {
      const response = await fetch("/api/auth/resend-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: verificationEmail }) });
      const data = await response.json() as { message?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "تعذر إرسال كود جديد");
      setMessage(`${data.message} ✓`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع"); }
    finally { setLoading(false); }
  };

  const requestPasswordReset = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setMessage(""); setError(""); setLoading(true);
    try {
      const email = String(new FormData(e.currentTarget).get("email") ?? "").trim().toLowerCase();
      const response = await fetch("/api/auth/request-password-reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const data = await response.json() as { message?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "تعذر إرسال كود إعادة التعيين");
      setResetEmail(email); setResetStep("code"); setMessage(data.message || "راجع بريدك الإلكتروني");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع"); }
    finally { setLoading(false); }
  };

  const resetPassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setMessage(""); setError(""); setLoading(true);
    try {
      const values = Object.fromEntries(new FormData(e.currentTarget));
      if (values.password !== values.confirmPassword) throw new Error("كلمتا المرور غير متطابقتين");
      const response = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: resetEmail, code: values.code, password: values.password }) });
      const data = await response.json() as { message?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "تعذر تغيير كلمة المرور");
      setResetStep(null); setResetEmail(""); setMessage(`${data.message} ✓ سجّل دخولك بكلمة المرور الجديدة.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "حدث خطأ غير متوقع"); }
    finally { setLoading(false); }
  };

  return (
    <main className="auth-page" dir="rtl">
      <section className="auth-visual">
        <Brand reversed />
        <div className="auth-copy"><p className="auth-visual-title">{signup ? <>خطوتك الأولى نحو<br/><em>مستقبل في البرمجة.</em></> : <>كمّل من مكانك<br/><em>في كورساتك.</em></>}</p><p>{signup ? "تعلّم البرمجة والذكاء الاصطناعي بخطة واضحة ومتابعة لتقدمك." : "ارجع لدروسك وتدريباتك وتابع كل اللي وصلتله."}</p></div>
        <div className="auth-code"><div><i/><i/><i/></div><pre><b>student</b> = {`{\n`}  <span>&quot;goal&quot;</span>: <em>&quot;مبرمج&quot;</em>,{`\n`}  <span>&quot;status&quot;</span>: <em>&quot;جاهز يبدأ&quot;</em>{`\n`}{`}`}</pre></div>
        <div className="auth-quote">“كل expert كان في يوم من الأيام مبتدئ.”</div>
      </section>

      <section className="auth-form-side">
        <div className="auth-form-wrap">
          <div className="auth-mobile-brand"><Brand /></div>
          <Link href="/" className="back-home">← الرجوع للرئيسية</Link>
          <div className="auth-heading">
            <h1>{resetStep ? "استرجاع كلمة المرور" : verificationEmail ? "أكّد بريدك الإلكتروني" : signup ? "إنشاء حساب" : "تسجيل الدخول"}</h1>
            <p>{resetStep ? "هنأكد ملكية بريدك بكود من 6 أرقام." : verificationEmail ? "اكتب كود التأكيد عشان تفعّل حسابك." : signup ? "اكتب اسمك وبريدك واختار كلمة مرور." : "أهلاً بيك تاني. ادخل على حسابك عشان تكمّل كورساتك."}</p>
          </div>
          {!signup && resetStep === "email" ? <form onSubmit={requestPasswordReset}>
            <label>البريد الإلكتروني<input name="email" required maxLength={255} type="email" placeholder="name@example.com" autoComplete="email" /></label>
            <button className="auth-submit" type="submit" disabled={loading}>{loading ? "جاري الإرسال..." : "إرسال كود الاسترجاع"}<span aria-hidden="true">←</span></button>
            <button className="auth-secondary" type="button" disabled={loading} onClick={() => { setResetStep(null); setMessage(""); setError(""); }}>الرجوع لتسجيل الدخول</button>
            {message && <p className="success-message" role="status">{message}</p>}
            {error && <p className="error-message" role="alert">{error}</p>}
          </form> : !signup && resetStep === "code" ? <form onSubmit={resetPassword}>
            <p>أرسلنا كود الاسترجاع إلى <b dir="ltr">{resetEmail}</b>.</p>
            <label>كود الاسترجاع<input name="code" required minLength={6} maxLength={6} pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" dir="ltr" /></label>
            <div className="auth-password">
              <label htmlFor="reset-password">كلمة المرور الجديدة</label>
              <div className="password-field">
                <input id="reset-password" name="password" required minLength={10} maxLength={256} type={show ? "text" : "password"} autoComplete="new-password" aria-describedby="reset-password-hint" />
                <button type="button" onClick={() => setShow(!show)}>{show ? "إخفاء" : "إظهار"}</button>
              </div>
              <p className="password-hint" id="reset-password-hint">استخدم 10 حروف على الأقل.</p>
            </div>
            <label>تأكيد كلمة المرور<input name="confirmPassword" required minLength={10} maxLength={256} type={show ? "text" : "password"} autoComplete="new-password" /></label>
            <button className="auth-submit" type="submit" disabled={loading}>{loading ? "جاري التغيير..." : "تغيير كلمة المرور"}<span aria-hidden="true">←</span></button>
            <button className="auth-secondary" type="button" disabled={loading} onClick={() => { setResetStep("email"); setMessage(""); setError(""); }}>طلب كود جديد أو تغيير البريد</button>
            {message && <p className="success-message" role="status">{message}</p>}
            {error && <p className="error-message" role="alert">{error}</p>}
          </form> : signup && verificationEmail ? <form onSubmit={verifyCode}>
            <label>كود التأكيد<input name="code" required minLength={6} maxLength={6} pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" dir="ltr" /></label>
            <p className="full-field">أرسلنا الكود إلى <b dir="ltr">{verificationEmail}</b>. راجع الرسائل غير المرغوب فيها لو مش ظاهر.</p>
            <button className="auth-submit full-field" type="submit" disabled={loading}>{loading ? "جاري التأكيد..." : "تأكيد وإنشاء الحساب"}<span aria-hidden="true">←</span></button>
            <button className="auth-secondary full-field" type="button" disabled={loading} onClick={resendCode}>إرسال كود جديد</button>
            <button className="auth-secondary full-field" type="button" disabled={loading} onClick={() => { setVerificationEmail(""); setMessage(""); setError(""); }}>تعديل البيانات أو البريد</button>
            {message && <p className="success-message full-field" role="status">{message}</p>}
            {error && <p className="error-message full-field" role="alert">{error}</p>}
          </form> : <form ref={authForm} onSubmit={submit}>
            {signup && <label>الاسم بالكامل<input name="fullName" required minLength={5} maxLength={160} type="text" placeholder="الاسم الأول واسم العائلة" autoComplete="name" defaultValue={submittedSignup.fullName} /></label>}
            <label>البريد الإلكتروني<input name="email" required maxLength={255} type="email" placeholder="name@example.com" autoComplete="email" defaultValue={submittedSignup.email} dir="ltr" /></label>
            <div className="auth-password">
              <label htmlFor="account-password">كلمة المرور</label>
              <div className="password-field">
                <input id="account-password" name="password" required minLength={signup ? 10 : 1} maxLength={256} type={show ? "text" : "password"} autoComplete={signup ? "new-password" : "current-password"} aria-describedby={signup ? "signup-password-hint" : undefined} />
                <button type="button" onClick={() => setShow(!show)}>{show ? "إخفاء" : "إظهار"}</button>
              </div>
              {signup && <p className="password-hint" id="signup-password-hint">استخدم 10 حروف على الأقل.</p>}
            </div>
            {!signup && <div className="form-options"><label><input type="checkbox" name="rememberMe"/> تذكرني على هذا الجهاز</label><button type="button" onClick={() => { setResetStep("email"); setMessage(""); setError(""); }}>نسيت كلمة المرور؟</button></div>}
            <button className="auth-submit full-field" type="submit" disabled={loading}>{loading ? "جاري الحفظ..." : signup ? "إنشاء حساب" : "تسجيل الدخول"}<span aria-hidden="true">←</span></button>
            {message && <p className="success-message" role="status">{message}</p>}
            {error && <p className="error-message" role="alert">{error}</p>}
          </form>}
          <div className="auth-switch">{signup ? "عندك حساب بالفعل؟" : "لسه معندكش حساب؟"} <Link href={signup ? "/signin" : "/signup"}>{signup ? "سجّل دخول" : "اعمل حساب جديد"}</Link></div>
          {!verificationEmail && !resetStep && (
            <p className="terms">بالمتابعة أنت موافق على <Link href={`/terms?from=${mode}`} onNavigate={saveDraft}>شروط الاستخدام</Link> و<Link href={`/privacy?from=${mode}`} onNavigate={saveDraft}>سياسة الخصوصية</Link>.</p>
          )}
        </div>
      </section>
    </main>
  );
}
