"use server";

// Taking orders, the Kitchen's moves, cancelling and payment. Every action
// checks the signed-in user, their role and their branch itself, and works out
// every price on the server.

import { refresh } from "next/cache";
import { backOfficeUser } from "../auth/actor";
import { canCancelOrders, canSeeKitchen, canTakeOrders } from "../auth/roles";
import { getCurrentUser } from "../auth/session";
import { branchAccess } from "../branches/store";
import { restaurant } from "../restaurant";
import { PAYMENTS, type Payment } from "../sales/rules";
import { isKitchenStatus, isOrderType, parseMoney, STATUSES, type KitchenStatus, type Status } from "./rules";
import { orderStore, type MoveResult, type PayResult, type SendResult } from "./store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
const isOrderId = (value: unknown): value is string => typeof value === "string" && /^\d{1,18}$/.test(value);
const words = (text: unknown, max: number) => (typeof text === "string" ? text.trim().replace(/\s+/g, " ").slice(0, max) : "");
/** Instructions keep their line breaks. */
const note = (text: unknown, max: number) => (typeof text === "string" ? text.trim().replace(/[ \t]+/g, " ").slice(0, max) : "");

const DENIED = "You are not allowed to do that.";

async function taker() {
  const user = await backOfficeUser();
  return user && canTakeOrders(user.role) ? { user, branches: (await branchAccess(user.branch)).ids } : null;
}

/** The Kitchen's own users, and the Owner, Admins and Managers. */
async function cook() {
  const user = await getCurrentUser();
  return user && !user.mustChangePassword && canSeeKitchen(user.role) ? { user, branches: (await branchAccess(user.branch)).ids } : null;
}

export type SendInput = {
  branch: string;
  token: string;
  type: string;
  tableName: string;
  customerName: string;
  customerPhone: string;
  note: string;
  lines: { productId: string; quantity: number; instructions: string; optionIds: string[] }[];
  expectedTotal: number;
  confirmShort: boolean;
};

export async function sendOrder(input: SendInput): Promise<SendResult> {
  const fail = (message: string): SendResult => ({ status: "error", message });
  try {
    const actor = await taker();
    if (!actor || !input || !actor.branches.includes(input.branch)) return fail(DENIED);
    const { token, type, lines, expectedTotal } = input;
    const valid =
      isId(token) &&
      isOrderType(type) &&
      Number.isFinite(expectedTotal) &&
      Array.isArray(lines) &&
      lines.length > 0 &&
      lines.length <= 50 &&
      lines.every(
        (l) =>
          isId(l?.productId) &&
          Number.isInteger(l.quantity) &&
          l.quantity > 0 &&
          l.quantity <= 99 &&
          Array.isArray(l.optionIds) &&
          l.optionIds.length <= 20 &&
          l.optionIds.every(isId),
      );
    if (!valid) return fail("Check the order and try again.");

    const store = orderStore();
    const tableName = words(input.tableName, 20);
    const customerName = words(input.customerName, 60);
    const customerPhone = words(input.customerPhone, 20);
    if (type === "dine_in") {
      if (!tableName) return fail("Choose the table.");
      const tables = await store.tables(input.branch, actor.branches);
      if (tables.length && !tables.includes(tableName)) return fail("Choose one of the tables.");
    }
    if (type !== "dine_in" && !customerName) return fail("Enter the customer's name.");
    if (type === "delivery" && !/^[0-9+\-\s()]{7,20}$/.test(customerPhone)) return fail("Enter the customer's phone number.");

    const result = await store.send(
      {
        branch: input.branch,
        token,
        type,
        tableName: type === "dine_in" ? tableName : "",
        customerName: type === "dine_in" ? "" : customerName,
        customerPhone: type === "delivery" ? customerPhone : "",
        note: note(input.note, 300),
        lines: lines.map((l) => ({ productId: l.productId, quantity: l.quantity, instructions: note(l.instructions, 200), optionIds: l.optionIds })),
        expectedTotal,
        confirmShort: input.confirmShort === true,
        taxRate: restaurant.region.salesTaxRate,
        timeZone: restaurant.region.timeZone,
        userId: actor.user.id,
      },
      actor.branches,
    );
    if (result.status === "done") refresh();
    return result;
  } catch (err) {
    console.error("[Order]", err instanceof Error ? err.message : err);
    return fail("The order was not saved. Please try again.");
  }
}

/** `from` is the status the screen saw. If the order has moved since, nothing changes and the screen is told where it is now. */
export async function moveOrder(request: { id: string; from: string; to: string }): Promise<MoveResult> {
  const fail = (message: string): MoveResult => ({ status: "error", message });
  try {
    const actor = await cook();
    if (!actor) return fail(DENIED);
    const { id, from, to } = request ?? {};
    if (!isOrderId(id) || !(STATUSES as readonly string[]).includes(from) || !isKitchenStatus(to)) return fail("Check the order and try again.");
    const result = await orderStore().move({ id, from: from as Status, to: to as KitchenStatus, userId: actor.user.id }, actor.branches);
    if (result.status === "moved") refresh();
    return result;
  } catch (err) {
    console.error("[Kitchen]", err instanceof Error ? err.message : err);
    return fail("The change was not saved. Please try again.");
  }
}

export async function cancelOrder(request: { id: string; reason: string }): Promise<{ status: "done" } | { status: "error"; message: string }> {
  const fail = (message: string) => ({ status: "error", message }) as const;
  try {
    const actor = await backOfficeUser();
    if (!actor || !canCancelOrders(actor.role)) return fail(DENIED);
    const reason = words(request?.reason, 200);
    if (!isOrderId(request?.id)) return fail("Check the order and try again.");
    if (reason.length < 3) return fail("Give the reason for cancelling.");
    const result = await orderStore().cancel({ id: request.id, reason, userId: actor.id }, (await branchAccess(actor.branch)).ids);
    if (result.status === "done") refresh();
    return result;
  } catch (err) {
    console.error("[Order cancel]", err instanceof Error ? err.message : err);
    return fail("The order was not cancelled. Please try again.");
  }
}

export async function payOrder(request: { id: string; token: string; method: string; discount: string; discountReason: string; tip: string; received: string }): Promise<PayResult> {
  const fail = (message: string): PayResult => ({ status: "error", message });
  try {
    const actor = await taker();
    if (!actor || !request) return fail(DENIED);
    const method = request.method as Payment;
    const discount = request.discount.trim() ? parseMoney(request.discount) : 0;
    const tip = request.tip.trim() ? parseMoney(request.tip) : 0;
    const received = method === "cash" ? parseMoney(request.received) : 0;
    if (!isOrderId(request.id) || !isId(request.token) || !(PAYMENTS as readonly string[]).includes(method)) return fail("Check the payment and try again.");
    if (discount === null || tip === null) return fail("Check the discount and tip amounts.");
    if (method === "cash" && received === null) return fail("Enter the cash received.");
    const discountReason = words(request.discountReason, 120);
    if (discount > 0 && discountReason.length < 3) return fail("Give the reason for the discount.");

    const result = await orderStore().pay(
      { id: request.id, token: request.token, method, discount, discountReason: discount > 0 ? discountReason : "", tip, received: received ?? 0, userId: actor.user.id },
      actor.branches,
    );
    if (result.status === "done") refresh();
    return result;
  } catch (err) {
    console.error("[Payment]", err instanceof Error ? err.message : err);
    return fail("The payment was not saved. Please try again.");
  }
}
