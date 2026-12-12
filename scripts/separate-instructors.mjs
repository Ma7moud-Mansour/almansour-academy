import postgres from "postgres";
import { pathToFileURL } from "node:url";

// Only explicitly identified pairs created by the invitation transaction.
// An existing student with the same email is never enough evidence.
export async function separate(db, pairs, apply = false) {
  if (
    !pairs.length ||
    pairs.some((pair) => !/^[1-9]\d*:[1-9]\d*$/.test(pair)) ||
    new Set(pairs).size !== pairs.length
  )
    throw new Error("Invalid instructor:student selection");
  return db.begin(async (tx) => {
    await tx`set local lock_timeout='4s'`;
    const references =
      await tx`select n.nspname ns, c.relname tbl, a.attname col, cardinality(k.conkey) width
      from pg_constraint k join pg_class c on c.oid=k.conrelid
      join pg_namespace n on n.oid=c.relnamespace
      join pg_attribute a on a.attrelid=c.oid and a.attnum=k.conkey[1]
      where k.contype='f' and k.confrelid='public.students'::regclass`;
    if (
      !references.some((r) => r.tbl === "enrollments") ||
      references.some((r) => r.width !== 1)
    )
      throw new Error("Review schema first");
    for (const pair of pairs) {
      const [teacher, student] = pair.split(":").map(Number);
      const [match] =
        await tx`select p.id from teaching_profiles p join students s on s.id=p.student
        where p.id=${teacher} and s.id=${student} and p.account_id is null and p.status='active'
          and p.email=s.email and p.accepted=s.created_at and s.email_verified_at=p.accepted
          and s.active and s.study_year=1 and s.avatar_url is null and s.full_name=p.name
          and exists (select 1 from teaching_audit where action='accept' and entity=p.id::text and actor='student:'||s.id)
        for update of p,s`;
      if (!match) throw new Error("Not a verified invitation-only pair");
      for (const r of references) {
        if (
          r.ns === "public" &&
          ["student_sessions", "student_password_resets"].includes(r.tbl)
        )
          continue;
        if (
          r.ns === "public" &&
          r.tbl === "teaching_profiles" &&
          r.col === "student"
        )
          continue;
        const [used] =
          await tx`select 1 from ${tx(r.ns)}.${tx(r.tbl)} where ${tx(r.col)}=${student} limit 1`;
        if (used) throw new Error("Student activity exists");
      }
      if (!apply) continue;
      await tx`insert into teaching_accounts(teacher,phone,faculty,university,password_hash,password_salt,email_verified_at,created_at,previous_student_id,last_login_at,updated_at)
        select ${teacher},phone,faculty,university,password_hash,password_salt,email_verified_at,created_at,id,last_login_at,updated_at
        from students where id=${student}`;
      await tx`update teaching_profiles set student=null,account_id=id where id=${teacher}`;
      await tx`delete from student_sessions where student_id=${student}`;
      await tx`delete from student_password_resets where student_id=${student}`;
      const moved = await tx`delete from students where id=${student} and exists
        (select 1 from teaching_accounts a join teaching_profiles p on p.account_id=a.teacher
         where a.teacher=${teacher} and a.previous_student_id=students.id and p.email=students.email
         and a.password_hash=students.password_hash and a.password_salt=students.password_salt)`;
      if (moved.count !== 1) throw new Error("Move verification failed");
      await tx`insert into teaching_audit(actor,action,entity,detail) values('system','separate_login',${String(teacher)},jsonb_build_object('previousStudentId',${student}::integer))`;
    }
    return pairs.length;
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [mode, ...pairs] = process.argv.slice(2);
  if (!["--check", "--apply"].includes(mode) || !process.env.DATABASE_URL)
    throw new Error("Select --check or --apply and instructor:student IDs");
  const url = process.env.DATABASE_URL;
  const ssl =
    process.env.DATABASE_SSL === "disable"
      ? false
      : process.env.DATABASE_SSL === "require" ||
          !["localhost", "127.0.0.1", "::1"].includes(new URL(url).hostname)
        ? "require"
        : false;
  const db = postgres(url, { max: 1, ssl, onnotice: () => {} });
  try {
    const count = await separate(db, pairs, mode === "--apply");
    console.log(mode === "--apply" ? "Moved" : "Eligible", count);
  } catch (error) {
    const expected = [
      "Not a verified invitation-only pair",
      "Student activity exists",
      "Review schema first",
      "Move verification failed",
    ];
    console.error(
      "No changes committed",
      expected.includes(error.message)
        ? error.message
        : error.code || "check failed",
    );
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}
