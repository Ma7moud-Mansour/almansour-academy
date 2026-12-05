import { getClient } from "@/db";
import { getStudent } from "@/app/student-session";
import { getAdmin } from "@/app/admin-auth";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id))
    return new Response(null, { status: 404 });
  const [s, a] = await Promise.all([getStudent(), getAdmin()]);
  const manager = Boolean(a && ["admin", "super_admin"].includes(a.role));
  const [row] =
    await getClient()`select m.data,m.mime from campus_media m where m.id=${id} and (${manager} or
    (exists(select 1 from campus_profiles where student_id=${s?.id ?? 0} and status='active') and exists(select 1 from campus_assets where published and url=${"/api/campus/media/" + id})))`;
  if (!row) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(row.data, "base64")), {
    headers: {
      "Content-Type": row.mime,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
