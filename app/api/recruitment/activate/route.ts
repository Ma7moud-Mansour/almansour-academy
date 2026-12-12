import { cookies } from "next/headers";
import { getClient } from "@/db";
import { clientIp, enforceRateLimit } from "@/app/rate-limit";
import {
  readRecruitmentJson,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import {
  completeAccountActivation,
  lookupActivationInvitation,
} from "@/app/recruitment/service";

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    request,
    "recruitment-activate",
    "activate",
    10,
    10 * 60 * 1000,
  );
  if (limited) return limited;

  try {
    const body = await readRecruitmentJson(request);
    const token = typeof body.token === "string" ? body.token.trim() : "";

    if (body.mode === "lookup") {
      const invitation = await lookupActivationInvitation(token);
      if (!invitation) {
        return Response.json(
          { ok: false, error: "Activation link not found." },
          { status: 404, headers: { "Cache-Control": "no-store" } },
        );
      }
      return Response.json(
        { ok: true, invitation },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const password = typeof body.password === "string" ? body.password : "";
    const result = await getClient().begin((tx) =>
      completeAccountActivation(tx, token, password, {
        ipAddress: clientIp(request),
        userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
      }),
    );

    (await cookies()).delete("instructor_session");
    (await cookies()).set("student_session", result.sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: result.sessionExpires,
    });

    return Response.json(
      {
        ok: true,
        promoCode: result.promoCode,
        ambassadorUid: result.ambassadorUid,
        redirectUrl: "/ambassador/dashboard",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
