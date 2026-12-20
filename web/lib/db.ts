// Postgres access for the Next.js app (server-side only - never imported
// from a Client Component). Uses the standard node-postgres ("pg") driver,
// distinct from the Val Town val's Deno-based jsr:@db/postgres client in
// scripts/valtown_slack_val/lib/db.ts - same database, different runtime.
//
// The database is Neon: its certificate is already publicly trusted, so no
// RDS-style CA bundle handling is needed here - `sslmode=require` in
// DATABASE_URL is sufficient (see scripts/README.md's "Known pitfalls" #3
// for why that's NOT true if this ever points at AWS RDS instead).

import { Pool } from "pg";
import { decryptSecret, encryptSecret, last4 } from "./crypto";

// A module-level pool, reused across requests within the same server
// process - each query still opens/releases its own client from it.
// Next.js may load this module multiple times in dev (hot reload), so the
// pool is cached on `globalThis` to avoid leaking connections.
const globalForDb = globalThis as unknown as { pgPool?: Pool };

export function getPool(): Pool {
  if (!globalForDb.pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is not configured");
    }
    globalForDb.pgPool = new Pool({ connectionString });
  }
  return globalForDb.pgPool;
}

export interface UserAccount {
  userAccountId: number;
  tenantId: number;
  firstName: string;
  lastName: string;
  email: string;
  authenticationMethod: "password" | "google" | "github" | "microsoft";
  role: "super_admin" | "tenant_admin" | "user";
  isActive: boolean;
}

/**
 * Look up an active user_accounts row by email, for a specific
 * authentication method - used by the Auth.js Google provider's signIn
 * callback to decide whether an authenticated Google identity corresponds
 * to a real, active account here. Returns null if no matching row exists
 * or the row is inactive (is_active = false), which the caller treats as
 * "deny login" - accounts must be pre-seeded, not self-service signup.
 */
export async function findActiveUserAccountByEmail(
  email: string,
  authenticationMethod: UserAccount["authenticationMethod"],
): Promise<UserAccount | null> {
  const pool = getPool();
  const result = await pool.query<{
    user_account_id: number;
    tenant_id: number;
    first_name: string;
    last_name: string;
    email: string;
    authentication_method: UserAccount["authenticationMethod"];
    role: UserAccount["role"];
    is_active: boolean;
  }>(
    `SELECT user_account_id, tenant_id, first_name, last_name, email, authentication_method, role, is_active
     FROM user_accounts
     WHERE email = $1 AND authentication_method = $2 AND is_active = true
     LIMIT 1`,
    [email, authenticationMethod],
  );

  const row = result.rows[0];
  if (!row) return null;

  return {
    userAccountId: row.user_account_id,
    tenantId: row.tenant_id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    authenticationMethod: row.authentication_method,
    role: row.role,
    isActive: row.is_active,
  };
}

/** Look up a tenant's display name by id, for showing on the logged-in page. */
export async function getTenantDisplayName(tenantId: number): Promise<string | null> {
  const pool = getPool();
  const result = await pool.query<{ display_name: string }>(
    `SELECT display_name FROM tenants WHERE tenant_id = $1 LIMIT 1`,
    [tenantId],
  );
  return result.rows[0]?.display_name ?? null;
}

export interface Module {
  moduleId: number;
  moduleKey: string;
  displayName: string;
  description: string;
  status: "active" | "coming_soon";
}

/**
 * Modules visible to a specific tenant, in display order (sort_order). A
 * module only appears here if a row exists in tenant_modules for this
 * tenant - there is no "visible by default" fallback, so a brand new
 * tenant sees nothing until modules are explicitly assigned to it (the
 * 'default' tenant, id 1, was seeded with every module that exists - see
 * scripts/add_modules.sql).
 */
export async function getTenantModules(tenantId: number): Promise<Module[]> {
  const pool = getPool();
  const result = await pool.query<{
    module_id: number;
    module_key: string;
    display_name: string;
    description: string;
    status: Module["status"];
  }>(
    `SELECT m.module_id, m.module_key, m.display_name, m.description, m.status
     FROM tenant_modules tm
     JOIN modules m ON m.module_id = tm.module_id
     WHERE tm.tenant_id = $1
     ORDER BY m.sort_order`,
    [tenantId],
  );

  return result.rows.map((r) => ({
    moduleId: r.module_id,
    moduleKey: r.module_key,
    displayName: r.display_name,
    description: r.description,
    status: r.status,
  }));
}

// --- Intents (Intent Analysis module) --------------------------------

export interface Intent {
  // intent_id is a BIGINT column. node-postgres (unlike Val Town's
  // Deno-based jsr:@db/postgres) decodes int8 as a JS STRING by default,
  // not a bigint primitive - confirmed against the real database before
  // writing this, since the val's own code has twice hit "BigInt isn't
  // JSON-serializable" bugs from wrongly assuming a numeric type here.
  // A string is natively JSON-safe, so no stringify-on-the-way-out step
  // is needed the way main.tsx needs one - just don't treat this as a
  // number without an explicit Number() conversion first.
  intentId: string;
  rawText: string;
  understoodIntent: string;
  categoryId: number;
  categoryName: string;
  userId: number;
  userName: string;
  confidenceScore: number;
  source: string | null;
  queueStatus: "pending" | "processing" | "done" | "failed" | "dismissed";
  createdAt: string;
  processedAt: string | null;
}

