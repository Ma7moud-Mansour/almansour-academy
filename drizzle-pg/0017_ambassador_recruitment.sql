CREATE TABLE "ambassador_levels" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"rank_order" integer NOT NULL,
	"default_commission_bps" integer,
	"default_discount_bps" integer,
	"requirements" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"rewards" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"responsibilities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"permissions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"requires_super_admin_approval" boolean DEFAULT true NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ambassador_levels_slug_unique" UNIQUE("slug"),
	CONSTRAINT "ambassador_levels_rank_order_unique" UNIQUE("rank_order"),
	CONSTRAINT "ambassador_levels_bps_bounds" CHECK (("default_commission_bps" IS NULL OR "default_commission_bps" BETWEEN 0 AND 10000) AND ("default_discount_bps" IS NULL OR "default_discount_bps" BETWEEN 0 AND 10000) AND "rank_order" >= 1)
);
--> statement-breakpoint
ALTER TABLE "campus_profiles" ADD COLUMN IF NOT EXISTS "ambassador_uid" text;
--> statement-breakpoint
ALTER TABLE "campus_profiles" ADD COLUMN IF NOT EXISTS "level_id" integer;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'campus_profiles_ambassador_uid_unique') THEN
    ALTER TABLE "campus_profiles" ADD CONSTRAINT "campus_profiles_ambassador_uid_unique" UNIQUE("ambassador_uid");
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'campus_profiles_level_id_fk') THEN
    ALTER TABLE "campus_profiles" ADD CONSTRAINT "campus_profiles_level_id_fk" FOREIGN KEY ("level_id") REFERENCES "public"."ambassador_levels"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "campus_universities" ADD COLUMN IF NOT EXISTS "name_en" text;
