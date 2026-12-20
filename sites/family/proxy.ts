import { NextResponse, type NextRequest } from "next/server";

// A quick first redirect for visitors with no session cookie. It is not the
// protection: every page and action checks the user in the database.
export function proxy(request: NextRequest) {
  if (request.cookies.has("family_session")) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { matcher: ["/", "/family", "/account"] };
