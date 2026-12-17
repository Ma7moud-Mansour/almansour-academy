import { markRole } from "../performance";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { getAdmin, type AdminRole } from "../admin-auth";

export const platformManagers: AdminRole[] = ["super_admin", "admin"];
export const learningTeam: AdminRole[] = ["super_admin", "admin", "instructor", "content_editor"];
export const graders: AdminRole[] = ["super_admin", "admin", "instructor"];
export const publicContentTeam: AdminRole[] = ["super_admin", "admin", "content_editor"];

// Layout and page share one lookup only within the current server render.
const currentAdmin = cache(getAdmin);

export async function requireControlAdmin(allowed?: AdminRole[]) {
  const admin = await currentAdmin();
  if (!admin) redirect("/control/login");
  if (allowed && !allowed.includes(admin.role)) notFound();
  markRole(admin.role === "instructor" ? "instructor" : "admin");
  return admin;
}