--> statement-breakpoint
ALTER TABLE "campus_universities" ADD COLUMN IF NOT EXISTS "category" text DEFAULT 'public' NOT NULL;
--> statement-breakpoint
ALTER TABLE "campus_universities" ADD COLUMN IF NOT EXISTS "governorate" text;
--> statement-breakpoint
ALTER TABLE "campus_universities" ADD COLUMN IF NOT EXISTS "active" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
CREATE TABLE "ambassador_program_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"applications_open" boolean DEFAULT true NOT NULL,
	"response_time_ar" text,
	"response_time_en" text,
	"show_commission_rates_public" boolean DEFAULT false NOT NULL,
	"show_certificates_public" boolean DEFAULT false NOT NULL,
	"show_rewards_public" boolean DEFAULT false NOT NULL,
	"faq_commissions_ar" text,
	"faq_commissions_en" text,
	"faq_payouts_ar" text,
	"faq_payouts_en" text,
	"privacy_notice_version" text DEFAULT '2026-v1' NOT NULL,
	"program_terms_version" text DEFAULT '2026-v1' NOT NULL,
	"data_retention_days" integer DEFAULT 365 NOT NULL,
	"updated_by" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ambassador_program_settings_singleton" CHECK ("id" = 1 AND "data_retention_days" BETWEEN 30 AND 3650),
	CONSTRAINT "ambassador_program_settings_updated_by_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."admins"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE TABLE "ambassador_applications" (
	"id" serial PRIMARY KEY NOT NULL,
	"reference_code" text NOT NULL,
	"status_token_hash" text NOT NULL,
	"idempotency_key" uuid,
	"student_id" integer,
	"full_name" varchar(160) NOT NULL,
	"email" varchar(255) NOT NULL,
	"whatsapp" varchar(24) NOT NULL,
	"university_id" integer,
	"university_name" varchar(180) NOT NULL,
	"is_other_university" boolean DEFAULT false NOT NULL,
	"faculty" varchar(180) NOT NULL,
	"department" varchar(180),
	"academic_year" text NOT NULL,
	"governorate" varchar(100),
	"is_group_admin" boolean DEFAULT false NOT NULL,
	"group_name" varchar(200),
	"group_platform" varchar(80),
	"group_member_count" integer,
	"in_student_activity" boolean DEFAULT false NOT NULL,
	"activity_name" varchar(200),
	"activity_role" varchar(120),
	"estimated_reach" text NOT NULL,
	"marketing_channels" text[] NOT NULL,
	"has_experience" boolean DEFAULT false NOT NULL,
	"experience_summary" text,
	"social_links" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"weekly_availability" text NOT NULL,
	"agreements" jsonb NOT NULL,
	"locale" text DEFAULT 'ar' NOT NULL,
	"status" text DEFAULT 'SUBMITTED' NOT NULL,
	"interview_scheduled_at" timestamp with time zone,
	"interview_notes" text,
	"info_request_message" text,
	"archived_at" timestamp with time zone,
	"retention_expires_at" timestamp with time zone,
	"provisioned_at" timestamp with time zone,
	"provisioned_by" integer,
	"ambassador_profile_student_id" integer,
	"assigned_level_id" integer,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ambassador_applications_reference_unique" UNIQUE("reference_code"),
	CONSTRAINT "ambassador_applications_token_unique" UNIQUE("status_token_hash"),
	CONSTRAINT "ambassador_applications_idempotency_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "ambassador_applications_status_valid" CHECK ("status" IN ('SUBMITTED','UNDER_REVIEW','SHORTLISTED','ADDITIONAL_INFORMATION_REQUIRED','INTERVIEW_REQUIRED','ACCEPTED','REJECTED','WITHDRAWN','ARCHIVED')),
	CONSTRAINT "ambassador_applications_academic_year_valid" CHECK ("academic_year" IN ('foundation','year_1','year_2','year_3','year_4','year_5_plus')),
	CONSTRAINT "ambassador_applications_reach_valid" CHECK ("estimated_reach" IN ('under_50','50_100','101_300','301_500','over_500')),
	CONSTRAINT "ambassador_applications_availability_valid" CHECK ("weekly_availability" IN ('under_2h','2_4h','5_7h','8h_plus')),
	CONSTRAINT "ambassador_applications_group_members_valid" CHECK ("group_member_count" IS NULL OR "group_member_count" >= 0),
	CONSTRAINT "ambassador_applications_student_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_applications_university_fk" FOREIGN KEY ("university_id") REFERENCES "public"."campus_universities"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_applications_provisioned_by_fk" FOREIGN KEY ("provisioned_by") REFERENCES "public"."admins"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_applications_profile_fk" FOREIGN KEY ("ambassador_profile_student_id") REFERENCES "public"."campus_profiles"("student_id") ON DELETE SET NULL ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_applications_level_fk" FOREIGN KEY ("assigned_level_id") REFERENCES "public"."ambassador_levels"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ambassador_app_active_email_unique" ON "ambassador_applications" USING btree (lower("email")) WHERE "status" NOT IN ('REJECTED','WITHDRAWN','ARCHIVED');
--> statement-breakpoint
CREATE UNIQUE INDEX "ambassador_app_active_whatsapp_unique" ON "ambassador_applications" USING btree ("whatsapp") WHERE "status" NOT IN ('REJECTED','WITHDRAWN','ARCHIVED');
--> statement-breakpoint
CREATE INDEX "ambassador_app_status_idx" ON "ambassador_applications" USING btree ("status");
--> statement-breakpoint
CREATE INDEX "ambassador_app_university_idx" ON "ambassador_applications" USING btree ("university_name");
--> statement-breakpoint
CREATE INDEX "ambassador_app_year_idx" ON "ambassador_applications" USING btree ("academic_year");
--> statement-breakpoint
CREATE INDEX "ambassador_app_submitted_idx" ON "ambassador_applications" USING btree ("submitted_at");
--> statement-breakpoint
CREATE INDEX "ambassador_app_experience_idx" ON "ambassador_applications" USING btree ("has_experience");
--> statement-breakpoint
CREATE INDEX "ambassador_app_student_idx" ON "ambassador_applications" USING btree ("student_id");
--> statement-breakpoint
CREATE TABLE "ambassador_application_answers" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_id" integer NOT NULL,
	"question_key" text NOT NULL,
	"answer_text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ambassador_app_answers_app_fk" FOREIGN KEY ("application_id") REFERENCES "public"."ambassador_applications"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ambassador_app_answers_unique" ON "ambassador_application_answers" USING btree ("application_id","question_key");
