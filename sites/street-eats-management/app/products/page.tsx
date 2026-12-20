import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { canEditProducts, homePath } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/guard";
import { branchAccess } from "@/lib/branches/store";
import { menuStore } from "@/lib/menu/store";
import { salesStore } from "@/lib/sales/store";
import { stockStore } from "@/lib/stock/store";
import ProductsView from "../components/ProductsView";

export const metadata: Metadata = { title: "Street Eats Management · Products" };

async function Products() {
  const user = await requireUser();
  if (!canEditProducts(user.role)) redirect(homePath(user.role));
  const { open, ids } = await branchAccess(user.branch);
  const [products, removed, stock, categories] = await Promise.all([
    salesStore().listProducts(ids, {}),
    salesStore().listProducts(ids, { removed: true }),
    stockStore().listItems(ids, { costs: true }),
    menuStore().categories(),
  ]);
  const items = stock.map((i) => ({ id: i.id, branch: i.branch, name: i.name, unit: i.unit, unitCost: i.unitCost }));
  return <ProductsView user={user} products={products} removed={removed} items={items} branches={open} categories={categories.filter((c) => c.active).map((c) => c.name)} />;
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Products />
    </Suspense>
  );
}
