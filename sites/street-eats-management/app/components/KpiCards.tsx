import { formatChange, formatMoney, formatNumber, formatPercent } from "@/lib/format";
import type { Totals } from "@/lib/sales/store";

/** How much bigger this is than before, or null when there was nothing before. */
const growth = (now: number, before: number) => (before > 0 ? now / before - 1 : null);

export default function KpiCards({ now, before, days }: { now: Totals; before: Totals; days: number }) {
  const ticket = (t: Totals) => (t.orders ? t.sales / t.orders : 0);
  const foodCost = (t: Totals) => (t.sales > 0 ? t.cost / t.sales : null);
  const profit = (t: Totals) => t.sales - t.cost;
  const against = days === 1 ? "vs yesterday" : `vs previous ${days} days`;
  const cost = foodCost(now);
  const earlierCost = foodCost(before);

  // A falling food cost is good news; everything else is better when it rises.
  const cards = [
    { label: "Net Sales", value: formatMoney(now.sales), change: growth(now.sales, before.sales) },
    { label: "Orders", value: formatNumber(now.orders), change: growth(now.orders, before.orders) },
    { label: "Avg Ticket", value: formatMoney(ticket(now)), change: growth(ticket(now), ticket(before)) },
    { label: "Food Cost %", value: cost === null ? "—" : formatPercent(cost), change: cost === null || earlierCost === null ? null : cost - earlierCost, lowerIsBetter: true },
    { label: "Gross Profit", value: formatMoney(profit(now)), change: growth(profit(now), profit(before)) },
  ];

  return (
    <div>
      <ul className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @2xl:gap-5 @5xl:grid-cols-5">
        {cards.map((card) => (
          <li key={card.label} className="card p-4 @5xl:px-4.5 @5xl:py-5">
            <p className="text-sm text-muted">{card.label}</p>
            <p className="mt-2 text-xl font-bold whitespace-nowrap @7xl:text-[22px]">{card.value}</p>
            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
              {card.change === null ? (
                "nothing earlier to compare"
              ) : (
                <>
                  <span className={`rounded-full px-2 py-0.5 font-bold ${(card.lowerIsBetter ? card.change <= 0 : card.change >= 0) ? "bg-good-soft text-good" : "bg-gray-100 text-ink"}`}>
                    {formatChange(card.change)}
                  </span>
                  {against}
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">
        Gross profit is sales minus ingredient cost, before wages, rent and bills.
        {now.uncosted > 0 && (
          <strong className="text-danger">
            {" "}
            {formatNumber(now.uncosted)} {now.uncosted === 1 ? "sale uses" : "sales use"} an ingredient with no cost, so profit is overstated.
          </strong>
        )}
      </p>
    </div>
  );
}