--> statement-breakpoint
CREATE INDEX "ambassador_app_answers_app_idx" ON "ambassador_application_answers" USING btree ("application_id");
--> statement-breakpoint
CREATE TABLE "ambassador_application_status_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_id" integer NOT NULL,
	"previous_status" text,
	"new_status" text NOT NULL,
	"changed_by_admin_id" integer,
	"reason" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ambassador_status_history_app_fk" FOREIGN KEY ("application_id") REFERENCES "public"."ambassador_applications"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_status_history_admin_fk" FOREIGN KEY ("changed_by_admin_id") REFERENCES "public"."admins"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE INDEX "ambassador_status_history_app_idx" ON "ambassador_application_status_history" USING btree ("application_id","created_at");
--> statement-breakpoint
CREATE TABLE "ambassador_evaluations" (
	"application_id" integer PRIMARY KEY NOT NULL,
	"provisional_reach_score" integer DEFAULT 0 NOT NULL,
	"provisional_availability_score" integer DEFAULT 0 NOT NULL,
	"provisional_experience_score" integer DEFAULT 0 NOT NULL,
	"reach_score" integer DEFAULT 0 NOT NULL,
	"marketing_score" integer,
	"availability_score" integer DEFAULT 0 NOT NULL,
	"motivation_score" integer,
	"experience_score" integer DEFAULT 0 NOT NULL,
	"total_score" integer DEFAULT 0 NOT NULL,
	"manual_review_completed" boolean DEFAULT false NOT NULL,
	"classification" text DEFAULT 'PENDING_REVIEW' NOT NULL,
	"reviewer_admin_id" integer,
	"reviewed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ambassador_eval_bounds" CHECK ("provisional_reach_score" BETWEEN 0 AND 30 AND "provisional_availability_score" BETWEEN 0 AND 20 AND "provisional_experience_score" BETWEEN 0 AND 10 AND "reach_score" BETWEEN 0 AND 30 AND ("marketing_score" IS NULL OR "marketing_score" BETWEEN 0 AND 30) AND "availability_score" BETWEEN 0 AND 20 AND ("motivation_score" IS NULL OR "motivation_score" BETWEEN 0 AND 10) AND "experience_score" BETWEEN 0 AND 10 AND "total_score" BETWEEN 0 AND 100),
	CONSTRAINT "ambassador_eval_classification_valid" CHECK ("classification" IN ('PENDING_REVIEW','STRONG_CANDIDATE','REQUIRES_REVIEW','LOWER_PRIORITY')),
	CONSTRAINT "ambassador_eval_app_fk" FOREIGN KEY ("application_id") REFERENCES "public"."ambassador_applications"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_eval_reviewer_fk" FOREIGN KEY ("reviewer_admin_id") REFERENCES "public"."admins"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE TABLE "ambassador_admin_notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_id" integer NOT NULL,
	"admin_id" integer,
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ambassador_admin_notes_app_fk" FOREIGN KEY ("application_id") REFERENCES "public"."ambassador_applications"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_admin_notes_admin_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admins"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE INDEX "ambassador_admin_notes_app_idx" ON "ambassador_admin_notes" USING btree ("application_id","created_at");
--> statement-breakpoint
CREATE TABLE "ambassador_activation_invitations" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_id" integer NOT NULL,
	"email" varchar(255) NOT NULL,
	"token_hash" text NOT NULL,
	"ambassador_uid" text NOT NULL,
	"promo_code" text NOT NULL,
	"level_id" integer,
	"custom_rate_bps" integer,
	"discount_bps" integer,
	"eligible_course_ids" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"created_by_admin_id" integer,
	"expires_at" timestamp with time zone NOT NULL,
	"activated_at" timestamp with time zone,
	"activated_student_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ambassador_activation_app_unique" UNIQUE("application_id"),
	CONSTRAINT "ambassador_activation_token_unique" UNIQUE("token_hash"),
	CONSTRAINT "ambassador_activation_uid_unique" UNIQUE("ambassador_uid"),
	CONSTRAINT "ambassador_activation_code_unique" UNIQUE("promo_code"),
	CONSTRAINT "ambassador_activation_bps_bounds" CHECK (("custom_rate_bps" IS NULL OR "custom_rate_bps" BETWEEN 0 AND 10000) AND ("discount_bps" IS NULL OR "discount_bps" BETWEEN 0 AND 10000)),
	CONSTRAINT "ambassador_activation_app_fk" FOREIGN KEY ("application_id") REFERENCES "public"."ambassador_applications"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_activation_level_fk" FOREIGN KEY ("level_id") REFERENCES "public"."ambassador_levels"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_activation_admin_fk" FOREIGN KEY ("created_by_admin_id") REFERENCES "public"."admins"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_activation_student_fk" FOREIGN KEY ("activated_student_id") REFERENCES "public"."students"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE TABLE "ambassador_notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"application_id" integer NOT NULL,
	"student_id" integer,
	"channel" text NOT NULL,
	"template" text NOT NULL,
	"subject" text NOT NULL,
	"body_preview" text NOT NULL,
	"status" text DEFAULT 'sent' NOT NULL,
	"error_message" text,
	"sent_by_admin_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ambassador_notifications_channel_valid" CHECK ("channel" IN ('email','in_app')),
	CONSTRAINT "ambassador_notifications_status_valid" CHECK ("status" IN ('sent','failed','skipped')),
	CONSTRAINT "ambassador_notifications_app_fk" FOREIGN KEY ("application_id") REFERENCES "public"."ambassador_applications"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_notifications_student_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
	CONSTRAINT "ambassador_notifications_admin_fk" FOREIGN KEY ("sent_by_admin_id") REFERENCES "public"."admins"("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE INDEX "ambassador_notifications_app_idx" ON "ambassador_notifications" USING btree ("application_id","created_at");
--> statement-breakpoint
INSERT INTO "ambassador_program_settings" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "ambassador_levels" ("slug", "name_ar", "name_en", "rank_order", "requirements", "rewards", "responsibilities", "permissions", "requires_super_admin_approval")
VALUES
  ('campus_ambassador', 'سفير جامعي', 'Campus Ambassador', 1, '{}'::jsonb, '[]'::jsonb, '["تمثيل الأكاديمية بمهنية داخل الجامعة","مشاركة الروابط والأكواد المعتمدة فقط"]'::jsonb, '["personal_promo_code","personal_dashboard","marketing_kit"]'::jsonb, true),
  ('senior_ambassador', 'سفير أول', 'Senior Ambassador', 2, '{}'::jsonb, '[]'::jsonb, '["قيادة حملات ترويجية داخل الكلية","توجيه السفراء الجدد"]'::jsonb, '["personal_promo_code","personal_dashboard","marketing_kit","priority_campaigns"]'::jsonb, true),
  ('campus_leader', 'قائد الحرم الجامعي', 'Campus Leader', 3, '{}'::jsonb, '[]'::jsonb, '["تنسيق أنشطة السفراء داخل الجامعة","رفع تقارير احتياجات الطلاب"]'::jsonb, '["personal_promo_code","personal_dashboard","marketing_kit","priority_campaigns","campus_overview"]'::jsonb, true),
  ('university_manager', 'مدير الجامعة', 'University Manager', 4, '{}'::jsonb, '[]'::jsonb, '["الإشراف التنظيمي على فريق الجامعة بالتعاون مع إدارة الأكاديمية"]'::jsonb, '["personal_promo_code","personal_dashboard","marketing_kit","priority_campaigns","campus_overview","team_coordination"]'::jsonb, true)
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "campus_universities" ("name", "name_en", "category", "governorate", "faculties")
VALUES
  ('جامعة القاهرة', 'Cairo University', 'public', 'الجيزة', ARRAY['الحاسبات والذكاء الاصطناعي','الهندسة','التجارة','العلوم','الطب','الصيدلة','الحقوق','الاقتصاد والعلوم السياسية','الإعلام','الآداب']),
  ('جامعة عين شمس', 'Ain Shams University', 'public', 'القاهرة', ARRAY['الحاسبات والمعلومات','الهندسة','التجارة','العلوم','الطب','الصيدلة','الألسن','الحقوق','الآداب','التربية']),
  ('جامعة الإسكندرية', 'Alexandria University', 'public', 'الإسكندرية', ARRAY['الحاسبات وعلوم البيانات','الهندسة','التجارة','العلوم','الطب','الصيدلة','الحقوق','الآداب','الفنون الجميلة']),
  ('جامعة المنصورة', 'Mansoura University', 'public', 'الدقهلية', ARRAY['الحاسبات والمعلومات','الهندسة','التجارة','العلوم','الطب','الصيدلة','طب الأسنان','الحقوق','الآداب','التربية']),
  ('جامعة حلوان', 'Helwan University', 'public', 'القاهرة', ARRAY['الحاسبات والذكاء الاصطناعي','الهندسة','التجارة وإدارة الأعمال','العلوم','الفنون التطبيقية','الفنون الجميلة','الحقوق','الآداب']),
  ('جامعة الزقازيق', 'Zagazig University', 'public', 'الشرقية', ARRAY['الحاسبات والمعلومات','الهندسة','التجارة','العلوم','الطب','الصيدلة','الحقوق','الآداب']),
  ('جامعة طنطا', 'Tanta University', 'public', 'الغربية', ARRAY['الحاسبات والمعلومات','الهندسة','التجارة','العلوم','الطب','الصيدلة','الحقوق','الآداب']),
  ('جامعة بنها', 'Benha University', 'public', 'القليوبية', ARRAY['الحاسبات والذكاء الاصطناعي','الهندسة','التجارة','العلوم','الطب','الحقوق','الآداب']),
  ('جامعة المنوفية', 'Menoufia University', 'public', 'المنوفية', ARRAY['الحاسبات والمعلومات','الهندسة','الهندسة الإلكترونية بمنوف','التجارة','العلوم','الطب','الآداب']),
  ('جامعة كفر الشيخ', 'Kafrelsheikh University', 'public', 'كفر الشيخ', ARRAY['الحاسبات والمعلومات','الذكاء الاصطناعي','الهندسة','التجارة','العلوم','الطب','الصيدلة']),
  ('جامعة أسيوط', 'Assiut University', 'public', 'أسيوط', ARRAY['الحاسبات والمعلومات','الهندسة','التجارة','العلوم','الطب','الصيدلة','الحقوق']),
  ('جامعة سوهاج', 'Sohag University', 'public', 'سوهاج', ARRAY['الحاسبات والذكاء الاصطناعي','الهندسة','التجارة','العلوم','الطب','الآداب']),
  ('جامعة المنيا', 'Minia University', 'public', 'المنيا', ARRAY['الحاسبات والمعلومات','الهندسة','العلوم','الطب','الصيدلة','الألسن','الآداب']),
  ('جامعة بني سويف', 'Beni-Suef University', 'public', 'بني سويف', ARRAY['الحاسبات والذكاء الاصطناعي','الهندسة','التجارة','العلوم','الطب','الصيدلة']),
  ('جامعة الفيوم', 'Fayoum University', 'public', 'الفيوم', ARRAY['الحاسبات والذكاء الاصطناعي','الهندسة','العلوم','الطب','الصيدلة','الآداب']),
  ('جامعة قناة السويس', 'Suez Canal University', 'public', 'الإسماعيلية', ARRAY['الحاسبات والمعلومات','الهندسة','التجارة','العلوم','الطب','الصيدلة']),
  ('جامعة بورسعيد', 'Port Said University', 'public', 'بورسعيد', ARRAY['الهندسة','التجارة','العلوم','الطب','تكنولوجيا الإدارة ونظم المعلومات']),
  ('جامعة دمياط', 'Damietta University', 'public', 'دمياط', ARRAY['الحاسبات والذكاء الاصطناعي','الهندسة','التجارة','العلوم','الفنون التطبيقية','الآداب']),
  ('جامعة جنوب الوادي', 'South Valley University', 'public', 'قنا', ARRAY['الحاسبات والمعلومات','الهندسة','التجارة','العلوم','الطب','الصيدلة']),
  ('جامعة أسوان', 'Aswan University', 'public', 'أسوان', ARRAY['الهندسة','هندسة الطاقة','التجارة','العلوم','الطب','الألسن']),
  ('جامعة السويس', 'Suez University', 'public', 'السويس', ARRAY['الحاسبات والمعلومات','الهندسة','هندسة البترول والتعدين','التجارة','العلوم']),
  ('جامعة مدينة السادات', 'University of Sadat City', 'public', 'المنوفية', ARRAY['الحاسبات والذكاء الاصطناعي','التجارة','الحقوق','الصيدلة','الطب البيطري']),
  ('جامعة دمنهور', 'Damanhour University', 'public', 'البحيرة', ARRAY['الحاسبات والمعلومات','الهندسة','التجارة','العلوم','الصيدلة','الآداب']),
  ('جامعة مطروح', 'Matrouh University', 'public', 'مطروح', ARRAY['الحاسبات والذكاء الاصطناعي','التربية','الزراعة الصحراوية','التمريض']),
  ('جامعة الوادي الجديد', 'New Valley University', 'public', 'الوادي الجديد', ARRAY['العلوم','الهندسة','الطب','الصيدلة','الآداب']),
  ('جامعة العريش', 'Arish University', 'public', 'شمال سيناء', ARRAY['الحاسبات والمعلومات','العلوم','التجارة','الطب','الآداب']),
  ('جامعة الأقصر', 'Luxor University', 'public', 'الأقصر', ARRAY['الحاسبات والمعلومات','الفنون الجميلة','الألسن','الطب','السياحة والفنادق']),
  ('جامعة الأزهر', 'Al-Azhar University', 'public', 'القاهرة', ARRAY['الهندسة','العلوم','التجارة','الطب','الصيدلة','الشريعة والقانون','اللغات والترجمة']),
  ('الجامعة المصرية للتعلم الإلكتروني الأهلية', 'National Egyptian E-Learning University (EELU)', 'national', 'الجيزة', ARRAY['الحاسبات وتكنولوجيا المعلومات','إدارة الأعمال','الدراسات التربوية']),
  ('جامعة النيل الأهلية', 'Nile University', 'national', 'الجيزة', ARRAY['تكنولوجيا المعلومات وعلوم الحاسب','الهندسة والعلوم التطبيقية','إدارة الأعمال']),
  ('جامعة الجلالة الأهلية', 'Galala University', 'national', 'السويس', ARRAY['علوم وهندسة الحاسب','الهندسة','العلوم الإدارية','الطب','الصيدلة']),
  ('جامعة العلمين الدولية', 'Alamein International University', 'national', 'مطروح', ARRAY['علوم وهندسة الحاسب','الهندسة','الأعمال','الصيدلة','الفنون والتصميم']),
  ('جامعة الملك سلمان الدولية', 'King Salman International University', 'national', 'جنوب سيناء', ARRAY['علوم وهندسة الحاسب','الهندسة','العلوم الإدارية','الطب','الصيدلة']),
  ('جامعة المنصورة الجديدة', 'New Mansoura University', 'national', 'الدقهلية', ARRAY['علوم وهندسة الحاسب','الهندسة','الأعمال','الطب','الصيدلة']),
  ('جامعة بنها الأهلية', 'Benha National University', 'national', 'القليوبية', ARRAY['علوم الحاسب','الهندسة','الاقتصاد وإدارة الأعمال','الطب']),
  ('جامعة حلوان الأهلية', 'Helwan National University', 'national', 'القاهرة', ARRAY['علوم الحاسب وتكنولوجيا المعلومات','الهندسة','الإنسانيات والتجارة وإدارة الأعمال']),
  ('جامعة الإسكندرية الأهلية', 'Alexandria National University', 'national', 'الإسكندرية', ARRAY['الحاسبات وعلوم البيانات','الهندسة','الطب','الصيدلة','الأعمال']),
  ('جامعة المنصورة الأهلية', 'Mansoura National University', 'national', 'الدقهلية', ARRAY['الهندسة','الطب','طب الأسنان','الصيدلة','الاقتصاد والعلوم الإدارية']),
  ('الجامعة الألمانية بالقاهرة (GUC)', 'German University in Cairo (GUC)', 'private', 'القاهرة', ARRAY['هندسة وتكنولوجيا الإعلام','تكنولوجيا الإدارة','الهندسة وعلوم المواد','الصيدلة والتكنولوجيا الحيوية','العلوم التطبيقية والفنون']),
  ('الجامعة الأمريكية بالقاهرة (AUC)', 'American University in Cairo (AUC)', 'private', 'القاهرة', ARRAY['العلوم والهندسة','إدارة الأعمال','الشؤون الدولية والسياسات العامة','العلوم الإنسانية والاجتماعية']),
  ('الجامعة البريطانية في مصر (BUE)', 'British University in Egypt (BUE)', 'private', 'القاهرة', ARRAY['المعلوماتية وعلوم الحاسب','الهندسة','إدارة الأعمال والاقتصاد والعلوم السياسية','الصيدلة','الاتصال والإعلام']),
  ('جامعة مصر للعلوم والتكنولوجيا (MUST)', 'Misr University for Science and Technology (MUST)', 'private', 'الجيزة', ARRAY['تكنولوجيا المعلومات','الهندسة','الإدارة والاقتصاد','الطب البشري','الصيدلة']),
  ('جامعة 6 أكتوبر (O6U)', 'October 6 University (O6U)', 'private', 'الجيزة', ARRAY['نظم المعلومات وعلوم الحاسب','الهندسة','الاقتصاد والإدارة','الطب','الصيدلة']),
  ('جامعة أكتوبر للعلوم الحديثة والآداب (MSA)', 'October University for Modern Sciences and Arts (MSA)', 'private', 'الجيزة', ARRAY['علوم الحاسب','الهندسة','العلوم الإدارية','الصيدلة','الإعلام']),
  ('جامعة المستقبل في مصر (FUE)', 'Future University in Egypt (FUE)', 'private', 'القاهرة', ARRAY['الحاسبات وتكنولوجيا المعلومات','الهندسة والتكنولوجيا','التجارة وإدارة الأعمال','الصيدلة']),
  ('جامعة مصر الدولية (MIU)', 'Misr International University (MIU)', 'private', 'القاهرة', ARRAY['علوم الحاسب','الهندسة','إدارة الأعمال','الصيدلة','الألسن والإعلام']),
  ('جامعة الدلتا للعلوم والتكنولوجيا', 'Delta University for Science and Technology', 'private', 'الدقهلية', ARRAY['الذكاء الاصطناعي','الهندسة','إدارة الأعمال','الطب','الصيدلة']),
  ('جامعة فاروس بالإسكندرية (PUA)', 'Pharos University in Alexandria (PUA)', 'private', 'الإسكندرية', ARRAY['علوم الحاسب والذكاء الاصطناعي','الهندسة','العلوم المالية والإدارية','الصيدلة']),
  ('جامعة بدر بالقاهرة (BUC)', 'Badr University in Cairo (BUC)', 'private', 'القاهرة', ARRAY['الهندسة والتكنولوجيا','العلوم الإدارية والاقتصادية','الطب','الصيدلة']),
  ('جامعة هليوبوليس للتنمية المستدامة', 'Heliopolis University', 'private', 'القاهرة', ARRAY['الهندسة','إدارة الأعمال والاقتصاد','الصيدلة','العلاج الطبيعي']),
  ('الجامعة الحديثة للتكنولوجيا والمعلومات (MTI)', 'Modern University for Technology and Information (MTI)', 'private', 'القاهرة', ARRAY['الحاسبات والذكاء الاصطناعي','الهندسة','الإدارة','الإعلام','الطب']),
  ('جامعة حورس بمصر', 'Horus University Egypt', 'private', 'دمياط', ARRAY['الهندسة','إدارة الأعمال','الطب','الصيدلة','العلاج الطبيعي']),
  ('جامعة سيناء', 'Sinai University', 'private', 'شمال سيناء', ARRAY['تكنولوجيا المعلومات وعلوم الحاسب','الهندسة','إدارة الأعمال','الصيدلة','طب الأسنان']),
  ('الجامعة الروسية المصرية (ERU)', 'Egyptian Russian University (ERU)', 'private', 'القاهرة', ARRAY['الذكاء الاصطناعي','الهندسة','الإدارة والتكنولوجيا المهنية والحاسبات','الصيدلة']),
  ('جامعة النهضة ببني سويف (NUB)', 'Nahda University (NUB)', 'private', 'بني سويف', ARRAY['علوم الحاسب','الهندسة','إدارة الأعمال','الطب','الصيدلة']),
  ('جامعة القاهرة الجديدة التكنولوجية', 'New Cairo Technological University', 'technological', 'القاهرة', ARRAY['تكنولوجيا الصناعة والطاقة','تكنولوجيا المعلومات','الأطراف الصناعية والتقويمية']),
  ('جامعة الدلتا التكنولوجية', 'Delta Technological University', 'technological', 'المنوفية', ARRAY['تكنولوجيا الصناعة والطاقة','تكنولوجيا المعلومات','الميكاترونكس والأوتوترونكس']),
  ('جامعة بني سويف التكنولوجية', 'Beni-Suef Technological University', 'technological', 'بني سويف', ARRAY['الكلية المصرية الكورية لتكنولوجيا الصناعة والطاقة','تكنولوجيا المعلومات']),
  ('جامعة برج العرب التكنولوجية', 'Borg El Arab Technological University', 'technological', 'الإسكندرية', ARRAY['تكنولوجيا الصناعة والطاقة','تكنولوجيا العلوم الصحية','تكنولوجيا المعلومات']),
  ('جامعة 6 أكتوبر التكنولوجية', '6th of October Technological University', 'technological', 'الجيزة', ARRAY['تكنولوجيا الصناعة والطاقة','تكنولوجيا العلوم الصحية','تكنولوجيا المعلومات']),
  ('جامعة سمنود التكنولوجية', 'Samanoud Technological University', 'technological', 'الغربية', ARRAY['تكنولوجيا الصناعة والطاقة','تكنولوجيا التصنيع الغذائي']),
  ('جامعة أسيوط الجديدة التكنولوجية', 'New Assiut Technological University', 'technological', 'أسيوط', ARRAY['تكنولوجيا الصناعة والطاقة','تكنولوجيا العلوم الصحية']),
  ('جامعة طيبة التكنولوجية', 'Taiba Technological University', 'technological', 'الأقصر', ARRAY['تكنولوجيا الصناعة والطاقة','تكنولوجيا الخدمات السياحية والفندقية']),
  ('الأكاديمية العربية للعلوم والتكنولوجيا والنقل البحري (AASTMT)', 'Arab Academy for Science, Technology & Maritime Transport', 'institute', 'الإسكندرية', ARRAY['الحاسبات وتكنولوجيا المعلومات','الهندسة والتكنولوجيا','الإدارة والتكنولوجيا','اللغة والإعلام']),
  ('المعهد التكنولوجي العالي بالعاشر من رمضان (HTI)', 'Higher Technological Institute (HTI)', 'institute', 'الشرقية', ARRAY['الهندسة','علوم الحاسب','إدارة الأعمال']),
  ('أكاديمية الشروق', 'El Shorouk Academy', 'institute', 'القاهرة', ARRAY['المعهد العالي للهندسة','المعهد العالي للحاسبات وتكنولوجيا المعلومات','المعهد الدولي العالي للإعلام']),
  ('الأكاديمية الحديثة بالمعادي (Modern Academy)', 'Modern Academy in Maadi', 'institute', 'القاهرة', ARRAY['علوم الكمبيوتر وتكنولوجيا الإدارة','الهندسة والتكنولوجيا']),
  ('أكاديمية أخبار اليوم', 'Akhbar El Yom Academy', 'institute', 'الجيزة', ARRAY['الهندسة','علوم الحاسب وتكنولوجيا المعلومات','الصحافة والإعلام','إدارة الأعمال']),
  ('معهد طيبة العالي', 'Thebes Higher Institute', 'institute', 'القاهرة', ARRAY['الهندسة','الحاسبات والعلوم الإدارية','تكنولوجيا الإدارة والمعلومات']),
  ('معهد العبور العالي', 'Obour Higher Institute', 'institute', 'القليوبية', ARRAY['الهندسة والتكنولوجيا','الإدارة والحاسبات ونظم المعلومات']),
  ('المعهد الكندي العالي (CIC)', 'Canadian International College (CIC)', 'institute', 'القاهرة', ARRAY['الهندسة','تكنولوجيا إدارة الأعمال','الإعلام','تكنولوجيا المعلومات'])
ON CONFLICT ("name") DO NOTHING;
