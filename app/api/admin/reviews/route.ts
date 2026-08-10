import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { courseReviews, courses, students } from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { writeAudit } from "../../../audit";

export const dynamic="force-dynamic";

export async function GET(){
  const auth=await requireApiAdmin(["super_admin","admin","content_editor"]);if(auth instanceof Response)return auth;
  const items=await getDb().select({id:courseReviews.id,courseId:courseReviews.courseId,courseTitle:courses.title,studentName:students.fullName,studentEmail:students.email,rating:courseReviews.rating,comment:courseReviews.comment,status:courseReviews.status,createdAt:courseReviews.createdAt})
    .from(courseReviews).innerJoin(courses,eq(courseReviews.courseId,courses.id)).innerJoin(students,eq(courseReviews.studentId,students.id)).orderBy(desc(courseReviews.createdAt));
  return Response.json({items});
}
export async function PUT(request:Request){
  const auth=await requireApiAdmin(["super_admin","admin","content_editor"]);if(auth instanceof Response)return auth;
  const body=await request.json() as Record<string,unknown>,id=Number(body.id),status=body.status;
  if(!Number.isInteger(id)||id<1||!new Set(["pending","approved","rejected"]).has(String(status)))return invalid();
  const [item]=await getDb().update(courseReviews).set({status:status as "pending"|"approved"|"rejected",updatedAt:new Date()}).where(eq(courseReviews.id,id)).returning({id:courseReviews.id});
  if(!item)return invalid();await writeAudit(auth.id,"update","course_review",id,{status});return Response.json({ok:true});
}
export async function DELETE(request:Request){
  const auth=await requireApiAdmin(["super_admin","admin"]);if(auth instanceof Response)return auth;
  const body=await request.json() as Record<string,unknown>,id=Number(body.id);if(!Number.isInteger(id)||id<1)return invalid();
  await getDb().delete(courseReviews).where(eq(courseReviews.id,id));await writeAudit(auth.id,"delete","course_review",id);return Response.json({ok:true});
}
function invalid(){return Response.json({error:"التقييم غير صالح"},{status:400});}
