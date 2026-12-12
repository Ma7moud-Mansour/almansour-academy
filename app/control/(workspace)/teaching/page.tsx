import { requireControlAdmin } from "../../control-access";
import Portal from "@/app/teaching/portal";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireControlAdmin(["super_admin"]);
  return <Portal actor={{ admin: admin.id }} q={await searchParams} />;
}
