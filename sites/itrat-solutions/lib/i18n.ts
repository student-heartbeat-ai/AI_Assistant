// The one list of languages: `code` is used in addresses, `tag` tells browsers
// and search engines the language. To add one: an entry here, a file in
// dictionaries/, and a font and style in globals.css if the script needs it.

export const LANGUAGES = [
  { code: "en", tag: "en", name: "English", dir: "ltr" },
  { code: "ur", tag: "ur", name: "اردو", dir: "rtl" },
  // Punjabi in Shahmukhi script. The tag says which script; "pa" alone means Gurmukhi.
  { code: "pa", tag: "pa-Arab", name: "پنجابی", dir: "rtl" },
] as const;

export type Lang = (typeof LANGUAGES)[number]["code"];

export const DEFAULT_LANG: Lang = "en";

export const SITE_URL = "https://itrat.solutions";

export const hasLang = (value: string): value is Lang => LANGUAGES.some((l) => l.code === value);

export const toLang = (value: string): Lang => (hasLang(value) ? value : DEFAULT_LANG);

/** The address of a page in a language. The default language has no prefix. */
export function localize(lang: Lang, path: string) {
  if (lang === DEFAULT_LANG) return path;
  return path === "/" ? `/${lang}` : `/${lang}${path}`;
}

/** Canonical address and the other language versions, for page metadata. */
export function alternates(lang: Lang, path: string) {
  return {
    canonical: localize(lang, path),
    languages: Object.fromEntries(LANGUAGES.map((l) => [l.tag, localize(l.code, path)])),
  };
}
