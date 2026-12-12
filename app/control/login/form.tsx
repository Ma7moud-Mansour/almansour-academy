"use client";

import { FormEvent, useState } from "react";

export default function AdminLoginForm() {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setLoading(true);
    try {
      const body = Object.fromEntries(new FormData(event.currentTarget));
      const response = await fetch("/api/admin/signin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) { setError(data.error || "تعذر تسجيل الدخول"); return; }
      window.location.replace("/control");
    } catch {
      setError("تعذر الاتصال بالمنصة، حاول مرة أخرى");
    } finally {
      setLoading(false);
    }
  }
  return <form className="control-login-form" onSubmit={submit}>
    <label><span>البريد الإلكتروني</span><input type="email" name="email" required autoComplete="username" inputMode="email" placeholder="admin@example.com" dir="ltr" /></label>
    <label><span>كلمة المرور</span><input type="password" name="password" required minLength={8} autoComplete="current-password" placeholder="••••••••••••" dir="ltr" /></label>
    <label><span>رمز التحقق لمدير المنصة</span><input name="otp" autoComplete="one-time-code" inputMode="numeric" maxLength={6} dir="ltr" /></label>
    {error && <p className="control-login-error" role="alert">{error}</p>}
    <button type="submit" disabled={loading}>{loading ? <><i /> جاري التحقق...</> : "دخول لوحة التحكم"}</button>
  </form>;
}
