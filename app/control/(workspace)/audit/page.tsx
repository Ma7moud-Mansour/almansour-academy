import type { Metadata } from "next";
import AuditPanel from "../../audit-panel";
import { platformManagers, requireControlAdmin } from "../../control-access";
import ControlPageHeader from "../../page-header";

export const metadata: Metadata = { title: "سجل العمليات" };

export default async function ControlAuditPage() {
  const admin = await requireControlAdmin(platformManagers);
  return (
    <>
      <ControlPageHeader
        eyebrow="النظام"
        title="سجل العمليات"
        description="تابع التغييرات الحساسة التي نفذها فريق الإدارة واعرف وقت وصاحب كل عملية."
      />
      <AuditPanel teaching={admin.role === "super_admin"} />
    </>
  );
}
