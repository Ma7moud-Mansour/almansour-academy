CREATE TABLE "campus_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"data" text NOT NULL,
	"mime" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "campus_universities" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"faculties" text[] NOT NULL,
	CONSTRAINT "campus_universities_name_unique" UNIQUE("name")
);
