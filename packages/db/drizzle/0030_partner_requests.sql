ALTER TYPE "public"."platform_role" ADD VALUE 'partner';--> statement-breakpoint
CREATE TABLE "partner_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business" text NOT NULL,
	"requester" text NOT NULL,
	"kind" text NOT NULL,
	"baseline" jsonb NOT NULL,
	"proposal" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewer" text,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "admin_audit" ADD COLUMN "before_value" jsonb;--> statement-breakpoint
ALTER TABLE "admin_audit" ADD COLUMN "after_value" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "partner_one_pending" ON "partner_requests" USING btree ("business","kind","requester") WHERE status = 'pending';
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON partner_requests TO vap_admin;
