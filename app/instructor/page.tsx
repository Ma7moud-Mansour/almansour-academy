import Link from "next/link";
import { getStudent } from "../student-session";
import StudentHeader from "../student-header";
import Portal from "../teaching/portal";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const student = await getStudent();
  if (!student)
    return (
      <main className="container" style={{ paddingBlock: 80 }}>
        <h1>مساحة المحاضر</h1>
        <p>
          ادخل بالبريد المسجل في الدعوة ثم افتح رابط الدعوة مرة أخرى لقبول
          الاتفاق.
        </p>
        <Link href="/signin">تسجيل الدخول</Link> ·{" "}
        <Link href="/signup">إنشاء حساب طالب</Link>
      </main>
    );
  return (
    <>
      <StudentHeader student={student} />
      <main className="campus-main">
        <Portal actor={{ student: student.id }} q={await searchParams} />
      </main>
    </>
  );
}
