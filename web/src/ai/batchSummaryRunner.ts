/** Sequential, rate-safe batch AI summary runner across all 6 consultation modules. */
import { writeCachedAiSummary, type AiSummaryCacheKeyInput, type ChartBirthSignature, type SessionStorageLike } from "./aiSummaryCache";
import { generateLlmInsight, LLM_PROVIDERS } from "./llmClient";
import { buildExportBundle, type ExportBundleInput } from "../prompts/buildExportBundle";
import { getLocaleLockDirective, hydrateJyotishPrompt, serializeJyotishContextJson } from "../prompts/masterJyotishPrompt";
import { notifyAiSummaryCacheUpdated } from "../state/consultationStore";
import { getActiveByokConfig, isByokConfigured, type StorageLike } from "../storage/localPrefs";
import type { Language } from "../types/contracts";

export const BATCH_SUMMARY_MODULES = [
  "kundali-chart", "marriage-match", "family-reading", "numerology", "panchang-muhurta", "vault-export",
] as const;
export type BatchSummaryModuleId = (typeof BATCH_SUMMARY_MODULES)[number];
export type BatchItemStatus = "Queued" | "Generating" | "Done" | "Skipped" | "Error";

export interface BatchModuleState {
  readonly moduleId: BatchSummaryModuleId; readonly status: BatchItemStatus;
  readonly message?: string; readonly modelId?: string; readonly cacheKey?: string;
}
export type BatchRunState =
  | { readonly status: "IDLE"; readonly items: readonly BatchModuleState[] }
  | { readonly status: "PROCESSING"; readonly items: readonly BatchModuleState[]; readonly currentModuleId: BatchSummaryModuleId }
  | { readonly status: "SUCCESS"; readonly items: readonly BatchModuleState[]; readonly completedAtIso: string }
  | { readonly status: "FAILURE"; readonly items: readonly BatchModuleState[]; readonly errorMessage: string; readonly failedAtIso: string };

export interface BatchRunOptions {
  readonly clientJson?: ExportBundleInput | null; readonly activeDate?: string; readonly language?: Language;
  readonly storage?: StorageLike | null; readonly sessionStorage?: SessionStorageLike | null;
  readonly signal?: AbortSignal; readonly fetchFn?: typeof fetch;
  readonly delayFn?: (ms: number, signal?: AbortSignal) => Promise<void>; readonly randomFn?: () => number;
  readonly onProgress?: (state: BatchRunState) => void;
}

const CACHE_MODULE_MAP: Readonly<Record<BatchSummaryModuleId, string>> = {
  "kundali-chart": "kundali", "marriage-match": "milan", "family-reading": "kutumba",
  "numerology": "numerology", "panchang-muhurta": "panchang", "vault-export": "vault",
};

/** Built-in module prefix constants derived from the analytical discipline of masterJyotishPrompt. */
export const BATCH_MODULE_PREFIXES: Readonly<Record<BatchSummaryModuleId, string>> = {
  "kundali-chart": "Module: Kundali & Chart. Focus strictly on Lagna lord dignity, planetary placements, houses 1-12, active Vimshottari Dasha, SAV strength, and key Yogas/Doshas. Use DOB and chart telemetry only; never include personal names.",
  "marriage-match": "Module: Marriage Match (Vivaha Milan). Focus strictly on Ashtakoota, Dashakoota, Rajju/Vedha checks, Kuja Dosha balance, Papa Samya, and Dasha Sandhi overlap. Use DOB and match telemetry only; never include personal names.",
  "family-reading": "Module: Family Reading (Kutumba). Focus strictly on reciprocal house links, 9th/4th/3rd-11th role cross-checks, Sade Sati or Ashtama Shani overlaps, and combined household rhythms. Use DOB and role telemetry only; never include personal names.",
  "numerology": "Module: Numerology & Lo Shu. Focus strictly on Mulank, Bhagyank, Master Numbers (11/22/33), Kua number, Personal Year/Month/Day, Lo Shu planes, and missing-digit balance. Use DOB digits only; never include personal names.",
  "panchang-muhurta": "Module: Panchang & Muhurta. Focus strictly on daily five limbs, Kala windows, Tarabala/Chandrabala alignment, and Muhurta quality filters. Use date, location, and chart telemetry only; never include personal names.",
  "vault-export": "Module: Vault & Export Dossier. Produce a concise executive consultation overview combining core chart baseline, timing highlights, safety-guarded remedies, and plain-language next steps. Use DOB and verified bundle telemetry only; never include personal names.",
};

