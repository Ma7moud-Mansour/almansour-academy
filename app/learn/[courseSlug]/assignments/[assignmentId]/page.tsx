import { notFound, redirect } from "next/navigation";
import AssessmentForm from "../../../../assessment-form";
import { loadStudentAssessment } from "../../../../student-assessments";
import { getStudent } from "../../../../student-session";

export const dynamic="force-dynamic";

export default async function AssignmentPage({params}:{params:Promise<{courseSlug:string;assignmentId:string}>}){
  const student=await getStudent();if(!student)redirect("/signin");
  const {courseSlug,assignmentId}=await params,id=Number(assignmentId);if(!Number.isInteger(id)||id<1)notFound();
  const data=await loadStudentAssessment("assignment",id,student);if(!data)notFound();
  return <AssessmentForm key={JSON.stringify([data.assessment.id,data.activeAttempt?.id,data.attemptsUsed])} kind="assignment" {...data} backHref={`/learn/${courseSlug}`}/>;
}
