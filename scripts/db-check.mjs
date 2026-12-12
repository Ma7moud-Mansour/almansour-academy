import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is required"); process.exit(1); }

const expected = [
  "teaching_portraits", "teaching_bios", "teaching_slugs", "teaching_public", "teaching_directory", "teaching_listed_courses",
  "teaching_accounts", "teaching_sessions", "teaching_password_resets", "teaching_invite_codes", "teaching_profiles", "teaching_terms", "teaching_courses", "teaching_requests", "teaching_promos",
  "teaching_sales", "teaching_fees", "teaching_expenses", "teaching_closings", "teaching_lines",
  "teaching_cost_reversals", "teaching_open_costs", "teaching_payouts", "teaching_audit", "teaching_mfa", "teaching_report", "teaching_wallet",
  "campus_applications", "campus_assets", "campus_awards", "campus_certificates", "campus_clicks", "campus_code_courses", "campus_invites", "campus_ledger", "campus_media", "campus_notices", "campus_orders", "campus_profiles", "campus_refunds", "campus_rewards", "campus_semesters", "campus_settings", "campus_universities", "campus_withdrawals",
  "ambassador_levels", "ambassador_program_settings", "ambassador_applications", "ambassador_application_answers", "ambassador_application_status_history", "ambassador_evaluations", "ambassador_admin_notes", "ambassador_activation_invitations", "ambassador_notifications",
  "admins", "admin_sessions", "students", "student_sessions", "pending_student_registrations", "student_password_resets",
  "course_categories", "courses", "course_modules", "lessons", "enrollments", "lesson_progress",
  "quizzes", "quiz_questions", "quiz_options", "quiz_attempts", "quiz_answers",
  "assignments", "assignment_questions", "assignment_options", "assignment_attempts", "assignment_answers",
  "course_reviews", "announcements", "faqs", "testimonials", "audit_logs",
];

const client = postgres(url, { max: 1, connect_timeout: 10, ssl: sslMode(url) });
try {
  const rows = await client`select name, to_regclass('public.' || name)::text as relation from unnest(${expected}::text[]) as expected(name)`;
  const missing = rows.filter((row) => !row.relation).map((row) => row.name);
  if (missing.length) throw new Error(`Missing tables: ${missing.join(", ")}`);
  const [migration] = await client`select to_regclass('drizzle.__drizzle_migrations')::text as relation`;
  if (!migration?.relation) throw new Error("Drizzle migration history table is missing");
  console.log(`Database check passed: ${expected.length} required tables and migration history are available.`);
} catch (cause) {
  console.error("Database check failed:", cause instanceof Error ? cause.message : cause);
  process.exitCode = 1;
} finally {
  await client.end();
}

function sslMode(connectionString) {
  const configured = process.env.DATABASE_SSL?.trim().toLowerCase();
  if (configured === "require") return "require";
  if (configured === "disable") return false;
  return ["localhost", "127.0.0.1", "::1"].includes(new URL(connectionString).hostname.toLowerCase()) ? false : "require";
}
