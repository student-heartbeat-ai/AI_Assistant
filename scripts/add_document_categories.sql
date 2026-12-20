-- Document categorization + a Postgres record of every uploaded file, for
-- the Documents module (Phase 1 extension - folder creation and
-- categorized upload). Two new tables:
--
-- document_categories: tenant-scoped, admin-managed category list -
-- deliberately a SEPARATE table from `categories` (Intent Analysis's
-- categories), not a shared one, since document categories ("Contract",
-- "Invoice") and intent categories ("Reminder", "To Do") are different
-- concerns that happen to both be "a tenant's list of category names" -
-- sharing the table would couple two unrelated features' vocabularies
-- together for no real benefit.
--
-- documents: one row per file the app knows about in the tenant's
-- connected Drive - created on upload today (Phase 1), and this is
-- deliberately the SAME table Phase 2's content-indexing work will extend
-- (adding embedding/chunk-related columns or a child table) rather than a
-- new parallel table, since "the list of files this tenant has" is one
-- concept whether or not its content has been indexed yet. A file that
-- already existed in Drive before this feature shipped, or was added
-- directly in Drive rather than through this app's upload, has NO row
-- here yet - only uploads made through this app are tracked from day one;
-- backfilling pre-existing Drive files is a separate future sync step,
-- not part of this migration.

CREATE TABLE IF NOT EXISTS document_categories (
    document_category_id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id               BIGINT NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,
    category_name            TEXT NOT NULL,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (tenant_id, category_name)
);

CREATE TABLE IF NOT EXISTS documents (
    document_id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id                 BIGINT NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,

    -- Google's own opaque file id - the source of truth for the actual
    -- file/content; this row is metadata ABOUT that Drive file, not a copy
    -- of its content. Unique per tenant (never expected to collide across
    -- tenants anyway, since each has its own separate Drive, but the
    -- constraint is scoped to tenant_id for consistency with every other
    -- tenant-owned table here).
    drive_file_id              TEXT NOT NULL,
    drive_folder_id             TEXT NOT NULL,  -- the Drive folder this file was uploaded into (its immediate parent)

    file_name                    TEXT NOT NULL,
    mime_type                     TEXT NOT NULL,

    -- NULL = uncategorized. Nullable (not NOT NULL) deliberately: a
    -- category can be deleted later (ON DELETE SET NULL) without also
    -- deleting the document record or forcing every file that had that
    -- category to suddenly need a new one picked before anything else
    -- works.
    document_category_id          BIGINT REFERENCES document_categories(document_category_id) ON DELETE SET NULL,

    uploaded_by_user_id             BIGINT REFERENCES user_accounts(user_account_id),
    created_at                        TIMESTAMPTZ NOT NULL DEFAULT now(),

    UNIQUE (tenant_id, drive_file_id)
);

CREATE INDEX IF NOT EXISTS idx_documents_tenant_category ON documents (tenant_id, document_category_id);
CREATE INDEX IF NOT EXISTS idx_documents_tenant_folder ON documents (tenant_id, drive_folder_id);
