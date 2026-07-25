import { getDb } from "../db";
import { auditLogs } from "../db/schema";
export async function writeAudit(adminId:number,action:string,entityType:string,entityId:number|string|null,metadata:Record<string,unknown>={}){
  await getDb().insert(auditLogs).values({adminId,action,entityType,entityId:entityId===null?null:String(entityId),metadata});
}
