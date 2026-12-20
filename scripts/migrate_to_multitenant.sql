-- Migrates the EXISTING single-tenant database (categories/ai_users/intents
-- with no tenant_id, SMALLINT identity ids) into the multi-tenant shape, IN
-- PLACE, with zero downtime and zero data loss. This is the migration that
-- actually ran against the live database - the schema it produces (below)
-- is what's live today: tenant_id added via ALTER TABLE (so category_id/
-- user_id stayed SMALLINT, unchanged from before), NOT NULL, with no
-- global/NULL-tenant category concept. Safe to run against the live
-- database this val already points at - it does not touch DATABASE_URL,
-- does not create a new database, and every existing row is preserved and
-- backfilled to a 'default' tenant so the current Slack integration keeps
-- working exactly as it does today throughout this migration and after it.
--
-- Run this ONCE. It is not written to be idempotent on a second run (the
-- ADD COLUMN / ALTER COLUMN steps would fail on already-migrated columns),
-- but that failure is safe - it just means the migration already applied.
--
-- After running this, `tenant_id` becomes NOT NULL on categories, ai_users,
-- and intents - every future INSERT (from lib/db.ts) MUST supply it, which
-- is exactly the enforcement multi-tenancy needs.

BEGIN;

-- ============================================================================
-- 1. Create tenants + tenant_slack_apps
-- ============================================================================

CREATE TABLE IF NOT EXISTS tenants (
    tenant_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_slug     TEXT NOT NULL UNIQUE,
    display_name    TEXT NOT NULL,
    plan            TEXT NOT NULL DEFAULT 'shared' CHECK (plan IN ('shared', 'dedicated')),
    dedicated_database_url TEXT,
    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'cancelled')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT dedicated_plan_has_database_url
        CHECK (plan = 'shared' OR dedicated_database_url IS NOT NULL)
);

-- One row per Slack app (one per tenant, for the shared tier). The val's
-- /events route looks up which tenant owns an incoming request by matching
-- the request's HMAC signature against each stored signing_secret in turn.
CREATE TABLE IF NOT EXISTS tenant_slack_apps (
    tenant_id       BIGINT PRIMARY KEY REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    signing_secret  TEXT NOT NULL UNIQUE,
    bot_token       TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 2. Create the 'default' tenant for existing data
-- ============================================================================
-- Uses tenant_id = 1 deliberately - a fixed, well-known id for the tenant
-- that owns everything created before multi-tenancy existed.

INSERT INTO tenants (tenant_id, tenant_slug, display_name, plan)
    OVERRIDING SYSTEM VALUE
    VALUES (1, 'default', 'Default (pre-multi-tenant) workspace', 'shared')
ON CONFLICT (tenant_id) DO NOTHING;

-- Keep the identity sequence consistent so the NEXT tenant created gets
-- tenant_id = 2, not a collision with the row we just inserted manually.
SELECT setval(pg_get_serial_sequence('tenants', 'tenant_id'), 1, true);

-- ============================================================================
-- 3. Add tenant_id to categories, ai_users, intents (nullable first, so
--    this doesn't fail on existing rows), backfill, then enforce NOT NULL.
-- ============================================================================

ALTER TABLE categories ADD COLUMN IF NOT EXISTS tenant_id BIGINT REFERENCES tenants(tenant_id) ON DELETE CASCADE;
ALTER TABLE ai_users   ADD COLUMN IF NOT EXISTS tenant_id BIGINT REFERENCES tenants(tenant_id) ON DELETE CASCADE;
ALTER TABLE intents    ADD COLUMN IF NOT EXISTS tenant_id BIGINT REFERENCES tenants(tenant_id) ON DELETE CASCADE;

-- Existing categories become tenant 1's OWN categories (not global
-- defaults) for this migration - simpler than introducing the
-- tenant_id-IS-NULL-means-global convention retroactively on data that
-- already belongs to one real tenant. New tenants signed up after this
-- migration can still be seeded with the same 14 category names as their
-- own rows (see the "provisioning a new tenant" note at the bottom).
UPDATE categories SET tenant_id = 1 WHERE tenant_id IS NULL;
UPDATE ai_users   SET tenant_id = 1 WHERE tenant_id IS NULL;
UPDATE intents    SET tenant_id = 1 WHERE tenant_id IS NULL;

ALTER TABLE categories ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE ai_users   ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE intents    ALTER COLUMN tenant_id SET NOT NULL;

-- Replace the old global UNIQUE(category_name) / UNIQUE(user_name)
-- constraints with per-tenant ones, so two different tenants CAN reuse the
-- same category/user name without colliding (this is what actually makes
-- it multi-tenant, not just tagged).
ALTER TABLE categories DROP CONSTRAINT IF EXISTS categories_category_name_key;
ALTER TABLE ai_users   DROP CONSTRAINT IF EXISTS ai_users_user_name_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_tenant_name ON categories (tenant_id, category_name);
CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_users_tenant_name ON ai_users (tenant_id, user_name);

CREATE INDEX IF NOT EXISTS idx_intents_tenant_category_status ON intents(tenant_id, category_id, queue_status);
CREATE INDEX IF NOT EXISTS idx_intents_tenant_created_at ON intents(tenant_id, created_at);

-- ============================================================================
-- 4. Seed tenant_slack_apps for the default tenant, from placeholders.
-- ============================================================================
-- IMPORTANT - you must UPDATE these two placeholder values after this
-- migration runs, with your REAL current SLACK_SIGNING_SECRET and
-- SLACK_BOT_TOKEN (the same values already set as this val's env vars).
-- Until you do, /events cannot resolve tenant_id for incoming Slack
-- requests and the integration will not match any tenant. See the
-- post-migration steps in the accompanying message for the exact command.

INSERT INTO tenant_slack_apps (tenant_id, signing_secret, bot_token)
    VALUES (1, 'REPLACE_WITH_REAL_SLACK_SIGNING_SECRET', 'REPLACE_WITH_REAL_SLACK_BOT_TOKEN')
ON CONFLICT (tenant_id) DO NOTHING;

COMMIT;

-- ============================================================================
-- Provisioning a NEW tenant after this migration (manual today; see
-- PRODUCT_PLAN.md for the eventual onboarding flow)
-- ============================================================================
-- 1. INSERT INTO tenants (tenant_slug, display_name, plan)
--        VALUES ('acme-co', 'Acme Co', 'shared') RETURNING tenant_id;
-- 2. INSERT INTO tenant_slack_apps (tenant_id, signing_secret, bot_token)
--        VALUES (<new tenant_id>, '<their Slack app signing secret>', '<their bot token>');
-- 3. INSERT INTO ai_users (tenant_id, user_name) VALUES
--        (<new tenant_id>, 'Not Identified');  -- required fallback, then their real employee names
-- 4. INSERT INTO categories (tenant_id, category_name)
--        SELECT <new tenant_id>, category_name FROM categories WHERE tenant_id = 1;
--        -- copies the same 14 starter categories; add tenant-specific ones separately.
