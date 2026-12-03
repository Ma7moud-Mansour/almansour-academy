"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { EGYPTIAN_UNIVERSITIES, STUDY_YEARS } from "./student-profile";
import type { CurrentStudent } from "./student-session";

type Notice = { type: "success" | "error"; text: string } | null;

export default function AccountForm({ student }: { student: CurrentStudent }) {
  const router = useRouter();
  const [profileNotice, setProfileNotice] = useState<Notice>(null);
  const [securityNotice, setSecurityNotice] = useState<Notice>(null);
  const [profileBusy, setProfileBusy] = useState(false);
  const [securityBusy, setSecurityBusy] = useState(false);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setProfileBusy(true); setProfileNotice(null);
    try {
      const response = await fetch("/api/auth/account", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error || "تعذر حفظ البيانات");
      setProfileNotice({ type: "success", text: data.message || "تم حفظ البيانات" });
      router.refresh();
    } catch (cause) { setProfileNotice({ type: "error", text: cause instanceof Error ? cause.message : "حدث خطأ غير متوقع" }); }
    finally { setProfileBusy(false); }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSecurityBusy(true); setSecurityNotice(null);
    const form = event.currentTarget;
    try {
      const values = Object.fromEntries(new FormData(form));
      if (values.newPassword !== values.confirmPassword) throw new Error("كلمتا المرور الجديدتان غير متطابقتين");
      const response = await fetch("/api/auth/account", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error || "تعذر تغيير كلمة المرور");
      form.reset();
      setSecurityNotice({ type: "success", text: data.message || "تم تغيير كلمة المرور" });
    } catch (cause) { setSecurityNotice({ type: "error", text: cause instanceof Error ? cause.message : "حدث خطأ غير متوقع" }); }
    finally { setSecurityBusy(false); }
  }

  async function signOutOtherDevices() {
    setSecurityBusy(true); setSecurityNotice(null);
    try {
      const response = await fetch("/api/auth/account", { method: "DELETE" });
      const data = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(data.error || "تعذر إنهاء الجلسات الأخرى");
      setSecurityNotice({ type: "success", text: data.message || "تم إنهاء الجلسات الأخرى" });
    } catch (cause) { setSecurityNotice({ type: "error", text: cause instanceof Error ? cause.message : "حدث خطأ غير متوقع" }); }
    finally { setSecurityBusy(false); }
  }

  return <section className="account-grid container">
    <article className="account-card">
      <header><span>01</span><div><h2>البيانات الشخصية والدراسية</h2><p>تقدر تضيف بياناتك وقت الحجز لو احتجناها. البريد الموثّق ثابت لحماية حسابك.</p></div></header>
      <form onSubmit={saveProfile}>
        <label className="wide-field">الاسم بالكامل<input name="fullName" required minLength={5} maxLength={160} defaultValue={student.fullName} autoComplete="name" /></label>
        <label>رقم الموبايل <small>(اختياري للتواصل بخصوص الحجز)</small><input name="phone" type="tel" pattern="01[0125][0-9]{8}" inputMode="numeric" defaultValue={student.phone ?? ""} autoComplete="tel" dir="ltr" /></label>
        <label>السنة الجامعية <small>(اختياري لاختيار المستوى المناسب)</small><select name="studyYear" defaultValue={student.studyYear ?? ""}><option value="">اختر السنة الجامعية</option>{STUDY_YEARS.map(year => <option value={year} key={year}>الفرقة {year}</option>)}</select></label>
        <label>اسم الكلية <small>(اختياري لاقتراح محتوى مناسب لتخصصك)</small><input name="faculty" minLength={2} maxLength={180} defaultValue={student.faculty ?? ""} autoComplete="organization-title" /></label>
        <label>اسم الجامعة <small>(اختياري لو الحجز مرتبط بجامعتك)</small><input name="university" minLength={2} maxLength={180} defaultValue={student.university ?? ""} autoComplete="organization" list="account-universities" /></label>
        <datalist id="account-universities">{EGYPTIAN_UNIVERSITIES.map(university => <option value={university} key={university} />)}</datalist>
        <button className="account-submit wide-field" type="submit" disabled={profileBusy}>{profileBusy ? "جاري الحفظ..." : "حفظ البيانات"}</button>
        {profileNotice && <p className={`account-notice ${profileNotice.type}`} role={profileNotice.type === "error" ? "alert" : "status"}>{profileNotice.text}</p>}
      </form>
    </article>

    <article className="account-card security-card">
      <header><span>02</span><div><h2>كلمة المرور والجلسات</h2><p>تغيير كلمة المرور ينهي تلقائيًا كل الجلسات الأخرى المفتوحة.</p></div></header>
      <form onSubmit={changePassword}>
        <label>كلمة المرور الحالية<input name="currentPassword" required maxLength={256} type="password" autoComplete="current-password" /></label>
        <label>كلمة المرور الجديدة<input name="newPassword" required minLength={10} maxLength={256} type="password" autoComplete="new-password" /></label>
        <label>تأكيد كلمة المرور الجديدة<input name="confirmPassword" required minLength={10} maxLength={256} type="password" autoComplete="new-password" /></label>
        <button className="account-submit" type="submit" disabled={securityBusy}>{securityBusy ? "جاري التأمين..." : "تغيير كلمة المرور"}</button>
      </form>
      <div className="session-control"><div><b>أجهزة أخرى</b><small>أنهِ أي جلسة قديمة أو جهاز لا تستخدمه.</small></div><button type="button" disabled={securityBusy} onClick={signOutOtherDevices}>تسجيل خروج باقي الأجهزة</button></div>
      {securityNotice && <p className={`account-notice ${securityNotice.type}`} role={securityNotice.type === "error" ? "alert" : "status"}>{securityNotice.text}</p>}
    </article>
  </section>;
}
