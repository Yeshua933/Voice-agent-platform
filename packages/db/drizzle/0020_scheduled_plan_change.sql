ALTER TABLE "subscriptions" ADD COLUMN "scheduled_plan_key" text;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "scheduled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_scheduled_plan_key_plans_key_fk" FOREIGN KEY ("scheduled_plan_key") REFERENCES "public"."plans"("key") ON DELETE no action ON UPDATE no action;