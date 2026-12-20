// The logged-in landing page. Shows the modules assigned to the logged-in
// user's tenant (tenant_modules table) as a card grid, 3 per row - a module
// only appears if explicitly assigned to that tenant (see
// scripts/add_modules.sql; the 'default' tenant has every module today).
//
// Card CONTENTS (icon, stats, sub-links) are static placeholders for now -
// see module-content.tsx's header comment. Only the set of modules shown,
// and whether a given tenant can see a given module at all, is real and
// database-driven.

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  getDriveConnectionStatus,
  getIntentAnalysisSummary,
  getTenantDisplayName,
  getTenantModules,
  getUsageBreakdown,
  listImportantResources,
} from "@/lib/db";
import DashboardNav from "./DashboardNav";
import ModuleCard from "./ModuleCard";
import { MODULE_CONTENT, type ModuleContent } from "./module-content";

export default async function DashboardPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  const { firstName, lastName, tenantId, role } = session.user;
  const isConfigAdmin = role === "tenant_admin" || role === "super_admin";
  const [tenantName, modules, intentSummary, usageBreakdown, driveStatus, resources] = await Promise.all([
    tenantId ? getTenantDisplayName(tenantId) : Promise.resolve(null),
    tenantId ? getTenantModules(tenantId) : Promise.resolve([]),
    tenantId ? getIntentAnalysisSummary(tenantId) : Promise.resolve(null),
    // Usage & Cost's card shows real $ spend - only worth querying for an
    // admin (same role gate as the page itself); a non-admin would never
    // see this card's numbers anyway since the module link redirects them.
    tenantId && isConfigAdmin ? getUsageBreakdown(tenantId) : Promise.resolve(null),
    tenantId ? getDriveConnectionStatus(tenantId) : Promise.resolve(null),
    // Important Resources is also admin-only (same page-level gate) - a
    // non-admin never sees these numbers either, same reasoning as above.
    tenantId && isConfigAdmin ? listImportantResources(tenantId) : Promise.resolve(null),
  ]);

  // Intent Analysis and Usage & Cost are the module cards backed by real
  // data (see each feature's build) - every other module's card content
  // stays the static placeholder in module-content.tsx until that module
  // is actually built.
  const moduleContentFor = (moduleKey: string): ModuleContent | undefined => {
    if (moduleKey === "intent_analysis" && intentSummary) {
      return {
        ...MODULE_CONTENT.intent_analysis,
        stats: [
          { value: String(intentSummary.intentCount), label: "Intents logged" },
          { value: String(intentSummary.categoriesUsed), label: "Categories used" },
          {
            value: intentSummary.avgConfidencePct === null ? "—" : `${intentSummary.avgConfidencePct}%`,
            label: "Avg. confidence",
          },
        ],
      };
    }
    if (moduleKey === "usage_cost" && usageBreakdown) {
      const totalCost = usageBreakdown.reduce((sum, r) => sum + r.totalCostUsd, 0);
      const totalCalls = usageBreakdown.reduce((sum, r) => sum + r.callCount, 0);
      const reasonsUsed = new Set(usageBreakdown.map((r) => r.reasonKey)).size;
      return {
        ...MODULE_CONTENT.usage_cost,
        stats: [
          { value: `$${totalCost.toFixed(4)}`, label: "Total spend" },
          { value: String(totalCalls), label: "API calls" },
          { value: String(reasonsUsed), label: "Reasons tracked" },
        ],
      };
    }
    if (moduleKey === "documents" && driveStatus) {
      return {
        ...MODULE_CONTENT.documents,
        stats: [
          { value: driveStatus.connected ? "Connected" : "Not connected", label: "Google Drive" },
          { value: driveStatus.baseFolderName ?? "—", label: "Base folder" },
          { value: "Phase 1", label: "Browse & upload" },
        ],
      };
    }
    if (moduleKey === "important_resources" && resources) {
      const categoriesUsed = new Set(resources.map((r) => r.category)).size;
      const withCredentials = resources.filter((r) => r.hasToken || r.hasSecret).length;
      return {
        ...MODULE_CONTENT.important_resources,
        stats: [
          { value: String(resources.length), label: "Resources tracked" },
          { value: String(categoriesUsed), label: "Categories used" },
          { value: String(withCredentials), label: "With credentials" },
        ],
      };
    }
    return MODULE_CONTENT[moduleKey];
  };

  const initials = `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase();
  // A short label for the tenant switcher pill - the full display_name can
  // be long ("Default (pre-multi-tenant) workspace"), so this trims to the
  // first word for the nav bar; the full name still appears on hover via
  // the title attribute.
  const tenantShortLabel = tenantName?.split(" ")[0] ?? "Unknown";

  // Pad the grid out to a multiple of 3 with a trailing "more modules"
  // placeholder card, matching the reference layout, only when the row
  // isn't already full.
  const remainderInRow = modules.length % 3;
  const showMoreModulesCard = remainderInRow !== 0 || modules.length === 0;

  return (
    <div className="flex flex-1 flex-col bg-[#FAF8F2]">
      <DashboardNav tenantName={tenantShortLabel} initials={initials || "?"} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-10 sm:py-12">
        <span className="text-[13px] font-semibold uppercase tracking-widest text-clay-deep">
          Modules
        </span>
        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h1 className="font-serif text-2xl font-medium text-forest-deep sm:text-4xl">
            Good morning. Where to today?
          </h1>
          <span className="font-serif text-base text-ink-soft sm:text-lg">
            Your word is our command.
          </span>
        </div>

        {modules.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-moss-line bg-white/50 p-12 text-center">
            <p className="text-ink-soft">
              No modules are assigned to your tenant yet. Contact an administrator.
            </p>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((module) => {
              const content = moduleContentFor(module.moduleKey);
              if (!content) return null; // A module with no static content mapping yet - skip rather than crash.
              return <ModuleCard key={module.moduleId} module={module} content={content} />;
            })}

            {showMoreModulesCard && (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-moss-line px-7 py-16 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-full border border-dashed border-moss-line text-xl text-ink-soft">
                  +
                </span>
                <h3 className="font-serif text-xl font-medium text-forest-deep">More modules</h3>
                <p className="max-w-[220px] text-sm text-ink-soft">
                  Inventory, Tasks and Reminders can plug in here as they&rsquo;re built.
                </p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
