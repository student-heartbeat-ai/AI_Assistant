// Auth.js (NextAuth v5) configuration. Google is the only provider wired up
// for now, per web/WEB_APP_PLAN.md Phase 4 / Section 5's decision to build
// this incrementally.
//
// Deliberate design: this is NOT self-service signup. Google only verifies
// WHO is signing in; whether they're allowed to log in at all is decided by
// the signIn callback below, which requires an existing, active row in
// user_accounts for that email (see scripts/add_user_accounts.sql /
// add_user_role.sql). A Google account with no matching row - or a matching
// but is_active=false row - is rejected, even though Google itself
// authenticated them successfully. This matches how the first account
// (Umais Siddiqui, super_admin) was set up: manually seeded, not
// self-registered.

import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { findActiveUserAccountByEmail } from "./lib/db";

export const {
  handlers: { GET, POST },
  signIn,
  signOut,
  auth,
} = NextAuth({
  providers: [Google],
  callbacks: {
    async signIn({ user }) {
      if (!user.email) return false;

      const account = await findActiveUserAccountByEmail(user.email, "google");
      if (!account) {
        // No active user_accounts row for this email + method - deny login
        // even though Google itself successfully authenticated them.
        return false;
      }

      return true;
    },

    async jwt({ token, user }) {
      // Runs on sign-in (user is defined) and on every subsequent request
      // (user is undefined then - token already carries what we set below).
      if (user?.email) {
        const account = await findActiveUserAccountByEmail(user.email, "google");
        if (account) {
          token.role = account.role;
          token.tenantId = account.tenantId;
          token.firstName = account.firstName;
          token.lastName = account.lastName;
        }
      }
      return token;
    },

    async session({ session, token }) {
      // Exposes role/tenantId/name on the session object so pages (e.g. the
      // logged-in landing page) can read them via auth() without a separate
      // database query of their own.
      if (session.user) {
        session.user.role = token.role as string | undefined;
        session.user.tenantId = token.tenantId as number | undefined;
        session.user.firstName = token.firstName as string | undefined;
        session.user.lastName = token.lastName as string | undefined;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
});
