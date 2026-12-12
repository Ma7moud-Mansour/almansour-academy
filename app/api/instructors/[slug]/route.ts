import { publicDetail } from "@/app/instructors/data";
export const dynamic = "force-dynamic";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const data = await publicDetail((await params).slug);
    return data
      ? Response.json(data, { headers })
      : new Response(null, { status: 404, headers });
  } catch {
    return Response.json(
      { error: "Profile unavailable" },
      { status: 503, headers },
    );
  }
}
