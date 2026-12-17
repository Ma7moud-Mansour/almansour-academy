import { timed } from "../../performance";
import { sql } from "drizzle-orm";
import { getDb } from "../../../db";
export const dynamic="force-dynamic";
export async function GET(){
  const started=Date.now();
  try{await timed("db.health", async () => getDb().execute(sql`select 1`));return Response.json({status:"ok",database:"up",uptimeSeconds:Math.round(process.uptime()),responseMs:Date.now()-started},{headers:{"Cache-Control":"no-store"}});}
  catch{console.error("Health check failed");return Response.json({status:"degraded",database:"down",responseMs:Date.now()-started},{status:503,headers:{"Cache-Control":"no-store"}});}
}
