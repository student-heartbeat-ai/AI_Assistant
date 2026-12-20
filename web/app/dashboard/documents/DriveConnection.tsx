"use client";

// Connection status card + Google Picker integration for choosing the base
// folder. Admin-only actions (connect/disconnect/pick folder); a non-admin
// viewing a not-yet-connected tenant sees a message instead of these
// controls (see DocumentsClient).
//
// Google Picker loads via a global `gapi` script (Google's own client-side
// loader, no npm package - the Picker API isn't published as an npm
// module). NEXT_PUBLIC_GOOGLE_PICKER_API_KEY must be set for the picker to
// work; the UI degrades to a clear "not configured" message if it's
// missing rather than silently failing.

import { useEffect, useState } from "react";
import type { DriveConnectionStatus } from "@/lib/db";

declare global {
  interface Window {
    gapi?: {
      load: (api: string, callback: () => void) => void;
    };
    google?: {
      picker: {
        PickerBuilder: new () => GooglePickerBuilder;
        DocsView: new (viewId?: string) => GoogleDocsView;
        ViewId: { FOLDERS: string };
        Action: { PICKED: string };
        Feature: { NAV_HIDDEN: string };
      };
    };
  }
}

// Minimal typings for the pieces of the Picker builder API this component
// actually calls - the full API surface isn't typed anywhere (no official
// @types package), so this covers only what's used here.
interface GoogleDocsView {
  setSelectFolderEnabled: (enabled: boolean) => GoogleDocsView;
  setMimeTypes: (mimeTypes: string) => GoogleDocsView;
}
interface GooglePickerBuilder {
  addView: (view: GoogleDocsView) => GooglePickerBuilder;
  setOAuthToken: (token: string) => GooglePickerBuilder;
  setDeveloperKey: (key: string) => GooglePickerBuilder;
  setCallback: (cb: (data: PickerResponse) => void) => GooglePickerBuilder;
  build: () => { setVisible: (visible: boolean) => void };
}
interface PickerResponse {
  action: string;
  docs?: { id: string; name: string }[];
}

const PICKER_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_PICKER_API_KEY;

export default function DriveConnection({
  status,
  isAdmin,
  onStatusChange,
  driveError,
}: {
  status: DriveConnectionStatus;
  isAdmin: boolean;
  onStatusChange: (status: DriveConnectionStatus) => void;
  driveError: string | null;
}) {
  const [pickerLoaded, setPickerLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(driveError);

  useEffect(() => {
    if (!status.connected || !PICKER_API_KEY) return;
    if (window.gapi?.load) {
      window.gapi.load("picker", () => setPickerLoaded(true));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://apis.google.com/js/api.js";
    script.async = true;
    script.onload = () => window.gapi?.load("picker", () => setPickerLoaded(true));
    document.body.appendChild(script);
  }, [status.connected]);

  async function openPicker() {
    if (!PICKER_API_KEY || !window.google?.picker) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/drive/picker-token");
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to prepare the folder picker");

      const view = new window.google.picker.DocsView(window.google.picker.ViewId.FOLDERS)
        .setSelectFolderEnabled(true)
        .setMimeTypes("application/vnd.google-apps.folder");

      const picker = new window.google.picker.PickerBuilder()
        .addView(view)
        .setOAuthToken(body.accessToken)
        .setDeveloperKey(PICKER_API_KEY)
        .setCallback(async (data: PickerResponse) => {
          if (data.action !== window.google!.picker.Action.PICKED) return;
          const folder = data.docs?.[0];
          if (!folder) return;
          await saveFolder(folder.id, folder.name);
        })
        .build();
      picker.setVisible(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to open the folder picker");
    } finally {
      setBusy(false);
    }
  }

  async function saveFolder(folderId: string, folderName: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/drive/status", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId, folderName }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Failed to save the base folder");
      onStatusChange(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save the base folder");
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    if (!window.confirm("Disconnect Google Drive? The base folder selection will be cleared too.")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/drive/status", { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error || "Failed to disconnect");
      }
      onStatusChange({ connected: false, connectedEmail: null, baseFolderId: null, baseFolderName: null, connectedAt: null });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to disconnect");
    } finally {
      setBusy(false);
    }
  }

  if (!status.connected) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-moss-line bg-white/50 p-12 text-center">
        <h3 className="font-serif text-xl font-medium text-forest-deep">No Google Drive connected</h3>
        {isAdmin ? (
          <>
            <p className="max-w-sm text-sm text-ink-soft">
              Connect a Google account to browse and manage documents from a Drive folder.
            </p>
            <a
              href="/api/drive/connect"
              className="mt-2 inline-flex items-center gap-2 rounded-lg bg-clay px-5 py-2.5 text-sm font-semibold text-[#FFF9F2] hover:bg-clay-deep"
            >
              Connect Google Drive
            </a>
          </>
        ) : (
          <p className="max-w-sm text-sm text-ink-soft">
            Ask a tenant admin to connect a Google Drive folder for this workspace.
          </p>
        )}
        {error && <p className="mt-2 text-sm text-[#d03b3b]">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-moss-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="rounded-full bg-[#E4EAE1] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-forest-deep">
            Connected
          </span>
          <p className="mt-2 text-sm text-ink">
            Connected as <span className="font-medium">{status.connectedEmail}</span>
          </p>
          {status.baseFolderName ? (
            <p className="text-sm text-ink-soft">
              Base folder: <span className="font-medium text-ink">{status.baseFolderName}</span>
            </p>
          ) : (
            <p className="text-sm text-ink-soft">No base folder selected yet.</p>
          )}
        </div>

        {isAdmin && (
          <div className="flex gap-2">
            {PICKER_API_KEY ? (
              <button
                type="button"
                onClick={openPicker}
                disabled={busy || !pickerLoaded}
                className="rounded-lg border border-moss-line bg-white px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-[#F5F3EC] disabled:opacity-60"
              >
                {status.baseFolderName ? "Change folder" : "Choose folder"}
              </button>
            ) : (
              <span className="text-xs text-ink-soft">Folder picker not configured</span>
            )}
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={busy}
              className="rounded-lg border border-moss-line bg-white px-3.5 py-1.5 text-xs font-semibold text-[#d03b3b] hover:bg-[#FBEAEA] disabled:opacity-60"
            >
              Disconnect
            </button>
          </div>
        )}
      </div>
      {error && <p className="text-sm text-[#d03b3b]">{error}</p>}
    </div>
  );
}
