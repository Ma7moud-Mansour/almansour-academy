import type { Metadata } from "next";
import ReviewsPanel from "../../reviews-panel";
import { publicContentTeam, requireControlAdmin } from "../../control-access";
import ControlPageHeader from "../../page-header";

export const metadata: Metadata = { title: "تقييمات الكورسات" };

export default async function ControlReviewsPage() {
  await requireControlAdmin(publicContentTeam);
  return <>
    <ControlPageHeader eyebrow="التواصل والموقع" title="تقييمات الكورسات" description="راجع تقييمات الطلاب قبل ظهورها للعامة، ثم وافق عليها أو ارفضها." />
    <ReviewsPanel />
  </>;
}
