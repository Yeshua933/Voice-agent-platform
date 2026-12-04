CREATE TABLE "user_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"locale" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "country" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "locale" text;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON user_settings TO vap_admin;
--> statement-breakpoint
-- G6 default: businesses in a Mexican time zone are in Mexico; their language follows the country default.
UPDATE tenants SET country = 'MX' WHERE country IS NULL AND timezone IN ('America/Mexico_City', 'America/Cancun', 'America/Merida', 'America/Monterrey', 'America/Matamoros', 'America/Chihuahua', 'America/Ciudad_Juarez', 'America/Ojinaga', 'America/Mazatlan', 'America/Bahia_Banderas', 'America/Hermosillo', 'America/Tijuana');
