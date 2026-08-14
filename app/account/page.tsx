import { redirect } from "next/navigation";
import AccountForm from "../account-form";
import StudentHeader from "../student-header";
import { getStudent } from "../student-session";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const student = await getStudent();
  if (!student) redirect("/signin");

  return <main className="student-area account-page" dir="rtl">
    <StudentHeader student={student} />
    <section className="account-hero container">
      <div><span>حساب الطالب</span><h1>إعدادات حسابي</h1><p>حدّث بيانات الدراسة والأمان من مكان واحد.</p></div>
      <aside><b>{student.fullName}</b><span dir="ltr">{student.email}</span><small>✓ بريد إلكتروني موثّق</small></aside>
    </section>
    <AccountForm student={student} />
  </main>;
}