const NAME_KEY_RE = /^(full[_-]?name|display[_-]?name|client[_-]?name|candidate[_-]?name|member[_-]?name|from[_-]?name|to[_-]?name|name|client[_-]?id|phone|email)$/i;
const DATE_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const DMY_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const normDate = (raw?: string): string => {
  const s = (raw ?? "").trim();
  const dmy = DMY_RE.exec(s);
  return DATE_ISO_RE.test(s) ? s : (dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : s);
};
const pickStr = (objs: readonly unknown[], keys: readonly string[]): string => {
  for (const o of objs) if (isRec(o)) for (const k of keys) if (typeof o[k] === "string" && o[k].trim()) return o[k].trim();
  return "";
};
const pickNum = (objs: readonly unknown[], keys: readonly string[]): number | null => {
  for (const o of objs) if (isRec(o)) for (const k of keys) {
    const v = o[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() && Number.isFinite(Number(v.trim()))) return Number(v.trim());
  }
  return null;
};
const replaceItem = (items: readonly BatchModuleState[], next: BatchModuleState): readonly BatchModuleState[] =>
  items.map((it) => (it.moduleId === next.moduleId ? next : it));

/** Creates the initial queued state across all 6 batch modules. */
export function createInitialBatchState(): BatchRunState {
  return { status: "IDLE", items: BATCH_SUMMARY_MODULES.map((moduleId) => ({ moduleId, status: "Queued" })) };
}

function collectForbiddenNames(value: unknown, out: Set<string>, depth = 0): void {
  if (depth > 8 || value === null || value === undefined || typeof value !== "object") return;
  if (Array.isArray(value)) { for (const x of value) collectForbiddenNames(x, out, depth + 1); return; }
  for (const [k, v] of Object.entries(value)) {
    if (NAME_KEY_RE.test(k) && typeof v === "string") {
      const full = v.trim();
      if (full.length >= 2 && full.toLowerCase() !== "client") out.add(full);
      for (const tok of full.split(/\s+/)) if (tok.length >= 3 && tok.toLowerCase() !== "client") out.add(tok);
    } else collectForbiddenNames(v, out, depth + 1);
  }
}

function scrubNames(text: string, input: ExportBundleInput | null | undefined): string {
  const names = new Set<string>();
  collectForbiddenNames(input, names);
  let clean = text;
  for (const n of [...names].sort((a, b) => b.length - a.length)) {
    clean = clean.replace(new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), "[redacted]");
  }
  return clean;
}

function resolveBirthSig(input: ExportBundleInput | null | undefined): ChartBirthSignature {
  const sources: readonly unknown[] = [input?.client, input?.activeClient, input?.chart?.input, input];
  const birthDateIso = normDate(pickStr(sources, ["birthDateIso", "dob", "dateOfBirth"]));
  const birthTimeLocal = pickStr(sources, ["birthTimeLocal", "tob", "timeOfBirth"]);
  const latitudeDeg = pickNum(sources, ["latitudeDeg", "lat", "latitude"]);
  const longitudeDeg = pickNum(sources, ["longitudeDeg", "lon", "lng", "longitude"]);
  const timezoneOffsetMinutes = pickNum(sources, ["timezoneOffsetMinutes", "tzOffsetMinutes", "tzOffset"]) ?? 330;
  const tobUnknown = Boolean(input?.client?.birthTimeApproximate ?? input?.activeClient?.birthTimeApproximate ?? input?.chart?.input?.birthTimeApproximate);
  const ayanamsha = input?.chart?.badge.ayanamsha ?? input?.chart?.input.ayanamsha ?? "Lahiri";
  return { birthDateIso, birthTimeLocal, latitudeDeg, longitudeDeg, timezoneOffsetMinutes, ayanamsha, tobUnknown };
}

