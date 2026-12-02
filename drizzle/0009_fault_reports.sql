ALTER TABLE "apartments" ADD CONSTRAINT "apartments_id_buildingId_unique" UNIQUE("id","building_id");--> statement-breakpoint
CREATE TYPE "public"."fault_status" AS ENUM('new', 'in_progress', 'resolved', 'rejected');--> statement-breakpoint
CREATE TABLE "fault_report_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"author_id" text,
	"body" text,
	"status_from" "fault_status",
	"status_to" "fault_status",
	"created_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "fault_report_comments_not_empty" CHECK ("fault_report_comments"."status_to" is not null or btrim(coalesce("fault_report_comments"."body", '')) <> '')
);
--> statement-breakpoint
CREATE TABLE "fault_report_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	CONSTRAINT "fault_report_photos_fileId_unique" UNIQUE("file_id")
);
--> statement-breakpoint
CREATE TABLE "fault_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"building_id" uuid NOT NULL,
	"apartment_id" uuid,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"category" text NOT NULL,
	"location_note" text,
	"status" "fault_status" DEFAULT 'new' NOT NULL,
	"reporter_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fault_reports_title_not_empty" CHECK (btrim("fault_reports"."title") <> ''),
	CONSTRAINT "fault_reports_description_not_empty" CHECK (btrim("fault_reports"."description") <> ''),
	CONSTRAINT "fault_reports_category_not_empty" CHECK (btrim("fault_reports"."category") <> '')
);
--> statement-breakpoint
ALTER TABLE "fault_report_comments" ADD CONSTRAINT "fault_report_comments_report_id_fault_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."fault_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fault_report_comments" ADD CONSTRAINT "fault_report_comments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fault_report_photos" ADD CONSTRAINT "fault_report_photos_report_id_fault_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."fault_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fault_report_photos" ADD CONSTRAINT "fault_report_photos_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fault_reports" ADD CONSTRAINT "fault_reports_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fault_reports" ADD CONSTRAINT "fault_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fault_reports" ADD CONSTRAINT "fault_reports_apartment_same_building_fk" FOREIGN KEY ("apartment_id","building_id") REFERENCES "public"."apartments"("id","building_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fault_report_comments_report_id_created_at_index" ON "fault_report_comments" USING btree ("report_id","created_at");--> statement-breakpoint
CREATE INDEX "fault_report_photos_report_id_position_index" ON "fault_report_photos" USING btree ("report_id","position");--> statement-breakpoint
CREATE INDEX "fault_reports_building_id_status_created_at_index" ON "fault_reports" USING btree ("building_id","status","created_at");--> statement-breakpoint
CREATE INDEX "fault_reports_apartment_id_index" ON "fault_reports" USING btree ("apartment_id");