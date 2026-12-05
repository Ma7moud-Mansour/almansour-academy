ALTER TABLE "campus_awards" ADD COLUMN "threshold" integer;--> statement-breakpoint
ALTER TABLE "campus_awards" ADD COLUMN "bonus" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campus_awards" ADD COLUMN "promote" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "campus_awards" ADD COLUMN "fulfilled" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "campus_rewards" ADD COLUMN "bonus" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "campus_rewards" ADD COLUMN "promote" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
INSERT INTO campus_assets(title,category,url,published) VALUES ('El Mansour Academy', 'branding', '/almansour-logo.webp', true);
