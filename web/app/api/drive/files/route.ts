// GET /api/drive/files?folderId=<id> - list files/subfolders inside a
// Drive folder. Defaults to the tenant's configured base folder when
// folderId is omitted. Available to any logged-in tenant user (not
// admin-gated like connect/status) - browsing documents is the point of
// this module for regular users; only CONNECTING Drive and picking the
// base folder are admin actions.
//
// Scoping note: this does NOT verify folderId is actually inside the
// tenant's base folder tree - it relies on drive.readonly/drive.file scope
// meaning the connected Google account can only see what it was already
// granted access to. A user could browse to any folder id the connected
// account has visibility into if they knew/guessed one, not just the base
// folder's descendants. Fine for Phase 1 (an internal team tool, not
// exposed to untrusted input) - revisit if this becomes multi-tenant in
// a way where an id namespace guess is a real threat, at which point walk
// the parent chain server-side and reject ids outside the base folder.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getDocumentRecordsByFolder, getDriveConnectionStatus } from "@/lib/db";
import { getDriveClientForTenant } from "@/lib/google-drive";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const status = await getDriveConnectionStatus(session.user.tenantId);
  if (!status.connected) {
    return NextResponse.json({ error: "Google Drive is not connected for this tenant" }, { status: 409 });
  }

  const requestedFolderId = new URL(request.url).searchParams.get("folderId");
  const folderId = requestedFolderId || status.baseFolderId;
  if (!folderId) {
    return NextResponse.json({ error: "No base folder configured for this tenant" }, { status: 409 });
  }

  try {
    const drive = await getDriveClientForTenant(session.user.tenantId);
    const [res, documentRecords] = await Promise.all([
      drive.files.list({
        q: `'${folderId}' in parents and trashed = false`,
        fields: "files(id, name, mimeType, modifiedTime, size, iconLink, webViewLink)",
        orderBy: "folder,name",
        pageSize: 200,
      }),
      getDocumentRecordsByFolder(session.user.tenantId, folderId),
    ]);

    // Postgres only has a row for files uploaded THROUGH this app (see
    // add_document_categories.sql's header comment) - a file added
    // directly in Drive has no record and shows as uncategorized, which
    // is the correct/expected state, not a bug.
    const categoryByDriveFileId = new Map(documentRecords.map((d) => [d.driveFileId, d]));

    return NextResponse.json({
      folderId,
      files: (res.data.files ?? []).map((f) => {
        const record = f.id ? categoryByDriveFileId.get(f.id) : undefined;
        return {
          id: f.id,
          name: f.name,
          mimeType: f.mimeType,
          isFolder: f.mimeType === "application/vnd.google-apps.folder",
          modifiedTime: f.modifiedTime,
          size: f.size ?? null,
          iconLink: f.iconLink,
          webViewLink: f.webViewLink,
          // documentId is this app's own Postgres id for the file (see
          // documents table) - null when the file was never uploaded
          // through this app (e.g. added directly in Drive), in which case
          // it can't be re-categorized here yet (no row to PATCH).
          documentId: record?.documentId ?? null,
          documentCategoryId: record?.documentCategoryId ?? null,
          categoryName: record?.categoryName ?? null,
        };
      }),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list Drive files" },
      { status: 500 },
    );
  }
}
