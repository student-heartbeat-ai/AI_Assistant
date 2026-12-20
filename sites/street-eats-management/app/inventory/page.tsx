import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { canSeeCosts, canWorkStock, homePath } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/guard";
import { branchAccess } from "@/lib/branches/store";
import { stockStore } from "@/lib/stock/store";
import InventoryView from "../components/InventoryView";

export const metadata: Metadata = { title: "Street Eats Management · Inventory" };

async function Inventory() {
  const user = await requireUser();
  if (!canWorkStock(user.role)) redirect(homePath(user.role));
  const { open, ids } = await branchAccess(user.branch);
  const costs = canSeeCosts(user.role);
  const [items, removed] = await Promise.all([
    stockStore().listItems(ids, { costs }),
    stockStore().listItems(ids, { costs: false, removed: true }),
  ]);
  return <InventoryView user={user} items={items} removed={removed} branches={open} />;
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Inventory />
    </Suspense>
  );
}
