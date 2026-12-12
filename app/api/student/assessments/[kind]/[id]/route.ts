import { loadStudentAssessment, startStudentAssessment, submitStudentAssessment, type AssessmentKind, type SubmittedAnswer } from "../../../../../student-assessments";
import { getStudent } from "../../../../../student-session";

export const dynamic="force-dynamic";
type Params={params:Promise<{kind:string;id:string}>};

export async function GET(_:Request,{params}:Params){
  const student=await getStudent();if(!student)return Response.json({error:"سجل الدخول أولًا"},{status:401});
  const parsed=parse(await params);if(!parsed)return Response.json({error:"رابط غير صالح"},{status:400});
  const data=await loadStudentAssessment(parsed.kind,parsed.id,student);if(!data)return Response.json({error:"الاختبار غير متاح"},{status:404});
  return Response.json(data,{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:Request,{params}:Params){
  const student=await getStudent();if(!student)return Response.json({error:"سجل الدخول أولًا"},{status:401});
  const parsed=parse(await params);if(!parsed)return Response.json({error:"رابط غير صالح"},{status:400});
  try{
    const body=await request.json() as {attemptId?:number;answers?:SubmittedAnswer[]};
    if(!Array.isArray(body.answers))return Response.json({error:"الإجابات غير مكتملة"},{status:400});
    const result=await submitStudentAssessment(parsed.kind,parsed.id,student,body.answers,body.attemptId);
    if("error" in result)return Response.json({error:result.error},{status:result.status});
    return Response.json(result);
  }catch(cause){if(cause instanceof Error&&cause.message==="ATTEMPT_ALREADY_CLOSED")return Response.json({error:"تم إغلاق المحاولة بالفعل"},{status:409});console.error("Student assessment submission failed",cause);return Response.json({error:"تعذر تسليم الإجابات الآن"},{status:500});}
}
export async function PATCH(_:Request,{params}:Params){
  const student=await getStudent();if(!student)return Response.json({error:"سجل الدخول أولًا"},{status:401});
  const parsed=parse(await params);if(!parsed)return Response.json({error:"رابط غير صالح"},{status:400});
  const result=await startStudentAssessment(parsed.kind,parsed.id,student);
  if("error" in result)return Response.json({error:result.error},{status:result.status});
  return Response.json(result);
}
function parse(params:{kind:string;id:string}){const id=Number(params.id);const kind=params.kind==="assignment"||params.kind==="quiz"?params.kind as AssessmentKind:null;return kind&&Number.isInteger(id)&&id>0?{kind,id}:null;}
