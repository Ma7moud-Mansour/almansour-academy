import { getPublicProgramSettings } from "@/app/recruitment/service";
import { recruitmentErrorResponse } from "@/app/recruitment/http";

export async function GET() {
  try {
    const settings = await getPublicProgramSettings();
    return Response.json(
      {
        ok: true,
        settings: {
          applicationsOpen: settings.applicationsOpen,
          responseTimeAr: settings.responseTimeAr,
          responseTimeEn: settings.responseTimeEn,
          showCommissionRatesPublic: settings.showCommissionRatesPublic,
          showCertificatesPublic: settings.showCertificatesPublic,
          showRewardsPublic: settings.showRewardsPublic,
          faqCommissionsAr: settings.faqCommissionsAr,
          faqCommissionsEn: settings.faqCommissionsEn,
          faqPayoutsAr: settings.faqPayoutsAr,
          faqPayoutsEn: settings.faqPayoutsEn,
          privacyNoticeVersion: settings.privacyNoticeVersion,
          programTermsVersion: settings.programTermsVersion,
        },
      },
      { headers: { "Cache-Control": "public, max-age=60" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
