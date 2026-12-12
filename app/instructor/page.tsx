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
  const student = await getStudent();
  return (
    <InvitationGate>
      {student ? (
        <>
          <StudentHeader student={student} />
          <main className="campus-main">
            <Portal actor={{ student: student.id }} q={await searchParams} />
          </main>
        </>
      ) : (
        <main className="container" style={{ paddingBlock: 80 }}>
          <h1>مساحة المحاضر</h1>
          <p>
            لو دي أول مرة، افتح رابط دعوة التدريس اللي وصلك على بريدك
            الإلكتروني.
          </p>
          <Link href="/signin?next=/instructor">تسجيل الدخول للمحاضرين</Link>
        </main>
      )}
    </InvitationGate>
  );
}
