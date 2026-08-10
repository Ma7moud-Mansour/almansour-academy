import type { Metadata } from "next";
import AdminsPanel from "../../admins-panel";
import { requireControlAdmin } from "../../control-access";
import ControlPageHeader from "../../page-header";

export const metadata: Metadata = { title: "فريق الإدارة" };

export default async function ControlTeamPage() {
  await requireControlAdmin(["super_admin"]);
  return <>
    <ControlPageHeader eyebrow="المستخدمون" title="فريق الإدارة" description="أنشئ حسابات الإدارة والمحاضرين ومحرري المحتوى، وعدّل أدوارهم وحالة كل حساب." />
    <AdminsPanel />
  </>;
}
