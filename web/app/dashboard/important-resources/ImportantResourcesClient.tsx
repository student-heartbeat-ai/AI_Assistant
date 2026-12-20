"use client";

// List + add/edit/delete/reveal orchestration for Important Resources.
// Reveal is a per-field, per-row action (POST /api/resources/[id]/reveal)
// - see that route and lib/db.ts's getResourceSecrets for why this module
// supports decrypting a stored value on demand, unlike Configuration
// Management's write-only keys.

import { useState } from "react";
import type { ImportantResource } from "@/lib/db";
import ResourceForm, { type ResourceFormValues } from "./ResourceForm";

const CATEGORY_COLORS: Record<string, string> = {
  Website: "#E4EAE1",
  Documentation: "#E4EAE1",
  API: "#E4EAF0",
  Tool: "#F5EDE1",
  "AI Resource": "#F0E4EA",
  PAAS: "#EAE4F0",
  SAAS: "#EAE4F0",
  IAAS: "#EAE4F0",
  Serverless: "#E4F0EA",
};

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function RevealField({
  label,
  has,
  last4,
  resourceId,
  field,
}: {
  label: string;
  has: boolean;
  last4: string | null;
  resourceId: number;
  field: "token" | "secret";
}) {
  const [revealed, setRevealed] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!has) {
    return (
      <span className="text-xs text-ink-soft">
        {label}: <span className="italic">not set</span>
      </span>
    );
  }

  async function handleReveal() {
    if (revealed !== null) {
      setRevealed(null); // toggle hide
      return;
    }
    setRevealing(true);
    try {
      const res = await fetch(`/api/resources/${resourceId}/reveal`, { method: "POST" });
      const body = await res.json();
      if (res.ok) setRevealed(body[field] ?? "");
    } finally {
      setRevealing(false);
    }
  }

  async function handleCopy() {
    if (revealed === null) return;
    try {
      await navigator.clipboard.writeText(revealed);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard write can fail (older browsers, some app views) - the
      // value is already shown on screen as a fallback, so this is silent.
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="text-ink-soft">{label}:</span>
      <code className="rounded bg-[#F5F3EC] px-1.5 py-0.5 font-mono text-ink">
        {revealed !== null ? revealed : `••••••••${last4}`}
      </code>
      <button
        type="button"
        onClick={handleReveal}
        disabled={revealing}
        className="font-semibold text-forest-deep hover:underline disabled:opacity-60"
      >
        {revealing ? "…" : revealed !== null ? "Hide" : "Reveal"}
      </button>
      {revealed !== null && (
        <button type="button" onClick={handleCopy} className="font-semibold text-forest-deep hover:underline">
          {copied ? "Copied!" : "Copy"}
        </button>
      )}
    </div>
  );
}

