import type { Metadata } from "next";
import GradingPanel from "../../grading-panel";
import { graders, requireControlAdmin } from "../../control-access";
import ControlPageHeader from "../../page-header";

export const metadata: Metadata = { title: "التصحيح والنتائج" };

export default async function ControlGradingPage() {
  await requireControlAdmin(graders);
  return <>
    <ControlPageHeader eyebrow="التقييم" title="التصحيح والنتائج" description="راجع محاولات الطلاب والأسئلة المقالية، امنح الدرجات، وتابع نتيجة كل محاولة." />
    <GradingPanel />
  </>;
}
