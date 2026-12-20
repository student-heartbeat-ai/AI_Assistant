// Extends Auth.js's built-in types with the extra fields auth.ts's
// jwt/session callbacks attach (role, tenantId, firstName, lastName) - a
// standard, documented Auth.js pattern for adding custom session data.

import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      role?: string;
      tenantId?: number;
      firstName?: string;
      lastName?: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role?: string;
    tenantId?: number;
    firstName?: string;
    lastName?: string;
  }
}