export default function ImportantResourcesClient({ initialResources }: { initialResources: ImportantResource[] }) {
  const [resources, setResources] = useState(initialResources);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  function buildPayload(values: ResourceFormValues) {
    return {
      name: values.name,
      url: values.url,
      apiEndpoint: values.apiEndpoint,
      token: values.token, // "" means "unchanged" on edit (route treats empty string that way only via updateImportantResource's resolve()) - see note below
      secret: values.secret,
      category: values.category,
      description: values.description,
      additionalFields: values.additionalFields.filter((f) => f.label.trim()),
    };
  }

  async function handleCreate(values: ResourceFormValues) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // On create, an empty token/secret genuinely means "none" - only
        // on EDIT does "" mean "leave unchanged" (see ResourceForm's doc
        // comment). Passing "" either way is correct here since
        // createImportantResource treats a falsy token/secret as "don't
        // encrypt anything", matching "none" exactly.
        body: JSON.stringify(buildPayload(values)),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to create resource");
      setResources((prev) => [body.resource, ...prev]);
      setAdding(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create resource");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(resourceId: number, values: ResourceFormValues) {
    setSaving(true);
    setError(null);
    try {
      const payload: any = buildPayload(values);
      // On edit, a blank token/secret field means "leave unchanged" - omit
      // the key entirely so the API treats it as undefined, not "clear it".
      if (!values.token) delete payload.token;
      if (!values.secret) delete payload.secret;

      const res = await fetch(`/api/resources/${resourceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to update resource");
      setResources((prev) => prev.map((r) => (r.resourceId === resourceId ? body.resource : r)));
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update resource");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(resourceId: number) {
    if (!window.confirm("Delete this resource? This can't be undone.")) return;
    setDeletingId(resourceId);
    try {
      const res = await fetch(`/api/resources/${resourceId}`, { method: "DELETE" });
      if (res.ok) {
        setResources((prev) => prev.filter((r) => r.resourceId !== resourceId));
      }
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-ink-soft">
          {resources.length} resource{resources.length === 1 ? "" : "s"}
        </span>
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="rounded-lg bg-clay px-4 py-2 text-sm font-semibold text-[#FFF9F2] hover:bg-clay-deep"
          >
            + Add resource
          </button>
        )}
      </div>

      {adding && (
        <ResourceForm
          isEditing={false}
          onSubmit={handleCreate}
          onCancel={() => {
            setAdding(false);
            setError(null);
          }}
          saving={saving}
          error={error}
        />
      )}

      {resources.length === 0 && !adding && (
        <div className="flex h-32 items-center justify-center rounded-2xl border border-dashed border-moss-line text-sm text-ink-soft">
          No resources yet.
        </div>
      )}

      <div className="flex flex-col gap-3">
        {resources.map((r) =>
          editingId === r.resourceId ? (
            <ResourceForm
              key={r.resourceId}
              isEditing
              resource={r}
              onSubmit={(values) => handleUpdate(r.resourceId, values)}
              onCancel={() => {
                setEditingId(null);
                setError(null);
              }}
              saving={saving}
              error={error}
            />
          ) : (
            <div key={r.resourceId} className="flex flex-col gap-2.5 rounded-2xl border border-moss-line bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-serif text-lg font-medium text-forest-deep">{r.name}</h3>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-ink"
                      style={{ backgroundColor: CATEGORY_COLORS[r.category] ?? "#F0EDE3" }}
                    >
                      {r.category}
                    </span>
                  </div>
                  <span className="text-xs text-ink-soft">Added {formatDate(r.createdAt)}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingId(r.resourceId)}
                    className="rounded-lg border border-moss-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-[#F5F3EC]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(r.resourceId)}
                    disabled={deletingId === r.resourceId}
                    className="rounded-lg border border-moss-line bg-white px-3 py-1.5 text-xs font-semibold text-[#d03b3b] hover:bg-[#FBEAEA] disabled:opacity-60"
                  >
                    {deletingId === r.resourceId ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </div>

              {r.description && <p className="text-sm text-ink">{r.description}</p>}

              <div className="flex flex-col gap-1 text-sm">
                {r.url && (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-forest-deep hover:underline">
                    {r.url}
                  </a>
                )}
                {r.apiEndpoint && <span className="font-mono text-xs text-ink-soft">{r.apiEndpoint}</span>}
              </div>

              <div className="flex flex-wrap gap-4 border-t border-moss-line pt-2.5">
                <RevealField label="Token" has={r.hasToken} last4={r.tokenLast4} resourceId={r.resourceId} field="token" />
                <RevealField label="Secret" has={r.hasSecret} last4={r.secretLast4} resourceId={r.resourceId} field="secret" />
              </div>

              {r.additionalFields.length > 0 && (
                <div className="grid grid-cols-1 gap-1.5 border-t border-moss-line pt-2.5 sm:grid-cols-2">
                  {r.additionalFields.map((f, i) => (
                    <div key={i} className="text-xs">
                      <span className="font-semibold text-ink-soft">{f.label}:</span> <span className="text-ink">{f.value}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ),
        )}
      </div>
    </div>
  );
}
