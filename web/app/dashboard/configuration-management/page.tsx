// Server Component shell for the Configuration Management module - same
// pattern as intent-analysis/page.tsx. Role-gated here (not just in the
// API route) so a non-admin never even sees the page shell: redirected
// straight back to /dashboard rather than shown an empty/broken settings
// form they have no access to use.

import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { getTenantConfigStatus, getTenantDisplayName } from "@/lib/db";
import DashboardNav from "../DashboardNav";
import ConfigurationManagementClient from "./ConfigurationManagementClient";

export default async function ConfigurationManagementPage() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    redirect("/login");
  }

  const { tenantId, firstName, lastName, role } = session.user;
  if (role !== "tenant_admin" && role !== "super_admin") {
    redirect("/dashboard");
  }

  const initials = `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase();

  const [status, tenantName] = await Promise.all([
    getTenantConfigStatus(tenantId!),
    getTenantDisplayName(tenantId!),
  ]);
  const tenantShortLabel = tenantName?.split(" ")[0] ?? "Unknown";

  return (
    <div className="flex flex-1 flex-col bg-[#FAF8F2]">
      <DashboardNav tenantName={tenantShortLabel} initials={initials || "?"} />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-10 sm:py-10">
        <Link href="/dashboard" className="text-sm font-medium text-ink-soft hover:text-forest">
          &larr; Dashboard
        </Link>

        <div className="mt-3">
          <span className="text-[13px] font-semibold uppercase tracking-widest text-clay-deep">
            Configuration Management
          </span>
          <h1 className="mt-1 font-serif text-3xl font-medium text-forest-deep sm:text-4xl">
            Your voice pipeline&rsquo;s API keys.
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
            Deepgram transcribes each recording; Anthropic classifies it. Set your own keys here to use your
            own billing instead of the shared default, or leave a key unset to keep using the shared one.
          </p>
        </div>

        <div className="mt-8">
          <ConfigurationManagementClient initialStatus={status} />
        </div>
      </main>
    </div>
  );
}
