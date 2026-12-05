import { NextRequest, NextResponse } from "next/server";
import { getClient } from "@/db";
import { enforceRateLimit } from "@/app/rate-limit";
export async function GET(request: NextRequest) {
  const path = request.nextUrl.searchParams.get("course") ?? "";
  const response = NextResponse.redirect(
    new URL(path ? "/courses/" + encodeURIComponent(path) : "/", request.url),
    303,
  );
  response.headers.set("Cache-Control", "private, no-store");
  const code = request.nextUrl.searchParams.get("code")?.toUpperCase();
  if (!code || !/^[A-Z0-9_-]{3,32}$/.test(code)) return response;
  if (enforceRateLimit(request, "campus-click", "", 240, 60000))
    return response;
  const [click] =
    await getClient()`insert into campus_clicks(ambassador_id,expires)
    select p.student_id,now()+k.attribution_days*interval '1 day' from campus_profiles p cross join campus_settings k
    where code=${code} and status='active' and enabled and (expires is null or expires>now()) returning id,expires`;
  if (click)
    response.cookies.set("campus_click", click.id, {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax",
      path: "/",
      expires: click.expires,
    });
  return response;
}
