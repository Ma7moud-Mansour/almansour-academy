export function campusPublicUrl() {
  const configured = process.env.CAMPUS_PUBLIC_URL?.trim();
  if (!configured) return null;
  const url = new URL(configured);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("CAMPUS_PUBLIC_URL must use HTTP or HTTPS");
  }
  return new URL(url.origin);
}

export function requestHost(headers: Pick<Headers, "get">) {
  const forwarded =
    process.env.TRUST_PROXY?.toLowerCase() === "true"
      ? headers.get("x-forwarded-host")?.split(",", 1)[0]?.trim()
      : null;
  return forwarded || headers.get("host");
}

export function isCampusHost(host: string | null) {
  const campus = campusPublicUrl();
  return campus !== null && host?.toLowerCase() === campus.host;
}
