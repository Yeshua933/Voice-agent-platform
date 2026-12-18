CREATE TABLE "doc_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doc_key" text NOT NULL,
	"source_doc_id" text NOT NULL,
	"kind" text DEFAULT 'comment' NOT NULL,
	"section_ref" text,
	"body" text NOT NULL,
	"author_email" text NOT NULL,
	"author_name" text NOT NULL,
	"author_role" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"resolution_note" text,
	"resolved_by" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "doc_comment_replies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"comment_id" uuid NOT NULL REFERENCES "doc_comments"("id") ON DELETE CASCADE,
	"body" text NOT NULL,
	"author_email" text NOT NULL,
	"author_name" text NOT NULL,
	"author_role" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "doc_comments_key_status_idx" ON "doc_comments" USING btree ("doc_key","status","created_at");
--> statement-breakpoint
CREATE INDEX "doc_comments_status_idx" ON "doc_comments" USING btree ("status","created_at");
--> statement-breakpoint
CREATE INDEX "doc_comment_replies_comment_idx" ON "doc_comment_replies" USING btree ("comment_id","created_at");
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON doc_comments, doc_comment_replies TO vap_admin;
