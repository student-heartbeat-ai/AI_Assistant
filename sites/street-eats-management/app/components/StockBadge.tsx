import type { StockStatus } from "@/lib/stock/rules";

const badges: Record<StockStatus, [string, string]> = {
  out: ["Out of stock", "bg-danger text-white"],
  low: ["Low", "bg-accent"],
  ok: ["OK", "bg-good-soft text-good"],
};

export default function StockBadge({ status }: { status: StockStatus }) {
  const [text, colours] = badges[status];
  return <span className={`rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap ${colours}`}>{text}</span>;
}
