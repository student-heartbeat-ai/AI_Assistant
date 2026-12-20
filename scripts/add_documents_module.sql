-- Documents module, Phase 1: per-tenant Google Drive connection + a
-- configured base folder. Browsing/uploading only in this phase - no file
-- content indexing yet (that's Phase 2's job, once this connection step is
-- proven against a real Drive). See this feature's design decisions:
--   - Each tenant's own admin connects THEIR OWN Google account (not one
--     shared service account) - the base folder lives in that tenant's own
--     Drive/Workspace, under their own permissions.
--   - This is a SEPARATE OAuth flow from login (auth.ts) - same Google
--     Cloud OAuth client (AUTH_GOOGLE_ID/AUTH_GOOGLE_SECRET), different
--     scopes (drive.readonly + drive.file) and its own callback route, so
--     connecting Drive is independent of the login session lifecycle.
--
-- One row per tenant, same "no row = not connected yet" pattern as
-- tenant_config: a tenant that never visits the Documents module's connect
-- flow simply doesn't have a row here, and the module UI shows a "Connect
-- Google Drive" prompt instead of a file browser.
CREATE TABLE IF NOT EXISTS tenant_google_connections (
    tenant_id               BIGINT PRIMARY KEY REFERENCES tenants(tenant_id) ON DELETE CASCADE,

    -- Encrypted the same way as tenant_config's API keys (AES-256-GCM,
    -- ENCRYPTION_KEY env var, never in this database) - a refresh token is
    -- just as sensitive as an API key, same storage model applies.
    refresh_token_encrypted BYTEA NOT NULL,
    refresh_token_iv        BYTEA NOT NULL,

    -- The connected Google account's email, plaintext - shown in the UI
    -- ("Connected as admin@acme.com") so an admin can see whose grant is
    -- powering this without ever decrypting the token just to display that.
    connected_email          TEXT NOT NULL,

    -- The base folder every Documents module view is scoped under - a
    -- Drive file id (Google's own opaque id, not a path). NULL until the
    -- admin picks one via the Picker API, which happens as a second step
    -- after the OAuth connection itself succeeds.
    base_folder_id            TEXT,
    base_folder_name          TEXT,  -- display name, cached at pick time so the UI doesn't need an extra Drive call just to show it

    connected_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
    connected_by_user_id       BIGINT REFERENCES user_accounts(user_account_id)
);

-- Register the module (see add_modules.sql for the pattern). Deliberately
-- NOT auto-assigned to the default tenant - same opt-in rollout as
-- configuration_management/usage_cost, since Documents needs a real OAuth
-- connection before it does anything useful, unlike a module that "just
-- works" the moment it's assigned.
INSERT INTO modules (module_key, display_name, description, status, sort_order) VALUES
    ('documents', 'Documents', 'Browse, search, and generate documents in your connected Google Drive folder.', 'active', 6)
ON CONFLICT (module_key) DO NOTHING;

INSERT INTO tenant_modules (tenant_id, module_id)
SELECT 1, module_id FROM modules WHERE module_key = 'documents'
ON CONFLICT (tenant_id, module_id) DO NOTHING;
