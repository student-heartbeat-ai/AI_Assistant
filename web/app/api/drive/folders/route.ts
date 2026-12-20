// POST /api/drive/folders - create a new folder inside a Drive folder
// ({ folderId, name } in the body). Available to any logged-in tenant
// user, same reasoning as upload - creating a folder to organize files
// into is a normal document-management action, not an admin-only one.
// No Postgres record for folders (documents.ts tracks FILES only - see
// scripts/add_document_categories.sql's header comment); Drive itself is
// the source of truth for folder structure.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getDriveConnectionStatus } from "@/lib/db";
import { getDriveClientForTenant } from "@/lib/google-drive";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const status = await getDriveConnectionStatus(session.user.tenantId);
  if (!status.connected) {
    return NextResponse.json({ error: "Google Drive is not connected for this tenant" }, { status: 409 });
  }

  const body = await request.json();
  const folderId = typeof body.folderId === "string" ? body.folderId : undefined;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!folderId || !name) {
    return NextResponse.json({ error: "folderId and name are required" }, { status: 400 });
  }

  try {
    const drive = await getDriveClientForTenant(session.user.tenantId);
    const res = await drive.files.create({
      requestBody: {
        name,
        mimeType: "application/vnd.google-apps.folder",
        parents: [folderId],
      },
      fields: "id, name, mimeType",
    });

    return NextResponse.json({ folder: res.data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create folder" },
      { status: 500 },
    );
  }
}
