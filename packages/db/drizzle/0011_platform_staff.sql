CREATE TYPE "public"."platform_role" AS ENUM('platform_owner', 'developer', 'support', 'billing');--> statement-breakpoint
CREATE TABLE "platform_staff" (
	"email" text PRIMARY KEY NOT NULL,
	"role" "platform_role" NOT NULL,
	"added_by" text NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Admin-only, like admin_audit: business pages (vap_app) cannot read who is platform staff.
GRANT SELECT, INSERT, UPDATE, DELETE ON platform_staff TO vap_admin;
--> statement-breakpoint
-- Business roles are now owner, admin, manager, staff and viewer. Better Auth's default
-- "member" (read-only until now) becomes "viewer"; owners stay owners.
UPDATE "member" SET "role" = 'viewer' WHERE "role" = 'member';
