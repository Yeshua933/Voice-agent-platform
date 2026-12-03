-- Better Auth tables for the portal (magic link + organization plugins), generated with
-- apps/portal/scripts/auth-schema.ts from better-auth 1.7.26 on 2026-12-03.
-- organization.id is the tenant ID (tenants.id). These are not tenant tables: Better Auth
-- reads them as role vap_auth, which can touch nothing else.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'vap_auth') THEN
    CREATE ROLE vap_auth NOLOGIN;
  END IF;
END
$$;
--> statement-breakpoint
create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
--> statement-breakpoint
create table "session" ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade, "activeOrganizationId" text);
--> statement-breakpoint
create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null);
--> statement-breakpoint
create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
--> statement-breakpoint
create table "organization" ("id" text not null primary key, "name" text not null, "slug" text not null unique, "logo" text, "createdAt" timestamptz not null, "metadata" text);
--> statement-breakpoint
create table "member" ("id" text not null primary key, "organizationId" text not null references "organization" ("id") on delete cascade, "userId" text not null references "user" ("id") on delete cascade, "role" text not null, "createdAt" timestamptz not null);
--> statement-breakpoint
create table "invitation" ("id" text not null primary key, "organizationId" text not null references "organization" ("id") on delete cascade, "email" text not null, "role" text, "status" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "inviterId" text not null references "user" ("id") on delete cascade);
--> statement-breakpoint
create index "session_userId_idx" on "session" ("userId");
--> statement-breakpoint
create index "account_userId_idx" on "account" ("userId");
--> statement-breakpoint
create index "verification_identifier_idx" on "verification" ("identifier");
--> statement-breakpoint
create index "member_organizationId_idx" on "member" ("organizationId");
--> statement-breakpoint
create index "member_userId_idx" on "member" ("userId");
--> statement-breakpoint
create index "invitation_organizationId_idx" on "invitation" ("organizationId");
--> statement-breakpoint
create index "invitation_email_idx" on "invitation" ("email");
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO vap_auth;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "user", "session", "account", "verification", "organization", "member", "invitation" TO vap_auth;
--> statement-breakpoint
-- The platform admin reads auth tables (e.g. to list members); tenant pages never do.
GRANT SELECT ON "user", "organization", "member", "invitation" TO vap_admin;
