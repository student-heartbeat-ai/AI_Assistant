import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser } from "./session";

/** The signed-in user. Anyone else is sent to sign in or to change a temporary password. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/account");
  return user;
}
