CREATE TYPE "public"."apartment_status" AS ENUM('active', 'vacant');--> statement-breakpoint
CREATE TYPE "public"."building_role" AS ENUM('chairman', 'board_member', 'accountant');--> statement-breakpoint
CREATE TYPE "public"."building_source" AS ENUM('manual', 'rik');--> statement-breakpoint
CREATE TYPE "public"."heating_type" AS ENUM('central', 'local', 'other');--> statement-breakpoint
CREATE TYPE "public"."locale" AS ENUM('et', 'ru', 'en');--> statement-breakpoint
CREATE TYPE "public"."member_permission" AS ENUM('readings.submit', 'faults.create', 'documents.owners', 'members.invite', 'billing.view', 'votes.cast');--> statement-breakpoint
CREATE TYPE "public"."member_relation" AS ENUM('owner', 'resident');--> statement-breakpoint
CREATE TYPE "public"."meter_location" AS ENUM('kitchen', 'bathroom', 'other');--> statement-breakpoint
CREATE TYPE "public"."meter_type" AS ENUM('cold_water', 'hot_water', 'gas', 'heat', 'electricity');--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"phone" text,
	"locale" "locale" DEFAULT 'et' NOT NULL,
	"is_system_admin" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "apartments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"building_id" uuid NOT NULL,
	"staircase_id" uuid NOT NULL,
	"number" text NOT NULL,
	"floor" integer NOT NULL,
	"rooms" integer,
	"position" integer,
	"area_m2" numeric(8, 2),
	"share_numerator" integer,
	"share_denominator" integer,
	"vote_weight" numeric(6, 2),
	"status" "apartment_status" DEFAULT 'active' NOT NULL,
	"status_changed_at" timestamp with time zone,
	"status_changed_by" text,
	CONSTRAINT "apartments_buildingId_number_unique" UNIQUE("building_id","number"),
	CONSTRAINT "apartments_share_complete" CHECK (("apartments"."share_numerator" is null) = ("apartments"."share_denominator" is null)),
	CONSTRAINT "apartments_share_valid" CHECK ("apartments"."share_denominator" is null or ("apartments"."share_denominator" > 0 and "apartments"."share_numerator" >= 0))
);
--> statement-breakpoint
CREATE TABLE "building_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"building_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" "building_role" NOT NULL,
	"assigned_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "building_roles_buildingId_userId_role_unique" UNIQUE("building_id","user_id","role")
);
--> statement-breakpoint
CREATE TABLE "building_rules" (
	"building_id" uuid PRIMARY KEY NOT NULL,
	"rules" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
CREATE TABLE "buildings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ku_name" text NOT NULL,
	"ku_reg_code" text,
	"address" text NOT NULL,
	"ehr_code" text,
	"built_year" integer,
	"floors" integer,
	"has_elevator" boolean,
	"heating_type" "heating_type",
	"energy_class" text,
	"total_apartment_area_m2" numeric(10, 2),
	"source" "building_source" DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staircases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"building_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"floors" integer NOT NULL,
	"floor_layout" jsonb NOT NULL,
	"floor_overrides" jsonb,
	"first_apartment_number" integer NOT NULL,
	CONSTRAINT "staircases_buildingId_number_unique" UNIQUE("building_id","number"),
	CONSTRAINT "staircases_id_buildingId_unique" UNIQUE("id","building_id"),
	CONSTRAINT "staircases_floors_positive" CHECK ("staircases"."floors" > 0)
);
--> statement-breakpoint
CREATE TABLE "apartment_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"apartment_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"relation" "member_relation" NOT NULL,
	"is_voting_representative" boolean DEFAULT false NOT NULL,
	"valid_from" date DEFAULT current_date NOT NULL,
	"valid_to" date,
	"added_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "apartment_members_representative_is_owner" CHECK (not "apartment_members"."is_voting_representative" or "apartment_members"."relation" = 'owner'),
	CONSTRAINT "apartment_members_valid_range" CHECK ("apartment_members"."valid_to" is null or "apartment_members"."valid_to" >= "apartment_members"."valid_from")
);
--> statement-breakpoint
CREATE TABLE "member_permissions" (
	"member_id" uuid NOT NULL,
	"permission" "member_permission" NOT NULL,
	"granted_by" text,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_permissions_member_id_permission_pk" PRIMARY KEY("member_id","permission")
);
--> statement-breakpoint
CREATE TABLE "meters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"apartment_id" uuid NOT NULL,
	"type" "meter_type" NOT NULL,
	"location" "meter_location",
	"serial_number" text,
	"verification_due" date,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "apartments" ADD CONSTRAINT "apartments_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apartments" ADD CONSTRAINT "apartments_status_changed_by_users_id_fk" FOREIGN KEY ("status_changed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apartments" ADD CONSTRAINT "apartments_staircase_same_building_fk" FOREIGN KEY ("staircase_id","building_id") REFERENCES "public"."staircases"("id","building_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "building_roles" ADD CONSTRAINT "building_roles_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "building_roles" ADD CONSTRAINT "building_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "building_roles" ADD CONSTRAINT "building_roles_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "building_rules" ADD CONSTRAINT "building_rules_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "building_rules" ADD CONSTRAINT "building_rules_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staircases" ADD CONSTRAINT "staircases_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apartment_members" ADD CONSTRAINT "apartment_members_apartment_id_apartments_id_fk" FOREIGN KEY ("apartment_id") REFERENCES "public"."apartments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apartment_members" ADD CONSTRAINT "apartment_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apartment_members" ADD CONSTRAINT "apartment_members_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_permissions" ADD CONSTRAINT "member_permissions_member_id_apartment_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."apartment_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_permissions" ADD CONSTRAINT "member_permissions_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meters" ADD CONSTRAINT "meters_apartment_id_apartments_id_fk" FOREIGN KEY ("apartment_id") REFERENCES "public"."apartments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "apartments_staircase_id_index" ON "apartments" USING btree ("staircase_id");--> statement-breakpoint
CREATE INDEX "building_roles_user_id_index" ON "building_roles" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "building_roles_one_chairman" ON "building_roles" USING btree ("building_id") WHERE "building_roles"."role" = 'chairman';--> statement-breakpoint
CREATE INDEX "apartment_members_user_id_index" ON "apartment_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "apartment_members_one_active" ON "apartment_members" USING btree ("apartment_id","user_id") WHERE "apartment_members"."valid_to" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "apartment_members_one_representative" ON "apartment_members" USING btree ("apartment_id") WHERE "apartment_members"."is_voting_representative" and "apartment_members"."valid_to" is null;--> statement-breakpoint
CREATE INDEX "meters_apartment_id_index" ON "meters" USING btree ("apartment_id");