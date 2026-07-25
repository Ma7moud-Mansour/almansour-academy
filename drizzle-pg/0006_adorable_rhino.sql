CREATE TABLE "lecture_assignment_answers" (
	"id" serial PRIMARY KEY NOT NULL,
	"attempt_id" integer NOT NULL,
	"question_id" integer NOT NULL,
	"selected_option_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"text_answer" text,
	"correct" boolean,
	"awarded_points" real,
	"answered_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lecture_assignment_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"assignment_id" integer NOT NULL,
	"student_id" integer NOT NULL,
	"attempt_number" integer NOT NULL,
	"status" "attempt_status" DEFAULT 'in_progress' NOT NULL,
	"score" real,
	"max_score" real DEFAULT 0 NOT NULL,
	"percentage" real,
	"passed" boolean,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone,
	"graded_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "month_quiz_answers" (
	"id" serial PRIMARY KEY NOT NULL,
	"attempt_id" integer NOT NULL,
	"question_id" integer NOT NULL,
	"selected_option_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"text_answer" text,
	"correct" boolean,
	"awarded_points" real,
	"answered_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "month_quiz_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"quiz_id" integer NOT NULL,
	"student_id" integer NOT NULL,
	"attempt_number" integer NOT NULL,
	"status" "attempt_status" DEFAULT 'in_progress' NOT NULL,
	"score" real,
	"max_score" real DEFAULT 0 NOT NULL,
	"percentage" real,
	"passed" boolean,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"submitted_at" timestamp with time zone,
	"graded_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "lecture_assignment_answers" ADD CONSTRAINT "lecture_assignment_answers_attempt_id_lecture_assignment_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."lecture_assignment_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lecture_assignment_answers" ADD CONSTRAINT "lecture_assignment_answers_question_id_lecture_assignment_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."lecture_assignment_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lecture_assignment_attempts" ADD CONSTRAINT "lecture_assignment_attempts_assignment_id_lecture_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."lecture_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lecture_assignment_attempts" ADD CONSTRAINT "lecture_assignment_attempts_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_quiz_answers" ADD CONSTRAINT "month_quiz_answers_attempt_id_month_quiz_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."month_quiz_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_quiz_answers" ADD CONSTRAINT "month_quiz_answers_question_id_month_quiz_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."month_quiz_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_quiz_attempts" ADD CONSTRAINT "month_quiz_attempts_quiz_id_month_quizzes_id_fk" FOREIGN KEY ("quiz_id") REFERENCES "public"."month_quizzes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_quiz_attempts" ADD CONSTRAINT "month_quiz_attempts_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lecture_assignment_answers_unique" ON "lecture_assignment_answers" USING btree ("attempt_id","question_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lecture_assignment_attempts_unique" ON "lecture_assignment_attempts" USING btree ("assignment_id","student_id","attempt_number");--> statement-breakpoint
CREATE INDEX "lecture_assignment_attempts_student_idx" ON "lecture_assignment_attempts" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "month_quiz_answers_unique" ON "month_quiz_answers" USING btree ("attempt_id","question_id");--> statement-breakpoint
CREATE UNIQUE INDEX "month_quiz_attempts_unique" ON "month_quiz_attempts" USING btree ("quiz_id","student_id","attempt_number");--> statement-breakpoint
CREATE INDEX "month_quiz_attempts_student_idx" ON "month_quiz_attempts" USING btree ("student_id");