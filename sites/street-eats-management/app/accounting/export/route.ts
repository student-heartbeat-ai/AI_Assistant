// The spreadsheet downloads. It checks the user itself, like every page.
import { expenseRows, closeRows, profitRows } from "@/lib/accounting/csv";
import { monthBefore, todayIn } from "@/lib/accounting/rules";
import { accountingStore } from "@/lib/accounting/store";
import { ALL_BRANCHES, canManageAccounts } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { branchAccess } from "@/lib/branches/store";
import { restaurant } from "@/lib/restaurant";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !canManageAccounts(user.role)) return new Response("Not allowed", { status: 403 });

  // Closed branches too: their figures are still part of the books.
  const { historyIds } = await branchAccess(user.branch);
  const asked = new URL(request.url).searchParams.get("branch");
  const one = asked && historyIds.includes(asked) ? asked : null;
  const scope = { branches: one ? [one] : historyIds, general: !one && user.branch === ALL_BRANCHES };

  const { timeZone } = restaurant.region;
  const today = todayIn(timeZone);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone });
  const what = new URL(request.url).searchParams.get("what");
  const store = accountingStore();

  let name: string;
  let body: string;
  if (what === "profit") {
    name = "monthly-profit";
    // The last twelve months, this one included.
    body = profitRows(await store.months(scope, monthBefore(today.slice(0, 7), 11), today.slice(0, 7), timeZone));
  } else if (what === "closes") {
    name = "day-closes";
    body = closeRows(await store.closes(scope.branches, 5000), (at) => day.format(at));
  } else {
    name = "expenses";
    body = expenseRows(await store.expenses(scope, null, timeZone));
  }

  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${name}-${today}.csv"`,
      "cache-control": "no-store",
    },
  });
}
