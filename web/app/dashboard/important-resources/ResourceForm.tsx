"use client";

// Add/edit form for a resource, shared between both flows (see
// ImportantResourcesClient). Token/Secret inputs are blank by default on
// edit (never pre-filled with the real value - only this module's reveal
// action decrypts them) with placeholder text showing whether one is
// already set; typing a new value replaces it, leaving it blank keeps
// whatever's already stored unchanged.

import { useState } from "react";
import type { ImportantResource } from "@/lib/db";
import { IMPORTANT_RESOURCE_CATEGORIES } from "@/lib/important-resources-constants";

export interface ResourceFormValues {
  name: string;
  url: string;
  apiEndpoint: string;
  token: string; // "" here means "leave unchanged" on edit, or "no token" on create
  secret: string;
  category: string;
  description: string;
  additionalFields: { label: string; value: string }[]; // always length 4
}

function emptyFields(existing?: ImportantResource["additionalFields"]): { label: string; value: string }[] {
  const fields = [0, 1, 2, 3].map((i) => existing?.[i] ?? { label: "", value: "" });
  return fields;
}

export function valuesFromResource(resource?: ImportantResource): ResourceFormValues {
  return {
    name: resource?.name ?? "",
    url: resource?.url ?? "",
    apiEndpoint: resource?.apiEndpoint ?? "",
    token: "",
    secret: "",
    category: resource?.category ?? IMPORTANT_RESOURCE_CATEGORIES[0],
    description: resource?.description ?? "",
    additionalFields: emptyFields(resource?.additionalFields),
  };
}

export default function ResourceForm({
  isEditing,
  resource,
  onSubmit,
  onCancel,
  saving,
  error,
}: {
  isEditing: boolean;
  resource?: ImportantResource;
  onSubmit: (values: ResourceFormValues) => void;
  onCancel: () => void;
  saving: boolean;
  error: string | null;
}) {
  const [values, setValues] = useState<ResourceFormValues>(() => valuesFromResource(resource));

  function updateField(index: number, key: "label" | "value", text: string) {
    setValues((v) => {
      const additionalFields = [...v.additionalFields];
      additionalFields[index] = { ...additionalFields[index], [key]: text };
      return { ...v, additionalFields };
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(values);
      }}
      className="flex flex-col gap-4 rounded-2xl border border-moss-line bg-white p-5"
    >
      <h3 className="font-serif text-xl font-medium text-forest-deep">
        {isEditing ? "Edit resource" : "New resource"}
      </h3>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Name *</label>
          <input
            type="text"
            required
            value={values.name}
            onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
            className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Category *</label>
          <select
            required
            value={values.category}
            onChange={(e) => setValues((v) => ({ ...v, category: e.target.value }))}
            className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
          >
            {IMPORTANT_RESOURCE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-ink-soft">URL</label>
          <input
            type="text"
            value={values.url}
            onChange={(e) => setValues((v) => ({ ...v, url: e.target.value }))}
            placeholder="https://..."
            className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-ink-soft">API Endpoint</label>
          <input
            type="text"
            value={values.apiEndpoint}
            onChange={(e) => setValues((v) => ({ ...v, apiEndpoint: e.target.value }))}
            placeholder="https://api..."
            className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Token</label>
          <input
            type="password"
            autoComplete="off"
            value={values.token}
            onChange={(e) => setValues((v) => ({ ...v, token: e.target.value }))}
            placeholder={isEditing && resource?.hasToken ? `Leave blank to keep ••••••••${resource.tokenLast4}` : "Paste a token"}
            className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Secret</label>
          <input
            type="password"
            autoComplete="off"
            value={values.secret}
            onChange={(e) => setValues((v) => ({ ...v, secret: e.target.value }))}
            placeholder={isEditing && resource?.hasSecret ? `Leave blank to keep ••••••••${resource.secretLast4}` : "Paste a secret"}
            className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Description</label>
        <textarea
          rows={2}
          value={values.description}
          onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))}
          className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
        />
      </div>

      <div className="flex flex-col gap-2 border-t border-moss-line pt-3">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Additional fields</span>
        {values.additionalFields.map((field, i) => (
          <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_2fr]">
            <input
              type="text"
              value={field.label}
              onChange={(e) => updateField(i, "label", e.target.value)}
              placeholder={`Label ${i + 1} (e.g. Region)`}
              className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
            />
            <input
              type="text"
              value={field.value}
              onChange={(e) => updateField(i, "value", e.target.value)}
              placeholder="Value"
              className="rounded-lg border border-moss-line px-3 py-2 text-sm outline-none focus:border-forest"
            />
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-[#d03b3b]">{error}</p>}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-forest-deep px-4 py-2 text-sm font-semibold text-[#FBF8F0] disabled:opacity-60"
        >
          {saving ? "Saving…" : isEditing ? "Save changes" : "Add resource"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-moss-line px-4 py-2 text-sm font-semibold text-ink"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
