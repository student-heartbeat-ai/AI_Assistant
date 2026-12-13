"use client";

import { usePathname } from "next/navigation";
import { LANGUAGES, localize, type Lang } from "@/lib/i18n";

type Props = { lang: Lang; label: string; className?: string };

export default function LanguageSwitcher({ lang, label, className = "" }: Props) {
  // The server sees /en/terms where the browser shows /terms, so the prefix is
  // removed for both to render the same links.
  const path = usePathname().replace(new RegExp(`^/(${LANGUAGES.map((l) => l.code).join("|")})(?=/|$)`), "") || "/";

  return (
    <nav aria-label={label} className={`flex items-center gap-1 rounded-full border border-petal p-1 text-sm ${className}`}>
      {LANGUAGES.map((language) => (
        <a
          key={language.code}
          href={localize(language.code, path)}
          hrefLang={language.tag}
          lang={language.tag}
          aria-current={language.code === lang ? "true" : undefined}
          // Stay on the same section of the page.
          onClick={(e) => (e.currentTarget.href = localize(language.code, path) + window.location.hash)}
          className={`rounded-full px-3 py-1 ${language.code === lang ? "bg-pink font-bold text-white" : "hover:text-berry"}`}
        >
          {language.name}
        </a>
      ))}
    </nav>
  );
}
