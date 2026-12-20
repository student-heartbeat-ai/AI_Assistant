import Link from "next/link";
import { formatDay, initials } from "@/lib/format";
import { Icon } from "./ui";
import type { Branch } from "@/lib/branches/store";

const PERIODS: [number, string][] = [
  [1, "Today"],
  [7, "7 days"],
  [30, "30 days"],
];

type Props = { userName: string; from: string; to: string; days: number; branch: string; branches: Branch[]; lowCount: number };

/** One row of choices, each a link so the page can be bookmarked and shared. */
function Choices({ label, options }: { label: string; options: { text: string; href: string; on: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap rounded-lg border border-line bg-white p-1 shadow-xs">
      {options.map((o) => (
        <Link key={o.text} href={o.href} aria-current={o.on ? "true" : undefined} className={`rounded-md px-3 py-1.5 text-sm whitespace-nowrap ${o.on ? "bg-brand font-bold text-white" : "text-muted"}`}>
          {o.text}
        </Link>
      ))}
    </nav>
  );
}

export default function Topbar({ userName, from, to, days, branch, branches, lowCount }: Props) {
  const href = (d: number, b: string) => `/?days=${d}${b ? `&branch=${encodeURIComponent(b)}` : ""}`;
  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-line bg-white px-4 py-4 sm:px-6">
      <div className="mr-auto">
        <h1 className="text-xl font-bold">Dashboard Overview</h1>
        <p className="mt-1 inline-block rounded-full bg-good-soft px-2.5 py-0.5 text-xs font-medium text-good">
          {from === to ? formatDay(to) : `${formatDay(from)} – ${formatDay(to)}`} • {branches.find((b) => b.id === branch)?.name ?? (branches.length > 1 ? "All branches" : (branches[0]?.name ?? ""))}
        </p>
      </div>

      {branches.length > 1 && (
        <Choices label="Branch" options={[{ id: "", name: "All" }, ...branches].map((b) => ({ text: b.name, href: href(days, b.id), on: b.id === branch }))} />
      )}
      <Choices label="Period" options={PERIODS.map(([d, text]) => ({ text, href: href(d, branch), on: d === days }))} />
      <Link href="/sales" className="flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-bold shadow-xs">
        <Icon name="plus" className="size-4" />
        New sale
      </Link>
      <Link href="/inventory" className="relative p-1.5 text-brand" title={lowCount ? `${lowCount} low on stock` : "Stock levels are fine"}>
        <Icon name="bell" className="size-6" />
        <span className="sr-only">{lowCount ? `${lowCount} items low on stock` : "No low stock"}</span>
        {lowCount > 0 && <span className="absolute top-1 right-1 size-2.5 rounded-full border-2 border-white bg-danger" aria-hidden="true" />}
      </Link>
      <Link href="/account" title={userName} className="hidden size-10 place-items-center rounded-full bg-brand text-sm font-bold text-white sm:grid">
        <span aria-hidden="true">{initials(userName)}</span>
        <span className="sr-only">Your account</span>
      </Link>
    </header>
  );
}
