import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { canSell, homePath } from "@/lib/auth/roles";
import { requireUser } from "@/lib/auth/guard";
import { branchAccess } from "@/lib/branches/store";
import { recipeProblem } from "@/lib/sales/rules";
import { salesStore } from "@/lib/sales/store";
import SalesView from "../components/SalesView";

export const metadata: Metadata = { title: "Street Eats Management · Sales" };

async function Sales() {
  const user = await requireUser();
  if (!canSell(user.role)) redirect(homePath(user.role));
  const { open, ids } = await branchAccess(user.branch);
  const [products, recent] = await Promise.all([salesStore().listProducts(ids, {}), salesStore().recentSales(ids, 20)]);
  // The till gets names and prices only: recipes and costs stay on the server.
  const menu = products.map((p) => ({ id: p.id, branch: p.branch, name: p.name, category: p.category, price: p.price, problem: recipeProblem(p.ingredients) }));
  return <SalesView user={user} menu={menu} recent={recent} branches={open} />;
}

export default function SalesPage() {
  return (
    <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
      <Sales />
    </Suspense>
  );
}