/** All intents for a tenant, newest first. Used by the Intent Analysis table + charts. */
export async function listIntents(tenantId: number): Promise<Intent[]> {
  const pool = getPool();
  const result = await pool.query<{
    intent_id: string;
    raw_text: string;
    understood_intent: string;
    category_id: number;
    category_name: string;
    user_id: number;
    user_name: string;
    confidence_score: string; // NUMERIC also comes back as a string from pg
    source: string | null;
    queue_status: Intent["queueStatus"];
    created_at: string;
    processed_at: string | null;
  }>(
    `SELECT i.intent_id, i.raw_text, i.understood_intent,
            i.category_id, c.category_name,
            i.user_id, u.user_name,
            i.confidence_score, i.source, i.queue_status,
            i.created_at, i.processed_at
     FROM intents i
     JOIN categories c ON c.category_id = i.category_id
     JOIN ai_users u ON u.user_id = i.user_id
     WHERE i.tenant_id = $1
     ORDER BY i.created_at DESC`,
    [tenantId],
  );

  return result.rows.map((r) => ({
    intentId: r.intent_id,
    rawText: r.raw_text,
    understoodIntent: r.understood_intent,
    categoryId: r.category_id,
    categoryName: r.category_name,
    userId: r.user_id,
    userName: r.user_name,
    confidenceScore: Number(r.confidence_score),
    source: r.source,
    queueStatus: r.queue_status,
    createdAt: r.created_at,
    processedAt: r.processed_at,
  }));
}

export interface IntentAnalysisSummary {
  intentCount: number;
  categoriesUsed: number;
  avgConfidencePct: number | null; // null when there are no intents yet
}

/**
 * Aggregate counts for the Intent Analysis module card on the dashboard
 * grid (see ModuleCard.tsx / module-content.tsx) - a cheap SQL aggregate
 * rather than pulling every row via listIntents just to count/average them,
 * since the dashboard renders this for every module card on every visit.
 */
export async function getIntentAnalysisSummary(tenantId: number): Promise<IntentAnalysisSummary> {
  const pool = getPool();
  const result = await pool.query<{
    intent_count: string; // COUNT(*) comes back as a string from pg (bigint)
    categories_used: string;
    avg_confidence: string | null; // AVG() of a NUMERIC column, string; null with 0 rows
  }>(
    `SELECT COUNT(*) AS intent_count,
            COUNT(DISTINCT category_id) AS categories_used,
            AVG(confidence_score) AS avg_confidence
     FROM intents
     WHERE tenant_id = $1`,
    [tenantId],
  );
  const row = result.rows[0];
  return {
    intentCount: Number(row.intent_count),
    categoriesUsed: Number(row.categories_used),
    avgConfidencePct: row.avg_confidence === null ? null : Math.round(Number(row.avg_confidence) * 100),
  };
}

export interface CategoryOption {
  categoryId: number;
  categoryName: string;
}

/** A tenant's categories, for the edit form's category dropdown. */
export async function getCategories(tenantId: number): Promise<CategoryOption[]> {
  const pool = getPool();
  const result = await pool.query<{ category_id: number; category_name: string }>(
    `SELECT category_id, category_name FROM categories WHERE tenant_id = $1 ORDER BY category_name`,
    [tenantId],
  );
  return result.rows.map((r) => ({ categoryId: r.category_id, categoryName: r.category_name }));
}

export interface AiUserOption {
  userId: number;
  userName: string;
}

/** A tenant's ai_users, for the edit form's speaker dropdown. */
export async function getAiUsers(tenantId: number): Promise<AiUserOption[]> {
  const pool = getPool();
  const result = await pool.query<{ user_id: number; user_name: string }>(
    `SELECT user_id, user_name FROM ai_users WHERE tenant_id = $1 ORDER BY user_name`,
    [tenantId],
  );
  return result.rows.map((r) => ({ userId: r.user_id, userName: r.user_name }));
}

export interface UpdateIntentParams {
  intentId: string;
  tenantId: number; // required in the WHERE clause - a tenant may only edit its own intents
  understoodIntent?: string;
  categoryId?: number;
  userId?: number;
}

/**
 * Correct an intent's understood_intent/category/speaker - a human fixing
 * up the LLM's classification. Deliberately does NOT touch queue_status or
 * re-trigger any downstream processing (process_inventory_intents.py etc.)
 * - this is a correction to the record, not a re-run of the pipeline. Only
 * the fields actually passed are updated (COALESCE against the existing
 * value), so a partial edit doesn't clobber the others.
 */
