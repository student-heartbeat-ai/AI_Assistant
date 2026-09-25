-- Multi-tenant version of intent_schema.sql.
--
-- Every tenant-owned table carries a tenant_id, including on a DEDICATED
-- (single-customer) database, where it's simply always the same constant
-- value for that whole database. This is deliberate: it means a shared-tier
-- customer can be migrated to a dedicated database later via a plain data
-- export/import (pg_dump --where or a SELECT ... WHERE tenant_id = X), with
-- zero schema rewrite and zero application-code changes - the app always
-- filters by tenant_id regardless of which tier a given database serves.
--
-- Isolation model: single database, tenant_id column + app-level filtering
-- (every query includes tenant_id in its WHERE clause). This file also
-- defines Postgres Row-Level Security (RLS) policies as a second,
-- defense-in-depth layer - see the "Row-Level Security" section at the
-- bottom. RLS is optional to enable but strongly recommended for the
-- shared-tier database specifically: it means a bug that forgets a
-- tenant_id filter fails closed (returns zero rows) instead of leaking
-- another tenant's data.
--
-- Relationship to intent_schema.sql (the original, single-tenant version):
-- that file remains the reference for a from-scratch dedicated deployment
-- where you never intend to run more than one tenant in that database (the
-- "dedicated tier, deployed the simple way" case). This file is for the
-- shared tier, or for a dedicated deployment you want to keep
-- schema-identical to the shared tier for easy tier migration either
-- direction later.
--
-- IMPORTANT - do not run this directly against a database that already has
-- intent_schema.sql's tables. `CREATE TABLE IF NOT EXISTS categories (...)`
-- will silently do nothing if a `categories` table already exists (even
-- with the OLD, non-multi-tenant column shape), and the CREATE INDEX
-- statements right after it will then fail with "column tenant_id does not
-- exist" - confusing, because the error looks like a bug in this file
-- rather than what it actually is: a pre-existing table blocking creation
-- of the new one. Run this only against a fresh database/schema, or see
-- "Migrating an existing single-tenant database" at the bottom of this
-- file for how to move existing data into this shape.

-- ============================================================================
-- Tenants
-- ============================================================================

CREATE TABLE IF NOT EXISTS tenants (
    tenant_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_slug     TEXT NOT NULL UNIQUE,          -- URL-safe identifier, e.g. 'acme-laptops'
    display_name    TEXT NOT NULL,                 -- e.g. 'Acme Laptop Resale'

    plan            TEXT NOT NULL CHECK (plan IN ('shared', 'dedicated')),

    -- For a 'dedicated' tenant, this row still lives in your central
    -- control-plane database (so your admin tooling has one place to look
    -- up every customer), but the tenant's actual intents/categories/etc.
    -- live in a SEPARATE database identified here. NULL for 'shared' plan
    -- tenants, whose data lives in this same database alongside everyone
    -- else's (filtered by tenant_id as usual).
    dedicated_database_url TEXT,

    status          TEXT NOT NULL DEFAULT 'active'
                        CHECK (status IN ('active', 'suspended', 'cancelled')),

    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT dedicated_plan_has_database_url
        CHECK (plan = 'shared' OR dedicated_database_url IS NOT NULL)
);

-- A synthetic tenant_id for use in a true single-tenant dedicated database
-- that was set up directly from this file (rather than migrated from the
-- shared tier). Using a fixed, well-known value here - rather than leaving
-- application code to assume "there's only one tenant, look it up" - keeps
-- every query's WHERE tenant_id = ? identical across both deployment
-- shapes, which is the entire point of this schema.
--
-- INSERT INTO tenants (tenant_id, tenant_slug, display_name, plan)
--     OVERRIDING SYSTEM VALUE
--     VALUES (1, 'default', 'Default Tenant', 'dedicated');
--
-- Uncomment and run the above when provisioning a fresh dedicated database
-- for a single customer from this file.

-- ============================================================================
-- Categories: global defaults + per-tenant custom categories
-- ============================================================================

