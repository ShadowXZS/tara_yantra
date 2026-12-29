/** Deterministic, name-free `sessionStorage` AI summary cache keyed by chart signature hash, module/item, date, language, and custom prefix hash. */
import type { ChartOutput, Language } from "../types/contracts";

export const AI_SUMMARY_CACHE_PREFIX = "taraYantra.aiSummary.v2:" as const;
const MAX_CACHE_CONTENT_CHARS = 32_000;
const MAX_KEY_SEGMENT_CHARS = 96;

export interface SessionStorageLike { readonly length: number; key(index: number): string | null; getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void; }
/** Strictly name-free birth/chart signature used to isolate cache entries per person without leaking PII. */
export interface ChartBirthSignature {
  readonly birthDateIso: string; readonly birthTimeLocal: string; readonly latitudeDeg: number | null; readonly longitudeDeg: number | null;
  readonly timezoneOffsetMinutes: number; readonly ayanamsha?: string; readonly lagnaSignIndex?: number | null;
  readonly moonSignIndex?: number | null; readonly moonNakshatraIndex?: number | null; readonly moonPada?: number | null; readonly tobUnknown?: boolean;
}
/** Builds a canonical name-free birth & chart signature from a live computed `ChartOutput`. */
export function buildChartBirthSignature(chart: ChartOutput): ChartBirthSignature {
  const moon = chart.grahas.find((g) => g.graha === "Moon");
  const ascSign = Math.floor((((chart.ascendantDeg % 360) + 360) % 360) / 30);
  return {
    birthDateIso: chart.input.birthDateIso, birthTimeLocal: chart.input.birthTimeLocal,
    latitudeDeg: chart.input.latitudeDeg, longitudeDeg: chart.input.longitudeDeg,
    timezoneOffsetMinutes: chart.input.timezoneOffsetMinutes, ayanamsha: chart.badge.ayanamsha,
    lagnaSignIndex: chart.input.birthTimeApproximate ? null : ascSign,
    moonSignIndex: moon?.signIndex ?? null, moonNakshatraIndex: moon?.nakshatraIndex ?? null,
    moonPada: moon?.pada ?? null, tobUnknown: chart.input.birthTimeApproximate,
  };
}
export interface AiSummaryCacheKeyInput {
  readonly module: string; readonly itemId?: string; readonly primaryId: string; readonly secondaryId?: string;
  readonly chartSignature?: ChartBirthSignature; readonly secondarySignature?: string; readonly scoreOrDate: string | number;
  readonly language?: Language; readonly customPrefix?: string; readonly provider: string; readonly model: string;
}
export interface AiSummaryCacheEntry { readonly key: string; readonly content: string; readonly provider: string; readonly model: string; readonly cachedAtIso: string; }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const defaultSessionStorage = (): SessionStorageLike | null => { try { return typeof window !== "undefined" ? window.sessionStorage : null; } catch { return null; } };
const normalizeSeg = (value: string | number | undefined): string =>
  (value === undefined ? "" : String(value)).trim().toLowerCase().replace(/[\r\n\t|]+/g, "_").replace(/\s+/g, "-").slice(0, MAX_KEY_SEGMENT_CHARS);

function fnv1aHex(seed: number, text: string): string {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i += 1) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
const dualHash = (text: string): string => `${fnv1aHex(0x811c9dc5, text)}${fnv1aHex(0x01000193, `ty:${text}`)}`;

