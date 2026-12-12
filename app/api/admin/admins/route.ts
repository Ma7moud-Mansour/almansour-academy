import { asc,eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { admins } from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { writeAudit } from "../../../audit";
import { hashPassword } from "../../../student-auth";
import { enforceAccountLimit } from "../../../rate-limit";

async function requireAdminWrite() {
  const auth = await requireApiAdmin(["super_admin"]);
  if (auth instanceof Response) return auth;
  return enforceAccountLimit("admin-write", String(auth.id), 30) ?? auth;
}
const roles=new Set(["super_admin","admin","instructor","content_editor"]);
export async function GET(){const auth=await requireApiAdmin(["super_admin"]);if(auth instanceof Response)return auth;const items=await getDb().select({id:admins.id,fullName:admins.fullName,email:admins.email,phone:admins.phone,role:admins.role,active:admins.active,lastLoginAt:admins.lastLoginAt,createdAt:admins.createdAt}).from(admins).orderBy(asc(admins.id));return Response.json({items});}
export async function POST(request:Request){const auth=await requireAdminWrite();if(auth instanceof Response)return auth;try{const body=await request.json() as Record<string,unknown>,fullName=text(body.fullName),email=text(body.email).toLowerCase(),password=String(body.password??""),role=text(body.role);if(fullName.length<3||!email.includes("@")||password.length<12||!roles.has(role))return invalid();const passwordData=await hashPassword(password);const [item]=await getDb().insert(admins).values({fullName,email,phone:text(body.phone)||null,role:role as "super_admin"|"admin"|"instructor"|"content_editor",passwordHash:passwordData.hash,passwordSalt:passwordData.salt}).returning({id:admins.id});await writeAudit(auth.id,"create","admin",item.id,{role});return Response.json({item},{status:201});}catch(cause){console.error("Create admin failed",cause);return Response.json({error:"تعذر إنشاء الحساب، تأكد أن البريد غير مستخدم"},{status:409});}}
export async function PUT(request:Request){const auth=await requireAdminWrite();if(auth instanceof Response)return auth;const body=await request.json() as Record<string,unknown>,id=Number(body.id),role=text(body.role),password=String(body.password??"");if(!Number.isInteger(id)||id<1||!roles.has(role)||text(body.fullName).length<3||id===auth.id&&(body.active!==true||role!=="super_admin"))return invalid();const values:{fullName:string;phone:string|null;role:"super_admin"|"admin"|"instructor"|"content_editor";active:boolean;updatedAt:Date;passwordHash?:string;passwordSalt?:string}={fullName:text(body.fullName),phone:text(body.phone)||null,role:role as "super_admin"|"admin"|"instructor"|"content_editor",active:body.active===true,updatedAt:new Date()};if(password){if(password.length<12)return invalid();const passwordData=await hashPassword(password);values.passwordHash=passwordData.hash;values.passwordSalt=passwordData.salt;}const [updated]=await getDb().update(admins).set(values).where(eq(admins.id,id)).returning({id:admins.id});if(!updated)return notFound();await writeAudit(auth.id,"update","admin",id,{role,active:values.active,passwordChanged:Boolean(password)});return Response.json({ok:true});}
export async function DELETE(request:Request){const auth=await requireAdminWrite();if(auth instanceof Response)return auth;const body=await request.json() as {id?:number};if(!body.id||body.id===auth.id)return invalid();const [deleted]=await getDb().delete(admins).where(eq(admins.id,body.id)).returning({id:admins.id});if(!deleted)return notFound();await writeAudit(auth.id,"delete","admin",body.id);return Response.json({ok:true});}
function text(value:unknown){return String(value??"").trim();}function invalid(){return Response.json({error:"بيانات حساب الإدارة غير صحيحة، وكلمة المرور 12 حرفًا على الأقل"},{status:400});}
function notFound(){return Response.json({error:"حساب الإدارة غير موجود"},{status:404});}
