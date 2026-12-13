import type { Lang } from "@/lib/i18n";
import { en, type Dictionary } from "./en";
import { pa } from "./pa";
import { ur } from "./ur";

const dictionaries: Record<Lang, Dictionary> = { en, ur, pa };

export const getDictionary = (lang: Lang) => dictionaries[lang];
export type { Dictionary };
