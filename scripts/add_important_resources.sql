-- Important Resources module: a tenant-scoped vault of external
-- resources (websites, APIs, tools, cloud services) with optional
-- credentials attached.
--
-- Token/Secret storage model: UNLIKE Configuration Management's API keys
-- (which are write-only - masked forever, never redisplayed), these
-- fields are encrypted at rest (AES-256-GCM, same lib/crypto.ts, same
-- ENCRYPTION_KEY env var) but DO support a "reveal" action that decrypts
-- and returns the real value on demand - this module is a credentials
-- reference vault, not a fire-and-forget config store, so someone needs
-- to actually copy these values back out to use elsewhere. Reveal is its
-- own separate, explicit action (see app/api/resources/[id]/reveal/
-- route.ts) - the regular list/get endpoints never return a decrypted
-- value, only masked previews, so a plain page load can never leak a
-- secret through an API response that wasn't specifically asking to see it.
--
-- Admin-only (tenant_admin/super_admin), same precedent as Configuration
-- Management - this table holds credentials.
--
-- The "4 extra fields" are label+value pairs (not fixed generic slots) -
-- additional_field_N_label is nullable (an unused slot has no label and
-- no value) so a resource can use anywhere from 0 to 4 of them.

CREATE TABLE IF NOT EXISTS important_resources (
    resource_id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id                 BIGINT NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,

    name                        TEXT NOT NULL,
    url                          TEXT,
    api_endpoint                  TEXT,

    token_encrypted                 BYTEA,  -- NULL = no token stored
    token_iv                         BYTEA,
    secret_encrypted                   BYTEA,  -- NULL = no secret stored
    secret_iv                           BYTEA,

    category                              TEXT NOT NULL
        CHECK (category IN ('Website', 'Documentation', 'API', 'Tool', 'AI Resource', 'PAAS', 'SAAS', 'IAAS', 'Serverless')),

    description                             TEXT,

    additional_field_1_label                  TEXT,
    additional_field_1_value                    TEXT,
    additional_field_2_label                      TEXT,
    additional_field_2_value                        TEXT,
    additional_field_3_label                          TEXT,
    additional_field_3_value                            TEXT,
    additional_field_4_label                              TEXT,
    additional_field_4_value                                TEXT,

    created_at                                                TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by_user_id                                          BIGINT REFERENCES user_accounts(user_account_id),
    updated_at                                                    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_important_resources_tenant_category ON important_resources (tenant_id, category);

-- Keep updated_at current on every write - reuses set_updated_at(), the
-- same trigger function add_user_accounts.sql defined (CREATE OR REPLACE
-- is safe to run again here).
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_important_resources_updated_at ON important_resources;
CREATE TRIGGER trg_important_resources_updated_at
    BEFORE UPDATE ON important_resources
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Register the module (see add_modules.sql for the pattern). NOT
-- auto-assigned to the default tenant - same opt-in rollout as every
-- other credential-holding module (configuration_management, documents).
INSERT INTO modules (module_key, display_name, description, status, sort_order) VALUES
    ('important_resources', 'Important Resources', 'A reference vault for external resources - sites, APIs, tools and cloud services - with their URLs, endpoints and credentials.', 'active', 7)
ON CONFLICT (module_key) DO NOTHING;

INSERT INTO tenant_modules (tenant_id, module_id)
SELECT 1, module_id FROM modules WHERE module_key = 'important_resources'
ON CONFLICT (tenant_id, module_id) DO NOTHING;
