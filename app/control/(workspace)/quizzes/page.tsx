import type { Metadata } from "next";
import QuizzesPanel from "../../quizzes-panel";
import { learningTeam, requireControlAdmin } from "../../control-access";
import ControlPageHeader from "../../page-header";

export const metadata: Metadata = { title: "الاختبارات" };

export default async function ControlQuizzesPage() {
  await requireControlAdmin(learningTeam);
  return <>
    <ControlPageHeader eyebrow="إدارة التعلم" title="الاختبارات" description="جهّز اختبارات الكورسات، حدّد الوقت ونسبة النجاح وعدد المحاولات، ثم انشرها للطلاب." />
    <QuizzesPanel />
  </>;
}
