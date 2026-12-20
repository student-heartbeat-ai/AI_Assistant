import Link from "next/link";
import type { User } from "@/lib/auth/store";
import { formatCost } from "@/lib/format";
import { PURPOSE_NAMES } from "@/lib/menu/rules";
import type { Category, MenuProduct, OptionGroup, Table } from "@/lib/menu/store";
import { CategoryActive, CategoryForm, GroupActive, GroupForm, ItemMenuForm, PictureForm, TableActive, TableForm } from "./menu-forms";
import type { RecipeItem } from "./ProductForm";
import Sidebar from "./Sidebar";

export type Tab = "items" | "options" | "categories" | "tables";
export const TAB_NAMES: Record<Tab, string> = { items: "Items", options: "Options", categories: "Categories", tables: "Tables" };

type Branch = { id: string; name: string };

const pill = (on: boolean) => `rounded-full border px-4 py-1.5 text-sm font-bold ${on ? "border-brand bg-brand text-white" : "border-line bg-white"}`;

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {note && <p className="mb-2 text-sm text-muted">{note}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

export default function MenuView({
  user,
  tab,
  branch,
  branches,
  categories,
  products,
  groups,
  tables,
  items,
}: {
  user: User;
  tab: Tab;
  /** The branch whose menu is shown. */
  branch: Branch;
  branches: Branch[];
  categories: Category[];
  products: MenuProduct[];
  groups: OptionGroup[];
  tables: Table[];
  items: RecipeItem[];
}) {
  const href = (change: { tab?: Tab; branch?: string }) => `/menu?tab=${change.tab ?? tab}&branch=${encodeURIComponent(change.branch ?? branch.id)}`;
  const mine = groups.filter((g) => g.branch === branch.id);
  const live = mine.filter((g) => g.active);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Menu" />
      <div className="min-w-0 flex-1">
        <header className="border-b border-line bg-white px-4 py-5 sm:px-6">
          <h1 className="text-xl font-bold">Menu</h1>
          <p className="text-sm text-muted">What can be ordered, its pictures, choices and tables.</p>
        </header>
        <main className="space-y-5 p-4 sm:p-6">
          <nav aria-label="Menu sections" className="flex flex-wrap gap-2">
            {(Object.keys(TAB_NAMES) as Tab[]).map((t) => (
              <Link key={t} href={href({ tab: t })} aria-current={t === tab ? "page" : undefined} className={pill(t === tab)}>
                {TAB_NAMES[t]}
              </Link>
            ))}
          </nav>
          {tab !== "categories" && branches.length > 1 && (
            <nav aria-label="Branch" className="flex flex-wrap gap-2">
              {branches.map((b) => (
                <Link key={b.id} href={href({ branch: b.id })} aria-current={b.id === branch.id ? "page" : undefined} className={pill(b.id === branch.id)}>
                  {b.name}
                </Link>
              ))}
            </nav>
          )}

          {tab === "items" && (
            <Card title={`Items, ${branch.name}`} note="Add items and recipes under Products. Here you set what is on sale, its picture and its choices.">
              {products.length === 0 && <p className="text-sm text-muted">No items in this branch yet. Add them under Products.</p>}
              {products.map((p) => (
                <details key={p.id} className="border-t border-line py-3">
                  <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="font-bold">{p.name}</span>
                    <span className="text-sm text-muted">{p.category}</span>
                    <span className="ml-auto text-sm">{formatCost(p.price)}</span>
                    <span className={`text-sm font-bold ${p.available ? "text-good" : "text-danger"}`}>{p.available ? "On sale" : "Not available"}</span>
                  </summary>
                  <div className="mt-3 grid gap-5 md:grid-cols-2">
                    <ItemMenuForm product={p} groups={live} />
                    <div className="space-y-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.imageAt && <img src={`/menu/image/${p.id}?v=${p.imageAt}`} alt={p.name} className="h-32 w-44 rounded-lg border border-line object-cover" />}
                      <PictureForm id={p.id} has={p.imageAt !== null} />
                    </div>
                  </div>
                </details>
              ))}
            </Card>
          )}

          {tab === "options" && (
            <>
              <Card title={`New option group, ${branch.name}`} note="Spice level, add-ons such as extra cheese, or removals such as no onions.">
                <GroupForm branch={branch.id} items={items} />
              </Card>
              <Card title="Option groups">
                {mine.length === 0 && <p className="text-sm text-muted">None yet.</p>}
                {mine.map((g) => (
                  <details key={g.id} className="border-t border-line py-3">
                    <summary className="flex cursor-pointer flex-wrap items-baseline gap-x-4 gap-y-1">
                      <span className="font-bold">{g.name}</span>
                      <span className="text-sm text-muted">
                        {PURPOSE_NAMES[g.purpose]} • {g.multiple ? "pick any" : "pick one"} • {g.required ? "required" : "optional"} • {g.choices.map((c) => c.name).join(", ")}
                      </span>
                      <span className="ml-auto text-sm text-muted">{g.active ? `${g.items} ${g.items === 1 ? "item" : "items"}` : "Removed"}</span>
                    </summary>
                    <div className="mt-3 space-y-3">
                      {g.active && <GroupForm group={g} branch={branch.id} items={items} />}
                      <GroupActive id={g.id} active={g.active} />
                    </div>
                  </details>
                ))}
              </Card>
            </>
          )}

          {tab === "categories" && (
            <Card title="Categories" note="Shared by every branch. Hiding one keeps its items but takes it off new product forms.">
              <div className="mb-3">
                <CategoryForm />
              </div>
              {categories.map((c) => (
                <div key={c.id} className="flex flex-wrap items-end gap-3 border-t border-line py-3">
                  <div className="min-w-48 flex-1">
                    <CategoryForm category={c} />
                  </div>
                  <span className="pb-2 text-sm text-muted">{c.products} {c.products === 1 ? "item" : "items"}{c.active ? "" : " • hidden"}</span>
                  <CategoryActive id={c.id} active={c.active} />
                </div>
              ))}
            </Card>
          )}

          {tab === "tables" && (
            <Card title={`Tables, ${branch.name}`} note="Waiters pick one of these for dine-in orders.">
              <div className="mb-3">
                <TableForm branch={branch.id} />
              </div>
              {tables.filter((t) => t.branch === branch.id).map((t) => (
                <div key={t.id} className="flex flex-wrap items-end gap-3 border-t border-line py-3">
                  <div className="min-w-40 flex-1">{t.active ? <TableForm branch={branch.id} table={t} /> : <p className="font-bold line-through">{t.name}</p>}</div>
                  <TableActive id={t.id} active={t.active} />
                </div>
              ))}
            </Card>
          )}
        </main>
      </div>
    </div>
  );
}
