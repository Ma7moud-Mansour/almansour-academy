import { currentInstructor } from "../teaching/session";
import BrandLogo from "../brand-logo";
import InvitationGate from "./invitation";
import Link from "next/link";
import { getStudent } from "../student-session";
import StudentHeader from "../student-header";
import Portal from "../teaching/portal";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const instructor = await currentInstructor();
  const student = instructor ? null : await getStudent();
  return (
    <InvitationGate>
      {instructor ? (
        <main className="campus-main">
          <header className="campus-actions" dir="rtl">
            <Link href="/">أكاديمية المنصور</Link>
            <strong>{instructor.name}</strong>
            <form method="post" action="/api/auth/signout">
              <button className="campus-btn">تسجيل الخروج</button>
            </form>
          </header>
          <Portal
            actor={{ instructor: instructor.id }}
            q={await searchParams}
          />
        </main>
      ) : student ? (
        <>
          <StudentHeader student={student} />
          <main className="campus-main">
            <Portal actor={{ student: student.id }} q={await searchParams} />
          </main>
        </>
      ) : (
        <main className="container" style={{ paddingBlock: 48, maxWidth: 680 }}>
          <Link href="/">
            <BrandLogo />
          </Link>
          <section className="student-empty">
            <h1>مساحة المحاضر</h1>
            <p>
              لو دي أول مرة، افتح رابط دعوة التدريس اللي وصلك على بريدك
              الإلكتروني.
            </p>
            <Link href="/signin?next=/instructor">تسجيل الدخول للمحاضرين</Link>
          </section>
        </main>
      )}
    </InvitationGate>
  );
}
