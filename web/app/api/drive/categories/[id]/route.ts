// DELETE /api/drive/categories/[id] - remove a document category.
// Admin-only, same reasoning as POST on the collection route. Any
// documents referencing it fall back to uncategorized automatically (see
// scripts/add_document_categories.sql's ON DELETE SET NULL).

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { deleteDocumentCategory } from "@/lib/db";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "tenant_admin" && session.user.role !== "super_admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const documentCategoryId = Number(id);
  if (!Number.isInteger(documentCategoryId)) {
    return NextResponse.json({ error: "invalid category id" }, { status: 400 });
  }

  const deleted = await deleteDocumentCategory(session.user.tenantId, documentCategoryId);
  if (!deleted) {
    return NextResponse.json({ error: "category not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
