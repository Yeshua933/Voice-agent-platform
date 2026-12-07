CREATE TYPE "public"."topic_status" AS ENUM('new', 'answered', 'confirmed', 'reopened', 'dismissed');--> statement-breakpoint
CREATE TABLE "knowledge_topics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" text NOT NULL,
	"key" text NOT NULL,
	"kind" text,
	"label" text NOT NULL,
	"status" "topic_status" DEFAULT 'new' NOT NULL,
	"dismiss_reason" text,
	"answered_by_version_id" uuid,
	"answered_at" timestamp with time zone,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text,
	"merged_into_id" uuid
);
--> statement-breakpoint
ALTER TABLE "unanswered_questions" ADD COLUMN "topic_id" uuid;--> statement-breakpoint
ALTER TABLE "unanswered_questions" ADD COLUMN "detector" text;--> statement-breakpoint
ALTER TABLE "unanswered_questions" ADD COLUMN "detector_version" text;--> statement-breakpoint
ALTER TABLE "knowledge_topics" ADD CONSTRAINT "knowledge_topics_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_topics" ADD CONSTRAINT "knowledge_topics_answered_by_version_id_context_versions_id_fk" FOREIGN KEY ("answered_by_version_id") REFERENCES "public"."context_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_topics" ADD CONSTRAINT "knowledge_topics_merged_into_id_knowledge_topics_id_fk" FOREIGN KEY ("merged_into_id") REFERENCES "public"."knowledge_topics"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "knowledge_topics_tenant_key_idx" ON "knowledge_topics" USING btree ("tenant_id","key");--> statement-breakpoint
CREATE INDEX "knowledge_topics_tenant_status_idx" ON "knowledge_topics" USING btree ("tenant_id","status");--> statement-breakpoint
ALTER TABLE "unanswered_questions" ADD CONSTRAINT "unanswered_questions_topic_id_knowledge_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."knowledge_topics"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "unanswered_questions_topic_idx" ON "unanswered_questions" USING btree ("topic_id");--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON knowledge_topics TO vap_app, vap_admin;
--> statement-breakpoint
ALTER TABLE knowledge_topics ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE knowledge_topics FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON knowledge_topics USING (tenant_id = current_setting('app.tenant_id', true)) WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
