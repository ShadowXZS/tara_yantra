/**
 * Unified multi-system Dasha catalog, on-demand WASM invocation, caching,
 * `DD/MM/YYYY` formatting, and strict `EN`/`KN`/`HI` localization helpers.
 */
import { getGrahaName, getRashiName, translate } from "../i18n/i18n";
import type {
  ChartOutput, DashaCategory, DomainError, GrahaId, Language,
  MultiDashaResult, MultiDashaSystemId, UnifiedDashaLevel, UnifiedDashaPeriod,
} from "../types/contracts";
import { formatDDMMYYYY, getLocalTodayIso } from "./dateFormat";
import { compute_multi_dasha } from "../wasm/pkg/jyotish_core";

export interface DashaCatalogEntry {
  readonly id: MultiDashaSystemId;
  readonly category: DashaCategory;
  readonly cycleYears: number;
  readonly maxDepth: number;
}

export type DashaInvokeOutcome =
  | { readonly ok: true; readonly result: MultiDashaResult }
  | { readonly ok: false; readonly error: DomainError };

export type MultiDashaInvoker = (request: {
  readonly system: MultiDashaSystemId;
  readonly chart: ChartOutput;
  readonly targetIsoDate: string;
  readonly depth: number;
}) => unknown;

export const DASHA_CATEGORIES: readonly DashaCategory[] = [
  "Nakshatra",
  "RashiJaimini",
  "KalachakraSpecial",
] as const;

export const DASHA_SYSTEM_CATALOG: readonly DashaCatalogEntry[] = [
  { id: "Vimshottari", category: "Nakshatra", cycleYears: 120, maxDepth: 5 },
  { id: "Ashtottari", category: "Nakshatra", cycleYears: 108, maxDepth: 3 },
  { id: "Yogini", category: "Nakshatra", cycleYears: 36, maxDepth: 3 },
  { id: "Shodashottari", category: "Nakshatra", cycleYears: 116, maxDepth: 3 },
  { id: "Dwadashottari", category: "Nakshatra", cycleYears: 112, maxDepth: 3 },
  { id: "Panchottari", category: "Nakshatra", cycleYears: 105, maxDepth: 3 },
  { id: "Shatabdi", category: "Nakshatra", cycleYears: 100, maxDepth: 3 },
  { id: "ChaturashitiSama", category: "Nakshatra", cycleYears: 84, maxDepth: 3 },
  { id: "DwisaptatiSama", category: "Nakshatra", cycleYears: 72, maxDepth: 3 },
  { id: "Chara", category: "RashiJaimini", cycleYears: 96, maxDepth: 3 },
  { id: "Narayana", category: "RashiJaimini", cycleYears: 96, maxDepth: 3 },
  { id: "Sthira", category: "RashiJaimini", cycleYears: 96, maxDepth: 3 },
  { id: "Mandooka", category: "RashiJaimini", cycleYears: 96, maxDepth: 3 },
  { id: "Shoola", category: "RashiJaimini", cycleYears: 108, maxDepth: 3 },
  { id: "NirayanaShoola", category: "RashiJaimini", cycleYears: 96, maxDepth: 3 },
  { id: "Drig", category: "RashiJaimini", cycleYears: 96, maxDepth: 3 },
  { id: "Trikona", category: "RashiJaimini", cycleYears: 96, maxDepth: 3 },
  { id: "Kalachakra", category: "KalachakraSpecial", cycleYears: 100, maxDepth: 3 },
  { id: "SudarshanaChakra", category: "KalachakraSpecial", cycleYears: 120, maxDepth: 3 },
] as const;

const YOGINI_IDS = new Set([
  "Mangala", "Pingala", "Dhanya", "Bhramari", "Bhadrika", "Ulka", "Siddha", "Sankata",
]);
const GRAHA_IDS = new Set<GrahaId>([
  "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu",
]);
const RESULT_CACHE = new Map<string, MultiDashaResult>();
const MAX_CACHE_ENTRIES = 48;

export function isMultiDashaSystemId(value: string): value is MultiDashaSystemId {
  return DASHA_SYSTEM_CATALOG.some((item) => item.id === value);
}

export function getDashaCatalogEntry(system: MultiDashaSystemId): DashaCatalogEntry {
  return DASHA_SYSTEM_CATALOG.find((item) => item.id === system) ?? DASHA_SYSTEM_CATALOG[0]!;
}

export function getDashaSystemsByCategory(category: DashaCategory): readonly DashaCatalogEntry[] {
  return DASHA_SYSTEM_CATALOG.filter((item) => item.category === category);
}

export function getDashaSystemLabel(system: MultiDashaSystemId, lang: Language): string {
  return translate(`dasha.systems.${system}`, lang);
}

export function getDashaCategoryLabel(category: DashaCategory, lang: Language): string {
  return translate(`dasha.categories.${category}`, lang);
}

export function getDashaLevelLabel(level: UnifiedDashaLevel, lang: Language): string {
  return translate(`dasha.levels.${level}`, lang);
}