function checkPrerequisite(mod: BatchSummaryModuleId, input: ExportBundleInput | null | undefined, evalDate: string, lang: Language): string | null {
  if (!input) return "Client data not available.";
  const sig = resolveBirthSig(input);
  const hasPlace = Boolean(pickStr([input.client, input.activeClient, input.chart?.input, input], ["placeLabel", "place", "birthPlace", "city"]));
  if (mod === "kundali-chart") return input.chart ? null : "Chart not computed yet.";
  if (mod === "marriage-match") return (input.milanMatches?.length ?? 0) > 0 ? null : "No marriage matches added yet.";
  if (mod === "family-reading") return (input.kutumbaMembers?.length ?? 0) > 0 ? null : "No family members saved yet.";
  if (mod === "numerology") return DATE_ISO_RE.test(sig.birthDateIso) ? null : "Birth date required for numerology.";
  if (mod === "panchang-muhurta") return hasPlace || (sig.latitudeDeg !== null && sig.longitudeDeg !== null) || Boolean(input.chart) ? null : "Location required for Panchang & Muhurta.";
  return buildExportBundle(input, evalDate, lang).ok ? null : "Complete birth details required for export dossier.";
}

/** Builds a deterministic, name-free, person-specific cache key aligned with AiSummariesPage & PrintReportSheet. */
export function buildBatchCacheKeyInput(
  mod: BatchSummaryModuleId, input: ExportBundleInput | null | undefined,
  evalDate: string, lang: Language, provider: string, model: string,
): AiSummaryCacheKeyInput {
  const sig = resolveBirthSig(input);
  const place = pickStr([input?.client, input?.activeClient, input?.chart?.input, input], ["placeLabel", "place", "birthPlace", "city"]);
  const secMap: Record<BatchSummaryModuleId, string> = {
    "kundali-chart": place || "natal", "marriage-match": "match", "family-reading": `members-${input?.kutumbaMembers?.length ?? 0}`,
    "numerology": sig.birthDateIso || "dob", "panchang-muhurta": place || "daily", "vault-export": "export",
  };
  return { module: CACHE_MODULE_MAP[mod], primaryId: input?.chart?.chartId || "primary", secondaryId: secMap[mod], chartSignature: sig, scoreOrDate: evalDate, language: lang, provider, model };
}

/** Composes a strictly name-free, locale-locked prompt for a single batch module. */
export function buildBatchModulePrompt(
  mod: BatchSummaryModuleId, input: ExportBundleInput | null | undefined, evalDate: string, lang: Language,
): string {
  const body = input ? hydrateJyotishPrompt(input, evalDate, lang) : serializeJyotishContextJson(input, evalDate, lang);
  return scrubNames(`${BATCH_MODULE_PREFIXES[mod]}\n\n${body}\n\n${getLocaleLockDirective(lang)}\nProvide a concise plain-language summary.`, input);
}

interface ItemExecCtx {
  readonly opts: BatchRunOptions; readonly lang: Language; readonly evalDate: string;
  readonly provider: NonNullable<ReturnType<typeof getActiveByokConfig>["provider"]>;
  readonly endpoint: string; readonly apiKey?: string; readonly models?: readonly string[];
}

