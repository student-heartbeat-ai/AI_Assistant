// English keeps the addresses the site already had (/terms); other languages
// have a prefix (/ur/terms). Pages live under app/[lang], so English requests
// are rewritten internally. Visitors are not redirected by browser language.

import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LANG, LANGUAGES } from "@/lib/i18n";

export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  const [, first] = url.pathname.split("/");

  if (first === DEFAULT_LANG) {
    url.pathname = url.pathname.slice(first.length + 1) || "/";
    return NextResponse.redirect(url, 308);
  }
  if (LANGUAGES.some((l) => l.code === first)) return;

  url.pathname = `/${DEFAULT_LANG}${url.pathname === "/" ? "" : url.pathname}`;
  return NextResponse.rewrite(url);
}

// Not for API routes, Next's own files or anything with a file extension.
export const config = { matcher: ["/((?!api|_next|.*\\..*).*)"] };
