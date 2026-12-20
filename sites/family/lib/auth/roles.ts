// Who may do what, in one place. There is exactly one head of household,
// created by scripts/setup-db.mjs; nothing in the site can create, change or
// disable that account.

export const ROLES = ["head", "adult", "child"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_NAMES: Record<Role, string> = { head: "Head of household", adult: "Adult", child: "Child" };

/** The roles the head of household can give to family members. */
export const MEMBER_ROLES = ["adult", "child"] as const;
export const isMemberRole = (value: string): value is (typeof MEMBER_ROLES)[number] =>
  (MEMBER_ROLES as readonly string[]).includes(value);

export const canManageFamily = (role: Role) => role === "head";
