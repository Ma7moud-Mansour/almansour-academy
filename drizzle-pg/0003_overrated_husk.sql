CREATE TYPE "public"."access_source" AS ENUM('admin', 'purchase');--> statement-breakpoint
CREATE TYPE "public"."access_status" AS ENUM('active', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."discount_type" AS ENUM('percentage', 'fixed');--> statement-breakpoint
CREATE TABLE "content_months" (
	"id" serial PRIMARY KEY NOT NULL,
	"academic_year" "academic_year" NOT NULL,
	"month_number" integer NOT NULL,
	"title" varchar(200) NOT NULL,
	"slug" varchar(220) NOT NULL,
	"description" text NOT NULL,
	"thumbnail_url" text,
	"price_piasters" integer DEFAULT 0 NOT NULL,
	"discount_type" "discount_type",
	"discount_value" integer DEFAULT 0 NOT NULL,
	"discount_starts_at" timestamp with time zone,
	"discount_ends_at" timestamp with time zone,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_months_number_positive" CHECK ("content_months"."month_number" > 0),
	CONSTRAINT "content_months_price_nonnegative" CHECK ("content_months"."price_piasters" >= 0),
	CONSTRAINT "content_months_discount_nonnegative" CHECK ("content_months"."discount_value" >= 0),
	CONSTRAINT "content_months_percentage_valid" CHECK ("content_months"."discount_type" IS DISTINCT FROM 'percentage' OR "content_months"."discount_value" <= 100),
	CONSTRAINT "content_months_discount_dates_valid" CHECK ("content_months"."discount_starts_at" IS NULL OR "content_months"."discount_ends_at" IS NULL OR "content_months"."discount_starts_at" < "content_months"."discount_ends_at")
);
--> statement-breakpoint
CREATE TABLE "lectures" (
	"id" serial PRIMARY KEY NOT NULL,
	"month_id" integer NOT NULL,
	"title" varchar(220) NOT NULL,
	"slug" varchar(240) NOT NULL,
	"description" text NOT NULL,
	"content" text,
	"video_url" text,
	"attachment_url" text,
	"duration_minutes" integer DEFAULT 0 NOT NULL,
	"price_piasters" integer DEFAULT 0 NOT NULL,
	"discount_type" "discount_type",
	"discount_value" integer DEFAULT 0 NOT NULL,
	"discount_starts_at" timestamp with time zone,
	"discount_ends_at" timestamp with time zone,
	"individual_purchase_enabled" boolean DEFAULT true NOT NULL,
	"preview" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lectures_duration_nonnegative" CHECK ("lectures"."duration_minutes" >= 0),
	CONSTRAINT "lectures_price_nonnegative" CHECK ("lectures"."price_piasters" >= 0),
	CONSTRAINT "lectures_discount_nonnegative" CHECK ("lectures"."discount_value" >= 0),
	CONSTRAINT "lectures_percentage_valid" CHECK ("lectures"."discount_type" IS DISTINCT FROM 'percentage' OR "lectures"."discount_value" <= 100),
	CONSTRAINT "lectures_discount_dates_valid" CHECK ("lectures"."discount_starts_at" IS NULL OR "lectures"."discount_ends_at" IS NULL OR "lectures"."discount_starts_at" < "lectures"."discount_ends_at")
);
--> statement-breakpoint
CREATE TABLE "student_lecture_access" (
	"id" serial PRIMARY KEY NOT NULL,
	"student_id" integer NOT NULL,
	"lecture_id" integer NOT NULL,
	"source" "access_source" NOT NULL,
	"status" "access_status" DEFAULT 'active' NOT NULL,
	"granted_by" integer,
	"note" text,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "student_month_access" (
	"id" serial PRIMARY KEY NOT NULL,
	"student_id" integer NOT NULL,
	"month_id" integer NOT NULL,
	"source" "access_source" NOT NULL,
	"status" "access_status" DEFAULT 'active' NOT NULL,
	"granted_by" integer,
	"note" text,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lectures" ADD CONSTRAINT "lectures_month_id_content_months_id_fk" FOREIGN KEY ("month_id") REFERENCES "public"."content_months"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_lecture_access" ADD CONSTRAINT "student_lecture_access_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_lecture_access" ADD CONSTRAINT "student_lecture_access_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_lecture_access" ADD CONSTRAINT "student_lecture_access_granted_by_admins_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_month_access" ADD CONSTRAINT "student_month_access_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_month_access" ADD CONSTRAINT "student_month_access_month_id_content_months_id_fk" FOREIGN KEY ("month_id") REFERENCES "public"."content_months"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_month_access" ADD CONSTRAINT "student_month_access_granted_by_admins_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "content_months_slug_unique" ON "content_months" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "content_months_year_number_unique" ON "content_months" USING btree ("academic_year","month_number");--> statement-breakpoint
CREATE INDEX "content_months_year_idx" ON "content_months" USING btree ("academic_year");--> statement-breakpoint
CREATE INDEX "content_months_published_idx" ON "content_months" USING btree ("published");--> statement-breakpoint
CREATE UNIQUE INDEX "lectures_month_slug_unique" ON "lectures" USING btree ("month_id","slug");--> statement-breakpoint
CREATE INDEX "lectures_month_idx" ON "lectures" USING btree ("month_id");--> statement-breakpoint
CREATE INDEX "lectures_published_idx" ON "lectures" USING btree ("published");--> statement-breakpoint
CREATE UNIQUE INDEX "student_lecture_access_unique" ON "student_lecture_access" USING btree ("student_id","lecture_id");--> statement-breakpoint
CREATE INDEX "student_lecture_access_student_idx" ON "student_lecture_access" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "student_lecture_access_lecture_idx" ON "student_lecture_access" USING btree ("lecture_id");--> statement-breakpoint
CREATE UNIQUE INDEX "student_month_access_unique" ON "student_month_access" USING btree ("student_id","month_id");--> statement-breakpoint
CREATE INDEX "student_month_access_student_idx" ON "student_month_access" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "student_month_access_month_idx" ON "student_month_access" USING btree ("month_id");