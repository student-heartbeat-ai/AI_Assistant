import { getCurrentUser } from "@/lib/auth/session";
import { canTakeOrders, canEditMenu } from "@/lib/auth/roles";
import { branchAccess } from "@/lib/branches/store";
import { menuStore } from "@/lib/menu/store";

// A picture is shown only to signed-in people who work with the menu.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !(canEditMenu(user.role) || canTakeOrders(user.role))) return new Response("Not found", { status: 404 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const picture = await menuStore().picture(id, (await branchAccess(user.branch)).ids);
  if (!picture) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(picture.data), {
    headers: { "Content-Type": picture.type, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
