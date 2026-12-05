CREATE TABLE "campus_applications" (
	"student_id" integer PRIMARY KEY NOT NULL,
	"details" jsonb NOT NULL,
	"status" text DEFAULT 'submitted' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campus_assets" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"course_id" integer,
	"url" text,
	"body" text,
	"published" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campus_awards" (
	"id" serial PRIMARY KEY NOT NULL,
	"ambassador_id" integer NOT NULL,
	"semester_id" integer NOT NULL,
	"milestone" text NOT NULL,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campus_certificates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ambassador_id" integer NOT NULL,
	"semester_id" integer NOT NULL,
	"name" text NOT NULL,
	"university" text NOT NULL,
	"level" text NOT NULL,
	"period" text NOT NULL,
	"issued_by" integer NOT NULL,
	"revoked" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campus_clicks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ambassador_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campus_code_courses" (
	"ambassador_id" integer NOT NULL,
	"course_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campus_invites" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"digest" text NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	"accepted" timestamp with time zone,
	CONSTRAINT "campus_invites_digest_unique" UNIQUE("digest")
);
--> statement-breakpoint
CREATE TABLE "campus_ledger" (
	"id" serial PRIMARY KEY NOT NULL,
	"ambassador_id" integer NOT NULL,
	"event_key" text NOT NULL,
	"kind" text NOT NULL,
	"order_id" integer,
	"withdrawal_id" integer,
	"pending" integer DEFAULT 0 NOT NULL,
	"available" integer DEFAULT 0 NOT NULL,
	"reserved" integer DEFAULT 0 NOT NULL,
	"withdrawn" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campus_ledger_event_key_unique" UNIQUE("event_key")
);
--> statement-breakpoint
CREATE TABLE "campus_notices" (
	"id" serial PRIMARY KEY NOT NULL,
	"student_id" integer NOT NULL,
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campus_orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"student_id" integer NOT NULL,
	"course_id" integer NOT NULL,
	"ambassador_id" integer,
	"semester_id" integer,
	"base" integer NOT NULL,
	"discount" integer NOT NULL,
	"due" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"verified" timestamp with time zone,
	"reference" text,
	"rate" integer,
	"commission" integer DEFAULT 0 NOT NULL,
	"refunded" integer DEFAULT 0 NOT NULL,
	"maturity" timestamp with time zone,
	"released" timestamp with time zone,
	"ordinal" integer,
	CONSTRAINT "campus_orders_reference_unique" UNIQUE("reference"),
	CONSTRAINT "campus_order_amount" CHECK ("campus_orders"."base">=0 and "campus_orders"."discount" between 0 and "campus_orders"."base" and "campus_orders"."due"="campus_orders"."base"-"campus_orders"."discount" and "campus_orders"."refunded" between 0 and "campus_orders"."due" and "campus_orders"."commission" between 0 and "campus_orders"."due" and "campus_orders"."ambassador_id"<>"campus_orders"."student_id")
);
--> statement-breakpoint
CREATE TABLE "campus_profiles" (
	"student_id" integer PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"university" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"leader" boolean DEFAULT false NOT NULL,
	"visible" boolean DEFAULT false NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"discount" integer,
	"custom_rate" integer,
	"expires" timestamp with time zone,
	"usage_limit" integer,
	"university_only" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campus_profiles_code_unique" UNIQUE("code"),
	CONSTRAINT "campus_code_bounds" CHECK ("campus_profiles"."discount" between 0 and 10000 and "campus_profiles"."custom_rate" between 0 and 10000 and "campus_profiles"."usage_limit">0)
);
--> statement-breakpoint
CREATE TABLE "campus_refunds" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" integer NOT NULL,
	"reference" text NOT NULL,
	"amount" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campus_refunds_reference_unique" UNIQUE("reference")
);
--> statement-breakpoint
CREATE TABLE "campus_rewards" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"threshold" integer NOT NULL,
	"course_id" integer,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campus_semesters" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"starts" timestamp with time zone NOT NULL,
	"ends" timestamp with time zone NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	"tiers" jsonb DEFAULT '[[1,1000],[10,1500],[25,2000],[50,2500]]'::jsonb NOT NULL,
	CONSTRAINT "campus_dates" CHECK ("campus_semesters"."ends">"campus_semesters"."starts")
);
--> statement-breakpoint
CREATE TABLE "campus_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"price" integer DEFAULT 60000 NOT NULL,
	"discount" integer DEFAULT 1500 NOT NULL,
	"attribution_days" integer DEFAULT 30 NOT NULL,
	"hold_days" integer DEFAULT 14 NOT NULL,
	"minimum" integer DEFAULT 20000 NOT NULL,
	"schedule_days" integer DEFAULT 14 NOT NULL,
	"bank" boolean DEFAULT false NOT NULL,
	"certificate_sales" integer DEFAULT 10 NOT NULL,
	CONSTRAINT "campus_policy_bounds" CHECK ("campus_settings"."id"=1 and "campus_settings"."discount" between 0 and 10000 and "campus_settings"."minimum">0 and "campus_settings"."hold_days">=0 and "campus_settings"."price">0 and "campus_settings"."attribution_days">0 and "campus_settings"."schedule_days">0 and "campus_settings"."certificate_sales">0)
);
--> statement-breakpoint
CREATE TABLE "campus_withdrawals" (
	"id" serial PRIMARY KEY NOT NULL,
	"ambassador_id" integer NOT NULL,
	"request_key" uuid NOT NULL,
	"amount" integer NOT NULL,
	"method" text NOT NULL,
	"destination" text NOT NULL,
	"mask" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reference" text,
	"proof" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "campus_withdrawals_reference_unique" UNIQUE("reference"),
	CONSTRAINT "campus_withdraw_positive" CHECK ("campus_withdrawals"."amount">0)
);
--> statement-breakpoint
ALTER TABLE "campus_applications" ADD CONSTRAINT "campus_applications_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_assets" ADD CONSTRAINT "campus_assets_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_awards" ADD CONSTRAINT "campus_awards_ambassador_id_campus_profiles_student_id_fk" FOREIGN KEY ("ambassador_id") REFERENCES "public"."campus_profiles"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_awards" ADD CONSTRAINT "campus_awards_semester_id_campus_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."campus_semesters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_certificates" ADD CONSTRAINT "campus_certificates_ambassador_id_campus_profiles_student_id_fk" FOREIGN KEY ("ambassador_id") REFERENCES "public"."campus_profiles"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_certificates" ADD CONSTRAINT "campus_certificates_semester_id_campus_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."campus_semesters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_certificates" ADD CONSTRAINT "campus_certificates_issued_by_admins_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."admins"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_clicks" ADD CONSTRAINT "campus_clicks_ambassador_id_campus_profiles_student_id_fk" FOREIGN KEY ("ambassador_id") REFERENCES "public"."campus_profiles"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_code_courses" ADD CONSTRAINT "campus_code_courses_ambassador_id_campus_profiles_student_id_fk" FOREIGN KEY ("ambassador_id") REFERENCES "public"."campus_profiles"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_code_courses" ADD CONSTRAINT "campus_code_courses_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_ledger" ADD CONSTRAINT "campus_ledger_ambassador_id_campus_profiles_student_id_fk" FOREIGN KEY ("ambassador_id") REFERENCES "public"."campus_profiles"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_ledger" ADD CONSTRAINT "campus_ledger_order_id_campus_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."campus_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_ledger" ADD CONSTRAINT "campus_ledger_withdrawal_id_campus_withdrawals_id_fk" FOREIGN KEY ("withdrawal_id") REFERENCES "public"."campus_withdrawals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_notices" ADD CONSTRAINT "campus_notices_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_orders" ADD CONSTRAINT "campus_orders_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_orders" ADD CONSTRAINT "campus_orders_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_orders" ADD CONSTRAINT "campus_orders_ambassador_id_campus_profiles_student_id_fk" FOREIGN KEY ("ambassador_id") REFERENCES "public"."campus_profiles"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_orders" ADD CONSTRAINT "campus_orders_semester_id_campus_semesters_id_fk" FOREIGN KEY ("semester_id") REFERENCES "public"."campus_semesters"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_profiles" ADD CONSTRAINT "campus_profiles_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_refunds" ADD CONSTRAINT "campus_refunds_order_id_campus_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."campus_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_rewards" ADD CONSTRAINT "campus_rewards_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campus_withdrawals" ADD CONSTRAINT "campus_withdrawals_ambassador_id_campus_profiles_student_id_fk" FOREIGN KEY ("ambassador_id") REFERENCES "public"."campus_profiles"("student_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "campus_award_once" ON "campus_awards" USING btree ("ambassador_id","semester_id","milestone");--> statement-breakpoint
CREATE UNIQUE INDEX "campus_valid_certificate" ON "campus_certificates" USING btree ("ambassador_id","semester_id") WHERE revoked is null;--> statement-breakpoint
CREATE INDEX "campus_click_dates" ON "campus_clicks" USING btree ("ambassador_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "campus_code_course" ON "campus_code_courses" USING btree ("ambassador_id","course_id");--> statement-breakpoint
CREATE INDEX "campus_ledger_owner" ON "campus_ledger" USING btree ("ambassador_id","id");--> statement-breakpoint
CREATE INDEX "campus_notices_owner" ON "campus_notices" USING btree ("student_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "campus_pending_order" ON "campus_orders" USING btree ("student_id","course_id") WHERE status='pending';--> statement-breakpoint
CREATE INDEX "campus_sale_dates" ON "campus_orders" USING btree ("ambassador_id","semester_id","verified");--> statement-breakpoint
CREATE INDEX "campus_university" ON "campus_profiles" USING btree ("university");--> statement-breakpoint
CREATE UNIQUE INDEX "campus_active_semester" ON "campus_semesters" USING btree ("active") WHERE active;--> statement-breakpoint
CREATE UNIQUE INDEX "campus_withdraw_once" ON "campus_withdrawals" USING btree ("ambassador_id","request_key");
--> statement-breakpoint
INSERT INTO campus_settings (id) VALUES (1);
