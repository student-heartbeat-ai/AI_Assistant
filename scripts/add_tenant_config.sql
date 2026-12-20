-- Per-tenant API key configuration for the transcription/classification
-- pipeline (Deepgram + Anthropic), managed via the new "Configuration
-- Management" module in the web app instead of being fixed as env vars on
-- the Val Town val.
--
-- Storage model: each key is stored ENCRYPTED (AES-256-GCM, encrypted at
-- the application layer before it ever reaches Postgres - the database
-- itself has no ability to decrypt these) plus a plaintext last-4-chars
-- column for masked display ("••••••••1a2b") without ever decrypting just
-- to render the settings page. The encryption key (ENCRYPTION_KEY) lives
-- as an env var on BOTH the val (Deno) and the Next.js app (Node) - never
-- in this database - since both runtimes need to decrypt these values
-- independently (the val to actually call Deepgram/Anthropic, Next.js to
-- show the masked value and accept a replacement).
--
-- One row per tenant. No row = "use this val's own env vars" (the
-- fallback every existing tenant keeps working under during rollout -
-- see lib/db.ts's loadTenantConfig), so this is purely additive: a tenant
-- opts INTO per-tenant keys by saving them in Configuration Management,
-- nothing breaks for a tenant that never does.
CREATE TABLE IF NOT EXISTS tenant_config (
    tenant_id               BIGINT PRIMARY KEY REFERENCES tenants(tenant_id) ON DELETE CASCADE,

    deepgram_key_encrypted  BYTEA,          -- NULL = fall back to DEEPGRAM_API_KEY env var
    deepgram_key_last4      TEXT,           -- last 4 chars, plaintext, for masked display only
    deepgram_key_iv         BYTEA,          -- AES-GCM initialization vector, unique per encryption

    anthropic_key_encrypted BYTEA,
    anthropic_key_last4     TEXT,
    anthropic_key_iv        BYTEA,

    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by_user_id      BIGINT REFERENCES user_accounts(user_account_id)
);

-- Register the new module (see add_modules.sql for the pattern this
-- follows). NOT auto-assigned to the default tenant the way earlier
-- modules were - Configuration Management holds secrets, so a tenant only
-- gets it if a super_admin explicitly assigns it via tenant_modules
-- (unlike intent_analysis/accounting/tenant_management, which the default
-- tenant got automatically). Role-gating within the module (tenant_admin/
-- super_admin only) happens in application code, same as every other
-- role check in this schema.
INSERT INTO modules (module_key, display_name, description, status, sort_order) VALUES
    ('configuration_management', 'Configuration Management', 'Manage this tenant''s Deepgram and Anthropic API keys used by the voice pipeline.', 'active', 4)
ON CONFLICT (module_key) DO NOTHING;

-- Explicitly assign it to the default tenant (tenant_id = 1) only, as a
-- starting point for testing - NOT looped over every tenant the way
-- add_modules.sql's default-tenant seed does for the other modules, since
-- this one is deliberately opt-in per tenant.
INSERT INTO tenant_modules (tenant_id, module_id)
SELECT 1, module_id FROM modules WHERE module_key = 'configuration_management'
ON CONFLICT (tenant_id, module_id) DO NOTHING;
