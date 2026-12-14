import { NextRequest, NextResponse } from "next/server";
import { isCampusHost, requestHost } from "./app/campus/public-url";
import { isRecruitmentHost } from "./app/recruitment/public-url";
import { SITE_URL } from "./app/seo";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const PRIVATE_RESPONSES = new Set([
  "/api/campus/report",
  "/api/admin/recruitment/export",
  "/api/admin/campus",
  "/api/teaching",
  "/control/ambassadors",
]);
const MAX_API_BODY_BYTES = 512 * 1024;
const RECRUITMENT_PAGES = new Set(["/", "/apply", "/activate", "/status"]);
const RECRUITMENT_PASSTHROUGH_PATHS = new Set([
  "/privacy",
  "/terms",
  "/api/health",
]);

export async function proxy(request: NextRequest) {
  const expectedHost = requestHost(request.headers);
  const recruitmentHost = isRecruitmentHost(expectedHost);
  const campusHost = !recruitmentHost && isCampusHost(expectedHost);

  if (
    !campusHost &&
    !recruitmentHost &&
    request.nextUrl.pathname !== "/" &&
    RECRUITMENT_PAGES.has(request.nextUrl.pathname)
  )
    return new NextResponse(null, { status: 404 });
  if (recruitmentHost) {
    const pathname = request.nextUrl.pathname;
    const isRecruitmentApi = pathname.startsWith("/api/recruitment/");
    const isAllowedPage =
      RECRUITMENT_PAGES.has(pathname) ||
      RECRUITMENT_PASSTHROUGH_PATHS.has(pathname);

    if (!isRecruitmentApi && !isAllowedPage) {
      if (!["GET", "HEAD"].includes(request.method)) {
        return new NextResponse(null, { status: 404 });
      }
      const target = new URL(SITE_URL);
      target.pathname = pathname;
      target.search = request.nextUrl.search;
      return NextResponse.redirect(target, 308);
    }

    if (pathname === "/activate" && ["GET", "HEAD"].includes(request.method)) {
      const destination = new URL("/ambassadors/recruit/activate", SITE_URL);
      destination.search = request.nextUrl.search;
      return NextResponse.redirect(destination, 307);
    }

    if (isAllowedPage && !["GET", "HEAD"].includes(request.method)) {
      return new NextResponse(null, { status: 405 });
    }
  }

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
    !recruitmentHost &&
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
  // Resolve before the root loading boundary streams a 200. Page and image
  // queries still independently enforce eligibility for every read.
  const match = /^\/instructors\/([^/]+)$/.exec(request.nextUrl.pathname);
  let missing = false;
  if (match && ["GET", "HEAD"].includes(request.method)) {
    let slug = "";
    try {
      slug = decodeURIComponent(match[1]);
    } catch {
      /* invalid path */
    }
    if (/^[a-z0-9ء-ي-]{2,96}$/.test(slug)) {
      const { getClient } = await import("./db");
      const [current] = await getClient()`select d.slug from teaching_slugs s
        join teaching_directory d using(teacher) where s.slug=${slug}`;
      if (current && current.slug !== slug) {
        const to = new URL("/instructors/" + current.slug, SITE_URL);
        for (const key of ["q", "field", "page"] as const) {
          const val = request.nextUrl.searchParams.get(key);
          if (val) to.searchParams.set(key, val.slice(0, 100));
        }
        if (request.nextUrl.searchParams.get("lang") === "en")
          to.searchParams.set("lang", "en");
        return NextResponse.redirect(to, {
          status: 307,
          headers: { "Cache-Control": "no-store" },
        });
      }
      missing = !current;
    } else missing = true;
  }
  // The page renders notFound() itself. An absolute rewrite here can send
  // HTTPS to the internal HTTP-only PM2 listener behind the TLS proxy.
  const response = NextResponse.next({
    request: { headers: requestHeaders },
    ...(missing ? { status: 404 } : {}),
  });
  if (missing) {
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Robots-Tag", "noindex");
  }
  response.headers.set("Content-Security-Policy", contentSecurityPolicy(nonce));
  if (PRIVATE_RESPONSES.has(request.nextUrl.pathname)) {
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    response.headers.set("X-Content-Type-Options", "nosniff");
  }
  return response;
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
