import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is required"); process.exit(1); }
const configured = process.env.DATABASE_SSL?.trim().toLowerCase();
const hostname = new URL(url).hostname.toLowerCase();
const ssl = configured === "require" ? "require" : configured === "disable" ? false : ["localhost", "127.0.0.1", "::1"].includes(hostname) ? false : "require";
const client = postgres(url, { max: 1, connect_timeout: 10, ssl });

try {
  const result = await client.begin(async (sql) => {
    const adminSessions = await sql`delete from admin_sessions where expires_at < now()`;
    const studentSessions = await sql`delete from student_sessions where expires_at < now()`;
    const passwordResets = await sql`delete from student_password_resets where expires_at < now()`;
    const pendingRegistrations = await sql`delete from pending_student_registrations where verification_expires_at < now()`;
    await sql`delete from teaching_sessions where expires_at < now()`;
    await sql`delete from teaching_password_resets where expires_at < now()`;
    const inviteCodes = await sql`delete from teaching_invite_codes where expires_at < now()`;
    return { inviteCodes: inviteCodes.count, adminSessions: adminSessions.count, studentSessions: studentSessions.count, passwordResets: passwordResets.count, pendingRegistrations: pendingRegistrations.count };
  });
  console.log("Expired authentication data cleaned:", result);
} catch (cause) {
  console.error("Cleanup failed:", cause instanceof Error ? cause.message : cause);
  process.exitCode = 1;
} finally {
  await client.end();
}
