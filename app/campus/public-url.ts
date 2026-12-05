export function campusPublicUrl() {
  const configured = process.env.CAMPUS_PUBLIC_URL?.trim();
  if (!configured) return null;
  const url = new URL(configured);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("CAMPUS_PUBLIC_URL must use HTTP or HTTPS");
  }
  return new URL(url.origin);
}
