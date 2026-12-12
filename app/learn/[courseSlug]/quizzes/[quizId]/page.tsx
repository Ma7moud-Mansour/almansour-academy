import { notFound, redirect } from "next/navigation";
import AssessmentForm from "../../../../assessment-form";
import { loadStudentAssessment } from "../../../../student-assessments";
import { getStudent } from "../../../../student-session";

export const dynamic="force-dynamic";

export default async function QuizPage({params}:{params:Promise<{courseSlug:string;quizId:string}>}){
  const student=await getStudent();if(!student)redirect("/signin");
  const {courseSlug,quizId}=await params,id=Number(quizId);if(!Number.isInteger(id)||id<1)notFound();
  const data=await loadStudentAssessment("quiz",id,student);if(!data)notFound();
  return <AssessmentForm key={JSON.stringify([data.assessment.id,data.activeAttempt?.id,data.attemptsUsed])} kind="quiz" {...data} backHref={`/learn/${courseSlug}`}/>;
}
