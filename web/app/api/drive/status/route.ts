// GET /api/drive/status - masked connection status for the Documents
// module page (never the refresh token - see lib/db.ts's
// getDriveConnectionStatus).
//
// DELETE /api/drive/status - disconnect: removes the stored refresh token
// and folder selection entirely.
//
// PUT /api/drive/status - set the base folder after the admin picks one
// via the Picker API (folderId + folderName in the body).
//
// All role-gated to tenant_admin/super_admin, same as Configuration
// Management.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { deleteDriveConnection, getDriveConnectionStatus, setDriveBaseFolder } from "@/lib/db";

function isDriveAdmin(role: string | undefined): boolean {
  return role === "tenant_admin" || role === "super_admin";
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isDriveAdmin(session.user.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const status = await getDriveConnectionStatus(session.user.tenantId);
  return NextResponse.json(status);
}

export async function DELETE() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isDriveAdmin(session.user.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  await deleteDriveConnection(session.user.tenantId);
  return NextResponse.json({ ok: true });
}

export async function PUT(request: Request) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isDriveAdmin(session.user.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const folderId = typeof body.folderId === "string" ? body.folderId : undefined;
  const folderName = typeof body.folderName === "string" ? body.folderName : undefined;
  if (!folderId || !folderName) {
    return NextResponse.json({ error: "folderId and folderName are required" }, { status: 400 });
  }

  await setDriveBaseFolder(session.user.tenantId, folderId, folderName);
  const status = await getDriveConnectionStatus(session.user.tenantId);
  return NextResponse.json(status);
}
