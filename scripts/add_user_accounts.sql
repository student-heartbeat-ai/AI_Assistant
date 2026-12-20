-- Real login/account table for the web app (see web/WEB_APP_PLAN.md Phase 4).
-- Distinct from ai_users, which only exists so the Slack voice-transcript
-- classifier can guess which employee is speaking, from nothing but a
-- spoken name - not a login system. This table is the actual login system.
--
-- Multi-tenant from day one, same pattern as categories/ai_users: email is
-- unique WITHIN a tenant (partial-unique-index style is not needed here
-- since tenant_id is never NULL on this table - a plain composite UNIQUE
-- constraint is sufficient), so two different tenants' users could never
-- collide even on an identical email, and one tenant's login can't be
-- confused with another's.

CREATE TABLE IF NOT EXISTS user_accounts (
    user_account_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id       BIGINT NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,

    first_name      TEXT NOT NULL,
    last_name       TEXT NOT NULL,
    email           TEXT NOT NULL,

    authentication_method TEXT NOT NULL
        CHECK (authentication_method IN ('password', 'google', 'github', 'microsoft')),

    -- A bcrypt/argon2 HASH, never a plaintext password - hashing happens in
    -- application code (Next.js), not here. NULL for any OAuth method
    -- (google/github/microsoft), where there is no password at all; NOT
    -- NULL is enforced only for authentication_method = 'password' via the
    -- CHECK constraint below.
    password_hash   TEXT,

    is_active       BOOLEAN NOT NULL DEFAULT true,

    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT password_required_for_password_auth
        CHECK (authentication_method != 'password' OR password_hash IS NOT NULL),

    UNIQUE (tenant_id, email)
);

CREATE INDEX IF NOT EXISTS idx_user_accounts_tenant_id ON user_accounts(tenant_id);

-- Keep updated_at current on every write. CREATE OR REPLACE is safe to
-- run even if this exact function is later reused by another table.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_user_accounts_updated_at ON user_accounts;
CREATE TRIGGER trg_user_accounts_updated_at
    BEFORE UPDATE ON user_accounts
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
