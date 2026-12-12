import { SITE_URL } from "../seo.ts";

export function recruitmentPublicUrl(): URL | null {
  const configured = process.env.RECRUITMENT_PUBLIC_URL?.trim();
  if (!configured) return null;
  const url = new URL(configured);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("RECRUITMENT_PUBLIC_URL must use HTTP or HTTPS");
  }
  return new URL(url.origin);
}

export function isRecruitmentHost(host: string | null): boolean {
  const configured = recruitmentPublicUrl();
  return configured !== null && host?.toLowerCase() === configured.host;
}

export function recruitmentBasePath(onRecruitmentHost: boolean): string {
  return onRecruitmentHost ? "" : "/ambassadors/recruit";
}

export function recruitmentAbsoluteUrl(path: string): string {
  const configured = recruitmentPublicUrl();
  const clean = path.startsWith("/") ? path : "/" + path;
  if (configured) {
    return new URL(clean, configured.origin + "/").toString();
  }
  return new URL(
    "/ambassadors/recruit" + (clean === "/" ? "" : clean),
    SITE_URL + "/",
  ).toString();
}
