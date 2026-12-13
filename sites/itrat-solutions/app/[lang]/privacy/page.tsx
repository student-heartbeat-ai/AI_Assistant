import type { Metadata } from "next";
import PolicyPage from "../../components/PolicyPage";
import { getDictionary } from "@/dictionaries";
import { alternates, toLang } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/privacy">): Promise<Metadata> {
  const lang = toLang((await params).lang);
  return { title: getDictionary(lang).privacy.metaTitle, alternates: alternates(lang, "/privacy") };
}

export default async function Privacy({ params }: PageProps<"/[lang]/privacy">) {
  const lang = toLang((await params).lang);
  const { title, sections } = getDictionary(lang).privacy;
  return <PolicyPage lang={lang} path="/privacy" title={title} sections={sections} />;
}
