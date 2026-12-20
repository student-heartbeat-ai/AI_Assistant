"use client";

// Cost breakdown table - one row per (reason, provider), a time-range
// toggle (All time / Last 30 days / Last 7 days), and a total row. Not
// polled like Intent Analysis's table - cost data changes far less often
// per minute than a live recording session, so a manual refresh (via the
// time-range toggle re-fetching) is enough; no 4-second interval needed.

import { useState } from "react";
import type { UsageBreakdownRow } from "@/lib/db";

type RangeOption = "all" | "30d" | "7d";

const RANGE_OPTIONS: { value: RangeOption; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "30d", label: "Last 30 days" },
  { value: "7d", label: "Last 7 days" },
];

function sinceDateFor(range: RangeOption): Date | null {
  if (range === "all") return null;
  const days = range === "30d" ? 30 : 7;
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d;
}

function formatUsd(value: number): string {
  // Cost per call can be a fraction of a cent - show enough precision that
  // a single call's cost doesn't round to $0.00, but total spend still
  // reads cleanly.
  return value < 0.01 ? `$${value.toFixed(6)}` : `$${value.toFixed(4)}`;
}

export default function UsageCostClient({ initialBreakdown }: { initialBreakdown: UsageBreakdownRow[] }) {
  const [breakdown, setBreakdown] = useState(initialBreakdown);
  const [range, setRange] = useState<RangeOption>("all");
  const [loading, setLoading] = useState(false);

  async function handleRangeChange(next: RangeOption) {
    setRange(next);
    setLoading(true);
    try {
      const since = sinceDateFor(next);
      const url = since ? `/api/usage?since=${encodeURIComponent(since.toISOString())}` : "/api/usage";
      const res = await fetch(url);
      if (res.ok) {
        const body = await res.json();
        setBreakdown(body.breakdown);
      }
    } finally {
      setLoading(false);
    }
  }

  const totalCost = breakdown.reduce((sum, r) => sum + r.totalCostUsd, 0);
  const totalCalls = breakdown.reduce((sum, r) => sum + r.callCount, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-lg border border-moss-line bg-[#FAF8F2] p-0.5">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleRangeChange(opt.value)}
              className={
                range === opt.value
                  ? "rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-forest-deep shadow-sm"
                  : "rounded-md px-3 py-1.5 text-xs font-semibold text-ink-soft"
              }
            >
              {opt.label}
            </button>
          ))}
        </div>
        {loading && <span className="text-xs text-ink-soft">Loading…</span>}
      </div>

      {breakdown.length === 0 ? (
        <div className="flex h-32 items-center justify-center rounded-2xl border border-dashed border-moss-line text-sm text-ink-soft">
          No usage logged yet for this range.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-moss-line bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-moss-line bg-[#FAF8F2] text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
                <th className="px-5 py-3">Reason</th>
                <th className="px-5 py-3">Provider</th>
                <th className="px-5 py-3">Calls</th>
                <th className="px-5 py-3">Usage</th>
                <th className="px-5 py-3 text-right">Cost</th>
              </tr>
            </thead>
            <tbody>
              {breakdown.map((row) => (
                <tr key={`${row.reasonKey}-${row.provider}`} className="border-b border-moss-line last:border-0">
                  <td className="px-5 py-3 font-medium text-ink">{row.reasonDisplayName}</td>
                  <td className="px-5 py-3 capitalize text-ink-soft">{row.provider}</td>
                  <td className="px-5 py-3 text-ink-soft">{row.callCount}</td>
                  <td className="px-5 py-3 text-ink-soft">
                    {row.totalAudioSeconds !== null && `${row.totalAudioSeconds.toFixed(1)}s audio`}
                    {row.totalInputTokens !== null &&
                      `${row.totalInputTokens.toLocaleString()} in / ${row.totalOutputTokens?.toLocaleString()} out tokens`}
                  </td>
                  <td className="px-5 py-3 text-right font-medium text-ink">{formatUsd(row.totalCostUsd)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-moss-line bg-[#FAF8F2]">
                <td className="px-5 py-3 font-semibold text-forest-deep" colSpan={2}>
                  Total
                </td>
                <td className="px-5 py-3 font-semibold text-forest-deep">{totalCalls}</td>
                <td className="px-5 py-3" />
                <td className="px-5 py-3 text-right font-semibold text-forest-deep">{formatUsd(totalCost)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
