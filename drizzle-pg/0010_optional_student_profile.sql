ALTER TABLE "pending_student_registrations" ALTER COLUMN "phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "pending_student_registrations" ALTER COLUMN "study_year" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "pending_student_registrations" ALTER COLUMN "faculty" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "pending_student_registrations" ALTER COLUMN "university" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ALTER COLUMN "phone" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ALTER COLUMN "study_year" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ALTER COLUMN "faculty" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "students" ALTER COLUMN "university" DROP NOT NULL;