import { asc, eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { monthQuizOptions, monthQuizQuestions, monthQuizzes } from "../../../../db/schema";
import { requireApiAdmin } from "../../../admin-auth";
import { writeAudit } from "../../../audit";

export const dynamic = "force-dynamic";
type QuestionType = "single_choice"|"multiple_choice"|"true_false"|"short_answer";
type Payload = Record<string,unknown> & { resource?:"quiz"|"question"; id?:number };
type OptionInput = { text?:unknown; correct?:unknown };

export async function GET(){
  const auth=await requireApiAdmin(["super_admin","admin","instructor","content_editor"]);if(auth instanceof Response)return auth;
  const db=getDb();
  const [quizzes,questions,options]=await Promise.all([
    db.select().from(monthQuizzes).orderBy(asc(monthQuizzes.monthId),asc(monthQuizzes.sortOrder),asc(monthQuizzes.id)),
    db.select().from(monthQuizQuestions).orderBy(asc(monthQuizQuestions.quizId),asc(monthQuizQuestions.sortOrder),asc(monthQuizQuestions.id)),
    db.select().from(monthQuizOptions).orderBy(asc(monthQuizOptions.questionId),asc(monthQuizOptions.sortOrder),asc(monthQuizOptions.id)),
  ]);
  return Response.json({quizzes,questions,options});
}
export async function POST(request:Request){
  const auth=await requireApiAdmin(["super_admin","admin","instructor","content_editor"]);if(auth instanceof Response)return auth;
  try{
    const body=await request.json() as Payload;const db=getDb();
    if(body.resource==="quiz"){
      const monthId=positiveInt(body.monthId);if(!monthId||!text(body.title)||!text(body.description))return invalid();
      if(state(body.status)==="published")return Response.json({error:"أضف سؤالًا واحدًا على الأقل قبل النشر"},{status:400});
      const [item]=await db.insert(monthQuizzes).values(quizValues(body,monthId)).returning();await writeAudit(auth.id,"create","month_quiz",item.id,{monthId});return Response.json({item},{status:201});
    }
    if(body.resource==="question"){
      const quizId=positiveInt(body.quizId),parsed=questionValues(body);if(!quizId||!parsed)return invalid();
      const item=await db.transaction(async tx=>{const [question]=await tx.insert(monthQuizQuestions).values({quizId,...parsed.question}).returning();if(parsed.options.length)await tx.insert(monthQuizOptions).values(parsed.options.map((option,sortOrder)=>({questionId:question.id,...option,sortOrder})));return question;});
      await writeAudit(auth.id,"create","month_quiz_question",item.id,{quizId});
      return Response.json({item},{status:201});
    }
    return invalid();
  }catch(cause){console.error("Admin month quiz create failed",cause);return serverError();}
}
export async function PUT(request:Request){
  const auth=await requireApiAdmin(["super_admin","admin","instructor","content_editor"]);if(auth instanceof Response)return auth;
  try{
    const body=await request.json() as Payload,id=positiveInt(body.id);if(!id)return invalid();const db=getDb();
    if(body.resource==="quiz"){
      const monthId=positiveInt(body.monthId);if(!monthId||!text(body.title)||!text(body.description))return invalid();
      if(state(body.status)==="published"){const [question]=await db.select({id:monthQuizQuestions.id}).from(monthQuizQuestions).where(eq(monthQuizQuestions.quizId,id)).limit(1);if(!question)return Response.json({error:"أضف سؤالًا واحدًا على الأقل قبل النشر"},{status:400});}
      await db.update(monthQuizzes).set({...quizValues(body,monthId),updatedAt:new Date()}).where(eq(monthQuizzes.id,id));await writeAudit(auth.id,"update","month_quiz",id,{monthId,status:state(body.status)});return Response.json({ok:true});
    }
    if(body.resource==="question"){
      const parsed=questionValues(body);if(!parsed)return invalid();
      await db.transaction(async tx=>{await tx.update(monthQuizQuestions).set({...parsed.question,updatedAt:new Date()}).where(eq(monthQuizQuestions.id,id));await tx.delete(monthQuizOptions).where(eq(monthQuizOptions.questionId,id));if(parsed.options.length)await tx.insert(monthQuizOptions).values(parsed.options.map((option,sortOrder)=>({questionId:id,...option,sortOrder})));});
      await writeAudit(auth.id,"update","month_quiz_question",id);
      return Response.json({ok:true});
    }
    return invalid();
  }catch(cause){console.error("Admin month quiz update failed",cause);return serverError();}
}
export async function DELETE(request:Request){
  const auth=await requireApiAdmin(["super_admin","admin","instructor","content_editor"]);if(auth instanceof Response)return auth;
  try{const body=await request.json() as Payload,id=positiveInt(body.id);if(!id)return invalid();const db=getDb();if(body.resource==="quiz")await db.delete(monthQuizzes).where(eq(monthQuizzes.id,id));else if(body.resource==="question")await db.delete(monthQuizQuestions).where(eq(monthQuizQuestions.id,id));else return invalid();await writeAudit(auth.id,"delete",body.resource,id);return Response.json({ok:true});}
  catch(cause){console.error("Admin month quiz delete failed",cause);return serverError();}
}
function quizValues(body:Payload,monthId:number){
  const availableFrom=date(body.availableFrom),availableUntil=date(body.availableUntil);if(availableFrom&&availableUntil&&availableUntil<=availableFrom)throw new Error("INVALID_DATES");
  return {monthId,title:text(body.title),description:text(body.description),instructions:nullableText(body.instructions),durationMinutes:optionalPositiveInt(body.durationMinutes),maxAttempts:positiveInt(body.maxAttempts)||1,passingScore:percentage(body.passingScore),shuffleQuestions:bool(body.shuffleQuestions),showAnswersAfterSubmit:bool(body.showAnswersAfterSubmit),availableFrom,availableUntil,status:state(body.status),sortOrder:integer(body.sortOrder)};
}
function questionValues(body:Payload){
  const type=questionType(body.type),question=text(body.question),points=positiveNumber(body.points);if(!type||!question||!points)return null;
  const raw=Array.isArray(body.options)?body.options as OptionInput[]:[];
  const options=raw.map(option=>({optionText:text(option.text),correct:option.correct===true})).filter(option=>option.optionText);
  if(type!=="short_answer"&&(options.length<2||!options.some(option=>option.correct)))return null;
  if((type==="single_choice"||type==="true_false")&&options.filter(option=>option.correct).length!==1)return null;
  return {question:{type,question,explanation:nullableText(body.explanation),points,sortOrder:integer(body.sortOrder)},options:type==="short_answer"?[]:options};
}
function text(value:unknown){return typeof value==="string"?value.trim():"";}function nullableText(value:unknown){return text(value)||null;}function integer(value:unknown){const parsed=Number(value);return Number.isInteger(parsed)?parsed:0;}function positiveInt(value:unknown){const parsed=integer(value);return parsed>0?parsed:0;}function optionalPositiveInt(value:unknown){return text(value)?positiveInt(value)||null:null;}function positiveNumber(value:unknown){const parsed=Number(value);return Number.isFinite(parsed)&&parsed>0?parsed:0;}function percentage(value:unknown){const parsed=Number(value);return Number.isFinite(parsed)?Math.min(100,Math.max(0,parsed)):50;}function bool(value:unknown){return value===true||value==="true"||value==="on";}function date(value:unknown){const raw=text(value);if(!raw)return null;const parsed=new Date(raw);return Number.isNaN(parsed.valueOf())?null:parsed;}function state(value:unknown):"draft"|"published"|"closed"{return value==="published"||value==="closed"?value:"draft";}function questionType(value:unknown):QuestionType|null{return value==="single_choice"||value==="multiple_choice"||value==="true_false"||value==="short_answer"?value:null;}function invalid(){return Response.json({error:"البيانات غير مكتملة أو اختيارات السؤال غير صحيحة"},{status:400});}function serverError(){return Response.json({error:"تعذر حفظ الكويز الآن"},{status:500});}
