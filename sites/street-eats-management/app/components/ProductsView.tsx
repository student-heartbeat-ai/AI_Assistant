import type { User } from "@/lib/auth/store";
import { formatCost, formatPercent, formatQuantity } from "@/lib/format";
import { recipeCost, recipeProblem } from "@/lib/sales/rules";
import type { Product } from "@/lib/sales/store";
import { ProductActiveForm, CopyProductForm } from "./product-forms";
import ProductForm, { type RecipeItem } from "./ProductForm";
import Sidebar from "./Sidebar";
import type { Branch } from "@/lib/branches/store";

export default function ProductsView({ user, products, removed, items, branches, categories }: { user: User; products: Product[]; removed: Product[]; items: RecipeItem[]; branches: Branch[]; categories: string[] }) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Products" />
      <div className="min-w-0 flex-1">
        <header className="border-b border-line bg-white px-4 py-5 sm:px-6">
          <h1 className="text-xl font-bold">Products</h1>
          <p className="text-sm text-muted">What you sell, its price and the recipe that comes out of stock.</p>
        </header>
        <main className="max-w-4xl space-y-5 p-4 sm:p-6">
          {branches.length === 0 ? (
            <p className="card p-5">Your account is not set to a branch in use. Ask the Owner or an Admin to change it.</p>
          ) : (
            <>
              <details className="card p-5" open={products.length === 0}>
                <summary className="cursor-pointer text-lg font-bold">+ Add a product</summary>
                <div className="mt-4">
                  <ProductForm items={items} branches={branches} categories={categories} />
                </div>
              </details>

              {branches.map((branch) => {
                const here = products.filter((p) => p.branch === branch.id);
                return (
                  <section key={branch.id} className="card p-5">
                    <h2 className="mb-2 text-lg font-bold">
                      {branch.name} menu ({here.length})
                    </h2>
                    {here.length === 0 && <p className="py-3 text-muted">No products yet.</p>}
                    <ul>
                      {here.map((p) => {
                        const { cost, complete } = recipeCost(p.ingredients);
                        const problem = recipeProblem(p.ingredients);
                        return (
                          <li key={p.id} className="border-t border-line">
                            <details>
                              <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 py-3">
                                <span className="min-w-0 flex-1 basis-40">
                                  <span className="block font-bold">{p.name}</span>
                                  <span className="block text-xs text-muted">{p.category}</span>
                                </span>
                                {problem && <span className="rounded-full bg-danger px-3 py-1 text-xs font-bold text-white">Cannot be sold</span>}
                                <span className="text-right">
                                  <span className="block font-bold">{formatCost(p.price)}</span>
                                  <span className="block text-xs text-muted">
                                    {complete ? `cost ${formatCost(cost)} • ${p.price ? formatPercent((p.price - cost) / p.price) : "—"} profit` : "cost missing"}
                                  </span>
                                </span>
                              </summary>
                              <div className="space-y-4 rounded-lg bg-page p-3 sm:p-4">
                                {problem && <p className="text-sm font-bold text-danger">{problem}</p>}
                                <p className="text-sm">
                                  <strong>Uses:</strong> {p.ingredients.map((g) => `${formatQuantity(g.quantity)} ${g.unit} ${g.name}`).join(", ")}
                                </p>
                                <div className="rounded-lg border border-line bg-white p-4">
                                  <ProductForm items={items} branches={branches} categories={categories} product={p} />
                                </div>
                                <div className="flex flex-wrap items-start gap-3">
                                  {branches
                                    .filter((b) => b.id !== p.branch)
                                    .map((b) => (
                                      <CopyProductForm key={b.id} id={p.id} to={b.id} toName={b.name} />
                                    ))}
                                  <ProductActiveForm id={p.id} name={p.name} active />
                                </div>
                              </div>
                            </details>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}

              {removed.length > 0 && (
                <details className="card p-5">
                  <summary className="cursor-pointer font-bold">Removed products ({removed.length})</summary>
                  <ul className="mt-2">
                    {removed.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3">
                        <span className="min-w-0 flex-1">
                          {p.name}
                          <span className="block text-xs text-muted">{p.branchName}</span>
                        </span>
                        <ProductActiveForm id={p.id} name={p.name} active={false} />
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
