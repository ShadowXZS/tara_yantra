/**
 * Trilingual localization lookup and locale-aware formatting helpers (`en`, `kn`, `hi`).
 * Zero React, DOM, storage, or network dependencies.
 */
import type { Ayanamsha, GrahaId, ImmediateRelation, Language } from "../types/contracts";
import enDict from "./en.json";
import knDict from "./kn.json";
import hiDict from "./hi.json";

export interface TranslationTree {
  readonly [key: string]: string | TranslationTree;
}

export type TranslationCatalogs = Record<Language, TranslationTree>;
export type TemplateParams = Readonly<Record<string, string | number>>;

const SUPPORTED_LANGUAGES: readonly Language[] = ["en", "kn", "hi"] as const;
const LOCALE_TAGS: Record<Language, string> = {
  en: "en-IN",
  kn: "kn-IN",
  hi: "hi-IN",
};

export const DEFAULT_CATALOGS: TranslationCatalogs = {
  en: enDict,
  kn: knDict,
  hi: hiDict,
};

const TEMPLATE_TOKEN_RE = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isSupportedLanguage(value: unknown): value is Language {
  return typeof value === "string" && SUPPORTED_LANGUAGES.some((lang) => lang === value);
}

export function getLocaleTag(lang: Language): string {
  return LOCALE_TAGS[lang];
}

function isTranslationTree(value: unknown): value is TranslationTree {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function lookupPath(tree: TranslationTree, key: string): string | undefined {
  const parts = key.split(".");
  let current: string | TranslationTree | undefined = tree;
  for (const part of parts) {
    if (!isTranslationTree(current)) return undefined;
    current = current[part];
  }
  return typeof current === "string" ? current : undefined;
}

function interpolate(template: string, params?: TemplateParams): string {
  if (!params) return template;
  return template.replace(TEMPLATE_TOKEN_RE, (match, token: string) => {
    const replacement = params[token];
    return replacement !== undefined ? String(replacement) : match;
  });
}

export function translate(
  key: string,
  lang: Language,
  params?: TemplateParams,
  catalogs: TranslationCatalogs = DEFAULT_CATALOGS,
): string {
  const active = lookupPath(catalogs[lang], key);
  const fallback = active ?? lookupPath(catalogs.en, key);
  return fallback !== undefined ? interpolate(fallback, params) : key;
}

export function flattenTranslationKeys(tree: TranslationTree, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(tree)) {
    const fullKey = prefix.length > 0 ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      keys.push(fullKey);
    } else {
      keys.push(...flattenTranslationKeys(value, fullKey));
    }
  }
  return keys;
}

export function getAscendantGlyph(lang: Language): string {
  return translate("chart.ascendantGlyph", lang);
}

export function getRetrogradeGlyph(lang: Language): string {
  return translate("chart.retrogradeGlyph", lang);
}

export function getDrikBadge(ayanamsha: Ayanamsha, lang: Language): string {
  return translate("badges.drikGanita", lang, { ayanamsha });
}

export function formatCompactRelationGraha(
  relation: ImmediateRelation,
  graha: GrahaId,
  lang: Language,
): string {
  const relShort = translate(`family.relationCompact.${relation}`, lang);
  const grahaShort = translate(`chart.grahaShort.${graha}`, lang);
  return `${relShort}:${grahaShort}`;
}

export function formatLocalizedNumber(
  value: number,
  lang: Language,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(getLocaleTag(lang), options).format(value);
}

const RASHI_KEYS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;

export function getRashiName(signIndex: number, lang: Language): string {
  const key = RASHI_KEYS[((Math.trunc(signIndex) % 12) + 12) % 12] ?? "Aries";
  return translate(`timeTravel.rashi.${key}`, lang);
}

export function getRashiShort(signIndex: number, lang: Language): string {
  const idx = ((Math.trunc(signIndex) % 12) + 12) % 12;
  return translate(`astro.rashiShort.${idx}`, lang);
}

export function getNakshatraName(nakIndex: number, lang: Language): string {
  const idx = ((Math.trunc(nakIndex) % 27) + 27) % 27;
  return translate(`astro.nakshatra.${idx}`, lang);
}

export function getGrahaName(graha: GrahaId, lang: Language): string {
  return translate(`chart.graha.${graha}`, lang);
}

export function getRelationLabel(relation: ImmediateRelation, lang: Language): string {
  return translate(`family.relation.${relation}`, lang);
}

export function getVaraName(varaIndex: number, lang: Language): string {
  return translate(`astro.vara.${((Math.trunc(varaIndex) % 7) + 7) % 7}`, lang);
}

export function getTithiName(tithiIndex: number, lang: Language): string {
  const idx = Math.max(1, Math.min(30, Math.trunc(tithiIndex)));
  const paksha = translate(idx <= 15 ? "astro.shukla" : "astro.krishna", lang);
  return `${paksha} ${translate(`astro.tithi.${(idx - 1) % 15}`, lang)}`;
}

export function getYogaName(yogaIndex: number, lang: Language): string {
  return translate(`astro.yoga.${((Math.trunc(yogaIndex) % 27) + 27) % 27}`, lang);
}

export function getKaranaName(karanaIndex: number, lang: Language): string {
  return translate(`astro.karana.${((Math.trunc(karanaIndex) % 11) + 11) % 11}`, lang);
}

export function getTaraName(taraIndex: number, lang: Language): string {
  return translate(`astro.tara.${((Math.trunc(taraIndex) % 9) + 9) % 9}`, lang);
}

export function formatLocalizedDate(
  isoDate: string,
  lang: Language,
  options: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" },
): string {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat(getLocaleTag(lang), { ...options, timeZone: "UTC" }).format(utcDate);
}
