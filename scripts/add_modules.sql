-- Module system: what feature areas exist, and which tenant can see which
-- one on their dashboard. Drives the module cards shown at web/app/dashboard.
--
-- Visibility is per-tenant only for now (a module shows if the tenant has
-- it assigned, regardless of the logged-in user's role) - role-based
-- restriction WITHIN a module is a later concern, not part of this schema.
--
-- module_key is the stable identifier application code matches on (routing,
-- icon/copy lookup) - module_id is still the real primary/foreign key
-- everywhere else, same convention as category_id/tenant_id throughout this
-- schema; module_key exists so the Next.js app doesn't hardcode numeric ids.

CREATE TABLE IF NOT EXISTS modules (
    module_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    module_key      TEXT NOT NULL UNIQUE,   -- e.g. 'accounting', 'tenant_management', 'intent_analysis'
    display_name    TEXT NOT NULL,
    description     TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'coming_soon')),
    sort_order      SMALLINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO modules (module_key, display_name, description, status, sort_order) VALUES
    ('accounting', 'Accounting', 'Chart of accounts, journal entries and balances. Voice notes post here as balanced entries.', 'active', 1),
    ('tenant_management', 'Tenant Management', 'Create companies, set base currency, and manage who can access each tenant''s books.', 'active', 2),
    ('intent_analysis', 'Intent Analysis', 'Review every transcribed voice note: what was understood, its category, and confidence.', 'active', 3)
ON CONFLICT (module_key) DO NOTHING;

-- One row per (tenant, module) that tenant can see. No row = not assigned =
-- not shown, so a brand new tenant has NO modules until explicitly given
-- some (see the seed below for the default tenant getting everything).
CREATE TABLE IF NOT EXISTS tenant_modules (
    tenant_id       BIGINT NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    module_id       BIGINT NOT NULL REFERENCES modules(module_id) ON DELETE CASCADE,
    enabled_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, module_id)
);

-- The default tenant (tenant_id = 1) gets every module that exists today.
-- Written to also cover any FUTURE module inserted later with a plain
-- re-run of this block (not just the three seeded above), since "default
-- tenant has access to everything" is meant to hold going forward too.
INSERT INTO tenant_modules (tenant_id, module_id)
SELECT 1, module_id FROM modules
ON CONFLICT (tenant_id, module_id) DO NOTHING;
