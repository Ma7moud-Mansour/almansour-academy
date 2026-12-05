ALTER TABLE "campus_orders" ADD COLUMN "promo_code" text;--> statement-breakpoint
ALTER TABLE "campus_orders" ADD COLUMN "click_id" uuid;--> statement-breakpoint
ALTER TABLE "campus_orders" ADD CONSTRAINT "campus_orders_click_id_campus_clicks_id_fk" FOREIGN KEY ("click_id") REFERENCES "public"."campus_clicks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "campus_unreleased" ON "campus_orders" USING btree ("maturity","ambassador_id") WHERE verified is not null and released is null and ambassador_id is not null;