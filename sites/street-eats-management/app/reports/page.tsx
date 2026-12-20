import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { todayIn } from "@/lib/accounting/rules";
import { requireUser } from "@/lib/auth/guard";
import { canSeeReports, homePath } from "@/lib/auth/roles";
import { branchAccess } from "@/lib/branches/store";
import { orderStore } from "@/lib/orders/store";
import { restaurant } from "@/lib/restaurant";
import ReportsView, { PERIODS } from "../components/ReportsView";

export const metadata: Metadata = { title: "Street Eats Management · Reports" };

type Search = Promise<Record<string, string | string[] | undefined>>;

async function Reports({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  if (!canSeeReports(user.role)) redirect(homePath(user.role));
  const asked = await searchParams;
  const days = PERIODS.find((p) => String(p) === asked.days) ?? 30;
  const { historyIds } = await branchAccess(user.branch);
  const { timeZone } = restaurant.region;
  const to = todayIn(timeZone);
  const start = new Date(`${to}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  const from = start.toISOString().slice(0, 10);
  const reports = await orderStore().reports(historyIds, from, to, timeZone);
  return <ReportsView user={user} reports={reports} days={days} from={from} to={to} />;
}

export default function ReportsPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}
