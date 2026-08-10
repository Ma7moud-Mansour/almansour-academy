import type { Metadata } from "next";
import StudentsPanel from "../../students-panel";
import { platformManagers, requireControlAdmin } from "../../control-access";
import ControlPageHeader from "../../page-header";

export const metadata: Metadata = { title: "الطلاب والاشتراكات" };

export default async function ControlStudentsPage() {
  await requireControlAdmin(platformManagers);
  return <>
    <ControlPageHeader eyebrow="المستخدمون" title="الطلاب والاشتراكات" description="راجع حسابات الطلاب، فعّل أو أوقف الحساب، وامنح صلاحية الوصول إلى الكورسات أو اسحبها." />
    <StudentsPanel />
  </>;
}
