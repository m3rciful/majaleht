CREATE TYPE "public"."invitation_kind" AS ENUM('building_role', 'apartment_member');--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"building_id" uuid NOT NULL,
	"email" text NOT NULL,
	"kind" "invitation_kind" NOT NULL,
	"role" "building_role",
	"relation" "member_relation",
	"apartment_id" uuid,
	"make_representative" boolean DEFAULT false NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"invited_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invitations_tokenHash_unique" UNIQUE("token_hash"),
	CONSTRAINT "invitations_target" CHECK (("invitations"."kind" = 'building_role' and "invitations"."role" is not null and "invitations"."relation" is null and "invitations"."apartment_id" is null)
        or ("invitations"."kind" = 'apartment_member' and "invitations"."role" is null and "invitations"."relation" is not null and "invitations"."apartment_id" is not null)),
	CONSTRAINT "invitations_representative_is_owner" CHECK (not "invitations"."make_representative" or "invitations"."relation" = 'owner')
);
--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_building_id_buildings_id_fk" FOREIGN KEY ("building_id") REFERENCES "public"."buildings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_apartment_id_apartments_id_fk" FOREIGN KEY ("apartment_id") REFERENCES "public"."apartments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invitations_building_id_index" ON "invitations" USING btree ("building_id");--> statement-breakpoint
CREATE INDEX "invitations_email_index" ON "invitations" USING btree ("email");