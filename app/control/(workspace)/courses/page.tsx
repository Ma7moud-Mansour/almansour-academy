import type { Metadata } from "next";
import CoursesPanel from "../../courses-panel";
import { learningTeam, requireControlAdmin } from "../../control-access";
import ControlPageHeader from "../../page-header";
import { getClient } from "@/db";

export const metadata: Metadata = { title: "الكورسات والمحاضرات" };

export default async function ControlCoursesPage() {
  const admin = await requireControlAdmin(learningTeam);
  const [policy] = await getClient()`select price from campus_settings`;
  return <>
    <ControlPageHeader eyebrow="إدارة التعلم" title="الكورسات والمحاضرات" description="نظّم التصنيفات والكورسات والوحدات والمحاضرات، واضبط الأسعار والخصومات وحالة النشر." />
    <datalist id="semester-price"><option value={policy.price / 100}>سعر الفصل الدراسي</option></datalist>
    <CoursesPanel role={admin.role} />
  </>;
}
