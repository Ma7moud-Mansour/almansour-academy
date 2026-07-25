import postgres from "postgres";
const url=process.env.DATABASE_URL;
if(!url){console.error("DATABASE_URL is required");process.exit(1);}
const client=postgres(url,{max:1,connect_timeout:10});
const expected=["students","student_sessions","content_months","lectures","student_month_access","student_lecture_access","lecture_assignments","lecture_assignment_attempts","month_quizzes","month_quiz_attempts","audit_logs"];
try{
  const rows=await client`select unnest(${expected}::text[]) as name, to_regclass(unnest(${expected}::text[]))::text as relation`;
  const missing=rows.filter(row=>!row.relation).map(row=>row.name);
  if(missing.length)throw new Error(`Missing tables: ${missing.join(", ")}`);
  const [migration]=await client`select to_regclass('drizzle.__drizzle_migrations')::text as relation`;
  if(!migration?.relation)throw new Error("Drizzle migration history table is missing");
  console.log(`Database check passed: ${expected.length} required tables and migration history are available.`);
}catch(cause){console.error("Database check failed:",cause instanceof Error?cause.message:cause);process.exitCode=1;}
finally{await client.end();}
