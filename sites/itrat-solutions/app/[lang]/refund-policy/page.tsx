import type { Metadata } from "next";
import PolicyPage from "../../components/PolicyPage";
import { getDictionary } from "@/dictionaries";
import { alternates, toLang } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/refund-policy">): Promise<Metadata> {
  const lang = toLang((await params).lang);
  return { title: getDictionary(lang).refund.metaTitle, alternates: alternates(lang, "/refund-policy") };
}

export default async function RefundPolicy({ params }: PageProps<"/[lang]/refund-policy">) {
  const lang = toLang((await params).lang);
  const { title, sections } = getDictionary(lang).refund;
  return <PolicyPage lang={lang} path="/refund-policy" title={title} sections={sections} />;
}
