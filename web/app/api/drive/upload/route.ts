// POST /api/drive/upload - upload a file into a Drive folder (multipart
// form data: `file`, `folderId`, optional `documentCategoryId`). Available
// to any logged-in tenant user, same reasoning as /api/drive/files -
// uploading into an already-connected folder is a normal
// document-management action, not an admin-only one.
//
// Also writes a documents row after the Drive upload succeeds (see
// lib/db.ts's recordDocumentUpload / scripts/add_document_categories.sql)
// - Drive is still the source of truth for the file itself, this row is
// just this app's own record of what was uploaded and how it was
// categorized, so the file browser can show/filter by category without a
// separate Drive metadata scheme.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { findActiveUserAccountByEmail, getDriveConnectionStatus, recordDocumentUpload } from "@/lib/db";
import { getDriveClientForTenant } from "@/lib/google-drive";
import { Readable } from "stream";

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const status = await getDriveConnectionStatus(session.user.tenantId);
  if (!status.connected) {
    return NextResponse.json({ error: "Google Drive is not connected for this tenant" }, { status: 409 });
  }

  const formData = await request.formData();
  const file = formData.get("file");
  const folderId = formData.get("folderId");
  const documentCategoryIdRaw = formData.get("documentCategoryId");
  if (!(file instanceof File) || typeof folderId !== "string" || !folderId) {
    return NextResponse.json({ error: "file and folderId are required" }, { status: 400 });
  }
  const documentCategoryId =
    typeof documentCategoryIdRaw === "string" && documentCategoryIdRaw ? Number(documentCategoryIdRaw) : null;

  try {
    const drive = await getDriveClientForTenant(session.user.tenantId);
    const buffer = Buffer.from(await file.arrayBuffer());
    const res = await drive.files.create({
      requestBody: { name: file.name, parents: [folderId] },
      media: { mimeType: file.type || "application/octet-stream", body: Readable.from(buffer) },
      fields: "id, name, mimeType, webViewLink",
    });

    if (!res.data.id) {
      throw new Error("Drive did not return a file id for the uploaded file");
    }

    // Same "session doesn't carry the numeric account id" pattern as every
    // other route that needs an audit-trail user id - see Configuration
    // Management's PUT route for the full rationale.
    const account = session.user.email
      ? await findActiveUserAccountByEmail(session.user.email, "google")
      : null;

    const documentRecord = await recordDocumentUpload({
      tenantId: session.user.tenantId,
      driveFileId: res.data.id,
      driveFolderId: folderId,
      fileName: res.data.name ?? file.name,
      mimeType: res.data.mimeType ?? file.type ?? "application/octet-stream",
      documentCategoryId,
      uploadedByUserId: account?.userAccountId ?? null,
    });

    return NextResponse.json({ file: res.data, document: documentRecord });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to upload file" },
      { status: 500 },
    );
  }
}
