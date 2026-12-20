import { redirect } from "next/navigation";
import { Suspense } from "react";
import { canSeeDashboard, homePath } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/guard";
import { branchAccess } from "@/lib/branches/store";
import { restaurant } from "@/lib/restaurant";
import { salesStore } from "@/lib/sales/store";
import { stockStore } from "@/lib/stock/store";
import DashboardView from "./components/DashboardView";

type Search = Promise<{ days?: string | string[]; branch?: string | string[] }>;

async function Dashboard({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  if (!canSeeDashboard(user.role)) redirect(homePath(user.role));

  const asked = await searchParams;
  const days = asked.days === "1" ? 1 : asked.days === "7" ? 7 : 30;
  // Only a branch this user works with can be asked for.
  const { open, ids, historyIds } = await branchAccess(user.branch);
  const branch = ids.find((b) => b === asked.branch) ?? "";

  const [data, low] = await Promise.all([
    // A one-day chart says nothing, so the trend always covers a week or more.
    // Every branch together includes closed ones, so past takings stay in the totals.
    salesStore().dashboard(branch ? [branch] : historyIds, days, Math.max(days, 7), restaurant.region.timeZone),
    stockStore().lowItems(branch ? [branch] : ids),
  ]);
  return <DashboardView user={user} data={data} low={low} days={days} branch={branch} branches={open} />;
}

export default function Page({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}