function serializeSignature(sig: ChartBirthSignature | string): string {
  if (typeof sig === "string") return normalizeSeg(sig) || "none";
  const lat = sig.latitudeDeg !== null && Number.isFinite(sig.latitudeDeg) ? sig.latitudeDeg.toFixed(4) : "na";
  const lon = sig.longitudeDeg !== null && Number.isFinite(sig.longitudeDeg) ? sig.longitudeDeg.toFixed(4) : "na";
  return [
    normalizeSeg(sig.birthDateIso), sig.tobUnknown ? "tob-unknown" : normalizeSeg(sig.birthTimeLocal),
    lat, lon, String(Math.trunc(sig.timezoneOffsetMinutes)), normalizeSeg(sig.ayanamsha ?? "lahiri"),
    String(sig.lagnaSignIndex ?? "na"), String(sig.moonSignIndex ?? "na"),
    String(sig.moonNakshatraIndex ?? "na"), String(sig.moonPada ?? "na"),
  ].join(":");
}
/** Computes a deterministic, collision-resistant 64-bit hex hash containing zero personal names. */
export const hashChartSignature = (sig: ChartBirthSignature | string): string => dualHash(serializeSignature(sig));
/** Computes a deterministic 64-bit hex hash of a custom personal prompt prefix (returns `"default"` when empty). */
export function hashCustomPrefix(customPrefix?: string): string {
  const clean = (customPrefix ?? "").trim();
  return clean.length === 0 ? "default" : dualHash(`cp:${clean}`);
}
/** Builds a deterministic, name-free cache key isolated by chart signature, module/item, date, language, custom prefix hash, and model. */
export function buildAiSummaryCacheKey(input: AiSummaryCacheKeyInput): string {
  const sigHash = input.chartSignature ? hashChartSignature(input.chartSignature) : hashChartSignature(input.primaryId);
  const secHash = input.secondarySignature ? hashChartSignature(input.secondarySignature) : input.secondaryId ? hashChartSignature(input.secondaryId) : "-";
  const parts = [
    normalizeSeg(input.module) || "general", normalizeSeg(input.itemId) || "default",
    sigHash, secHash, normalizeSeg(input.scoreOrDate) || "-", normalizeSeg(input.language ?? "en"),
    hashCustomPrefix(input.customPrefix), normalizeSeg(input.provider) || "unknown", normalizeSeg(input.model) || "default",
  ];
  return `${AI_SUMMARY_CACHE_PREFIX}${parts.join("|")}`;
}
function parseEntry(raw: string, expectedKey: string): AiSummaryCacheEntry | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const { key, content, provider, model, cachedAtIso } = parsed;
    if (typeof key !== "string" || key !== expectedKey || typeof content !== "string" || content.trim().length === 0 || typeof provider !== "string" || typeof model !== "string" || typeof cachedAtIso !== "string") return null;
    return { key, content, provider, model, cachedAtIso };
  } catch { return null; }
}
/** Reads a validated cached AI summary entry, removing corrupt records cleanly. */
export function readCachedAiSummary(input: AiSummaryCacheKeyInput, storage: SessionStorageLike | null = defaultSessionStorage()): AiSummaryCacheEntry | null {
  if (!storage) return null;
  const key = buildAiSummaryCacheKey(input);
  let raw: string | null = null;
  try { raw = storage.getItem(key); } catch { return null; }
  if (!raw) return null;
  const entry = parseEntry(raw, key);
  if (!entry) { try { storage.removeItem(key); } catch { /* Restricted mode. */ } return null; }
  return entry;
}
/** Writes a bounded AI summary entry into `sessionStorage`. */
export function writeCachedAiSummary(input: AiSummaryCacheKeyInput, content: string, storage: SessionStorageLike | null = defaultSessionStorage()): AiSummaryCacheEntry | null {
  if (!storage) return null;
  const clean = content.trim().slice(0, MAX_CACHE_CONTENT_CHARS);
  if (clean.length === 0) return null;
  const entry: AiSummaryCacheEntry = {
    key: buildAiSummaryCacheKey(input), content: clean,
    provider: normalizeSeg(input.provider) || "unknown",
    model: input.model.trim() || "default", cachedAtIso: new Date().toISOString(),
  };
  try { storage.setItem(entry.key, JSON.stringify(entry)); return entry; } catch { return null; }
}
/** Clears only Tara Yantra AI summary cache keys without touching unrelated session state. */
export function clearAiSummaryCache(storage: SessionStorageLike | null = defaultSessionStorage()): number {
  if (!storage) return 0;
  const toRemove: string[] = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(AI_SUMMARY_CACHE_PREFIX)) toRemove.push(key);
    }
    for (const key of toRemove) storage.removeItem(key);
    return toRemove.length;
  } catch { return 0; }
}
