import Link from "next/link";
import { METHOD_NAMES, netProfit } from "@/lib/accounting/rules";
import type { CashEntry, Close, Drawer, Expense, Month } from "@/lib/accounting/store";
import type { User } from "@/lib/auth/store";
import { formatCost, formatDateTime, formatDay } from "@/lib/format";
import type { SupplierPayment } from "@/lib/purchasing/store";
import { restaurant } from "@/lib/restaurant";
import { CashForm, CountForm, ExpenseForm, PayBillForm, RemoveCash, RemoveExpense, ReopenDay, UndoPayment } from "./accounting-forms";
import Sidebar from "./Sidebar";

export type Tab = "profit" | "expenses" | "day" | "payments";

export const TAB_NAMES: Record<Tab, string> = { profit: "Profit", expenses: "Expenses", day: "Day close", payments: "Supplier payments" };

type Branch = { id: string; name: string };
export type Till = { branch: Branch; drawer: Drawer };

export type Content =
  | { tab: "profit"; month: Month; previous: Month; categories: [string, number][]; whole: boolean }
  | { tab: "expenses"; month: string; expenses: Expense[]; bills: Expense[]; today: string; general: boolean }
  | { tab: "day"; tills: Till[]; entries: CashEntry[]; closes: Close[] }
  | { tab: "payments"; payments: SupplierPayment[] };

const download = "rounded-lg border border-line bg-white px-4 py-2 text-sm font-bold";
const pill = (on: boolean) => `rounded-full border px-4 py-1.5 text-sm font-bold ${on ? "border-brand bg-brand text-white" : "border-line bg-white"}`;
const row = "flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-line py-3";

