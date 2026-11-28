CREATE TYPE "public"."reading_channel" AS ENUM('app', 'paper');--> statement-breakpoint
CREATE TABLE "meter_readings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"meter_id" uuid NOT NULL,
	"value" numeric(12, 3) NOT NULL,
	"corrected_by" text,
	"corrected_at" timestamp with time zone,
	CONSTRAINT "meter_readings_submissionId_meterId_unique" UNIQUE("submission_id","meter_id"),
	CONSTRAINT "meter_readings_value_not_negative" CHECK ("meter_readings"."value" >= 0)
);
--> statement-breakpoint
CREATE TABLE "reading_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"apartment_id" uuid NOT NULL,
	"period" text NOT NULL,
	"channel" "reading_channel" NOT NULL,
	"reading_date" date NOT NULL,
	"submitted_by" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "reading_submissions_apartmentId_period_unique" UNIQUE("apartment_id","period"),
	CONSTRAINT "reading_submissions_period_format" CHECK ("reading_submissions"."period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_submission_id_reading_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."reading_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_meter_id_meters_id_fk" FOREIGN KEY ("meter_id") REFERENCES "public"."meters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_corrected_by_users_id_fk" FOREIGN KEY ("corrected_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reading_submissions" ADD CONSTRAINT "reading_submissions_apartment_id_apartments_id_fk" FOREIGN KEY ("apartment_id") REFERENCES "public"."apartments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reading_submissions" ADD CONSTRAINT "reading_submissions_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reading_submissions" ADD CONSTRAINT "reading_submissions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meter_readings_meter_id_index" ON "meter_readings" USING btree ("meter_id");