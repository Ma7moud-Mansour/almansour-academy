import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { admins, auditLogs } from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
export const dynamic="force-dynamic";
export async function GET(){
  const auth=await requireApiAdmin();if(auth instanceof Response)return auth;
  const items=await getDb().select({id:auditLogs.id,adminName:admins.fullName,action:auditLogs.action,entityType:auditLogs.entityType,entityId:auditLogs.entityId,metadata:auditLogs.metadata,createdAt:auditLogs.createdAt}).from(auditLogs).leftJoin(admins,eq(auditLogs.adminId,admins.id)).orderBy(desc(auditLogs.createdAt)).limit(200);
  return Response.json({items},{headers:{"Cache-Control":"no-store"}});
}
