CREATE TYPE "public"."credential_provider" AS ENUM('rik');--> statement-breakpoint
CREATE TABLE "building_credentials" (
	"building_id" uuid NOT NULL,
	"provider" "credential_provider" NOT NULL,
	"login" text NOT NULL,
	"secret_encrypted" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	CONSTRAINT "building_credentials_building_id_provider_pk" PRIMARY KEY("building_id","provider")
);
--> statement-breakpoint
ALTER TABLE "building_credentials" ADD CONSTRAINT "building_credentials_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "building_credentials" ADD CONSTRAINT "building_credentials_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;