import type { Metadata } from "next";
import AnnouncementsPanel from "../../announcements-panel";
import { learningTeam, requireControlAdmin } from "../../control-access";
import ControlPageHeader from "../../page-header";

export const metadata: Metadata = { title: "الإعلانات" };

export default async function ControlAnnouncementsPage() {
  const admin = await requireControlAdmin(learningTeam);
  return <>
    <ControlPageHeader eyebrow="التواصل" title="الإعلانات" description="انشر تنبيهًا عامًا أو إعلانًا مرتبطًا بكورس محدد، وتحكم في ظهوره للطلاب." />
    <AnnouncementsPanel role={admin.role} />
  </>;
}