export async function updateIntent(params: UpdateIntentParams): Promise<Intent | null> {
  const pool = getPool();
  const result = await pool.query<{
    intent_id: string;
    raw_text: string;
    understood_intent: string;
    category_id: number;
    category_name: string;
    user_id: number;
    user_name: string;
    confidence_score: string;
    source: string | null;
    queue_status: Intent["queueStatus"];
    created_at: string;
    processed_at: string | null;
  }>(
    `UPDATE intents i
     SET understood_intent = COALESCE($3, i.understood_intent),
         category_id = COALESCE($4, i.category_id),
         user_id = COALESCE($5, i.user_id)
     FROM categories c, ai_users u
     WHERE i.intent_id = $1
       AND i.tenant_id = $2
       AND c.category_id = COALESCE($4, i.category_id)
       AND u.user_id = COALESCE($5, i.user_id)
     RETURNING i.intent_id, i.raw_text, i.understood_intent,
               i.category_id, c.category_name,
               i.user_id, u.user_name,
               i.confidence_score, i.source, i.queue_status,
               i.created_at, i.processed_at`,
    [params.intentId, params.tenantId, params.understoodIntent ?? null, params.categoryId ?? null, params.userId ?? null],
  );

  const row = result.rows[0];
  if (!row) return null;

  return {
    intentId: row.intent_id,
    rawText: row.raw_text,
    understoodIntent: row.understood_intent,
    categoryId: row.category_id,
    categoryName: row.category_name,
    userId: row.user_id,
    userName: row.user_name,
    confidenceScore: Number(row.confidence_score),
    source: row.source,
    queueStatus: row.queue_status,
    createdAt: row.created_at,
    processedAt: row.processed_at,
  };
}

/**
 * Permanently delete one intent - used by the table's per-row delete and
 * the recorder's "Clear" button (which deletes the just-recorded row, not
 * just the on-screen preview). Scoped by tenant_id, same as updateIntent,
 * so one tenant can never delete another's row even by guessing an id.
 * Returns true if a row was actually deleted, false if no matching row
 * existed (already gone, or wrong tenant) - the caller treats false as a
 * 404 rather than silently succeeding.
 */
export async function deleteIntent(intentId: string, tenantId: number): Promise<boolean> {
  const pool = getPool();
  const result = await pool.query(
    `DELETE FROM intents WHERE intent_id = $1 AND tenant_id = $2`,
    [intentId, tenantId],
  );
  return result.rowCount !== null && result.rowCount > 0;
}

/**
 * Permanently delete every intent for a tenant - used by the table's
 * "Clear all" action. Returns the number of rows deleted, purely for the
 * confirmation message ("12 intents deleted"); the caller doesn't need it
 * for anything else.
 */
export async function deleteAllIntents(tenantId: number): Promise<number> {
  const pool = getPool();
  const result = await pool.query(`DELETE FROM intents WHERE tenant_id = $1`, [tenantId]);
  return result.rowCount ?? 0;
}

// --- Tenant configuration (Configuration Management module) ----------

export interface TenantConfigStatus {
  deepgramConfigured: boolean; // true if this tenant has its OWN key saved (vs. falling back to the val's env var)
  deepgramLast4: string | null;
  anthropicConfigured: boolean;
  anthropicLast4: string | null;
  updatedAt: string | null;
}

/**
 * Masked view of a tenant's saved API keys - NEVER returns the decrypted
 * value. Used to render the Configuration Management page: each field
 * shows either "not set" (falls back to the val's own env var) or a masked
 * "••••••••1a2b" once a tenant-specific key has been saved. Decryption
 * only ever happens on the val itself, when it actually calls
 * Deepgram/Anthropic - see this feature's design decision (masked
 * display, never revealed once saved).
 */
export async function getTenantConfigStatus(tenantId: number): Promise<TenantConfigStatus> {
  const pool = getPool();
  const result = await pool.query<{
    deepgram_key_last4: string | null;
    anthropic_key_last4: string | null;
    updated_at: string | null;
  }>(
    `SELECT deepgram_key_last4, anthropic_key_last4, updated_at FROM tenant_config WHERE tenant_id = $1`,
    [tenantId],
  );
  const row = result.rows[0];
  return {
    deepgramConfigured: !!row?.deepgram_key_last4,
    deepgramLast4: row?.deepgram_key_last4 ?? null,
    anthropicConfigured: !!row?.anthropic_key_last4,
    anthropicLast4: row?.anthropic_key_last4 ?? null,
    updatedAt: row?.updated_at ?? null,
  };
}

// Sentinel distinguishing "leave this field alone" from "clear/replace it" -
// see saveTenantConfig. A plain `undefined` field can't carry this
// distinction through a SQL parameter list on its own (Postgres has no
// "don't touch this column" value), so each field is resolved to its
// concrete new (encrypted, iv, last4) triple up front, in JS, before the
// query runs - the query itself then just always writes whatever it's
// given, with no CASE/COALESCE branching to get subtly wrong.
function resolveKeyField(
  value: string | undefined,
  existing: { encrypted: Buffer | null; iv: Buffer | null; last4: string | null },
): { encrypted: Buffer | null; iv: Buffer | null; last4: string | null } {
  if (value === undefined) return existing; // not touched - keep whatever's already saved
  if (value === "") return { encrypted: null, iv: null, last4: null }; // explicit clear
  const enc = encryptSecret(value);
  return { encrypted: enc.ciphertext, iv: enc.iv, last4: last4(value) };
}

/**
 * Save (or replace) a tenant's Deepgram and/or Anthropic API key. Only the
 * keys actually passed are touched - omitting one leaves its existing
 * saved value alone (this is a "replace this key" action, never a full
 * overwrite of both). Each value is encrypted here, before it ever reaches
 * Postgres - see lib/crypto.ts. Passing an empty string clears that key
 * back to "use the val's env var" (removes the tenant-specific override).
 */
