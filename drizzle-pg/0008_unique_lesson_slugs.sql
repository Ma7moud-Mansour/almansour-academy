DROP INDEX "lessons_module_slug_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "lessons_slug_unique" ON "lessons" USING btree ("slug");
