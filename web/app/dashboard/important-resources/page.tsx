// Server Component shell for the Important Resources module - same
// pattern as configuration-management/usage-cost. Role-gated
// (tenant_admin/super_admin only) since this table holds credentials.

import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { getTenantDisplayName, listImportantResources } from "@/lib/db";
import DashboardNav from "../DashboardNav";
import ImportantResourcesClient from "./ImportantResourcesClient";

export default async function ImportantResourcesPage() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    redirect("/login");
  }

  const { tenantId, firstName, lastName, role } = session.user;
  if (role !== "tenant_admin" && role !== "super_admin") {
    redirect("/dashboard");
  }

  const initials = `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase();

  const [resources, tenantName] = await Promise.all([
    listImportantResources(tenantId!),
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
            Important Resources
          </span>
          <h1 className="mt-1 font-serif text-3xl font-medium text-forest-deep sm:text-4xl">
            Every resource you depend on, in one place.
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
            Sites, APIs, tools, and cloud services - with their URLs, endpoints and credentials. Tokens and
            secrets are encrypted and shown masked until you choose to reveal them.
          </p>
        </div>

        <div className="mt-8">
          <ImportantResourcesClient initialResources={resources} />
        </div>
      </main>
    </div>
  );
}
