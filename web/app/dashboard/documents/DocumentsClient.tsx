"use client";

// Ties DriveConnection (connect/status/folder-pick) and FileBrowser
// (browse/upload) together, and surfaces drive_connected/drive_error query
// params left by the OAuth callback redirect (see
// app/api/drive/callback/route.ts).

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { DriveConnectionStatus } from "@/lib/db";
import DriveConnection from "./DriveConnection";
import FileBrowser from "./FileBrowser";

export default function DocumentsClient({
  initialStatus,
  isAdmin,
}: {
  initialStatus: DriveConnectionStatus;
  isAdmin: boolean;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [justConnected, setJustConnected] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();

  const driveError = searchParams.get("drive_error");

  useEffect(() => {
    if (searchParams.get("drive_connected")) {
      setJustConnected(true);
      setTimeout(() => setJustConnected(false), 3000);
    }
    if (searchParams.get("drive_connected") || searchParams.get("drive_error")) {
      // Clear the query params from the URL without a full navigation, so
      // refreshing the page doesn't keep re-showing the same banner.
      router.replace("/dashboard/documents");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col gap-6">
      {justConnected && (
        <div className="rounded-lg bg-[#E4EAE1] px-4 py-2.5 text-sm font-medium text-forest-deep">
          Google Drive connected.
        </div>
      )}

      <DriveConnection status={status} isAdmin={isAdmin} onStatusChange={setStatus} driveError={driveError} />

      {status.connected && status.baseFolderId && status.baseFolderName && (
        <FileBrowser baseFolderId={status.baseFolderId} baseFolderName={status.baseFolderName} isAdmin={isAdmin} />
      )}
    </div>
  );
}