async function runSingleBatchItem(
  modId: BatchSummaryModuleId, activeModel: string, ctx: ItemExecCtx,
): Promise<{ readonly item: BatchModuleState; readonly modelId: string }> {
  const res = await generateLlmInsight({
    config: { provider: ctx.provider, ...(ctx.opts.storage !== undefined ? { storage: ctx.opts.storage } : {}), ...(activeModel ? { model: activeModel, discoveredModel: activeModel } : {}), ...(ctx.models?.length ? { discoveredModels: ctx.models } : {}), endpointUrl: ctx.endpoint, ...(ctx.apiKey ? { apiKey: ctx.apiKey } : {}) },
    userPrompt: buildBatchModulePrompt(modId, ctx.opts.clientJson, ctx.evalDate, ctx.lang),
    language: ctx.lang, ...(ctx.opts.signal ? { signal: ctx.opts.signal } : {}),
    ...(ctx.opts.delayFn ? { delayFn: ctx.opts.delayFn } : {}), ...(ctx.opts.randomFn ? { randomFn: ctx.opts.randomFn } : {}),
  }, ctx.opts.fetchFn);
  if (res.status !== "SUCCESS") {
    const msg = res.status === "FAILURE" ? res.error.message : "Request did not complete.";
    return { item: { moduleId: modId, status: "Error", message: msg }, modelId: activeModel };
  }
  const entry = writeCachedAiSummary(buildBatchCacheKeyInput(modId, ctx.opts.clientJson, ctx.evalDate, ctx.lang, ctx.provider, res.data.modelId), res.data.content, ctx.opts.sessionStorage);
  notifyAiSummaryCacheUpdated();
  return { item: { moduleId: modId, status: "Done", modelId: res.data.modelId, ...(entry ? { cacheKey: entry.key } : {}) }, modelId: res.data.modelId };
}

/** Executes all 6 AI summary modules strictly sequentially with retry/fallback and immediate cache sync. */
export async function runBatchAiSummaries(opts: BatchRunOptions): Promise<BatchRunState> {
  const lang: Language = opts.language ?? opts.clientJson?.language ?? opts.clientJson?.chart?.input.language ?? "en";
  const evalDate = normDate(opts.activeDate ?? opts.clientJson?.activeDate) || new Date().toISOString().slice(0, 10);
  const shared = getActiveByokConfig(opts.storage);
  let items: readonly BatchModuleState[] = createInitialBatchState().items;
  if (!isByokConfigured(shared) || !shared.provider) {
    const failed: BatchRunState = { status: "FAILURE", items, errorMessage: "Update your API key or endpoint before generating summaries.", failedAtIso: new Date().toISOString() };
    opts.onProgress?.(failed);
    return failed;
  }
  const ctx: ItemExecCtx = {
    opts, lang, evalDate, provider: shared.provider,
    endpoint: (shared.endpoint ?? shared.endpointUrl ?? shared.baseUrl ?? LLM_PROVIDERS[shared.provider].defaultEndpoint).trim(),
    ...(shared.apiKey ? { apiKey: shared.apiKey } : {}), ...(shared.discoveredModels?.length ? { models: shared.discoveredModels } : {}),
  };
  let activeModel = (shared.discoveredModel ?? shared.modelId ?? "").trim();
  opts.onProgress?.({ status: "PROCESSING", items, currentModuleId: BATCH_SUMMARY_MODULES[0] });
  for (const modId of BATCH_SUMMARY_MODULES) {
    if (opts.signal?.aborted) break;
    const skip = checkPrerequisite(modId, opts.clientJson, evalDate, lang);
    if (skip) { items = replaceItem(items, { moduleId: modId, status: "Skipped", message: skip }); opts.onProgress?.({ status: "PROCESSING", items, currentModuleId: modId }); continue; }
    items = replaceItem(items, { moduleId: modId, status: "Generating" });
    opts.onProgress?.({ status: "PROCESSING", items, currentModuleId: modId });
    const out = await runSingleBatchItem(modId, activeModel, ctx);
    activeModel = out.modelId;
    items = replaceItem(items, out.item);
    opts.onProgress?.({ status: "PROCESSING", items, currentModuleId: modId });
  }
  const doneState: BatchRunState = { status: "SUCCESS", items, completedAtIso: new Date().toISOString() };
  opts.onProgress?.(doneState);
  return doneState;
}
