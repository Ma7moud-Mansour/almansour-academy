import type { Metadata } from "next";
import { headers } from "next/headers";
import { requestHost } from "@/app/campus/public-url";
import {
  isRecruitmentHost,
  recruitmentBasePath,
} from "@/app/recruitment/public-url";
import {
  getPublicProgramSettings,
  listUniversities,
} from "@/app/recruitment/service";
import { RecruitmentShell } from "@/app/recruitment/shell";
import type { RecruitmentLang } from "@/app/recruitment/constants";
import { SITE_URL } from "@/app/seo";
import ApplicationWizard from "./application-wizard";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "تقديم طلب سفير جامعي | Apply — El Mansour Campus Ambassadors",
  description:
    "استمارة التقديم الرسمية لبرنامج سفراء أكاديمية المنصور في الجامعات المصرية.",
};

export default async function RecruitmentApplyPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const query = await searchParams;
  const lang: RecruitmentLang = query.lang === "en" ? "en" : "ar";
  const host = requestHost(await headers());
  const onRecruitmentHost = isRecruitmentHost(host);
  const basePath = recruitmentBasePath(onRecruitmentHost);
  const academyOrigin = onRecruitmentHost ? SITE_URL : "";

  const [settings, universities] = await Promise.all([
    getPublicProgramSettings().catch(() => ({
      applicationsOpen: true,
      responseTimeAr: null,
      responseTimeEn: null,
      showCommissionRatesPublic: false,
      showCertificatesPublic: false,
      showRewardsPublic: false,
      faqCommissionsAr: null,
      faqCommissionsEn: null,
      faqPayoutsAr: null,
      faqPayoutsEn: null,
      privacyNoticeVersion: "2026-v1",
      programTermsVersion: "2026-v1",
      dataRetentionDays: 365,
    })),
    listUniversities({ includeInactive: false }).catch(() => []),
  ]);

  return (
    <RecruitmentShell
      lang={lang}
      currentPath={`${basePath}/apply`}
      basePath={basePath}
      onRecruitmentHost={onRecruitmentHost}
    >
      <div className="recruit-wrap recruit-form-shell">
        <ApplicationWizard
          lang={lang}
          universities={universities}
          applicationsOpen={settings.applicationsOpen}
          basePath={basePath}
          academyOrigin={academyOrigin}
        />
      </div>
    </RecruitmentShell>
  );
}
