import type { Metadata } from "next";
import AssignmentsPanel from "../../assignments-panel";
import { learningTeam, requireControlAdmin } from "../../control-access";
import ControlPageHeader from "../../page-header";

export const metadata: Metadata = { title: "الواجبات" };

export default async function ControlAssignmentsPage() {
  await requireControlAdmin(learningTeam);
  return <>
    <ControlPageHeader eyebrow="إدارة التعلم" title="الواجبات" description="أنشئ واجبات بعدد غير محدود من الأسئلة وحدد المواعيد والدرجات والمحاولات لكل كورس أو محاضرة." />
    <AssignmentsPanel />
  </>;
}
