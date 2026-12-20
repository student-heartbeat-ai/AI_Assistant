"use client";

// Client-side orchestrator: holds the polled intents list (Server
// Components can't poll - this needs client state and an interval), wires
// the recorder's "just recorded" signal to an immediate refetch (so a new
// recording feels instant rather than waiting for the next poll tick), and
// passes data down to the charts + table.
//
// Polling, not WebSockets: see web/WEB_APP_PLAN.md's build notes - Vercel
// is serverless with no persistent process to hold socket connections
// open, and a 4-second poll is indistinguishable from push for a table
// that updates a few times a minute.

import { useCallback, useEffect, useRef, useState } from "react";
import type { AiUserOption, CategoryOption, Intent } from "@/lib/db";
import Recorder from "./Recorder";
import CategoryChart from "./CategoryChart";
import ConfidenceChart from "./ConfidenceChart";
import IntentTable from "./IntentTable";

const POLL_INTERVAL_MS = 4000;

export default function IntentAnalysisClient({
  initialIntents,
  categories,
  aiUsers,
}: {
  initialIntents: Intent[];
  categories: CategoryOption[];
  aiUsers: AiUserOption[];
}) {
  const [intents, setIntents] = useState(initialIntents);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const knownIdsRef = useRef(new Set(initialIntents.map((i) => i.intentId)));
  const [justArrivedId, setJustArrivedId] = useState<string | null>(null);
  const [clearingAll, setClearingAll] = useState(false);

  const refetch = useCallback(async () => {
    const res = await fetch("/api/intents");
    if (!res.ok) return;
    const body = await res.json();
    const fresh: Intent[] = body.intents;

    const newOne = fresh.find((i) => !knownIdsRef.current.has(i.intentId));
    if (newOne) {
      setJustArrivedId(newOne.intentId);
      setTimeout(() => setJustArrivedId(null), 2500);
    }
    knownIdsRef.current = new Set(fresh.map((i) => i.intentId));

    setIntents(fresh);
    setLastUpdated(new Date());
  }, []);

  useEffect(() => {
    const id = setInterval(refetch, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [refetch]);

  function handleUpdated(updated: Intent) {
    setIntents((prev) => prev.map((i) => (i.intentId === updated.intentId ? updated : i)));
  }

  function handleDeleted(intentId: string) {
    setIntents((prev) => prev.filter((i) => i.intentId !== intentId));
    knownIdsRef.current.delete(intentId); // keep the "just arrived" detector in sync
  }

  async function handleClearAll() {
    if (intents.length === 0) return;
    const confirmed = window.confirm(
      `Delete all ${intents.length} intent${intents.length === 1 ? "" : "s"}? This can't be undone.`,
    );
    if (!confirmed) return;

    setClearingAll(true);
    try {
      const res = await fetch("/api/intents", { method: "DELETE" });
      if (res.ok) {
        setIntents([]);
        knownIdsRef.current = new Set();
      }
    } finally {
      setClearingAll(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className="text-xs text-ink-soft">
            Live &middot; updated {lastUpdated.toLocaleTimeString()}
          </span>
        </div>
        <Recorder onRecorded={refetch} onDeleted={handleDeleted} />
      </div>

      {justArrivedId && (
        <div className="rounded-lg bg-[#E4EAE1] px-4 py-2.5 text-sm font-medium text-forest-deep">
          New intent recorded &mdash; showing below.
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <CategoryChart intents={intents} />
        <ConfidenceChart intents={intents} />
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-ink-soft">
          {intents.length} intent{intents.length === 1 ? "" : "s"}
        </span>
        <button
          type="button"
          onClick={handleClearAll}
          disabled={clearingAll || intents.length === 0}
          className="rounded-lg border border-moss-line bg-white px-3.5 py-2 text-sm font-semibold text-[#d03b3b] hover:bg-[#FBEAEA] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {clearingAll ? "Clearing…" : "Clear all"}
        </button>
      </div>

      <IntentTable intents={intents} categories={categories} aiUsers={aiUsers} onUpdated={handleUpdated} onDeleted={handleDeleted} />
    </div>
  );
}
