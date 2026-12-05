import { NextRequest, NextResponse } from "next/server";
import { campusPublicUrl } from "./app/campus/public-url";
import { SITE_URL } from "./app/seo";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const MAX_API_BODY_BYTES = 512 * 1024;

export function proxy(request: NextRequest) {
  const trustProxy = process.env.TRUST_PROXY?.toLowerCase() === "true";
  const expectedHost =
    (trustProxy
      ? firstHeaderValue(request.headers.get("x-forwarded-host"))
      : null) || request.headers.get("host");
  const campusUrl = campusPublicUrl();
  const campusHost = Boolean(
    campusUrl && expectedHost?.toLowerCase() === campusUrl.host,
  );
  if (campusHost && request.nextUrl.pathname !== "/") {
    if (!["GET", "HEAD"].includes(request.method))
      return new NextResponse(null, { status: 404 });
    const target = new URL(SITE_URL);
    target.pathname = request.nextUrl.pathname;
    target.search = request.nextUrl.search;
    return NextResponse.redirect(target, 308);
  }
  if (campusHost && !["GET", "HEAD"].includes(request.method))
    return new NextResponse(null, { status: 405 });
  const referral = request.nextUrl.searchParams.get("ref");
  const course = /^\/courses\/([^/]+)$/.exec(request.nextUrl.pathname);
  if (
    !campusHost &&
    request.method === "GET" &&
    referral &&
    (request.nextUrl.pathname === "/" || course)
  ) {
    const link = new URL("/api/campus/ref", request.url);
    link.searchParams.set("code", referral);
    if (course) link.searchParams.set("course", decodeURIComponent(course[1]));
    return NextResponse.redirect(link, {
      status: 307,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (
    request.nextUrl.pathname.startsWith("/api/") &&
    UNSAFE_METHODS.has(request.method)
  ) {
    const contentLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_API_BODY_BYTES) {
      return NextResponse.json(
        { error: "حجم الطلب أكبر من المسموح" },
        { status: 413 },
      );
    }
    if (request.headers.get("sec-fetch-site") === "cross-site")
      return forbidden();

    const source =
      request.headers.get("origin") || request.headers.get("referer");
    if (source && expectedHost) {
      try {
        if (new URL(source).host.toLowerCase() !== expectedHost.toLowerCase())
          return forbidden();
      } catch {
        return forbidden();
      }
    }
  }

  const nonce = btoa(crypto.randomUUID());
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  const options = { request: { headers: requestHeaders } };
  const destination = request.nextUrl.clone();
  destination.pathname = "/ambassadors";
  const response = campusHost
    ? NextResponse.rewrite(destination, options)
    : NextResponse.next(options);
  response.headers.set("Content-Security-Policy", contentSecurityPolicy(nonce));
  return response;
}

function firstHeaderValue(value: string | null) {
  return value?.split(",", 1)[0]?.trim() || null;
}

function forbidden() {
  return NextResponse.json(
    { error: "تم رفض الطلب لأسباب أمنية" },
    { status: 403 },
  );
}

function contentSecurityPolicy(nonce: string) {
  const development = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "frame-src https:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    `connect-src 'self'${development ? " ws: wss:" : ""}`,
    "worker-src 'self' blob:",
    ...(development ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export const config = {
  matcher:
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff|woff2)$).*)",
};
