import { directory, filters } from "@/app/instructors/data";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json(
      await directory(filters(new URL(request.url).searchParams)),
      { headers },
    );
  } catch {
    return Response.json(
      { error: "Directory unavailable" },
      { status: 503, headers },
    );
  }
}
