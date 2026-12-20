// Postgres access via deno-postgres (jsr:@db/postgres - the JSR-published,
// Val Town-compatible continuation of the old deno.land/x/postgres package;
// see docs.val.town/guides/databases/prisma-postgres for the current pattern).
// Uses prepared statement / query-argument form throughout, never string
// concatenation, for SQL-injection safety.
//
// Multi-tenant: every table (categories, ai_users, intents) carries a
// tenant_id, and every query here is scoped to one. tenant_id is resolved
// ONCE per incoming Slack request, by matching the request's HMAC signature
// against each row in tenant_slack_apps (see resolveTenantBySigningSecret)
// - never trust a tenant_id passed in from outside without that check, or a
// forged request could read/write another tenant's data.
//
// TLS note: if your database is AWS RDS, its certificate chains to Amazon's
// own RDS CA rather than a public root already in Deno's default trust
// store. Deno's TLS API (unlike Node's) has no "encrypt but don't verify"
// mode, so the fix is to supply RDS's public CA bundle explicitly via the
// `tls.caCertificates` option - this gives real verified TLS, not a
// downgrade to unverified/plaintext. `enforce: true` makes a broken
// handshake fail loudly instead of silently falling back to plaintext
// (which is what an unhandled cert mismatch causes: the driver tries TLS,
// fails to verify the cert, silently retries in plaintext, and a
// TLS-required host then rejects the plaintext connection outright with
// "no pg_hba.conf entry ... no encryption").
//
// If your database is NOT RDS (e.g. Neon, Supabase), its certificate likely
// already chains to a public CA in Deno's default trust store, and you can
// simplify this file to `new Client(Deno.env.get("DATABASE_URL"))` with no
// explicit `tls` option at all.

import { Client } from "jsr:@db/postgres@^0.19.5";

const RDS_CA_BUNDLE_URL = "https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem";

// Cached across invocations within the same isolate so we don't re-fetch
// the CA bundle on every request.
let cachedCaBundle: string | null = null;

async function getRdsCaBundle(): Promise<string> {
  if (cachedCaBundle) return cachedCaBundle;
  const res = await fetch(RDS_CA_BUNDLE_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch RDS CA bundle: ${res.status}`);
  }
  cachedCaBundle = await res.text();
  return cachedCaBundle;
}

async function getClient(): Promise<Client> {
  const connectionString = Deno.env.get("DATABASE_URL");
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
  }

  const url = new URL(connectionString);
  const isRds = url.hostname.includes("rds.amazonaws.com");

  return new Client({
    hostname: url.hostname,
    port: url.port ? Number(url.port) : 5432,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
    ...(isRds
      ? { tls: { enabled: true, enforce: true, caCertificates: [await getRdsCaBundle()] } }
      : {}),
  });
}

// --- Tenant resolution ------------------------------------------------

export interface ResolvedTenant {
  tenantId: number;
  signingSecret: string;
  botToken: string;
}

/**
 * Load every tenant's Slack app credentials. Used by /events to find which
 * tenant's signing_secret matches an incoming request's HMAC signature -
 * see lib/slack-utils.ts's isValidSlackRequest, which now takes a list of
 * candidate secrets instead of a single hardcoded one.
 */
export async function loadTenantSlackApps(): Promise<ResolvedTenant[]> {
  const client = await getClient();
  await client.connect();
  try {
    // tenant_id is a BIGINT column - deno-postgres decodes int8 as a JS
    // BigInt at runtime regardless of what type this query result is
    // annotated with, so it's converted to a plain number right here, once,
    // rather than threading `bigint` through every downstream function
    // (tenant ids here will never approach Number.MAX_SAFE_INTEGER). Skipping
    // this conversion is exactly what caused "Do not know how to serialize a
    // BigInt" when tenantId was later passed into JSON.stringify in /events.
    const result = await client.queryObject<{ tenant_id: bigint; signing_secret: string; bot_token: string }>`
      SELECT tsa.tenant_id, tsa.signing_secret, tsa.bot_token
      FROM tenant_slack_apps tsa
      JOIN tenants t ON t.tenant_id = tsa.tenant_id
      WHERE t.status = 'active'
    `;
    return result.rows.map((r) => ({
      tenantId: Number(r.tenant_id),
      signingSecret: r.signing_secret,
      botToken: r.bot_token,
    }));
  } finally {
    await client.end();
  }
}

// --- Tenant-scoped category/user lookups --------------------------------

export interface CategoryUserMaps {
  categoryIds: Record<string, number>;
  userIds: Record<string, number>;
}

/** Load one tenant's categories/ai_users lookup tables. Throws if either is empty. */
export async function loadCategoryUserMaps(tenantId: number): Promise<CategoryUserMaps> {
  const client = await getClient();
  await client.connect();
  try {
    const catResult = await client.queryObject<{ category_id: number; category_name: string }>`
      SELECT category_id, category_name FROM categories WHERE tenant_id = ${tenantId}
    `;
    const userResult = await client.queryObject<{ user_id: number; user_name: string }>`
      SELECT user_id, user_name FROM ai_users WHERE tenant_id = ${tenantId}
    `;

    if (catResult.rows.length === 0) {
      throw new Error(`categories table has no rows for tenant_id=${tenantId} - run the migration/provisioning steps first`);
    }
    if (userResult.rows.length === 0) {
      throw new Error(`ai_users table has no rows for tenant_id=${tenantId} - run the migration/provisioning steps first`);
    }

    const categoryIds: Record<string, number> = {};
    for (const row of catResult.rows) categoryIds[row.category_name] = row.category_id;

    const userIds: Record<string, number> = {};
    for (const row of userResult.rows) userIds[row.user_name] = row.user_id;

    return { categoryIds, userIds };
  } finally {
    await client.end();
  }
}

export interface InsertIntentParams {
  tenantId: number;
  rawText: string;
  userId: number;
  understoodIntent: string;
  categoryId: number;
  confidenceScore: number;
  source: string;
}

/**
 * Insert one classified intent for a specific tenant. Returns the new
 * intent_id as a bigint - intent_id is a BIGINT column, and deno-postgres
 * decodes int8 as a JS BigInt (not number). Callers that need to
 * log/serialize it should String()-convert it explicitly, since BigInt
 * isn't JSON-serializable.
 */
export async function insertIntent(params: InsertIntentParams): Promise<bigint> {
  const client = await getClient();
  await client.connect();
  try {
    const result = await client.queryObject<{ intent_id: bigint }>`
      INSERT INTO intents (tenant_id, raw_text, user_id, understood_intent, category_id, confidence_score, source)
      VALUES (${params.tenantId}, ${params.rawText}, ${params.userId}, ${params.understoodIntent}, ${params.categoryId}, ${params.confidenceScore}, ${params.source})
      RETURNING intent_id
    `;
    return result.rows[0].intent_id;
  } finally {
    await client.end();
  }
}

/**
 * True if an intent row already exists for this tenant + source string.
 * Used to make /process idempotent against Slack's at-least-once delivery
 * (retries, duplicate events) without relying solely on the
 * X-Slack-Retry-Num header. Scoped by tenant_id too, so two different
 * tenants' Slack workspaces could never collide even if a source string
 * were ever coincidentally identical.
 */
export async function intentExistsForSource(tenantId: number, source: string): Promise<boolean> {
  const client = await getClient();
  await client.connect();
  try {
    const result = await client.queryObject<{ intent_id: number }>`
      SELECT intent_id FROM intents WHERE tenant_id = ${tenantId} AND source = ${source} LIMIT 1
    `;
    return result.rows.length > 0;
  } finally {
    await client.end();
  }
}
