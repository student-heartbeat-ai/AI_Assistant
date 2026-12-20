import "server-only";
import { usesBackOffice } from "./roles";
import { getCurrentUser } from "./session";

/**
 * The signed-in user for a back-office server action: signed in, past the
 * temporary password, and not a Kitchen user. Each action then checks the
 * rule for what it does.
 */
export async function backOfficeUser() {
  const user = await getCurrentUser();
  return user && !user.mustChangePassword && usesBackOffice(user.role) ? user : null;
}
