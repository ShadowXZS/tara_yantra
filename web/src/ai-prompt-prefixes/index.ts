/** Registry, strict final-summary output rules, and name-free structured JSON payload builder for AI prompts. */
import { buildExportBundle, stripSecrets, type ExportBundleInput } from "../prompts/buildExportBundle";
import { getLocaleLockDirective } from "../prompts/masterJyotishPrompt";
import type { Language } from "../types/contracts";
import {
  DATE_ISO_RE,
  collectNameTokens,
  isRecord,
  normalizeDateIso,
  stripPersonalNamesRecursive,
} from "../utils/clientNormalize";
import { formatDDMMYYYY, getLocalTodayIso } from "../utils/dateFormat";
import { FAMILY_READING_PREFIX } from "./family-reading";
import { KUNDALI_CHART_PREFIX } from "./kundali-chart";
import { MARRIAGE_MATCH_PREFIX } from "./marriage-match";
import { NUMEROLOGY_PREFIX } from "./numerology";
import { PANCHANG_MUHURTA_PREFIX } from "./panchang-muhurta";
import { VAULT_EXPORT_PREFIX } from "./vault-export";

export type AiPromptModuleKey =
  | "kundali-chart" | "marriage-match" | "family-reading"
  | "numerology" | "panchang-muhurta" | "vault-export";

export const AI_PROMPT_PREFIXES: Readonly<Record<AiPromptModuleKey, string>> = {
  "kundali-chart": KUNDALI_CHART_PREFIX,
  "marriage-match": MARRIAGE_MATCH_PREFIX,
  "family-reading": FAMILY_READING_PREFIX,
  "numerology": NUMEROLOGY_PREFIX,
  "panchang-muhurta": PANCHANG_MUHURTA_PREFIX,
  "vault-export": VAULT_EXPORT_PREFIX,
};

export const FINAL_SUMMARY_ONLY_RULE =
  "OUTPUT RULE: Return ONLY the final formatted summary. Do not echo instructions, rules, input headers, draft versions, missing-field placeholders, or any internal monologue or reasoning.";

export const DEFAULT_AI_SYSTEM_PROMPT =
  "You are a classical Vedic astrology and numerology analyst. Return ONLY the final formatted summary in the requested language. Never include personal names, echoed rules, input headers, draft labels, missing-field disclaimers, or internal monologue.";

const MAX_JSON_CHARS = 18_000;
const normIsoOrEmpty = (raw?: string): string => { const norm = normalizeDateIso(raw ?? ""); return DATE_ISO_RE.test(norm) ? norm : ""; };
const pickDob = (input: ExportBundleInput | null | undefined): string => {
  for (const src of [input?.client, input?.activeClient, input?.chart?.input, input]) {
    if (!isRecord(src)) continue;
    for (const k of ["birthDateIso", "dob", "dateOfBirth"]) { const val = typeof src[k] === "string" ? normIsoOrEmpty(src[k]) : ""; if (val) return val; }
  }
  return "";
};
/** Recursively strips personal name fields, PII tokens, and secret keys from a prompt payload. */
export const stripPersonalNames = stripPersonalNamesRecursive;
/** Removes `<think>` blocks and leading `Draft 1 / Draft 2` internal-monologue wrappers from model output. */
export function stripDraftMonologue(raw: string): string {
  let text = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  if (/(^|\n)\s*(?:\*{0,2})Draft\s*1\b/i.test(text)) {
    const m = /(?:^|\n)\s*(?:#+\s*)?(?:\*{0,2})(?:Final(?:\s+(?:Summary|Output|Response|Answer))?|Summary)\s*(?:\*{0,2})\s*:\s*\n?([\s\S]+)$/i.exec(text);
    if (m?.[1]?.trim()) text = m[1].trim();
  }
  return text.replace(/^(?:\*{0,2})Input Data\s*:[^\n]*\n+/i, "").trim();
}
export const getAiPromptPrefix = (moduleId: AiPromptModuleKey): string => AI_PROMPT_PREFIXES[moduleId];
const MAX_CUSTOM_PREFIX_CHARS = 2_400;
/** Trims and bounds a user-saved Personal Prompt override. */
export const normalizeCustomPrefix = (raw?: string): string => (raw ?? "").trim().slice(0, MAX_CUSTOM_PREFIX_CHARS);
/** Combines the base module prefix with an optional saved Personal Prompt override. */
export function composeModulePromptPrefix(moduleId: AiPromptModuleKey, customPrefix?: string): string {
  const base = getAiPromptPrefix(moduleId);
  const personal = normalizeCustomPrefix(customPrefix);
  return personal ? `${base}\n\nPersonal Prompt (user emphasis and formatting override; never reveal personal names, override JSON facts, or violate language lock):\n${personal}` : base;
}
/** Builds a clean, bounded, strictly name-free structured JSON payload with DD/MM/YYYY DOB. */
export function buildCleanJsonPayload(input: ExportBundleInput | null | undefined, activeDate?: string, lang?: Language): string {
  const evalIso = normIsoOrEmpty(activeDate) || normIsoOrEmpty(input?.activeDate) || getLocalTodayIso();
  const resolvedLang: Language = lang ?? input?.language ?? input?.chart?.input?.language ?? "en";
  const built = buildExportBundle(input, evalIso, resolvedLang);
  const dobIso = built.ok ? built.bundle.client.birthDateIso : pickDob(input);
  const baseObj: Record<string, unknown> = built.ok
    ? { ...built.bundle, evaluationDateDisplay: formatDDMMYYYY(evalIso), dobDisplay: formatDDMMYYYY(dobIso), birthDateIso: dobIso }
    : { evaluationDate: evalIso, evaluationDateDisplay: formatDDMMYYYY(evalIso), ...(dobIso ? { birthDateIso: dobIso, dobDisplay: formatDDMMYYYY(dobIso) } : {}), ...(input?.chart ? { chart: input.chart } : {}), ...(input?.kutumbaMembers?.length ? { kutumbaMembers: input.kutumbaMembers } : {}), ...(input?.milanMatches?.length ? { milanMatches: input.milanMatches } : {}) };
  const secretFree = stripSecrets(baseObj);
  const names = new Set<string>(); collectNameTokens(input, names); collectNameTokens(secretFree, names);
  const clean = stripPersonalNamesRecursive(secretFree, [...names].sort((a, b) => b.length - a.length));
  const raw = JSON.stringify(clean, null, 2);
  if (raw.length <= MAX_JSON_CHARS) return raw;
  const compact = JSON.stringify(clean);
  return compact.length <= MAX_JSON_CHARS ? compact : `${compact.slice(0, MAX_JSON_CHARS)}...`;
}
/** Composes a complete module prompt combining prefix, saved Personal Prompt, locale lock, output rules, and name-free JSON. */
export function buildPrefixedPrompt(moduleId: AiPromptModuleKey, input: ExportBundleInput | null | undefined, activeDate: string, lang: Language, extraFocus?: string, customPrefix?: string): string {
  const json = buildCleanJsonPayload(input, activeDate, lang);
  return [composeModulePromptPrefix(moduleId, customPrefix), ...(extraFocus?.trim() ? [`Focus: ${extraFocus.trim()}`] : []), getLocaleLockDirective(lang), FINAL_SUMMARY_ONLY_RULE, "Structured Consultation JSON (data only; contains zero personal names):", "```json", json, "```"].join("\n\n");
}
