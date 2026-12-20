"use client";

// Two API-key fields (Deepgram, Anthropic), each independently masked once
// saved ("••••••••1a2b") and replaceable but never revealed in full again -
// see this feature's design decision (masked display, write-only secrets,
// same pattern Stripe/GitHub use for their own dashboards). Saving is a
// PUT to /api/tenant-config, which is itself role-gated server-side
// (tenant_admin/super_admin) - this component doesn't re-check the role,
// the page shell already redirected anyone else away before this rendered.

import { useState } from "react";
import type { TenantConfigStatus } from "@/lib/db";

export default function ConfigurationManagementClient({
  initialStatus,
}: {
  initialStatus: TenantConfigStatus;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [editingField, setEditingField] = useState<"deepgram" | "anthropic" | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  function startEditing(field: "deepgram" | "anthropic") {
    setEditingField(field);
    setDraft("");
    setError(null);
    setSuccessMessage(null);
  }

  function cancelEditing() {
    setEditingField(null);
    setDraft("");
  }

  async function save(field: "deepgram" | "anthropic", value: string) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/tenant-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          field === "deepgram" ? { deepgramApiKey: value } : { anthropicApiKey: value },
        ),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || "Failed to save");
      }
      setStatus(body);
      setEditingField(null);
      setDraft("");
      setSuccessMessage(value === "" ? "Cleared - now using the shared default." : "Saved.");
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  function handleClear(field: "deepgram" | "anthropic") {
    if (!window.confirm("Clear this key? Recordings will fall back to the shared default key.")) return;
    save(field, "");
  }

  const fields: {
    key: "deepgram" | "anthropic";
    label: string;
    helpText: string;
    configured: boolean;
    last4: string | null;
    placeholder: string;
  }[] = [
    {
      key: "deepgram",
      label: "Deepgram API key",
      helpText: "Used to transcribe every recording (Slack and web).",
      configured: status.deepgramConfigured,
      last4: status.deepgramLast4,
      placeholder: "Paste your Deepgram API key",
    },
    {
      key: "anthropic",
      label: "Anthropic API key",
      helpText: "Used to classify each transcript into a category and understood intent.",
      configured: status.anthropicConfigured,
      last4: status.anthropicLast4,
      placeholder: "Paste your Anthropic API key",
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {successMessage && (
        <div className="rounded-lg bg-[#E4EAE1] px-4 py-2.5 text-sm font-medium text-forest-deep">
          {successMessage}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-[#FBEAEA] px-4 py-2.5 text-sm font-medium text-[#d03b3b]">{error}</div>
      )}

      {fields.map((f) => (
        <div key={f.key} className="flex flex-col gap-2 rounded-xl border border-moss-line bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">{f.label}</h3>
              <p className="mt-0.5 text-xs text-ink-soft">{f.helpText}</p>
            </div>
            <span
              className={
                f.configured
                  ? "shrink-0 rounded-full bg-[#E4EAE1] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-forest-deep"
                  : "shrink-0 rounded-full bg-[#F0EDE3] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink-soft"
              }
            >
              {f.configured ? "Custom key set" : "Using shared default"}
            </span>
          </div>

          {editingField === f.key ? (
            <div className="mt-1 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <input
                type="password"
                autoComplete="off"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={f.placeholder}
                className="flex-1 rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={saving || !draft.trim()}
                  onClick={() => save(f.key, draft.trim())}
                  className="rounded-lg bg-forest-deep px-4 py-2 text-sm font-semibold text-[#FBF8F0] disabled:opacity-60"
                >
                  {saving ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={cancelEditing}
                  className="rounded-lg border border-moss-line px-4 py-2 text-sm font-semibold text-ink"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-sm text-ink-soft">
                {f.configured ? `••••••••${f.last4}` : "Not set"}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => startEditing(f.key)}
                  className="rounded-lg border border-moss-line bg-white px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-[#F5F3EC]"
                >
                  {f.configured ? "Replace" : "Set key"}
                </button>
                {f.configured && (
                  <button
                    type="button"
                    onClick={() => handleClear(f.key)}
                    disabled={saving}
                    className="rounded-lg border border-moss-line bg-white px-3.5 py-1.5 text-xs font-semibold text-[#d03b3b] hover:bg-[#FBEAEA] disabled:opacity-60"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
