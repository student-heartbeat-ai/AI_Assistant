"use client";

// Admin-only "Manage categories" control - add/remove a tenant's document
// categories inline, without leaving the Documents module (see this
// feature's design decision). Shown as a small popover-style panel toggled
// by a button, not a separate page.

import { useState } from "react";
import type { DocumentCategory } from "@/lib/db";

export default function CategoryManager({
  categories,
  onCategoriesChange,
}: {
  categories: DocumentCategory[];
  onCategoriesChange: (categories: DocumentCategory[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAdd() {
    const categoryName = newName.trim();
    if (!categoryName) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/drive/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryName }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to add category");
      onCategoriesChange([...categories, body.category].sort((a, b) => a.categoryName.localeCompare(b.categoryName)));
      setNewName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add category");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("Delete this category? Files using it become uncategorized.")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/drive/categories/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error || "Failed to delete category");
      }
      onCategoriesChange(categories.filter((c) => c.documentCategoryId !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete category");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="rounded-lg border border-moss-line bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:bg-[#F5F3EC]"
      >
        Manage categories
      </button>

      {open && (
        <div className="absolute right-0 z-10 mt-2 w-72 rounded-xl border border-moss-line bg-white p-4 shadow-lg">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Document categories</h4>

          <div className="mt-3 flex flex-col gap-1.5">
            {categories.length === 0 && <p className="text-sm text-ink-soft">No categories yet.</p>}
            {categories.map((c) => (
              <div key={c.documentCategoryId} className="flex items-center justify-between gap-2">
                <span className="text-sm text-ink">{c.categoryName}</span>
                <button
                  type="button"
                  onClick={() => handleDelete(c.documentCategoryId)}
                  disabled={busy}
                  className="text-xs font-semibold text-[#d03b3b] hover:underline disabled:opacity-60"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="mt-3 flex gap-2 border-t border-moss-line pt-3">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAdd()}
              placeholder="New category name"
              className="flex-1 rounded-lg border border-moss-line px-2.5 py-1.5 text-sm outline-none focus:border-forest"
            />
            <button
              type="button"
              onClick={handleAdd}
              disabled={busy || !newName.trim()}
              className="rounded-lg bg-forest-deep px-3 py-1.5 text-xs font-semibold text-[#FBF8F0] disabled:opacity-60"
            >
              Add
            </button>
          </div>
          {error && <p className="mt-2 text-xs text-[#d03b3b]">{error}</p>}
        </div>
      )}
    </div>
  );
}
