// Server Component shell for the Usage & Cost module - same pattern as
// configuration-management/page.tsx. Role-gated (tenant_admin/super_admin
// only) for the same reason: $ spend data is treated as admin-only, same
// precedent this feature's design decision set for Configuration
// Management (the two are natural siblings - "what's configured" and
// "what it costs").

import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { getTenantDisplayName, getUsageBreakdown } from "@/lib/db";
import DashboardNav from "../DashboardNav";
import UsageCostClient from "./UsageCostClient";

export default async function UsageCostPage() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    redirect("/login");
  }

  const { tenantId, firstName, lastName, role } = session.user;
  if (role !== "tenant_admin" && role !== "super_admin") {
    redirect("/dashboard");
  }

  const initials = `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase();

  const [breakdown, tenantName] = await Promise.all([
    getUsageBreakdown(tenantId!),
    getTenantDisplayName(tenantId!),
  ]);
  const tenantShortLabel = tenantName?.split(" ")[0] ?? "Unknown";

  return (
    <div className="flex flex-1 flex-col bg-[#FAF8F2]">
      <DashboardNav tenantName={tenantShortLabel} initials={initials || "?"} />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-10 sm:py-10">
        <Link href="/dashboard" className="text-sm font-medium text-ink-soft hover:text-forest">
          &larr; Dashboard
        </Link>

        <div className="mt-3">
          <span className="text-[13px] font-semibold uppercase tracking-widest text-clay-deep">
            Usage &amp; Cost
          </span>
          <h1 className="mt-1 font-serif text-3xl font-medium text-forest-deep sm:text-4xl">
            What your voice pipeline actually costs.
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink-soft">
            Every Deepgram and Anthropic call, broken down by what it was for. New reasons appear here
            automatically as new features start calling these APIs.
          </p>
        </div>

        <div className="mt-8">
          <UsageCostClient initialBreakdown={breakdown} />
        </div>
      </main>
    </div>
  );
}