export async function saveTenantConfig(params: {
  tenantId: number;
  deepgramApiKey?: string;
  anthropicApiKey?: string;
  updatedByUserId: number | null; // null when the caller couldn't resolve a real user_accounts row - the column is nullable for exactly this case, never a fake id like 0
}): Promise<void> {
  const pool = getPool();

  const existing = await pool.query<{
    deepgram_key_encrypted: Buffer | null;
    deepgram_key_iv: Buffer | null;
    deepgram_key_last4: string | null;
    anthropic_key_encrypted: Buffer | null;
    anthropic_key_iv: Buffer | null;
    anthropic_key_last4: string | null;
  }>(
    `SELECT deepgram_key_encrypted, deepgram_key_iv, deepgram_key_last4,
            anthropic_key_encrypted, anthropic_key_iv, anthropic_key_last4
     FROM tenant_config WHERE tenant_id = $1`,
    [params.tenantId],
  );
  const row = existing.rows[0];

  const deepgram = resolveKeyField(params.deepgramApiKey, {
    encrypted: row?.deepgram_key_encrypted ?? null,
    iv: row?.deepgram_key_iv ?? null,
    last4: row?.deepgram_key_last4 ?? null,
  });
  const anthropic = resolveKeyField(params.anthropicApiKey, {
    encrypted: row?.anthropic_key_encrypted ?? null,
    iv: row?.anthropic_key_iv ?? null,
    last4: row?.anthropic_key_last4 ?? null,
  });

  await pool.query(
    `INSERT INTO tenant_config (
       tenant_id,
       deepgram_key_encrypted, deepgram_key_iv, deepgram_key_last4,
       anthropic_key_encrypted, anthropic_key_iv, anthropic_key_last4,
       updated_at, updated_by_user_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, now(), $8)
     ON CONFLICT (tenant_id) DO UPDATE SET
       deepgram_key_encrypted = $2, deepgram_key_iv = $3, deepgram_key_last4 = $4,
       anthropic_key_encrypted = $5, anthropic_key_iv = $6, anthropic_key_last4 = $7,
       updated_at = now(), updated_by_user_id = $8`,
    [
      params.tenantId,
      deepgram.encrypted,
      deepgram.iv,
      deepgram.last4,
      anthropic.encrypted,
      anthropic.iv,
      anthropic.last4,
      params.updatedByUserId ?? null,
    ],
  );
}

/**
 * Decrypted API keys for a tenant - used ONLY by the val-equivalent path if
 * this app ever calls Deepgram/Anthropic directly (it doesn't today; the
 * val does). Kept here for completeness/testing, guarded the same way
 * saveTenantConfig is (never exposed over an API route - see
 * app/api/tenant-config/route.ts, which only ever returns
 * getTenantConfigStatus's masked view).
 */
export async function getDecryptedTenantConfig(
  tenantId: number,
): Promise<{ deepgramApiKey: string | null; anthropicApiKey: string | null }> {
  const pool = getPool();
  const result = await pool.query<{
    deepgram_key_encrypted: Buffer | null;
    deepgram_key_iv: Buffer | null;
    anthropic_key_encrypted: Buffer | null;
    anthropic_key_iv: Buffer | null;
  }>(
    `SELECT deepgram_key_encrypted, deepgram_key_iv, anthropic_key_encrypted, anthropic_key_iv
     FROM tenant_config WHERE tenant_id = $1`,
    [tenantId],
  );
  const row = result.rows[0];
  return {
    deepgramApiKey: row?.deepgram_key_encrypted && row.deepgram_key_iv
      ? decryptSecret(row.deepgram_key_encrypted, row.deepgram_key_iv)
      : null,
    anthropicApiKey: row?.anthropic_key_encrypted && row.anthropic_key_iv
      ? decryptSecret(row.anthropic_key_encrypted, row.anthropic_key_iv)
      : null,
  };
}

// --- Usage & Cost module -----------------------------------------------

export interface UsageBreakdownRow {
  reasonKey: string;
  reasonDisplayName: string;
  provider: "deepgram" | "anthropic";
  callCount: number;
  totalCostUsd: number;
  totalAudioSeconds: number | null; // null when this reason never logs audio (e.g. intent_analysis)
  totalInputTokens: number | null;  // null when this reason never logs tokens (e.g. audio_transcribe)
  totalOutputTokens: number | null;
}

/**
 * Per-reason cost breakdown for a tenant, within an optional time window -
 * the table this feature exists to show ("Audio Transcription: $X across
 * N calls", "Intent Analysis: $Y across N calls", ...). Grouped by
 * (reason_key, provider) rather than reason_key alone, since a future
 * reason COULD call both providers - keeping provider in the group key
 * means that case renders as two correctly-labeled rows instead of an
 * ambiguous merged one, at zero cost for today's reasons (each currently
 * uses exactly one provider).
 */