export function getDashaIdentifierLabel(period: Pick<UnifiedDashaPeriod, "identifier" | "lord" | "signIndex">, lang: Language): string {
  if (YOGINI_IDS.has(period.identifier)) {
    return translate(`dasha.yoginis.${period.identifier}`, lang);
  }
  if (period.identifier.startsWith("Sign-") && period.signIndex !== undefined) {
    return getRashiName(period.signIndex, lang);
  }
  if (/^H(\d+)$/.test(period.identifier)) {
    const h = Number(period.identifier.slice(1));
    return translate("chart.houseLabel", lang, { house: h });
  }
  if (GRAHA_IDS.has(period.identifier as GrahaId)) {
    return getGrahaName(period.identifier as GrahaId, lang);
  }
  if (period.lord) {
    return getGrahaName(period.lord, lang);
  }
  return period.identifier;
}

export function formatDashaDateRange(period: {
  readonly startIso: string;
  readonly endIso: string;
  readonly startDisplay?: string;
  readonly endDisplay?: string;
}): string {
  const start = period.startDisplay && /^\d{2}\/\d{2}\/\d{4}$/.test(period.startDisplay)
    ? period.startDisplay
    : formatDDMMYYYY(period.startIso);
  const end = period.endDisplay && /^\d{2}\/\d{2}\/\d{4}$/.test(period.endDisplay)
    ? period.endDisplay
    : formatDDMMYYYY(period.endIso);
  return `${start} – ${end}`;
}

export function findActiveDashaPeriod(
  periods: readonly UnifiedDashaPeriod[],
  targetIsoDate: string,
): UnifiedDashaPeriod | null {
  const clean = targetIsoDate.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  for (const period of periods) {
    if (clean >= period.startIso && clean < period.endIso) return period;
  }
  return null;
}

export function clearDashaCache(): void {
  RESULT_CACHE.clear();
}

function buildCacheKey(
  system: MultiDashaSystemId,
  chart: ChartOutput,
  targetIsoDate: string,
  depth: number,
): string {
  const moonLon = chart.grahas.find((g) => g.graha === "Moon")?.longitudeDeg ?? 0;
  return `${system}|${chart.chartId}|${chart.input.birthDateIso}|${moonLon.toFixed(4)}|${targetIsoDate}|${depth}`;
}

function isMultiDashaResult(value: unknown): value is MultiDashaResult {
  if (typeof value !== "object" || value === null) return false;
  return "meta" in value && "mahadashas" in value && Array.isArray((value as MultiDashaResult).mahadashas);
}

function toDomainError(raw: unknown): DomainError {
  if (typeof raw === "object" && raw !== null && "code" in raw && "message" in raw) {
    const rec = raw as { readonly code: unknown; readonly message: unknown; readonly field?: unknown };
    if (typeof rec.code === "string" && typeof rec.message === "string") {
      return {
        code: rec.code as DomainError["code"],
        message: rec.message,
        ...(typeof rec.field === "string" ? { field: rec.field } : {}),
      };
    }
  }
  return {
    code: "InternalError",
    message: raw instanceof Error ? raw.message : "Unable to compute Dasha system.",
  };
}

function defaultWasmInvoker(request: {
  readonly system: MultiDashaSystemId;
  readonly chart: ChartOutput;
  readonly targetIsoDate: string;
  readonly depth: number;
}): unknown {
  const fn = compute_multi_dasha as unknown as ((req: unknown) => unknown) | undefined;
  if (typeof fn !== "function") {
    throw new Error("WASM multi-Dasha binding not yet built.");
  }
  return fn(request);
}

/**
 * Evaluates the requested Dasha system lazily on demand and memoizes by chart + date + depth.
 * Never throws across the UI boundary; returns a typed `DashaInvokeOutcome`.
 */
export function computeMultiDashaOnDemand(
  system: MultiDashaSystemId,
  chart: ChartOutput,
  targetIsoDate: string,
  depth = 2,
  invoker: MultiDashaInvoker = defaultWasmInvoker,
): DashaInvokeOutcome {
  const safeDepth = Math.min(3, Math.max(1, Math.trunc(depth)));
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(targetIsoDate.trim())
    ? targetIsoDate.trim()
    : getLocalTodayIso();
  const key = buildCacheKey(system, chart, cleanDate, safeDepth);
  const cached = RESULT_CACHE.get(key);
  if (cached) return { ok: true, result: cached };
  try {
    const raw = invoker({ system, chart, targetIsoDate: cleanDate, depth: safeDepth });
    if (!isMultiDashaResult(raw)) {
      return { ok: false, error: { code: "SerializationError", message: "Unexpected Dasha payload." } };
    }
    if (RESULT_CACHE.size >= MAX_CACHE_ENTRIES) {
      const oldest = RESULT_CACHE.keys().next().value;
      if (oldest !== undefined) RESULT_CACHE.delete(oldest);
    }
    RESULT_CACHE.set(key, raw);
    return { ok: true, result: raw };
  } catch (err) {
    return { ok: false, error: toDomainError(err) };
  }
}

export function getActiveDashaStackList(result: MultiDashaResult | null): readonly UnifiedDashaPeriod[] {
  const active = result?.active;
  if (!active) return [];
  const out: UnifiedDashaPeriod[] = [active.mahadasha];
  if (active.antardasha) out.push(active.antardasha);
  if (active.pratyantardasha) out.push(active.pratyantardasha);
  if (active.sookshma) out.push(active.sookshma);
  if (active.prana) out.push(active.prana);
  return out;
}