-- tenant_id IS NULL  => a global default category, visible to every tenant
--                       (the original 14: Inventory, Reminder, etc.)
-- tenant_id = <id>   => a custom category only that tenant can see/use
--
-- A tenant's effective category list is the UNION of both. category_name
-- only has to be unique WITHIN a given tenant_id (or within the global set)
-- - two different tenants (or a tenant and the global set) may reuse the
-- same category name without conflict, since they're functionally
-- different rows scoped to different audiences.

CREATE TABLE IF NOT EXISTS categories (
    category_id     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id       BIGINT REFERENCES tenants(tenant_id) ON DELETE CASCADE,  -- NULL = global default
    category_name   TEXT NOT NULL,

    -- Partial unique indexes below enforce "unique per tenant_id, including
    -- the NULL/global bucket" - a plain UNIQUE(tenant_id, category_name)
    -- constraint would NOT do this correctly, because SQL treats every NULL
    -- as distinct from every other NULL, so two identically-named global
    -- categories could otherwise both be inserted.
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_global_name
    ON categories (category_name) WHERE tenant_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_tenant_name
    ON categories (tenant_id, category_name) WHERE tenant_id IS NOT NULL;

INSERT INTO categories (tenant_id, category_name) VALUES
    (NULL, 'Inventory'),
    (NULL, 'Customer Support'),
    (NULL, 'Documentation'),
    (NULL, 'Messaging'),
    (NULL, 'Announcement'),
    (NULL, 'Event Announcement'),
    (NULL, 'Blog Post'),
    (NULL, 'Account'),
    (NULL, 'Calendar'),
    (NULL, 'Reminder'),
    (NULL, 'To Do'),
    (NULL, 'Payment'),
    (NULL, 'Invoice'),
    (NULL, 'QR Code')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- AI users: per-tenant (each company has different employees)
-- ============================================================================

CREATE TABLE IF NOT EXISTS ai_users (
    user_id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id       BIGINT NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    user_name       TEXT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (tenant_id, user_name)
);

-- Every tenant needs a 'Not Identified' row - the required fallback when
-- the classifier can't match a spoken name to anyone on the list. Insert
-- this as part of tenant onboarding (see "Provisioning a new tenant"
-- below), not as a global seed row, since ai_users has no NULL/global
-- concept the way categories does - every tenant's speaker roster is
-- entirely their own.

-- ============================================================================
-- Intents: the queue itself
-- ============================================================================

CREATE TABLE IF NOT EXISTS intents (
    intent_id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id           BIGINT NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,

    raw_text            TEXT NOT NULL,
    user_id             BIGINT NOT NULL REFERENCES ai_users(user_id),

    understood_intent   TEXT NOT NULL,
    category_id         BIGINT NOT NULL REFERENCES categories(category_id),
    confidence_score    NUMERIC(4, 3) NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),

    source              TEXT,

    queue_status        TEXT NOT NULL DEFAULT 'pending'
                            CHECK (queue_status IN ('pending', 'processing', 'done', 'failed', 'dismissed')),

    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_intents_tenant_category_status
    ON intents(tenant_id, category_id, queue_status);
CREATE INDEX IF NOT EXISTS idx_intents_tenant_user_id ON intents(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS idx_intents_tenant_created_at ON intents(tenant_id, created_at);

-- A cross-tenant referential-integrity guard: ai_users.user_id and
-- categories.category_id referenced by an intents row must belong to the
-- SAME tenant_id as the intent itself (or, for categories, be global).
-- Plain foreign keys above can't express this ("belongs to the same
-- tenant OR is global") - enforce it in application code (every INSERT
-- into intents should look up user_id/category_id scoped to the request's
-- tenant_id in the first place, so a cross-tenant ID should never be
-- constructed) and optionally with a trigger if you want a hard DB-level
-- backstop. A trigger is provided, commented out, since it adds a write
-- penalty you may not want on every insert if you trust the application
-- layer:
--
-- CREATE OR REPLACE FUNCTION check_intent_tenant_consistency() RETURNS TRIGGER AS $$
-- BEGIN
--   IF NOT EXISTS (
--     SELECT 1 FROM ai_users WHERE user_id = NEW.user_id AND tenant_id = NEW.tenant_id
--   ) THEN
--     RAISE EXCEPTION 'user_id % does not belong to tenant_id %', NEW.user_id, NEW.tenant_id;
--   END IF;
--   IF NOT EXISTS (
--     SELECT 1 FROM categories
--     WHERE category_id = NEW.category_id AND (tenant_id = NEW.tenant_id OR tenant_id IS NULL)
--   ) THEN
--     RAISE EXCEPTION 'category_id % is not visible to tenant_id %', NEW.category_id, NEW.tenant_id;
--   END IF;
--   RETURN NEW;
-- END;
-- $$ LANGUAGE plpgsql;
--
-- CREATE TRIGGER trg_intents_tenant_consistency
--     BEFORE INSERT OR UPDATE ON intents
--     FOR EACH ROW EXECUTE FUNCTION check_intent_tenant_consistency();

-- ============================================================================
-- Row-Level Security (recommended, especially on the shared-tier database)
-- ============================================================================

-- RLS makes tenant isolation fail CLOSED: if application code forgets a
-- tenant_id filter, Postgres itself returns zero rows instead of another
-- tenant's data. This requires the application to SET the current
-- tenant_id at the start of each connection/transaction, e.g.:
--
--   SET app.current_tenant_id = '42';
--   -- ... all queries in this session are now automatically scoped ...
--
-- Enable per table:
--
-- ALTER TABLE intents ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY tenant_isolation_intents ON intents
--     USING (tenant_id = current_setting('app.current_tenant_id')::BIGINT);
--
-- ALTER TABLE ai_users ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY tenant_isolation_ai_users ON ai_users
--     USING (tenant_id = current_setting('app.current_tenant_id')::BIGINT);
--
-- ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
-- CREATE POLICY tenant_isolation_categories ON categories
--     USING (tenant_id = current_setting('app.current_tenant_id')::BIGINT OR tenant_id IS NULL);
--
-- Left commented out for now since it requires wiring "SET
-- app.current_tenant_id" into every connection your application code
-- opens (e.g. in a connection-pool checkout hook), which is a real piece
-- of application work, not just a DB migration. Enable this before the
-- shared tier has real paying customers on it.

-- ============================================================================
-- Provisioning a new tenant (manual steps until an onboarding flow exists)
-- ============================================================================

-- 1. INSERT INTO tenants (tenant_slug, display_name, plan, dedicated_database_url)
--        VALUES ('acme-laptops', 'Acme Laptop Resale', 'shared', NULL)
--        RETURNING tenant_id;
--
-- 2. INSERT INTO ai_users (tenant_id, user_name) VALUES
--        (<tenant_id>, 'Not Identified');   -- always required
--        -- ... plus the tenant's real employee names ...
--
-- 3. (Optional) INSERT INTO categories (tenant_id, category_name)
--        VALUES (<tenant_id>, '<their custom category>');
--
-- 4. Deploy or configure their trigger path - see "How a request resolves
--    its tenant_id" immediately below; this is real application code that
--    doesn't exist yet in lib/db.ts, not just a config value.

-- ============================================================================
-- How a request resolves its tenant_id (application-layer work, not yet
-- built - lib/db.ts today has no concept of tenant)
-- ============================================================================

-- DEDICATED tier: trivial. Each dedicated deployment has its own
-- DATABASE_URL, and (per the "synthetic tenant_id" note near the top of
-- this file) that database's tenant_id is always the same constant value.
-- No per-request resolution needed - it can be a hardcoded constant (or a
-- single env var) in that deployment's copy of lib/db.ts.
--
-- SHARED tier: real work. One val/service handles every shared-tier
-- customer, so it must figure out which tenant_id a given incoming request
-- belongs to before it queries anything. Two workable approaches, in order
-- of how well they fit this pipeline's Slack-based trigger today:
--
--   (a) One Slack app per tenant, same shared val. Each tenant's own Slack
--       app has its own SLACK_SIGNING_SECRET/SLACK_BOT_TOKEN - the val
--       looks up "which tenant does this signing secret belong to" via a
--       new tenant_slack_apps mapping table (signing secret -> tenant_id),
--       tried against incoming requests instead of a single hardcoded env
--       var. This is the natural fit for "your own Slack app, our shared
--       backend" and needs the least change to the Slack half of the
--       pipeline - only lib/db.ts and the start of /events change.
--
--   (b) A per-tenant API key on the custom web-app trigger (see the
--       "Alternative to Slack" section of README.md), sent as a header on
--       every upload request and resolved to a tenant_id the same way.
--       This is the natural fit once the custom UI (rather than Slack)
--       becomes the primary trigger, since the logged-in user's session
--       already identifies their tenant - no separate API key scheme
--       needed at that point, just "which tenant does this logged-in user
--       belong to", resolved from your own auth/session table.
--
-- Either way, resolving tenant_id happens ONCE per request, as early as
-- possible (e.g. right after Slack signature verification, before any
-- query), and that tenant_id is then threaded through every downstream
-- call (loadCategoryUserMaps, insertIntent, intentExistsForSource) instead
-- of those functions querying global/untenanted data the way they do
-- today.

-- ============================================================================
-- Migrating an existing single-tenant database (intent_schema.sql) to this
-- shape
-- ============================================================================

-- Do this in a NEW schema or database, not in place - rename-and-recreate
-- is far safer than trying to ALTER the existing tables into this shape
-- column by column, and gives you a clean rollback (just don't switch the
-- application over) if anything looks wrong.
--
-- 1. Run this whole file against the new schema/database first (creates
--    tenants/categories/ai_users/intents fresh, with the 14 global
--    categories seeded).
--
-- 2. Create tenant 1 for your existing data:
--        INSERT INTO tenants (tenant_slug, display_name, plan)
--            VALUES ('<your-original-slug>', '<your-original-name>', 'dedicated')
--            RETURNING tenant_id;  -- note this id, e.g. 1
--
-- 3. Copy ai_users, mapping each old row to the new tenant:
--        INSERT INTO new_schema.ai_users (tenant_id, user_name)
--        SELECT 1, user_name FROM old_schema.ai_users;
--    (old_schema.ai_users already has 'Not Identified' from the original
--    seed data, so you don't need to add it separately here.)
--
-- 4. Copy any CUSTOM categories the old database had beyond the 14 global
--    defaults (skip this if you never added any):
--        INSERT INTO new_schema.categories (tenant_id, category_name)
--        SELECT 1, category_name FROM old_schema.categories
--        WHERE category_name NOT IN (SELECT category_name FROM new_schema.categories WHERE tenant_id IS NULL);
--
-- 5. Copy intents, remapping old category_id/user_id to the new tables'
--    ids (which will differ, since ai_users.user_id changed from SMALLINT
--    identity to a fresh BIGINT identity sequence):
--        INSERT INTO new_schema.intents
--            (tenant_id, raw_text, user_id, understood_intent, category_id,
--             confidence_score, source, queue_status, created_at, processed_at)
--        SELECT
--            1,
--            i.raw_text,
--            nu.user_id,
--            i.understood_intent,
--            nc.category_id,
--            i.confidence_score,
--            i.source,
--            i.queue_status,
--            i.created_at,
--            i.processed_at
--        FROM old_schema.intents i
--        JOIN old_schema.ai_users ou ON ou.user_id = i.user_id
--        JOIN new_schema.ai_users nu ON nu.tenant_id = 1 AND nu.user_name = ou.user_name
--        JOIN old_schema.categories oc ON oc.category_id = i.category_id
--        JOIN new_schema.categories nc ON nc.category_name = oc.category_name
--            AND (nc.tenant_id = 1 OR nc.tenant_id IS NULL);
--
-- 6. Point the val's DATABASE_URL / schema search_path at the new location,
--    update lib/db.ts's inserts to include tenant_id = 1 (or resolve it
--    dynamically once more than one tenant exists), redeploy, verify with
--    a live test exactly as in the original README's step 5, THEN drop the
--    old tables.
