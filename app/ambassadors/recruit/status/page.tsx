import type { Metadata } from "next";
import { headers } from "next/headers";
import { requestHost } from "@/app/campus/public-url";
import {
  isRecruitmentHost,
  recruitmentBasePath,
} from "@/app/recruitment/public-url";
import { RecruitmentShell } from "@/app/recruitment/shell";
import type { RecruitmentLang } from "@/app/recruitment/constants";
import { SITE_URL } from "@/app/seo";
import StatusChecker from "./status-checker";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "متابعة حالة طلب السفير | Application Status — El Mansour Academy",
  robots: { index: false, follow: false },
};

export default async function RecruitmentStatusPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const query = await searchParams;
  const lang: RecruitmentLang = query.lang === "en" ? "en" : "ar";
  const initialToken =
    typeof query.token === "string" ? query.token.slice(0, 128) : "";

  const host = requestHost(await headers());
  const onRecruitmentHost = isRecruitmentHost(host);
  const basePath = recruitmentBasePath(onRecruitmentHost);
  const academyOrigin = onRecruitmentHost ? SITE_URL : "";

  return (
    <RecruitmentShell
      lang={lang}
      currentPath={`${basePath}/status?token=${encodeURIComponent(initialToken)}`}
      basePath={basePath}
      onRecruitmentHost={onRecruitmentHost}
    >
      <div className="recruit-wrap recruit-form-shell">
        <StatusChecker
          lang={lang}
          initialToken={initialToken}
          academyOrigin={academyOrigin}
        />
      </div>
    </RecruitmentShell>
  );
}
