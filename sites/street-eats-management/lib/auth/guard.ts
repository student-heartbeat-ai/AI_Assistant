import "server-only";
import { redirect } from "next/navigation";
import { canSeeKitchen, usesBackOffice } from "./roles";
import { getCurrentUser } from "./session";

/**
 * The signed-in user for a back-office page. Anyone else is sent to sign in or
 * to change a temporary password, and Kitchen users to the Kitchen display.
 */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/account");
  if (!usesBackOffice(user.role)) redirect("/kitchen");
  return user;
}

/** The signed-in user for the Kitchen display: Kitchen users, the Owner, Admins and Managers. */
export async function requireKitchenUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/account");
  if (!canSeeKitchen(user.role)) redirect("/");
  return user;
}
