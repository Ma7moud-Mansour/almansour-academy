import { enforceRateLimit } from "@/app/rate-limit";
import {
  readRecruitmentJson,
  recruitmentErrorResponse,
} from "@/app/recruitment/http";
import { verifyApplicationStatusByToken } from "@/app/recruitment/service";

export async function POST(request: Request) {
  const limited = enforceRateLimit(
    request,
    "recruitment-status",
    "verify",
    20,
    60 * 1000,
  );
  if (limited) return limited;

  try {
    const body = await readRecruitmentJson(request);
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const record = await verifyApplicationStatusByToken(token);
    if (!record) {
      return Response.json(
        {
          ok: false,
          error:
            "Verification token not recognized. Please use the private status link sent to your email.",
        },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
    return Response.json(
      { ok: true, application: record },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
