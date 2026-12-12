import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requestHost } from "@/app/campus/public-url";
import {
  isRecruitmentHost,
  recruitmentBasePath,
} from "@/app/recruitment/public-url";
import { lookupActivationInvitation } from "@/app/recruitment/service";
import { RecruitmentShell } from "@/app/recruitment/shell";
import type { RecruitmentLang } from "@/app/recruitment/constants";
import { SITE_URL } from "@/app/seo";
import ActivationForm from "./activation-form";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "تفعيل حساب السفير | Activate Ambassador Account — El Mansour Academy",
  robots: { index: false, follow: false },
};

export default async function RecruitmentActivatePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const query = await searchParams;
  const lang: RecruitmentLang = query.lang === "en" ? "en" : "ar";
  const token =
    typeof query.token === "string" ? query.token.slice(0, 128) : "";

  const host = requestHost(await headers());
  const onRecruitmentHost = isRecruitmentHost(host);
  if (onRecruitmentHost)
    redirect(
      `${SITE_URL}/ambassadors/recruit/activate?token=${encodeURIComponent(token)}&lang=${lang}`,
    );
  const basePath = recruitmentBasePath(onRecruitmentHost);
  const academyOrigin = onRecruitmentHost ? SITE_URL : "";

  const invitation = token
    ? await lookupActivationInvitation(token).catch(() => null)
    : null;

  return (
    <RecruitmentShell
      lang={lang}
      currentPath={`${basePath}/activate?token=${encodeURIComponent(token)}`}
      basePath={basePath}
      onRecruitmentHost={onRecruitmentHost}
    >
      <div className="recruit-wrap recruit-form-shell">
        <ActivationForm
          lang={lang}
          token={token}
          invitation={
            invitation
              ? {
                  ...invitation,
                  expiresAt:
                    invitation.expiresAt instanceof Date
                      ? invitation.expiresAt.toISOString()
                      : String(invitation.expiresAt),
                }
              : null
          }
          academyOrigin={academyOrigin}
        />
      </div>
    </RecruitmentShell>
  );
}
