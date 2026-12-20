"use client";

// The expanded detail panel (raw transcript + edit form) shared between the
// table row (sm and up) and the mobile card layout (below sm) - extracted
// so this fairly large block isn't duplicated between the two.

import type { AiUserOption, CategoryOption, Intent } from "@/lib/db";

export interface Draft {
  understoodIntent: string;
  categoryId: number;
  userId: number;
}

export default function IntentDetail({
  intent,
  categories,
  aiUsers,
  isEditing,
  draft,
  saving,
  deleting,
  onStartEdit,
  onDraftChange,
  onSave,
  onCancel,
  onDelete,
}: {
  intent: Intent;
  categories: CategoryOption[];
  aiUsers: AiUserOption[];
  isEditing: boolean;
  draft: Draft | null;
  saving: boolean;
  deleting: boolean;
  onStartEdit: () => void;
  onDraftChange: (draft: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Raw transcript</span>
        <p className="mt-1 text-sm text-ink">&ldquo;{intent.rawText}&rdquo;</p>
      </div>

      {isEditing && draft ? (
        <div className="flex flex-col gap-3 rounded-lg border border-moss-line bg-white p-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
              Understood intent
            </label>
            <textarea
              value={draft.understoodIntent}
              onChange={(e) => onDraftChange({ ...draft, understoodIntent: e.target.value })}
              rows={2}
              className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Category</label>
              <select
                value={draft.categoryId}
                onChange={(e) => onDraftChange({ ...draft, categoryId: Number(e.target.value) })}
                className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
              >
                {categories.map((c) => (
                  <option key={c.categoryId} value={c.categoryId}>
                    {c.categoryName}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Speaker</label>
              <select
                value={draft.userId}
                onChange={(e) => onDraftChange({ ...draft, userId: Number(e.target.value) })}
                className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
              >
                {aiUsers.map((u) => (
                  <option key={u.userId} value={u.userId}>
                    {u.userName}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onSave}
              className="rounded-lg bg-forest-deep px-4 py-2 text-sm font-semibold text-[#FBF8F0] disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-moss-line px-4 py-2 text-sm font-semibold text-ink"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStartEdit();
            }}
            className="rounded-lg border border-moss-line bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-[#F5F3EC]"
          >
            Edit
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="rounded-lg border border-moss-line bg-white px-4 py-2 text-sm font-semibold text-[#d03b3b] hover:bg-[#FBEAEA] disabled:opacity-60"
          >
            {deleting ? "Deleting…" : "Delete"}
          </button>
        </div>
      )}
    </div>
  );
}
