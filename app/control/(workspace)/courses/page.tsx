import type { Metadata } from "next";
import CoursesPanel from "../../courses-panel";
import { learningTeam, requireControlAdmin } from "../../control-access";
import ControlPageHeader from "../../page-header";

export const metadata: Metadata = { title: "الكورسات والمحاضرات" };

export default async function ControlCoursesPage() {
  const admin = await requireControlAdmin(learningTeam);
  return <>
    <ControlPageHeader eyebrow="إدارة التعلم" title="الكورسات والمحاضرات" description="نظّم التصنيفات والكورسات والوحدات والمحاضرات، واضبط الأسعار والخصومات وحالة النشر." />
    <CoursesPanel role={admin.role} />
  </>;
}
