/** Deterministic `sessionStorage` AI summary cache keyed by module, IDs, score/date, provider, and model. */

export const AI_SUMMARY_CACHE_PREFIX = "taraYantra.aiSummary.v1:" as const;
const MAX_CACHE_CONTENT_CHARS = 32_000;
const MAX_KEY_SEGMENT_CHARS = 96;

export interface SessionStorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export interface AiSummaryCacheKeyInput {
  readonly module: string;
  readonly primaryId: string;
  readonly secondaryId?: string;
  readonly scoreOrDate: string | number;
  readonly provider: string;
  readonly model: string;
}
export interface AiSummaryCacheEntry {
  readonly key: string;
  readonly content: string;
  readonly provider: string;
  readonly model: string;
  readonly cachedAtIso: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const defaultSessionStorage = (): SessionStorageLike | null => {
  try { return typeof window !== "undefined" ? window.sessionStorage : null; } catch { return null; }
};
const normalizeSegment = (value: string | number | undefined): string =>
  (value === undefined ? "" : String(value)).trim().toLowerCase().replace(/[\r\n\t|]+/g, "_").replace(/\s+/g, "-").slice(0, MAX_KEY_SEGMENT_CHARS);

/** Builds a deterministic cache key across module, entities, score/date, and model. */
export function buildAiSummaryCacheKey(input: AiSummaryCacheKeyInput): string {
  const parts = [
    normalizeSegment(input.module) || "general",
    normalizeSegment(input.primaryId) || "none",
    normalizeSegment(input.secondaryId) || "-",
    normalizeSegment(input.scoreOrDate) || "-",
    normalizeSegment(input.provider) || "unknown",
    normalizeSegment(input.model) || "default",
  ];
  return `${AI_SUMMARY_CACHE_PREFIX}${parts.join("|")}`;
}

function parseEntry(raw: string, expectedKey: string): AiSummaryCacheEntry | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const { key, content, provider, model, cachedAtIso } = parsed;
    if (
      typeof key !== "string" || key !== expectedKey ||
      typeof content !== "string" || content.trim().length === 0 ||
      typeof provider !== "string" || typeof model !== "string" || typeof cachedAtIso !== "string"
    ) return null;
    return { key, content, provider, model, cachedAtIso };
  } catch { return null; }
}

/** Reads a validated cached AI summary entry, removing corrupt records cleanly. */
export function readCachedAiSummary(
  input: AiSummaryCacheKeyInput,
  storage: SessionStorageLike | null = defaultSessionStorage(),
): AiSummaryCacheEntry | null {
  if (!storage) return null;
  const key = buildAiSummaryCacheKey(input);
  let raw: string | null = null;
  try { raw = storage.getItem(key); } catch { return null; }
  if (!raw) return null;
  const entry = parseEntry(raw, key);
  if (!entry) {
    try { storage.removeItem(key); } catch { /* Restricted mode. */ }
    return null;
  }
  return entry;
}

/** Writes a bounded AI summary entry into `sessionStorage`. */
export function writeCachedAiSummary(
  input: AiSummaryCacheKeyInput,
  content: string,
  storage: SessionStorageLike | null = defaultSessionStorage(),
): AiSummaryCacheEntry | null {
  if (!storage) return null;
  const clean = content.trim().slice(0, MAX_CACHE_CONTENT_CHARS);
  if (clean.length === 0) return null;
  const entry: AiSummaryCacheEntry = {
    key: buildAiSummaryCacheKey(input),
    content: clean,
    provider: normalizeSegment(input.provider) || "unknown",
    model: input.model.trim() || "default",
    cachedAtIso: new Date().toISOString(),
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
