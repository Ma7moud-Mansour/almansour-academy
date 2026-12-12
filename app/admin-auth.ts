import {secretFor, proof} from "./teaching/mfa";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "../db";
import { adminSessions, admins } from "../db/schema";
import { hashToken } from "./student-auth";
export type AdminRole="super_admin"|"admin"|"instructor"|"content_editor";

export async function getAdmin() {
  const token = (await cookies()).get("admin_session")?.value;
  if (!token) return null;
  const tokenHash = await hashToken(token);
  const [admin] = await getDb()
    .select({ id: admins.id, fullName: admins.fullName, email: admins.email, role: admins.role })
    .from(adminSessions)
    .innerJoin(admins, eq(adminSessions.adminId, admins.id))
    .where(and(eq(adminSessions.tokenHash, tokenHash), gt(adminSessions.expiresAt, new Date()), eq(admins.active, true)))
    .limit(1);
  if(admin?.role==="super_admin"){
    const key=secretFor(admin.email);
    if(key ? (await cookies()).get("admin_factor")?.value!==proof(key,token) : process.env.NODE_ENV==="production")return null;
  }
  return admin ?? null;
}

export async function requireApiAdmin(allowed:AdminRole[]=["super_admin","admin"]) {
  const admin = await getAdmin();
  if (!admin) return Response.json({ error: "غير مصرح لك بتنفيذ هذا الإجراء" }, { status: 401 });
  if(!allowed.includes(admin.role))return Response.json({error:"ليس لديك صلاحية لتنفيذ هذا الإجراء"},{status:403});
  return admin;
}
