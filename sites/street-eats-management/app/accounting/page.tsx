import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { isMonth, monthBefore, roundMoney, todayIn } from "@/lib/accounting/rules";
import { accountingStore } from "@/lib/accounting/store";
import { requireUser } from "@/lib/auth/guard";
import { ALL_BRANCHES, canCloseDay, canManageAccounts, homePath } from "@/lib/auth/roles";
import { branchAccess, listBranches } from "@/lib/branches/store";
import { purchasingStore } from "@/lib/purchasing/store";
import { restaurant } from "@/lib/restaurant";
import AccountingView, { TAB_NAMES, type Content, type Tab } from "../components/AccountingView";

export const metadata: Metadata = { title: "Street Eats Management · Accounting" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** How many months can be looked back through on the page; the spreadsheet has twelve. */
const MONTHS = 6;

async function Accounting({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  if (!canCloseDay(user.role)) redirect(homePath(user.role));
  const owner = canManageAccounts(user.role);
  const asked = await searchParams;
  const { open, historyIds } = await branchAccess(user.branch);
  const { timeZone } = restaurant.region;
  const today = todayIn(timeZone);
  const months = Array.from({ length: MONTHS }, (_, back) => monthBefore(today.slice(0, 7), back));

  // Anything not allowed or not recognised falls back to the first choice.
  const tab: Tab = !owner ? "day" : typeof asked.tab === "string" && asked.tab in TAB_NAMES ? (asked.tab as Tab) : "profit";
  const month = typeof asked.month === "string" && isMonth(asked.month) && months.includes(asked.month) ? asked.month : months[0];
  // Profit and expenses also cover closed branches; the drawer is only for open ones.
  const books = tab === "profit" || tab === "expenses" ? (await listBranches()).filter((b) => historyIds.includes(b.id)) : open;
  const branch = typeof asked.branch === "string" && books.some((b) => b.id === asked.branch) ? asked.branch : null;
  const ids = branch ? [branch] : books.map((b) => b.id);
  const scope = { branches: ids, general: !branch && user.branch === ALL_BRANCHES };
  const store = accountingStore();

  let content: Content;
  if (tab === "profit") {
    const [rows, expenses] = await Promise.all([store.months(scope, monthBefore(month, 1), month, timeZone), store.expenses(scope, month, timeZone)]);
    const totals = new Map<string, number>();
    for (const e of expenses) totals.set(e.category, roundMoney((totals.get(e.category) ?? 0) + e.amount));
    content = { tab, previous: rows[0], month: rows[1], categories: [...totals].sort((a, b) => b[1] - a[1]), whole: scope.general };
  } else if (tab === "expenses") {
    const [expenses, bills] = await Promise.all([store.expenses(scope, month, timeZone), store.unpaidBills(scope, timeZone)]);
    // While one branch is shown, only that branch can be added to, so nothing saved seems to vanish.
    content = { tab, month, expenses, bills, today, general: scope.general };
  } else if (tab === "day") {
    const shown = open.filter((b) => ids.includes(b.id));
    const [tills, entries, closes] = await Promise.all([
      Promise.all(shown.map(async (b) => ({ branch: b, drawer: await store.drawer(b.id, timeZone) }))),
      store.cashEntries(ids, 20),
      store.closes(ids, 20),
    ]);
    content = { tab, tills, entries, closes };
  } else {
    content = { tab, payments: await purchasingStore().payments(ids, 50) };
  }

  return <AccountingView user={user} owner={owner} content={content} month={month} months={months} filter={books} branch={branch} open={branch ? open.filter((b) => b.id === branch) : open} />;
}

export default function AccountingPage({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Accounting searchParams={searchParams} />
    </Suspense>
  );
}