const monthName = (month: string) => new Intl.DateTimeFormat(restaurant.region.locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01`));

/** Money out reads as "− Rs. 500". */
const signed = (value: number) => (value < 0 ? `− ${formatCost(-value)}` : formatCost(value));

function Card({ title, note, children }: { title: string; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {note && <p className="mb-2 text-sm text-muted">{note}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

const Figure = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={`flex justify-between gap-4 border-t border-line py-2 ${strong ? "text-lg font-bold" : "text-sm"}`}>
    <dt>{label}</dt>
    <dd className="whitespace-nowrap">{value}</dd>
  </div>
);

function Profit({ month, previous, categories, whole }: Extract<Content, { tab: "profit" }>) {
  const net = netProfit(month);
  return (
    <>
      <Card title={`Net profit, ${monthName(month.month)}`} note="Buying stock is not counted here. Its cost counts when it is sold or wasted.">
        <p className={`mb-3 text-3xl font-bold ${net < 0 ? "text-danger" : "text-good"}`}>{signed(net)}</p>
        <dl>
          <Figure label="Sales" value={formatCost(month.sales)} />
          <Figure label="Ingredient cost of what was sold" value={signed(-month.cost)} />
          <Figure label="Wasted stock" value={signed(-month.waste)} />
          <Figure label={month.counts < 0 ? "Extra stock found at counts" : "Stock missing at counts"} value={signed(-month.counts)} />
          <Figure label="Expenses" value={signed(-month.expenses)} />
          <Figure label="Net profit" value={signed(net)} strong />
        </dl>
        {month.tax > 0 && (
          <p className="mt-2 text-sm">
            {restaurant.region.salesTaxName} charged on orders: <strong>{formatCost(month.tax)}</strong>. It belongs to the tax office, so it is not in sales or profit.
          </p>
        )}
        <p className="mt-2 text-sm text-muted">
          {monthName(previous.month)}: {signed(netProfit(previous))}
          {whole ? "" : " • Without expenses of the whole business."}
        </p>
        {month.uncosted > 0 && (
          <p className="mt-2 text-sm font-bold text-danger">
            {month.uncosted} {month.uncosted === 1 ? "sale has" : "sales have"} an ingredient with no cost, so profit looks higher than it is. Add the cost in Inventory.
          </p>
        )}
        {month.uncostedStock > 0 && (
          <p className="mt-2 text-sm font-bold text-danger">
            {month.uncostedStock} waste or count {month.uncostedStock === 1 ? "entry is" : "entries are"} left out because the item has no cost.
          </p>
        )}
      </Card>
      <Card title="Expenses by kind">
        {categories.length === 0 && <p className="text-sm text-muted">No expenses this month.</p>}
        <dl>
          {categories.map(([name, amount]) => (
            <Figure key={name} label={name} value={formatCost(amount)} />
          ))}
        </dl>
      </Card>
    </>
  );
}

const describe = (e: Expense) => [e.category, e.payee].filter(Boolean).join(" • ");

function Expenses({ expenses, bills, branches, today, general, month }: Extract<Content, { tab: "expenses" }> & { branches: Branch[] }) {
  const total = expenses.reduce((sum, e) => sum + e.amount, 0);
  return (
    <>
      <Card title="Add an expense" note="Rent, wages, gas and other costs that are not stock. Stock is bought in Purchasing.">
        {branches.length === 0 && !general ? (
          <p className="text-sm">Your account is not set to a branch in use.</p>
        ) : (
          <ExpenseForm branches={branches} general={general} categories={restaurant.accounting.expenseCategories} today={today} />
        )}
      </Card>
      {bills.length > 0 && (
        <Card title="Bills to pay" note={`${formatCost(bills.reduce((sum, e) => sum + e.amount, 0))} not paid yet.`}>
          <ul>
            {bills.map((e) => (
              <li key={e.id} className={row}>
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-sm font-bold">{describe(e)}</p>
                  <p className="text-xs text-muted">
                    {e.branchName ?? "Whole business"} • {formatDay(e.date)}
                    {e.note && ` • ${e.note}`}
                  </p>
                </div>
                {e.dueDate && (
                  <p className={`text-sm ${e.overdue ? "font-bold text-danger" : ""}`}>
                    {e.overdue ? "Overdue, was due" : "Due"} {formatDay(e.dueDate)}
                  </p>
                )}
                <p className="font-bold">{formatCost(e.amount)}</p>
                <div className="flex w-full flex-wrap items-end justify-between gap-3">
                  <PayBillForm id={e.id} cash={!!e.branch} />
                  <RemoveExpense id={e.id} what={`${describe(e)}, ${formatCost(e.amount)}`} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title={`Expenses dated ${monthName(month)}`} note={`${formatCost(total)} in total.`}>
        {expenses.length === 0 && <p className="text-sm text-muted">None yet.</p>}
        <ul>
          {expenses.map((e) => (
            <li key={e.id} className={row}>
              <div className="min-w-0 flex-1 basis-48">
                <p className="text-sm font-bold">{describe(e)}</p>
                <p className="text-xs text-muted">
                  {formatDay(e.date)} • {e.branchName ?? "Whole business"} • {e.method ? METHOD_NAMES[e.method] : "Not paid yet"} • {e.who}
                  {e.note && ` • ${e.note}`}
                </p>
              </div>
              <p className="font-bold">{formatCost(e.amount)}</p>
              <RemoveExpense id={e.id} what={`${describe(e)}, ${formatCost(e.amount)}`} />
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

function DayClose({ tills, entries, closes, undo }: Extract<Content, { tab: "day" }> & { undo: boolean }) {
  // Only the latest count of each branch can be reopened.
  const latest = new Set(closes.filter((c, i) => closes.findIndex((x) => x.branch === c.branch) === i).map((c) => c.id));
  const names = new Map(tills.map((t) => [t.branch.id, t.branch.name]));
  return (
    <>
      {tills.length === 0 && <p className="card p-5">Your account is not set to a branch in use.</p>}
      {tills.map(({ branch, drawer }) => (
        <Card
          key={branch.id}
          title={`${branch.name}: count the drawer`}
          note={drawer.lastAt ? `Last counted ${formatDateTime(drawer.lastAt)}. Cash since then:` : "Never counted. Cash since the start of today:"}
        >
          <dl className="mb-4">
            {drawer.opening !== null && <Figure label="Left in the drawer at the last count" value={formatCost(drawer.opening)} />}
            <Figure label="Cash sales" value={signed(drawer.sales)} />
            <Figure label="Paid to suppliers in cash" value={signed(drawer.suppliers)} />
            <Figure label="Expenses paid in cash" value={signed(drawer.expenses)} />
            <Figure label="Cash put in" value={signed(drawer.cashIn)} />
            <Figure label="Cash taken out" value={signed(drawer.cashOut)} />
            {drawer.corrections !== 0 && <Figure label="Cancelled or undone since it was counted" value={signed(drawer.corrections)} />}
          </dl>
          <CountForm branch={branch.id} movements={drawer} opening={drawer.opening} />
          <details className="mt-4 border-t border-line pt-3">
            <summary className="cursor-pointer text-sm font-bold underline underline-offset-2">Cash put in or taken out</summary>
            <div className="mt-3">
              <CashForm branch={branch.id} />
            </div>
          </details>
        </Card>
      ))}
      {entries.length > 0 && (
        <Card title="Cash put in and taken out">
          <ul>
            {entries.map((c) => (
              <li key={c.id} className={row}>
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-sm font-bold">{c.note}</p>
                  <p className="text-xs text-muted">
                    {names.get(c.branch)} • {formatDateTime(c.at)} • {c.who}
                  </p>
                </div>
                <p className="font-bold">{signed(c.kind === "in" ? c.amount : -c.amount)}</p>
                {undo && <RemoveCash id={c.id} what={`${c.note}, ${formatCost(c.amount)}`} />}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card title="Past counts">
        {closes.length === 0 && <p className="text-sm text-muted">No counts yet.</p>}
        <ul>
          {closes.map((c) => {
            const difference = Math.round((c.counted - c.expected) * 100) / 100;
            return (
              <li key={c.id} className={row}>
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-sm font-bold">
                    {c.branchName} • {formatDateTime(c.at)}
                  </p>
                  <p className="text-xs text-muted">
                    {c.who} • counted {formatCost(c.counted)}, should be {formatCost(c.expected)}
                    {c.note && ` • ${c.note}`}
                  </p>
                </div>
                <p className={`font-bold ${difference === 0 ? "text-good" : "text-danger"}`}>
                  {difference === 0 ? "Matches" : `${formatCost(Math.abs(difference))} ${difference < 0 ? "short" : "over"}`}
                </p>
                {undo && latest.has(c.id) && <ReopenDay id={c.id} />}
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}

function Payments({ payments }: Extract<Content, { tab: "payments" }>) {
  return (
    <Card title="Payments on credit purchases" note="Undo one that was entered by mistake. To undo a cash purchase, cancel it in Purchasing.">
      {payments.length === 0 && <p className="text-sm text-muted">No payments yet.</p>}
      <ul>
        {payments.map((p) => (
          <li key={p.id} className={row}>
            <div className="min-w-0 flex-1 basis-48">
              <p className="text-sm font-bold">{p.supplier}</p>
              <p className="text-xs text-muted">
                Purchase #{p.purchaseId} • {p.branchName} • {formatDateTime(p.at)} • {METHOD_NAMES[p.method]} • {p.who}
              </p>
            </div>
            <p className="font-bold">{formatCost(p.amount)}</p>
            <UndoPayment id={p.id} what={`${formatCost(p.amount)} to ${p.supplier}`} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * `owner` is true for the Owner and Admins, who see everything; others only
 * count the drawer. `filter` lists the branches that can be looked at.
 */
export default function AccountingView({
  user,
  owner,
  content,
  month,
  months,
  filter,
  branch,
  open,
}: {
  user: User;
  owner: boolean;
  content: Content;
  month: string;
  months: string[];
  filter: Branch[];
  /** The one being looked at, or null for all. */
  branch: string | null;
  open: Branch[];
}) {
  const href = (change: { tab?: Tab; month?: string; branch?: string | null }) => {
    const next = { tab: content.tab, month, branch, ...change };
    return `/accounting?tab=${next.tab}&month=${next.month}${next.branch ? `&branch=${encodeURIComponent(next.branch)}` : ""}`;
  };
  const chosen = branch ? `&branch=${encodeURIComponent(branch)}` : "";
  const byMonth = content.tab === "profit" || content.tab === "expenses";

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Sidebar user={user} current="Accounting" />
      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center gap-3 border-b border-line bg-white px-4 py-5 sm:px-6">
          <div className="mr-auto">
            <h1 className="text-xl font-bold">Accounting</h1>
            <p className="text-sm text-muted">{owner ? "Expenses, the cash drawer and profit." : "Count the cash drawer at the end of the day."}</p>
          </div>
          {owner && (
            <>
              <a href={`/accounting/export?what=expenses${chosen}`} download className={download}>
                Download expenses
              </a>
              <a href={`/accounting/export?what=profit${chosen}`} download className={download}>
                Download profit
              </a>
              <a href={`/accounting/export?what=closes${chosen}`} download className={download}>
                Download day closes
              </a>
            </>
          )}
        </header>
        <main className="space-y-5 p-4 sm:p-6">
          {owner && (
            <nav aria-label="Accounting" className="flex flex-wrap gap-2">
              {(Object.keys(TAB_NAMES) as Tab[]).map((tab) => (
                <Link key={tab} href={href({ tab })} aria-current={tab === content.tab ? "page" : undefined} className={pill(tab === content.tab)}>
                  {TAB_NAMES[tab]}
                </Link>
              ))}
            </nav>
          )}
          {filter.length > 1 && (
            <div role="group" aria-label="Branch" className="flex flex-wrap gap-2 text-sm">
              <Link href={href({ branch: null })} className={pill(!branch)}>
                All branches
              </Link>
              {filter.map((b) => (
                <Link key={b.id} href={href({ branch: b.id })} className={pill(b.id === branch)}>
                  {b.name}
                </Link>
              ))}
            </div>
          )}
          {byMonth && (
            <div role="group" aria-label="Month" className="flex flex-wrap gap-2">
              {months.map((m) => (
                <Link key={m} href={href({ month: m })} className={pill(m === month)}>
                  {monthName(m)}
                </Link>
              ))}
            </div>
          )}

          {content.tab === "profit" && <Profit {...content} />}
          {content.tab === "expenses" && <Expenses {...content} branches={open} />}
          {content.tab === "day" && <DayClose {...content} undo={owner} />}
          {content.tab === "payments" && <Payments {...content} />}
        </main>
      </div>
    </div>
  );
}
