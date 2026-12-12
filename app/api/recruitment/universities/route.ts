import { listUniversities } from "@/app/recruitment/service";
import { recruitmentErrorResponse } from "@/app/recruitment/http";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") ?? "";
    const universities = await listUniversities({
      search,
      includeInactive: false,
    });
    return Response.json(
      { ok: true, universities },
      { headers: { "Cache-Control": "public, max-age=120" } },
    );
  } catch (error) {
    return recruitmentErrorResponse(error);
  }
}
