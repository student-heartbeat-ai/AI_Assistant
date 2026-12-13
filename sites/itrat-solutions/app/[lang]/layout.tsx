import type { Metadata } from "next";
import { Amiri, Cormorant_Garamond, Mulish, Noto_Nastaliq_Urdu } from "next/font/google";
import { notFound } from "next/navigation";
import { getDictionary } from "@/dictionaries";
import { LANGUAGES, SITE_URL, hasLang, toLang } from "@/lib/i18n";
import "../globals.css";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});
const amiri = Amiri({ variable: "--font-amiri", subsets: ["arabic"], weight: "400" });
const mulish = Mulish({ variable: "--font-mulish", subsets: ["latin"] });
// Not preloaded, so English pages fetch it only for the switcher's one word.
const nastaliq = Noto_Nastaliq_Urdu({ variable: "--font-nastaliq", subsets: ["arabic"], preload: false });

export function generateStaticParams() {
  return LANGUAGES.map((l) => ({ lang: l.code }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { title, description } = getDictionary(toLang((await params).lang)).meta;
  return { metadataBase: new URL(SITE_URL), title, description };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLang(lang)) notFound();
  const { dir, tag } = LANGUAGES.find((l) => l.code === lang)!;

  return (
    <html
      lang={tag}
      dir={dir}
      className={`${cormorant.variable} ${mulish.variable} ${amiri.variable} ${nastaliq.variable} antialiased`}
    >
      <body>{children}</body>
    </html>
  );
}
