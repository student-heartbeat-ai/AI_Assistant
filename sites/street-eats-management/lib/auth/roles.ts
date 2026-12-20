// Who may do what, in one place. There is exactly one Owner, created by
// scripts/setup-db.mjs; nothing in the site can create, change or disable it.

export const ROLES = ["owner", "admin", "manager", "accountant", "cashier", "kitchen", "staff"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_NAMES: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  accountant: "Accountant",
  cashier: "Cashier",
  kitchen: "Kitchen",
  staff: "Staff",
};

/** The roles each role may add, change, turn off and reset. */
export const MANAGES: Record<Role, readonly Role[]> = {
  owner: ["admin", "manager", "accountant", "cashier", "kitchen", "staff"],
  admin: ["manager", "accountant", "cashier", "kitchen", "staff"],
  manager: [],
  accountant: [],
  cashier: [],
  kitchen: [],
  staff: [],
};

export const isRole = (value: string): value is Role => (ROLES as readonly string[]).includes(value);
export const canManage = (actor: Role, target: Role) => MANAGES[actor].includes(target);
export const canManagePeople = (role: Role) => MANAGES[role].length > 0;

// Each of these names the roles that may, so a role added later has no access
// until it is listed here.
const only = (...allowed: Role[]) => (role: Role) => allowed.includes(role);

/** The dashboard shows sales and profit. */
export const canSeeDashboard = only("owner", "admin", "manager", "accountant");
/** Stock costs and what they add up to. */
export const canSeeCosts = only("owner", "admin", "manager", "accountant");
/** Products, recipes and sell prices. */
export const canEditProducts = only("owner", "admin", "manager");
export const canCancelSales = only("owner", "admin", "manager");
/** The quick till on the Sales page. */
export const canSell = only("owner", "admin", "manager", "staff");
/** Stock, and receiving or quick-buying in Purchasing. */
export const canWorkStock = only("owner", "admin", "manager", "staff", "cashier");
/**
 * Suppliers, orders, payments, cancelling and what is owed. Everyone who works
 * with stock can receive an order and record a cash purchase.
 */
export const canManagePurchasing = only("owner", "admin", "manager");
/** Counting the cash drawer and recording money put in or taken out. */
export const canCloseDay = only("owner", "admin", "manager", "accountant");
/** Expenses, wages, profit and undoing money records. */
export const canManageAccounts = only("owner", "admin", "accountant");

/** Taking customers' orders and their payment. */
export const canTakeOrders = only("owner", "admin", "manager", "accountant", "cashier");
/** Cancelling an order that is not paid yet. */
export const canCancelOrders = only("owner", "admin", "manager");
/** The Kitchen display. */
export const canSeeKitchen = only("owner", "admin", "manager", "kitchen");
/** Option groups, images, tables and which items are available. */
export const canEditMenu = only("owner", "admin", "manager");
export const canSeeReports = only("owner", "admin", "manager", "accountant");

/** Kitchen users see the Kitchen display and nothing else. */
export const usesBackOffice = (role: Role) => role !== "kitchen";

/** Where each role lands after signing in. */
export function homePath(role: Role) {
  if (role === "kitchen") return "/kitchen";
  if (canSeeDashboard(role)) return "/";
  return role === "cashier" ? "/orders" : "/inventory";
}

/** A user's branch is a branch id, or this for every branch. */
export const ALL_BRANCHES = "All";
/** Adding, renaming and closing branches. */
export const canManageBranches = (role: Role) => role === "owner" || role === "admin";