export async function getUsageBreakdown(
  tenantId: number,
  opts: { since?: Date } = {},
): Promise<UsageBreakdownRow[]> {
  const pool = getPool();
  const result = await pool.query<{
    reason_key: string;
    reason_display_name: string;
    provider: "deepgram" | "anthropic";
    call_count: string;
    total_cost_usd: string;
    total_audio_seconds: string | null;
    total_input_tokens: string | null;
    total_output_tokens: string | null;
  }>(
    `SELECT reason_key, reason_display_name, provider,
            COUNT(*) AS call_count,
            SUM(cost_usd) AS total_cost_usd,
            SUM(audio_seconds) AS total_audio_seconds,
            SUM(input_tokens) AS total_input_tokens,
            SUM(output_tokens) AS total_output_tokens
     FROM usage_events
     WHERE tenant_id = $1 ${opts.since ? "AND created_at >= $2" : ""}
     GROUP BY reason_key, reason_display_name, provider
     ORDER BY total_cost_usd DESC`,
    opts.since ? [tenantId, opts.since] : [tenantId],
  );

  return result.rows.map((r) => ({
    reasonKey: r.reason_key,
    reasonDisplayName: r.reason_display_name,
    provider: r.provider,
    callCount: Number(r.call_count),
    totalCostUsd: Number(r.total_cost_usd),
    totalAudioSeconds: r.total_audio_seconds === null ? null : Number(r.total_audio_seconds),
    totalInputTokens: r.total_input_tokens === null ? null : Number(r.total_input_tokens),
    totalOutputTokens: r.total_output_tokens === null ? null : Number(r.total_output_tokens),
  }));
}

// --- Documents module: Google Drive connection --------------------------

export interface DriveConnectionStatus {
  connected: boolean;
  connectedEmail: string | null;
  baseFolderId: string | null;
  baseFolderName: string | null;
  connectedAt: string | null;
}

/** Masked/status view for the Documents module UI - never returns the refresh token. */
export async function getDriveConnectionStatus(tenantId: number): Promise<DriveConnectionStatus> {
  const pool = getPool();
  const result = await pool.query<{
    connected_email: string;
    base_folder_id: string | null;
    base_folder_name: string | null;
    connected_at: string;
  }>(
    `SELECT connected_email, base_folder_id, base_folder_name, connected_at
     FROM tenant_google_connections WHERE tenant_id = $1`,
    [tenantId],
  );
  const row = result.rows[0];
  return {
    connected: !!row,
    connectedEmail: row?.connected_email ?? null,
    baseFolderId: row?.base_folder_id ?? null,
    baseFolderName: row?.base_folder_name ?? null,
    connectedAt: row?.connected_at ?? null,
  };
}

/**
 * Save (or replace) a tenant's Drive connection after a successful OAuth
 * exchange. Re-connecting (e.g. a different Google account) intentionally
 * clears any previously picked base folder - it may not exist or be
 * visible under the new account, so the admin has to re-pick it rather
 * than silently keeping a stale folder id pointed at the old account's Drive.
 */
export async function saveDriveConnection(params: {
  tenantId: number;
  refreshTokenEncrypted: Buffer;
  refreshTokenIv: Buffer;
  email: string;
  connectedByUserId: number | null;
}): Promise<void> {
  const pool = getPool();
  await pool.query(
    `INSERT INTO tenant_google_connections (tenant_id, refresh_token_encrypted, refresh_token_iv, connected_email, connected_at, connected_by_user_id)
     VALUES ($1, $2, $3, $4, now(), $5)
     ON CONFLICT (tenant_id) DO UPDATE SET
       refresh_token_encrypted = $2, refresh_token_iv = $3, connected_email = $4,
       connected_at = now(), connected_by_user_id = $5,
       base_folder_id = NULL, base_folder_name = NULL`,
    [params.tenantId, params.refreshTokenEncrypted, params.refreshTokenIv, params.email, params.connectedByUserId],
  );
}

/** Set the tenant's base folder, after the admin picks one via the Picker API. */
export async function setDriveBaseFolder(tenantId: number, folderId: string, folderName: string): Promise<void> {
  const pool = getPool();
  await pool.query(
    `UPDATE tenant_google_connections SET base_folder_id = $2, base_folder_name = $3 WHERE tenant_id = $1`,
    [tenantId, folderId, folderName],
  );
}

/** Disconnect - removes the stored refresh token and folder selection entirely. */
export async function deleteDriveConnection(tenantId: number): Promise<void> {
  const pool = getPool();
  await pool.query(`DELETE FROM tenant_google_connections WHERE tenant_id = $1`, [tenantId]);
}

