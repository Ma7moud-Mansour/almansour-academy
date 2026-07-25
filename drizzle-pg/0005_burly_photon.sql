CREATE TABLE "month_quiz_options" (
	"id" serial PRIMARY KEY NOT NULL,
	"question_id" integer NOT NULL,
	"option_text" text NOT NULL,
	"correct" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "month_quiz_questions" (
	"id" serial PRIMARY KEY NOT NULL,
	"quiz_id" integer NOT NULL,
	"type" "question_type" DEFAULT 'single_choice' NOT NULL,
	"question" text NOT NULL,
	"explanation" text,
	"points" real DEFAULT 1 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "month_quiz_questions_points_check" CHECK ("month_quiz_questions"."points" > 0)
);
--> statement-breakpoint
CREATE TABLE "month_quizzes" (
	"id" serial PRIMARY KEY NOT NULL,
	"month_id" integer NOT NULL,
	"title" varchar(220) NOT NULL,
	"description" text NOT NULL,
	"instructions" text,
	"duration_minutes" integer,
	"max_attempts" integer DEFAULT 1 NOT NULL,
	"passing_score" real DEFAULT 50 NOT NULL,
	"shuffle_questions" boolean DEFAULT false NOT NULL,
	"show_answers_after_submit" boolean DEFAULT true NOT NULL,
	"available_from" timestamp with time zone,
	"available_until" timestamp with time zone,
	"status" "quiz_status" DEFAULT 'draft' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "month_quizzes_duration_check" CHECK ("month_quizzes"."duration_minutes" IS NULL OR "month_quizzes"."duration_minutes" > 0),
	CONSTRAINT "month_quizzes_attempts_check" CHECK ("month_quizzes"."max_attempts" > 0),
	CONSTRAINT "month_quizzes_passing_score_check" CHECK ("month_quizzes"."passing_score" >= 0 AND "month_quizzes"."passing_score" <= 100),
	CONSTRAINT "month_quizzes_dates_check" CHECK ("month_quizzes"."available_until" IS NULL OR "month_quizzes"."available_from" IS NULL OR "month_quizzes"."available_until" > "month_quizzes"."available_from")
);
--> statement-breakpoint
ALTER TABLE "month_quiz_options" ADD CONSTRAINT "month_quiz_options_question_id_month_quiz_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."month_quiz_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_quiz_questions" ADD CONSTRAINT "month_quiz_questions_quiz_id_month_quizzes_id_fk" FOREIGN KEY ("quiz_id") REFERENCES "public"."month_quizzes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_quizzes" ADD CONSTRAINT "month_quizzes_month_id_content_months_id_fk" FOREIGN KEY ("month_id") REFERENCES "public"."content_months"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "month_quiz_options_question_idx" ON "month_quiz_options" USING btree ("question_id");--> statement-breakpoint
CREATE INDEX "month_quiz_questions_quiz_idx" ON "month_quiz_questions" USING btree ("quiz_id");--> statement-breakpoint
CREATE INDEX "month_quizzes_month_idx" ON "month_quizzes" USING btree ("month_id");