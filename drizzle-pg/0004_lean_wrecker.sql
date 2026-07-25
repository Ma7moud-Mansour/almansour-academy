CREATE TABLE "lecture_assignment_options" (
	"id" serial PRIMARY KEY NOT NULL,
	"question_id" integer NOT NULL,
	"option_text" text NOT NULL,
	"correct" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lecture_assignment_questions" (
	"id" serial PRIMARY KEY NOT NULL,
	"assignment_id" integer NOT NULL,
	"type" "question_type" DEFAULT 'single_choice' NOT NULL,
	"question" text NOT NULL,
	"explanation" text,
	"points" real DEFAULT 1 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lecture_assignment_questions_points_check" CHECK ("lecture_assignment_questions"."points" > 0)
);
--> statement-breakpoint
CREATE TABLE "lecture_assignments" (
	"id" serial PRIMARY KEY NOT NULL,
	"lecture_id" integer NOT NULL,
	"title" varchar(220) NOT NULL,
	"description" text NOT NULL,
	"instructions" text,
	"duration_minutes" integer,
	"max_attempts" integer DEFAULT 1 NOT NULL,
	"passing_score" real DEFAULT 50 NOT NULL,
	"available_from" timestamp with time zone,
	"available_until" timestamp with time zone,
	"status" "assignment_status" DEFAULT 'draft' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lecture_assignments_duration_check" CHECK ("lecture_assignments"."duration_minutes" IS NULL OR "lecture_assignments"."duration_minutes" > 0),
	CONSTRAINT "lecture_assignments_attempts_check" CHECK ("lecture_assignments"."max_attempts" > 0),
	CONSTRAINT "lecture_assignments_passing_score_check" CHECK ("lecture_assignments"."passing_score" >= 0 AND "lecture_assignments"."passing_score" <= 100),
	CONSTRAINT "lecture_assignments_dates_check" CHECK ("lecture_assignments"."available_until" IS NULL OR "lecture_assignments"."available_from" IS NULL OR "lecture_assignments"."available_until" > "lecture_assignments"."available_from")
);
--> statement-breakpoint
ALTER TABLE "lecture_assignment_options" ADD CONSTRAINT "lecture_assignment_options_question_id_lecture_assignment_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."lecture_assignment_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lecture_assignment_questions" ADD CONSTRAINT "lecture_assignment_questions_assignment_id_lecture_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."lecture_assignments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lecture_assignments" ADD CONSTRAINT "lecture_assignments_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lecture_assignment_options_question_idx" ON "lecture_assignment_options" USING btree ("question_id");--> statement-breakpoint
CREATE INDEX "lecture_assignment_questions_assignment_idx" ON "lecture_assignment_questions" USING btree ("assignment_id");--> statement-breakpoint
CREATE INDEX "lecture_assignments_lecture_idx" ON "lecture_assignments" USING btree ("lecture_id");