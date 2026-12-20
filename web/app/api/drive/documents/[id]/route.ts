// PATCH /api/drive/documents/[id] - change a tracked document's category
// after the fact ({ documentCategoryId: number | null } in the body).
// Available to any logged-in tenant user, same access level as upload -
// re-categorizing a file is a normal document-management action.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { updateDocumentCategory } from "@/lib/db";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const documentId = Number(id);
  if (!Number.isInteger(documentId)) {
    return NextResponse.json({ error: "invalid document id" }, { status: 400 });
  }

  const body = await request.json();
  const documentCategoryId =
    body.documentCategoryId === null
      ? null
      : typeof body.documentCategoryId === "number"
        ? body.documentCategoryId
        : undefined;
  if (documentCategoryId === undefined) {
    return NextResponse.json({ error: "documentCategoryId is required (number or null)" }, { status: 400 });
  }

  const updated = await updateDocumentCategory(session.user.tenantId, documentId, documentCategoryId);
  if (!updated) {
    return NextResponse.json({ error: "document not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
