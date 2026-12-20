import "server-only";
import { branchAccess } from "../branches/store";
import { canSeeKitchen, canTakeOrders, usesBackOffice } from "../auth/roles";
import { getCurrentUser } from "../auth/session";
import { COMPLETED_MINUTES } from "./rules";
import { orderStore } from "./store";

/**
 * The live list behind the Kitchen display and the Order page. Screens ask for
 * it every few seconds. It checks the user each time, and the Kitchen's copy
 * has no prices. The server's own time is sent so screens with a wrong clock
 * still show the right timers.
 */
export async function feed(request: Request, who: "kitchen" | "orders") {
  const user = await getCurrentUser();
  const allowed = user && !user.mustChangePassword && (who === "kitchen" ? canSeeKitchen(user.role) : usesBackOffice(user.role) && canTakeOrders(user.role));
  if (!user || !allowed) return Response.json({ error: "Not allowed" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const { open, ids } = await branchAccess(user.branch);
  const asked = new URL(request.url).searchParams.get("branch");
  const branch = open.find((b) => b.id === asked)?.id ?? ids.find((id) => open.some((b) => b.id === id));
  if (!branch) return Response.json({ now: Date.now(), orders: [], unavailable: {} }, { headers: { "Cache-Control": "no-store" } });
  const board = await orderStore().board([branch], { kitchen: who === "kitchen", minutes: COMPLETED_MINUTES });
  return Response.json(board, { headers: { "Cache-Control": "no-store" } });
}
