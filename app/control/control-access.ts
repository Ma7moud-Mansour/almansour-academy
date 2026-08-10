import { notFound, redirect } from "next/navigation";
import { getAdmin, type AdminRole } from "../admin-auth";

export const platformManagers: AdminRole[] = ["super_admin", "admin"];
export const learningTeam: AdminRole[] = ["super_admin", "admin", "instructor", "content_editor"];
export const graders: AdminRole[] = ["super_admin", "admin", "instructor"];
export const publicContentTeam: AdminRole[] = ["super_admin", "admin", "content_editor"];

export async function requireControlAdmin(allowed?: AdminRole[]) {
  const admin = await getAdmin();
  if (!admin) redirect("/control/login");
  if (allowed && !allowed.includes(admin.role)) notFound();
  return admin;
}
