// Server Component shell for the Documents module - same pattern as
// configuration-management/usage-cost. NOT role-gated at the page level
// (unlike those two) - browsing/uploading documents is for any logged-in
// tenant user; only the CONNECT/DISCONNECT/pick-folder actions are
// admin-only, enforced by their own API routes (see
// app/api/drive/{connect,callback,status}/route.ts). A non-admin viewing
// this page simply won't see the connect/manage controls.

import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { getDriveConnectionStatus, getTenantDisplayName } from "@/lib/db";
import DashboardNav from "../DashboardNav";
import DocumentsClient from "./DocumentsClient";

export default async function DocumentsPage() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    redirect("/login");
  }

  const { tenantId, firstName, lastName, role } = session.user;
  const initials = `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase();
  const isAdmin = role === "tenant_admin" || role === "super_admin";

  const [status, tenantName] = await Promise.all([
    getDriveConnectionStatus(tenantId!),
    getTenantDisplayName(tenantId!),
  ]);
  const tenantShortLabel = tenantName?.split(" ")[0] ?? "Unknown";

  return (
    <div className="flex flex-1 flex-col bg-[#FAF8F2]">
      <DashboardNav tenantName={tenantShortLabel} initials={initials || "?"} />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-10 sm:py-10">
        <Link href="/dashboard" className="text-sm font-medium text-ink-soft hover:text-forest">
          &larr; Dashboard
        </Link>

        <div className="mt-3">
          <span className="text-[13px] font-semibold uppercase tracking-widest text-clay-deep">
            Documents
          </span>
          <h1 className="mt-1 font-serif text-3xl font-medium text-forest-deep sm:text-4xl">
            Your connected Google Drive folder.
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
            Browse and upload files here. Voice search and document generation are coming in a later phase.
          </p>
        </div>

        <div className="mt-8">
          <DocumentsClient initialStatus={status} isAdmin={isAdmin} />
        </div>
      </main>
    </div>
  );
}
