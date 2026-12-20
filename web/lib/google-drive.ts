// Google Drive OAuth + API client for the Documents module (Phase 1:
// connect + browse/upload; see scripts/add_documents_module.sql for the
// full design rationale). This is a SEPARATE OAuth flow from login
// (auth.ts) - same Google Cloud OAuth client (AUTH_GOOGLE_ID/
// AUTH_GOOGLE_SECRET), different scopes and its own callback route, so
// connecting Drive is independent of a user's login session.
//
// All Postgres access for the connection itself (status/save/delete) lives
// in lib/db.ts, same convention as every other table in this app - this
// file only wraps the googleapis OAuth2 client and Drive API, and calls
// into lib/db.ts's getDriveRefreshToken to build an authenticated client.

import { google } from "googleapis";
import { encryptSecret } from "./crypto";
import { getDriveRefreshToken } from "./db";

// drive.readonly: read any file the connected account can see (needed for
// browsing/search once Phase 2 indexes content). drive.file: create/edit
// files the app itself creates (needed for uploads and, in Phase 3,
// writing generated documents) - NOT the full "drive" scope, which would
// grant read/write over the account's entire Drive regardless of origin.
// userinfo.email + openid: NOT for Drive access itself - exchangeDriveAuthCode
// calls oauth2.userinfo.get() right after the token exchange to find out
// WHICH Google account just connected (shown in the UI as "Connected as
// x@y.com"), and that call needs its own scope or Google rejects it with
// "missing required authentication credential" even though the Drive
// scopes above succeeded - this bit us in testing (see git history) until
// these two were added.
export const DRIVE_SCOPES = [
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/userinfo.email",
  "openid",
];

function getOAuthClient(redirectUri: string) {
  const clientId = process.env.AUTH_GOOGLE_ID;
  const clientSecret = process.env.AUTH_GOOGLE_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("AUTH_GOOGLE_ID/AUTH_GOOGLE_SECRET are not configured");
  }
  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

/**
 * Build the URL to redirect an admin to for the Drive-connect consent
 * screen. `state` carries the tenant_id through the redirect round-trip
 * (Google echoes it back on the callback) - the ONLY way this callback
 * knows which tenant is connecting, since it's a plain redirect, not an
 * authenticated API call the way the rest of this app's routes are.
 */
export function buildDriveAuthUrl(redirectUri: string, state: string): string {
  const client = getOAuthClient(redirectUri);
  return client.generateAuthUrl({
    access_type: "offline", // required to get a refresh_token, not just a short-lived access_token
    prompt: "consent",      // forces the consent screen every time, so a refresh_token is issued even on a re-connect (Google omits it on a repeat authorization without this)
    scope: DRIVE_SCOPES,
    state,
  });
}

/**
 * Exchange an OAuth callback's `code` for tokens, and fetch the connected
 * account's email. Returns the refresh token already encrypted
 * (lib/crypto.ts) and ready to hand to saveDriveConnection - the plaintext
 * token never needs to leave this function.
 */
export async function exchangeDriveAuthCode(
  redirectUri: string,
  code: string,
): Promise<{ refreshTokenEncrypted: Buffer; refreshTokenIv: Buffer; email: string }> {
  const client = getOAuthClient(redirectUri);
  const { tokens } = await client.getToken(code);
  if (!tokens.refresh_token) {
    throw new Error(
      "Google did not return a refresh token - this usually means the account already granted access before without revoking it first. Revoke this app's access at https://myaccount.google.com/permissions and try connecting again.",
    );
  }
  client.setCredentials(tokens);

  const oauth2 = google.oauth2({ auth: client, version: "v2" });
  const { data } = await oauth2.userinfo.get();
  if (!data.email) {
    throw new Error("Could not determine the connected Google account's email");
  }

  const enc = encryptSecret(tokens.refresh_token);
  return { refreshTokenEncrypted: enc.ciphertext, refreshTokenIv: enc.iv, email: data.email };
}

/**
 * An OAuth2 client for a tenant, credentialed with their stored refresh
 * token. Shared by getDriveClientForTenant (server-side Drive API calls)
 * and getDriveAccessTokenForTenant (minting a short-lived token for the
 * client-side Picker widget) so the refresh-token lookup isn't duplicated.
 */
async function getAuthenticatedClientForTenant(tenantId: number) {
  const refreshToken = await getDriveRefreshToken(tenantId);
  if (!refreshToken) {
    throw new Error("This tenant has no Google Drive connection - connect one in the Documents module first.");
  }

  const clientId = process.env.AUTH_GOOGLE_ID;
  const clientSecret = process.env.AUTH_GOOGLE_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("AUTH_GOOGLE_ID/AUTH_GOOGLE_SECRET are not configured");
  }

  const client = new google.auth.OAuth2(clientId, clientSecret);
  client.setCredentials({ refresh_token: refreshToken });
  return client;
}

/**
 * A ready-to-use Drive API client for a tenant, authenticated via their
 * stored refresh token. The googleapis client auto-refreshes the
 * short-lived access token on demand using this refresh token - no manual
 * refresh handling needed here.
 */
export async function getDriveClientForTenant(tenantId: number) {
  const client = await getAuthenticatedClientForTenant(tenantId);
  return google.drive({ version: "v3", auth: client });
}

/**
 * A short-lived Drive access token for the Google Picker widget to use
 * client-side - never the refresh token itself, which never leaves the
 * server. The Picker only needs read access to browse folders, so this
 * mints a token scoped the same as the stored connection (drive.readonly +
 * drive.file - the Picker itself doesn't further narrow scope by call).
 */
export async function getDriveAccessTokenForTenant(tenantId: number): Promise<string> {
  const client = await getAuthenticatedClientForTenant(tenantId);
  const { token } = await client.getAccessToken();
  if (!token) {
    throw new Error("Failed to mint a Drive access token");
  }
  return token;
}
