import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { getAiUsers, getCategories, getTenantDisplayName, listIntents } from "@/lib/db";
import DashboardNav from "../DashboardNav";
import IntentAnalysisClient from "./IntentAnalysisClient";

export default async function IntentAnalysisPage() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    redirect("/login");
  }

  const { tenantId, firstName, lastName } = session.user;
  const initials = `${firstName?.[0] ?? ""}${lastName?.[0] ?? ""}`.toUpperCase();

  const [intents, categories, aiUsers, tenantName] = await Promise.all([
    listIntents(tenantId!),
    getCategories(tenantId!),
    getAiUsers(tenantId!),
    getTenantDisplayName(tenantId!),
  ]);
  const tenantShortLabel = tenantName?.split(" ")[0] ?? "Unknown";

  return (
    <div className="flex flex-1 flex-col bg-[#FAF8F2]">
      <DashboardNav tenantName={tenantShortLabel} initials={initials || "?"} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-10 sm:py-10">
        <Link href="/dashboard" className="text-sm font-medium text-ink-soft hover:text-forest">
          &larr; Dashboard
        </Link>

        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <span className="text-[13px] font-semibold uppercase tracking-widest text-clay-deep">
              Intent Analysis
            </span>
            <h1 className="mt-1 font-serif text-3xl font-medium text-forest-deep sm:text-4xl">
              Every voice note, understood.
            </h1>
          </div>
        </div>

        <div className="mt-8">
          <IntentAnalysisClient initialIntents={intents} categories={categories} aiUsers={aiUsers} />
        </div>
      </main>
    </div>
  );
}
