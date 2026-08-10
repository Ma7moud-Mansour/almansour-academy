import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "../../../../db";
import { courseReviews, enrollments } from "../../../../db/schema";
import { enforceRateLimit } from "../../../rate-limit";
import { getStudent } from "../../../student-session";

export async function POST(request:Request){
  const student=await getStudent();if(!student)return Response.json({error:"سجل الدخول أولًا"},{status:401});
  const limited=enforceRateLimit(request,"course-review",String(student.id),5,60*60_000);if(limited)return limited;
  const body=await request.json() as Record<string,unknown>,courseId=Number(body.courseId),rating=Number(body.rating),comment=String(body.comment??"").trim();
  if(!Number.isInteger(courseId)||courseId<1||!Number.isInteger(rating)||rating<1||rating>5||comment.length>1500)return Response.json({error:"اختر تقييمًا من 1 إلى 5 واكتب رأيًا أقصر"},{status:400});
  const [enrollment]=await getDb().select({id:enrollments.id}).from(enrollments).where(and(eq(enrollments.studentId,student.id),eq(enrollments.courseId,courseId),inArray(enrollments.status,["active","completed"]))).limit(1);
  if(!enrollment)return Response.json({error:"التقييم متاح للطلاب المشتركين في الكورس فقط"},{status:403});
  await getDb().insert(courseReviews).values({courseId,studentId:student.id,rating,comment:comment||null,status:"pending"}).onConflictDoUpdate({target:[courseReviews.studentId,courseReviews.courseId],set:{rating,comment:comment||null,status:"pending",updatedAt:new Date()}});
  return Response.json({message:"وصلنا تقييمك وسيظهر بعد مراجعته"});
}
