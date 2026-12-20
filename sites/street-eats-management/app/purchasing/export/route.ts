// The spreadsheet download. It checks the user itself, like every page.
import { canManagePurchasing } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { branchAccess } from "@/lib/branches/store";
import { purchaseRows } from "@/lib/purchasing/csv";
import { purchasingStore } from "@/lib/purchasing/store";
import { restaurant } from "@/lib/restaurant";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !canManagePurchasing(user.role)) return new Response("Not allowed", { status: 403 });

  const owed = new URL(request.url).searchParams.get("what") === "owed";
  // Closed branches too: their purchases are still part of the books.
  const { historyIds } = await branchAccess(user.branch);
  const { timeZone } = restaurant.region;
  const purchases = owed ? await purchasingStore().unpaid(historyIds, timeZone) : await purchasingStore().recent(historyIds, timeZone, 5000);

  // en-CA writes dates as 2026-12-20, which every spreadsheet reads.
  const day = new Intl.DateTimeFormat("en-CA", { timeZone });
  return new Response(purchaseRows(purchases, (at) => day.format(at)), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${owed ? "owed-to-suppliers" : "purchases"}-${day.format(new Date())}.csv"`,
      "cache-control": "no-store",
    },
  });
}
