import Image from "next/image";
import Link from "next/link";
import type { CurrentStudent } from "./student-session";

export default function StudentHeader({ student }: { student: CurrentStudent }) {
  return <header className="student-header">
    <nav className="container">
      <Link href="/" className="student-header-brand"><Image src="/almansour-logo.png" alt="المنصور" width={170} height={58} /></Link>
      <div className="student-header-links"><Link href="/courses">الكورسات</Link><Link href="/dashboard">كورساتي</Link><Link href="/results">نتائجي</Link><span>أهلاً، {student.fullName.split(/\s+/)[0]}</span><form action="/api/auth/signout" method="post"><button type="submit">تسجيل الخروج</button></form></div>
    </nav>
  </header>;
}
