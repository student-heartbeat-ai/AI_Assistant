// Database access for the voice pipeline. Every query is scoped by tenant_id.
// Note: node-postgres returns BIGINT columns as strings.

import { getPool } from "../db";

export async function loadTenantSlackApps() {
  const result = await getPool().query<{ tenant_id: string; signing_secret: string; bot_token: string }>(
    `SELECT tsa.tenant_id, tsa.signing_secret, tsa.bot_token
     FROM tenant_slack_apps tsa
     JOIN tenants t ON t.tenant_id = tsa.tenant_id
     WHERE t.status = 'active'`,
  );
  return result.rows.map((r) => ({
    tenantId: Number(r.tenant_id),
    signingSecret: r.signing_secret,
    botToken: r.bot_token,
  }));
}

export async function loadCategoryUserMaps(tenantId: number) {
  const [categories, users] = await Promise.all([
    getPool().query<{ category_id: number; category_name: string }>(
      `SELECT category_id, category_name FROM categories WHERE tenant_id = $1`,
      [tenantId],
    ),
    getPool().query<{ user_id: number; user_name: string }>(
      `SELECT user_id, user_name FROM ai_users WHERE tenant_id = $1`,
      [tenantId],
    ),
  ]);
  if (categories.rows.length === 0) throw new Error(`no categories for tenant_id=${tenantId}`);
  if (users.rows.length === 0) throw new Error(`no ai_users for tenant_id=${tenantId}`);

  return {
    categoryIds: Object.fromEntries(categories.rows.map((r) => [r.category_name, r.category_id])),
    userIds: Object.fromEntries(users.rows.map((r) => [r.user_name, r.user_id])),
  };
}

/** The ai_users id for a logged-in web recorder, created on first use. */
export async function findOrCreateAiUser(tenantId: number, userName: string): Promise<number> {
  const existing = await getPool().query<{ user_id: number }>(
    `SELECT user_id FROM ai_users WHERE tenant_id = $1 AND user_name = $2 LIMIT 1`,
    [tenantId, userName],
  );
  if (existing.rows[0]) return existing.rows[0].user_id;

  const inserted = await getPool().query<{ user_id: number }>(
    `INSERT INTO ai_users (tenant_id, user_name) VALUES ($1, $2) RETURNING user_id`,
    [tenantId, userName],
  );
  return inserted.rows[0].user_id;
}

export async function insertIntent(p: {
  tenantId: number;
  rawText: string;
  userId: number;
  understoodIntent: string;
  categoryId: number;
  confidenceScore: number;
  source: string;
}): Promise<string> {
  const result = await getPool().query<{ intent_id: string }>(
    `INSERT INTO intents (tenant_id, raw_text, user_id, understood_intent, category_id, confidence_score, source)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING intent_id`,
    [p.tenantId, p.rawText, p.userId, p.understoodIntent, p.categoryId, p.confidenceScore, p.source],
  );
  return result.rows[0].intent_id;
}

export async function intentExistsForSource(tenantId: number, source: string): Promise<boolean> {
  const result = await getPool().query(
    `SELECT 1 FROM intents WHERE tenant_id = $1 AND source = $2 LIMIT 1`,
    [tenantId, source],
  );
  return result.rows.length > 0;
}
