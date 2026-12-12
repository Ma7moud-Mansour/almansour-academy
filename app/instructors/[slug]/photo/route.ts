import { getClient } from "@/db";
export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params,
    q = new URL(request.url).searchParams,
    sql = getClient();
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const version = q.get("v") || "";
  if (!/^[1-9]\d{0,9}$/.test(version) || !/^[a-z0-9ء-ي-]{2,96}$/.test(slug))
    return new Response(null, { status: 404, headers });
  const [image] =
    await sql`select ${q.get("size") === "small" ? sql`p.thumb` : sql`p.large`} bytes
 from teaching_directory d join teaching_portraits p on p.id=d.portrait and p.teacher=d.teacher
 where d.slug=${slug} and p.id::text=${version}`;
  if (!image) return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(image.bytes), {
    headers: { ...headers, "Content-Type": "image/webp" },
  });
}
