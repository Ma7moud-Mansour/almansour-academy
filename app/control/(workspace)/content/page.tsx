import type { Metadata } from "next";
import AdminPanel from "../../panel";
import { publicContentTeam, requireControlAdmin } from "../../control-access";
import ControlPageHeader from "../../page-header";

export const metadata: Metadata = { title: "محتوى الموقع" };

export default async function ControlContentPage() {
  await requireControlAdmin(publicContentTeam);
  return <>
    <ControlPageHeader eyebrow="التواصل والموقع" title="محتوى الموقع" description="تحكم في آراء الطلاب والأسئلة الشائعة التي تظهر في الصفحات العامة للمنصة." />
    <AdminPanel />
  </>;
}