/** The tenant's decrypted refresh token - used only by lib/google-drive.ts to build an authenticated Drive client. Never exposed over an API route. */
export async function getDriveRefreshToken(tenantId: number): Promise<string | null> {
  const pool = getPool();
  const result = await pool.query<{ refresh_token_encrypted: Buffer; refresh_token_iv: Buffer }>(
    `SELECT refresh_token_encrypted, refresh_token_iv FROM tenant_google_connections WHERE tenant_id = $1`,
    [tenantId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return decryptSecret(row.refresh_token_encrypted, row.refresh_token_iv);
}

// --- Documents module: categories + upload records -----------------------

export interface DocumentCategory {
  documentCategoryId: number;
  categoryName: string;
}

/** A tenant's document category list, alphabetical - for the upload form's dropdown and the "Manage categories" control. */
export async function getDocumentCategories(tenantId: number): Promise<DocumentCategory[]> {
  const pool = getPool();
  const result = await pool.query<{ document_category_id: number; category_name: string }>(
    `SELECT document_category_id, category_name FROM document_categories WHERE tenant_id = $1 ORDER BY category_name`,
    [tenantId],
  );
  return result.rows.map((r) => ({ documentCategoryId: r.document_category_id, categoryName: r.category_name }));
}

/** Add a new document category for a tenant. Throws on a duplicate name (the UNIQUE(tenant_id, category_name) constraint) - the caller surfaces that as a normal validation error. */
export async function createDocumentCategory(tenantId: number, categoryName: string): Promise<DocumentCategory> {
  const pool = getPool();
  const result = await pool.query<{ document_category_id: number; category_name: string }>(
    `INSERT INTO document_categories (tenant_id, category_name) VALUES ($1, $2) RETURNING document_category_id, category_name`,
    [tenantId, categoryName],
  );
  return { documentCategoryId: result.rows[0].document_category_id, categoryName: result.rows[0].category_name };
}

/**
 * Delete a document category. Any documents.document_category_id
 * referencing it falls back to NULL (uncategorized) automatically via
 * ON DELETE SET NULL - see add_document_categories.sql's header comment
 * for why that's the deliberate behavior, not a cascading document delete.
 */
export async function deleteDocumentCategory(tenantId: number, documentCategoryId: number): Promise<boolean> {
  const pool = getPool();
  const result = await pool.query(
    `DELETE FROM document_categories WHERE tenant_id = $1 AND document_category_id = $2`,
    [tenantId, documentCategoryId],
  );
  return result.rowCount !== null && result.rowCount > 0;
}

export interface DocumentRecord {
  documentId: number;
  driveFileId: string;
  driveFolderId: string;
  fileName: string;
  mimeType: string;
  documentCategoryId: number | null;
  categoryName: string | null;
  createdAt: string;
}

/**
 * Record a newly uploaded file - called right after the Drive API upload
 * itself succeeds (see app/api/drive/upload/route.ts). If a row already
 * exists for this tenant + drive_file_id (shouldn't normally happen for a
 * fresh upload, since Drive assigns a new file id each time, but the
 * UNIQUE constraint exists as a safety net), this updates it instead of
 * erroring - same "insert or replace" idiom used elsewhere in this file.
 */
export async function recordDocumentUpload(params: {
  tenantId: number;
  driveFileId: string;
  driveFolderId: string;
  fileName: string;
  mimeType: string;
  documentCategoryId: number | null;
  uploadedByUserId: number | null;
}): Promise<DocumentRecord> {
  const pool = getPool();
  const result = await pool.query<{
    document_id: number;
    drive_file_id: string;
    drive_folder_id: string;
    file_name: string;
    mime_type: string;
    document_category_id: number | null;
    category_name: string | null;
    created_at: string;
  }>(
    `WITH upserted AS (
       INSERT INTO documents (tenant_id, drive_file_id, drive_folder_id, file_name, mime_type, document_category_id, uploaded_by_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (tenant_id, drive_file_id) DO UPDATE SET
         drive_folder_id = $3, file_name = $4, mime_type = $5, document_category_id = $6
       RETURNING document_id, drive_file_id, drive_folder_id, file_name, mime_type, document_category_id, created_at
     )
     SELECT u.document_id, u.drive_file_id, u.drive_folder_id, u.file_name, u.mime_type,
            u.document_category_id, dc.category_name, u.created_at
     FROM upserted u
     LEFT JOIN document_categories dc ON dc.document_category_id = u.document_category_id`,
    [
      params.tenantId,
      params.driveFileId,
      params.driveFolderId,
      params.fileName,
      params.mimeType,
      params.documentCategoryId,
      params.uploadedByUserId,
    ],
  );
  const row = result.rows[0];
  return {
    documentId: row.document_id,
    driveFileId: row.drive_file_id,
    driveFolderId: row.drive_folder_id,
    fileName: row.file_name,
    mimeType: row.mime_type,
    documentCategoryId: row.document_category_id,
    categoryName: row.category_name,
    createdAt: row.created_at,
  };
}

/** Postgres records for every tracked file in a Drive folder, joined with its category name - used by the file browser to show category badges alongside what Drive itself returns. */
export async function getDocumentRecordsByFolder(tenantId: number, driveFolderId: string): Promise<DocumentRecord[]> {
  const pool = getPool();
  const result = await pool.query<{
    document_id: number;
    drive_file_id: string;
    drive_folder_id: string;
    file_name: string;
    mime_type: string;
    document_category_id: number | null;
    category_name: string | null;
    created_at: string;
  }>(
    `SELECT d.document_id, d.drive_file_id, d.drive_folder_id, d.file_name, d.mime_type,
            d.document_category_id, dc.category_name, d.created_at
     FROM documents d
     LEFT JOIN document_categories dc ON dc.document_category_id = d.document_category_id
     WHERE d.tenant_id = $1 AND d.drive_folder_id = $2`,
    [tenantId, driveFolderId],
  );
  return result.rows.map((r) => ({
    documentId: r.document_id,
    driveFileId: r.drive_file_id,
    driveFolderId: r.drive_folder_id,
    fileName: r.file_name,
    mimeType: r.mime_type,
    documentCategoryId: r.document_category_id,
    categoryName: r.category_name,
    createdAt: r.created_at,
  }));
}

/** Update a document record's category (re-categorize after the fact). */
export async function updateDocumentCategory(
  tenantId: number,
  documentId: number,
  documentCategoryId: number | null,
): Promise<boolean> {
  const pool = getPool();
  const result = await pool.query(
    `UPDATE documents SET document_category_id = $3 WHERE tenant_id = $1 AND document_id = $2`,
    [tenantId, documentId, documentCategoryId],
  );
  return result.rowCount !== null && result.rowCount > 0;
}

// --- Important Resources module -----------------------------------------
//
// Token/Secret are stored encrypted (same AES-256-GCM scheme as
// tenant_config's API keys) but, unlike those, support an explicit
// "reveal" action that decrypts on demand - see scripts/
// add_important_resources.sql's header comment. The masked list/detail
// view never includes the decrypted value, only whether one is set and
// its last 4 characters - decryption happens ONLY in getResourceSecret,
// called exclusively by the dedicated reveal route.

export interface ResourceAdditionalField {
  label: string;
  value: string;
}

export interface ImportantResource {
  resourceId: number;
  name: string;
  url: string | null;
  apiEndpoint: string | null;
  hasToken: boolean;
  tokenLast4: string | null;
  hasSecret: boolean;
  secretLast4: string | null;
  category: string;
  description: string | null;
  additionalFields: ResourceAdditionalField[]; // only slots with a label are included
  createdAt: string;
  updatedAt: string;
}

// Re-exported from a client-safe file (see lib/important-resources-constants.ts's
// header comment for why this value can't be DEFINED here) - API routes
// import it from this file as usual, so there's one source of truth either way.
export { IMPORTANT_RESOURCE_CATEGORIES } from "./important-resources-constants";

interface ImportantResourceRow {
  resource_id: number;
  name: string;
  url: string | null;
  api_endpoint: string | null;
  token_encrypted: Buffer | null;
  token_iv: Buffer | null;
  secret_encrypted: Buffer | null;
  secret_iv: Buffer | null;
  category: string;
  description: string | null;
  additional_field_1_label: string | null;
  additional_field_1_value: string | null;
  additional_field_2_label: string | null;
  additional_field_2_value: string | null;
  additional_field_3_label: string | null;
  additional_field_3_value: string | null;
  additional_field_4_label: string | null;
  additional_field_4_value: string | null;
  created_at: string;
  updated_at: string;
}

function toMaskedResource(row: ImportantResourceRow): ImportantResource {
  const fields: ResourceAdditionalField[] = [];
  for (const n of [1, 2, 3, 4] as const) {
    const label = row[`additional_field_${n}_label` as const];
    const value = row[`additional_field_${n}_value` as const];
    if (label) fields.push({ label, value: value ?? "" });
  }
  return {
    resourceId: row.resource_id,
    name: row.name,
    url: row.url,
    apiEndpoint: row.api_endpoint,
    hasToken: !!row.token_encrypted,
    tokenLast4: row.token_encrypted ? decryptSecret(row.token_encrypted, row.token_iv!).slice(-4) : null,
    hasSecret: !!row.secret_encrypted,
    secretLast4: row.secret_encrypted ? decryptSecret(row.secret_encrypted, row.secret_iv!).slice(-4) : null,
    category: row.category,
    description: row.description,
    additionalFields: fields,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const IMPORTANT_RESOURCE_COLUMNS = `
  resource_id, name, url, api_endpoint, token_encrypted, token_iv, secret_encrypted, secret_iv,
  category, description,
  additional_field_1_label, additional_field_1_value,
  additional_field_2_label, additional_field_2_value,
  additional_field_3_label, additional_field_3_value,
  additional_field_4_label, additional_field_4_value,
  created_at, updated_at
`;

/** A tenant's resources, newest first, masked (token/secret shown only as "is one set" + last 4 - see toMaskedResource). */
export async function listImportantResources(tenantId: number): Promise<ImportantResource[]> {
  const pool = getPool();
  const result = await pool.query<ImportantResourceRow>(
    `SELECT ${IMPORTANT_RESOURCE_COLUMNS} FROM important_resources WHERE tenant_id = $1 ORDER BY created_at DESC`,
    [tenantId],
  );
  return result.rows.map(toMaskedResource);
}

export interface SaveResourceParams {
  tenantId: number;
  name: string;
  url: string | null;
  apiEndpoint: string | null;
  token?: string; // undefined = leave unchanged (edit), "" = clear, non-empty = set/replace
  secret?: string;
  category: string;
  description: string | null;
  additionalFields: (ResourceAdditionalField | null)[]; // exactly 4 entries, null = unused slot
  userId: number | null;
}

/** Create a new resource. Token/Secret are encrypted here before ever reaching Postgres. */
export async function createImportantResource(params: SaveResourceParams): Promise<ImportantResource> {
  const pool = getPool();
  const token = params.token ? encryptSecret(params.token) : null;
  const secret = params.secret ? encryptSecret(params.secret) : null;
  const f = params.additionalFields;

  const result = await pool.query<ImportantResourceRow>(
    `INSERT INTO important_resources (
       tenant_id, name, url, api_endpoint, token_encrypted, token_iv, secret_encrypted, secret_iv,
       category, description,
       additional_field_1_label, additional_field_1_value,
       additional_field_2_label, additional_field_2_value,
       additional_field_3_label, additional_field_3_value,
       additional_field_4_label, additional_field_4_value,
       created_by_user_id
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
     RETURNING ${IMPORTANT_RESOURCE_COLUMNS}`,
    [
      params.tenantId,
      params.name,
      params.url,
      params.apiEndpoint,
      token?.ciphertext ?? null,
      token?.iv ?? null,
      secret?.ciphertext ?? null,
      secret?.iv ?? null,
      params.category,
      params.description,
      f[0]?.label ?? null,
      f[0]?.value ?? null,
      f[1]?.label ?? null,
      f[1]?.value ?? null,
      f[2]?.label ?? null,
      f[2]?.value ?? null,
      f[3]?.label ?? null,
      f[3]?.value ?? null,
      params.userId,
    ],
  );
  return toMaskedResource(result.rows[0]);
}

/**
 * Update an existing resource. Token/Secret follow the same three-state
 * convention as saveTenantConfig: omitted (undefined) leaves the stored
 * value untouched, "" clears it, a non-empty string replaces it. Resolved
 * to concrete (encrypted, iv) values in JS before the query runs, same
 * reasoning as saveTenantConfig - no CASE/COALESCE branching to get subtly
 * wrong in SQL.
 */
export async function updateImportantResource(
  tenantId: number,
  resourceId: number,
  params: Omit<SaveResourceParams, "tenantId" | "userId">,
): Promise<ImportantResource | null> {
  const pool = getPool();

  const existing = await pool.query<{
    token_encrypted: Buffer | null;
    token_iv: Buffer | null;
    secret_encrypted: Buffer | null;
    secret_iv: Buffer | null;
  }>(
    `SELECT token_encrypted, token_iv, secret_encrypted, secret_iv FROM important_resources WHERE tenant_id = $1 AND resource_id = $2`,
    [tenantId, resourceId],
  );
  const row = existing.rows[0];
  if (!row) return null;

  function resolve(
    newValue: string | undefined,
    currentEncrypted: Buffer | null,
    currentIv: Buffer | null,
  ): { encrypted: Buffer | null; iv: Buffer | null } {
    if (newValue === undefined) return { encrypted: currentEncrypted, iv: currentIv };
    if (newValue === "") return { encrypted: null, iv: null };
    const enc = encryptSecret(newValue);
    return { encrypted: enc.ciphertext, iv: enc.iv };
  }

  const token = resolve(params.token, row.token_encrypted, row.token_iv);
  const secret = resolve(params.secret, row.secret_encrypted, row.secret_iv);
  const f = params.additionalFields;

  const result = await pool.query<ImportantResourceRow>(
    `UPDATE important_resources SET
       name = $3, url = $4, api_endpoint = $5,
       token_encrypted = $6, token_iv = $7, secret_encrypted = $8, secret_iv = $9,
       category = $10, description = $11,
       additional_field_1_label = $12, additional_field_1_value = $13,
       additional_field_2_label = $14, additional_field_2_value = $15,
       additional_field_3_label = $16, additional_field_3_value = $17,
       additional_field_4_label = $18, additional_field_4_value = $19
     WHERE tenant_id = $1 AND resource_id = $2
     RETURNING ${IMPORTANT_RESOURCE_COLUMNS}`,
    [
      tenantId,
      resourceId,
      params.name,
      params.url,
      params.apiEndpoint,
      token.encrypted,
      token.iv,
      secret.encrypted,
      secret.iv,
      params.category,
      params.description,
      f[0]?.label ?? null,
      f[0]?.value ?? null,
      f[1]?.label ?? null,
      f[1]?.value ?? null,
      f[2]?.label ?? null,
      f[2]?.value ?? null,
      f[3]?.label ?? null,
      f[3]?.value ?? null,
    ],
  );
  return result.rows[0] ? toMaskedResource(result.rows[0]) : null;
}

/** Permanently delete a resource. */
export async function deleteImportantResource(tenantId: number, resourceId: number): Promise<boolean> {
  const pool = getPool();
  const result = await pool.query(
    `DELETE FROM important_resources WHERE tenant_id = $1 AND resource_id = $2`,
    [tenantId, resourceId],
  );
  return result.rowCount !== null && result.rowCount > 0;
}

/**
 * Decrypt and return the real token/secret for one resource - called
 * ONLY by the dedicated reveal route (app/api/resources/[id]/reveal/
 * route.ts), never by the regular list/get path. Returns null for a
 * field that was never set, same "nothing to reveal" signal the caller
 * needs to distinguish from "wrong tenant/id" (which returns null for
 * the whole result).
 */
export async function getResourceSecrets(
  tenantId: number,
  resourceId: number,
): Promise<{ token: string | null; secret: string | null } | null> {
  const pool = getPool();
  const result = await pool.query<{
    token_encrypted: Buffer | null;
    token_iv: Buffer | null;
    secret_encrypted: Buffer | null;
    secret_iv: Buffer | null;
  }>(
    `SELECT token_encrypted, token_iv, secret_encrypted, secret_iv FROM important_resources WHERE tenant_id = $1 AND resource_id = $2`,
    [tenantId, resourceId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    token: row.token_encrypted && row.token_iv ? decryptSecret(row.token_encrypted, row.token_iv) : null,
    secret: row.secret_encrypted && row.secret_iv ? decryptSecret(row.secret_encrypted, row.secret_iv) : null,
  };
}
