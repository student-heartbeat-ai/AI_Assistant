import type { Metadata } from "next";
import PolicyPage from "../../components/PolicyPage";
import { getDictionary } from "@/dictionaries";
import { alternates, toLang } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/terms">): Promise<Metadata> {
  const lang = toLang((await params).lang);
  return { title: getDictionary(lang).terms.metaTitle, alternates: alternates(lang, "/terms") };
}

export default async function Terms({ params }: PageProps<"/[lang]/terms">) {
  const lang = toLang((await params).lang);
  const { title, sections } = getDictionary(lang).terms;
  return <PolicyPage lang={lang} path="/terms" title={title} sections={sections} />;
}
