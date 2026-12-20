// Who may do what, in one place. There is exactly one master, created by
// scripts/setup-db.mjs; no role can create, change or disable it.

export const ROLES = ["master", "admin", "user", "member"] as const;
export type Role = (typeof ROLES)[number];

/** The roles each role may add, disable and reset. Empty: no user management. */
export const MANAGES: Record<Role, readonly Role[]> = {
  master: ["admin", "user", "member"],
  admin: ["user", "member"],
  user: [],
  member: [],
};

export const isRole = (value: string): value is Role => (ROLES as readonly string[]).includes(value);
export const canManage = (actor: Role, target: Role) => MANAGES[actor].includes(target);

/** Who may add and change the home page carousel. */
export const canEditSlides = (role: Role) => role === "master" || role === "admin";

/** Who may create, change, start and cancel meetings, and see all of them. */
export const canManageMeetings = (role: Role) => role === "master" || role === "admin";
