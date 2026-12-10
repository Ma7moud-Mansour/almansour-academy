"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import StudentAccessModal from "./student-access-modal";
import AccessibleModal from "./accessible-modal";
import ConfirmDialog from "../confirm-dialog";

type Student = {
  id: number; fullName: string; email: string; phone: string; studyYear: number;
  faculty: string; university: string; active: boolean; createdAt: string;
};

export default function StudentsPanel() {
  const [students, setStudents] = useState<Student[]>([]);
  const [editing, setEditing] = useState<Student | null>(null);
  const [managingAccess, setManagingAccess] = useState<Student | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Student | null>(null);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const load = useCallback(async () => {
    const response = await fetch("/api/admin/students", { cache: "no-store" });
    const data = await response.json() as { students?: Student[]; error?: string };
    if (!response.ok) throw new Error(data.error || "تعذر تحميل الطلاب");
    setStudents(data.students ?? []);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch((error) => setMessage(error.message));
  }, [load]);
  const visibleStudents = useMemo(() => {
    const value = query.trim().toLocaleLowerCase("ar");
    if (!value) return students;
    return students.filter((student) => `${student.fullName} ${student.email} ${student.phone} ${student.faculty} ${student.university}`.toLocaleLowerCase("ar").includes(value));
  }, [query, students]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const response = await fetch("/api/admin/students", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...values, id: editing.id, active: values.active === "on" }) });
    const data = await response.json() as { error?: string };
    if (!response.ok) return setMessage(data.error || "تعذر حفظ بيانات الطالب");
    setEditing(null); setMessage("تم تحديث بيانات الطالب"); await load();
  }

  async function confirmRemove() {
    if (!pendingDelete) return;
    const id = pendingDelete.id;
    setPendingDelete(null);
    const response = await fetch("/api/admin/students", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    if (response.ok) await load(); else { const data = await response.json() as { error?: string }; setMessage(data.error || "تعذر حذف الطالب"); }
  }

  function exportCsv() {
    const columns = ["الاسم", "البريد الإلكتروني", "الموبايل", "السنة الجامعية", "الكلية", "الجامعة", "الحالة"];
    const rows = visibleStudents.map((student) => [student.fullName, student.email, student.phone, student.studyYear, student.faculty, student.university, student.active ? "نشط" : "موقوف"]);
    const csv = `\uFEFF${[columns, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `almansour-students-${new Date().toISOString().slice(0, 10)}.csv`; link.click();
    URL.revokeObjectURL(url);
  }

  return <section className="admin-section" id="students">
    <div className="admin-section-head"><div><small>{visibleStudents.length} من {students.length} طالب</small><h2>الطلاب المسجلون</h2></div><div className="admin-list-tools"><label><span className="sr-only">بحث في الطلاب</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="ابحث بالاسم أو البريد أو الجامعة" /></label><button type="button" onClick={exportCsv} disabled={!visibleStudents.length}>تصدير CSV</button></div></div>
    {message && <div className="admin-message">{message}</div>}
    <div className="admin-list">{visibleStudents.map((student) => <article key={student.id}>
      <div className={student.active ? "status live" : "status"}>{student.active ? "نشط" : "موقوف"}</div>
      <div className="admin-item-copy"><b>{student.fullName}</b><p>{student.email} · {student.phone} · الفرقة {student.studyYear} · {student.faculty} · {student.university}</p></div>
      <div className="admin-actions"><button onClick={() => setManagingAccess(student)}>الصلاحيات</button><button onClick={() => setEditing(student)}>تعديل</button><button className="danger" onClick={() => setPendingDelete(student)}>حذف</button></div>
    </article>)}{!visibleStudents.length && <p className="empty-admin-row">{students.length ? "لا توجد نتائج مطابقة للبحث." : "لا توجد حسابات طلاب حتى الآن."}</p>}</div>
    {editing && <AccessibleModal onClose={() => setEditing(null)} labelledBy="edit-student-title"><form onSubmit={save}>
      <div className="modal-head"><h2 id="edit-student-title">تعديل بيانات الطالب</h2><button type="button" onClick={() => setEditing(null)} aria-label="إغلاق نافذة التعديل">×</button></div>
      <label>الاسم<input name="fullName" minLength={5} maxLength={160} defaultValue={editing.fullName} required /></label>
      <label>الموبايل<input name="phone" pattern="01[0125][0-9]{8}" inputMode="numeric" dir="ltr" defaultValue={editing.phone} required /></label>
      <label>السنة الجامعية<select name="studyYear" defaultValue={editing.studyYear}>{studyYears.map(year=><option key={year} value={year}>الفرقة {year}</option>)}</select></label>
      <label>الكلية<input name="faculty" minLength={2} maxLength={180} defaultValue={editing.faculty} required /></label>
      <label>الجامعة<input name="university" minLength={2} maxLength={180} defaultValue={editing.university} required /></label>
      <label className="publish-check"><input type="checkbox" name="active" defaultChecked={editing.active} /> الحساب نشط</label>
      <button className="save-button" type="submit">حفظ التغييرات</button>
    </form></AccessibleModal>}
    {managingAccess && <StudentAccessModal student={managingAccess} onClose={() => setManagingAccess(null)} />}
    <ConfirmDialog
      open={Boolean(pendingDelete)}
      danger
      title="حذف حساب الطالب"
      message={pendingDelete ? `هل أنت متأكد من حذف حساب «${pendingDelete.fullName}» نهائيًا؟ لا يمكن التراجع عن هذا الإجراء.` : ""}
      confirmLabel="حذف الحساب"
      onConfirm={confirmRemove}
      onCancel={() => setPendingDelete(null)}
    />
  </section>;
}

const studyYears = [1, 2, 3, 4, 5, 6, 7];
function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
