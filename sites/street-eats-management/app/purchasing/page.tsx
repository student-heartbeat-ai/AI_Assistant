import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/guard";
import { canManagePurchasing, canWorkStock, homePath } from "@/lib/auth/roles";
import { branchAccess } from "@/lib/branches/store";
import { withoutMoney, withoutPrices } from "@/lib/purchasing/staff";
import { purchasingStore } from "@/lib/purchasing/store";
import { restaurant } from "@/lib/restaurant";
import { stockStore } from "@/lib/stock/store";
import PurchasingView from "../components/PurchasingView";

export const metadata: Metadata = { title: "Street Eats Management · Purchasing" };

async function Purchasing() {
  const user = await requireUser();
  if (!canWorkStock(user.role)) redirect(homePath(user.role));
  const manages = canManagePurchasing(user.role);
  const { open, ids } = await branchAccess(user.branch);
  const { timeZone } = restaurant.region;
  const store = purchasingStore();
  const [items, suppliers, waiting, unpaid, recent] = await Promise.all([
    stockStore().listItems(ids, { costs: manages }),
    store.listSuppliers(),
    store.waiting(ids, timeZone),
    manages ? store.unpaid(ids, timeZone) : [],
    store.recent(ids, timeZone, 30, manages ? undefined : user.id),
  ]);
  return (
    <PurchasingView
      user={user}
      manages={manages}
      branches={open}
      items={items.map((i) => ({ id: i.id, branch: i.branch, name: i.name, unit: i.unit, quantity: i.quantity, reorderLevel: i.reorderLevel, unitCost: i.unitCost }))}
      suppliers={manages ? suppliers : suppliers.map((s) => ({ ...s, phone: "" }))}
      waiting={manages ? waiting : waiting.map(withoutPrices)}
      unpaid={unpaid}
      // Staff see what they themselves paid, which they typed.
      recent={manages ? recent : recent.map(withoutMoney)}
    />
  );
}

export default function PurchasingPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Purchasing />
    </Suspense>
  );
}
