"use client";

// Records list: a real <table> at sm and above, a card layout below sm
// (a 6-column table doesn't fit a phone screen cleanly even with
// horizontal scroll - a sideways-scrolling table reads as broken, not
// "crisp"). Both share the same drill-in (click/tap to expand the raw
// transcript) and inline-edit behavior via IntentDetail. Status uses the
// fixed status palette, never a categorical color, per the dataviz
// skill's rule that status colors are reserved and never reused for
// series identity.

import { Fragment, useState } from "react";
import type { AiUserOption, CategoryOption, Intent } from "@/lib/db";
import { STATUS } from "./palette";
import IntentDetail, { type Draft } from "./IntentDetail";

const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  processing: "Processing",
  done: "Done",
  failed: "Failed",
  dismissed: "Dismissed",
};

function StatusBadge({ status }: { status: Intent["queueStatus"] }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{ backgroundColor: `${STATUS[status]}1a`, color: STATUS[status] }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: STATUS[status] }} />
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function IntentTable({
  intents,
  categories,
  aiUsers,
  onUpdated,
  onDeleted,
}: {
  intents: Intent[];
  categories: CategoryOption[];
  aiUsers: AiUserOption[];
  onUpdated: (updated: Intent) => void;
  onDeleted: (intentId: string) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function toggleExpanded(intentId: string) {
    setExpandedId((prev) => (prev === intentId ? null : intentId));
  }

  function startEdit(intent: Intent) {
    setEditingId(intent.intentId);
    setExpandedId(intent.intentId);
    setDraft({
      understoodIntent: intent.understoodIntent,
      categoryId: intent.categoryId,
      userId: intent.userId,
    });
  }

  async function saveEdit(intentId: string) {
    if (!draft) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/intents/${intentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const body = await res.json();
      if (res.ok) {
        onUpdated(body.intent);
        setEditingId(null);
      }
    } finally {
      setSaving(false);
    }
  }

  async function deleteOne(intentId: string) {
    if (!window.confirm("Delete this intent? This can't be undone.")) return;
    setDeletingId(intentId);
    try {
      const res = await fetch(`/api/intents/${intentId}`, { method: "DELETE" });
      if (res.ok || res.status === 404) {
        onDeleted(intentId);
        if (expandedId === intentId) setExpandedId(null);
        if (editingId === intentId) setEditingId(null);
      }
    } finally {
      setDeletingId(null);
    }
  }

  if (intents.length === 0) {
    return (
      <div className="flex h-32 items-center justify-center rounded-2xl border border-dashed border-moss-line text-sm text-ink-soft">
        No intents recorded yet.
      </div>
    );
  }

  return (
    <>
      {/* Mobile: cards (below sm) */}
      <div className="flex flex-col gap-3 sm:hidden">
        {intents.map((intent) => {
          const isExpanded = expandedId === intent.intentId;
          const isEditing = editingId === intent.intentId;
          return (
            <div key={intent.intentId} className="rounded-2xl border border-moss-line bg-white p-4">
              <button
                type="button"
                onClick={() => toggleExpanded(intent.intentId)}
                className="flex w-full flex-col gap-2 text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-ink-soft">{formatWhen(intent.createdAt)}</span>
                  <StatusBadge status={intent.queueStatus} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ink">{intent.categoryName}</span>
                  <span className="text-sm text-ink-soft">{Math.round(intent.confidenceScore * 100)}%</span>
                </div>
                <span className="text-sm text-ink-soft">Speaker: {intent.userName}</span>
              </button>

              {isExpanded && (
                <div className="mt-3 border-t border-moss-line pt-3">
                  <IntentDetail
                    intent={intent}
                    categories={categories}
                    aiUsers={aiUsers}
                    isEditing={isEditing}
                    draft={draft}
                    saving={saving}
                    deleting={deletingId === intent.intentId}
                    onStartEdit={() => startEdit(intent)}
                    onDraftChange={setDraft}
                    onSave={() => saveEdit(intent.intentId)}
                    onCancel={() => setEditingId(null)}
                    onDelete={() => deleteOne(intent.intentId)}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* sm and up: real table */}
      <div className="hidden overflow-hidden rounded-2xl border border-moss-line bg-white sm:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-moss-line bg-[#FAF8F2] text-left text-xs font-semibold uppercase tracking-wide text-ink-soft">
              <th className="px-5 py-3">When</th>
              <th className="px-5 py-3">Category</th>
              <th className="px-5 py-3">Speaker</th>
              <th className="px-5 py-3">Confidence</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {intents.map((intent) => {
              const isExpanded = expandedId === intent.intentId;
              const isEditing = editingId === intent.intentId;
              return (
                <Fragment key={intent.intentId}>
                  <tr
                    className="cursor-pointer border-b border-moss-line last:border-0 hover:bg-[#FAF8F2]"
                    onClick={() => toggleExpanded(intent.intentId)}
                  >
                    <td className="px-5 py-3 text-ink-soft">{formatWhen(intent.createdAt)}</td>
                    <td className="px-5 py-3 font-medium text-ink">{intent.categoryName}</td>
                    <td className="px-5 py-3 text-ink">{intent.userName}</td>
                    <td className="px-5 py-3 text-ink-soft">{Math.round(intent.confidenceScore * 100)}%</td>
                    <td className="px-5 py-3">
                      <StatusBadge status={intent.queueStatus} />
                    </td>
                    <td className="px-5 py-3 text-right text-ink-soft">{isExpanded ? "−" : "+"}</td>
                  </tr>
                  {isExpanded && (
                    <tr className="border-b border-moss-line bg-[#FAF8F2]">
                      <td colSpan={6} className="px-5 py-4">
                        <IntentDetail
                          intent={intent}
                          categories={categories}
                          aiUsers={aiUsers}
                          isEditing={isEditing}
                          draft={draft}
                          saving={saving}
                          deleting={deletingId === intent.intentId}
                          onStartEdit={() => startEdit(intent)}
                          onDraftChange={setDraft}
                          onSave={() => saveEdit(intent.intentId)}
                          onCancel={() => setEditingId(null)}
                          onDelete={() => deleteOne(intent.intentId)}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
