/** Global `localStorage`-persisted chart preferences & pure Sandhi/Node evaluators (<= 150 LOC). */
import type { Ayanamsha, ChartOutput, HouseSystem, NodeMode } from "../types/contracts";
import type { StorageLike } from "../storage/localPrefs";
import { normalizeDeg360 } from "../utils/clientNormalize";

export type ChartOrientation = "south" | "north";
export type ChartModePref = "natal" | "gochara";
export interface ChartPreferences {
  readonly layout: ChartOrientation;
  readonly mode: ChartModePref;
  readonly ayanamsha: Ayanamsha;
  readonly nodeMode: NodeMode;
  readonly houseSystem: HouseSystem;
}
export type SandhiSubject = "Lagna" | "Saturn" | "Jupiter" | "Mars";
export interface SandhiBadgeItem {
  readonly subject: SandhiSubject;
  readonly degreeInSign: number;
  readonly orbDegrees: number;
  readonly edge: "Start" | "End";
}
export interface NodeStationItem {
  readonly graha: "Rahu" | "Ketu";
  readonly speedDegPerDay: number;
  readonly status: "Direct" | "Stationary";
}

export const CHART_PREFERENCES_STORAGE_KEY = "taraYantra.v1.chartPreferences" as const;
export const DEFAULT_CHART_PREFERENCES: ChartPreferences = {
  layout: "south",
  mode: "natal",
  ayanamsha: "Lahiri",
  nodeMode: "TrueNode",
  houseSystem: "Sripati",
};

const VALID_LAYOUTS: readonly ChartOrientation[] = ["south", "north"];
const VALID_MODES: readonly ChartModePref[] = ["natal", "gochara"];
const VALID_AYANAMSHAS: readonly Ayanamsha[] = ["Lahiri", "Kp", "Raman"];
const VALID_NODES: readonly NodeMode[] = ["MeanNode", "TrueNode"];
const VALID_HOUSES: readonly HouseSystem[] = ["WholeSign", "Sripati", "Placidus"];
const SANDHI_GRAHAS: readonly SandhiSubject[] = ["Saturn", "Jupiter", "Mars"];
const SANDHI_WINDOW_DEG = 2.5;

const prefListeners = new Set<() => void>();
let prefRevision = 0;

const defaultStorage = (): StorageLike | null => {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
};
const isOneOf = <T extends string>(val: unknown, list: readonly T[]): val is T =>
  typeof val === "string" && list.some((item) => item === val);
const notify = (): void => {
  prefRevision += 1;
  for (const listener of prefListeners) listener();
};

export const getChartPreferencesRevision = (): number => prefRevision;

export function parseChartPreferences(raw: unknown): ChartPreferences {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return DEFAULT_CHART_PREFERENCES;
  const r = raw as Record<string, unknown>;
  return {
    layout: isOneOf(r["layout"], VALID_LAYOUTS) ? r["layout"] : DEFAULT_CHART_PREFERENCES.layout,
    mode: isOneOf(r["mode"], VALID_MODES) ? r["mode"] : DEFAULT_CHART_PREFERENCES.mode,
    ayanamsha: isOneOf(r["ayanamsha"], VALID_AYANAMSHAS) ? r["ayanamsha"] : DEFAULT_CHART_PREFERENCES.ayanamsha,
    nodeMode: isOneOf(r["nodeMode"], VALID_NODES) ? r["nodeMode"] : DEFAULT_CHART_PREFERENCES.nodeMode,
    houseSystem: isOneOf(r["houseSystem"], VALID_HOUSES) ? r["houseSystem"] : DEFAULT_CHART_PREFERENCES.houseSystem,
  };
}

export function loadChartPreferences(storage: StorageLike | null = defaultStorage()): ChartPreferences {
  if (!storage) return DEFAULT_CHART_PREFERENCES;
  try {
    const raw = storage.getItem(CHART_PREFERENCES_STORAGE_KEY);
    return raw ? parseChartPreferences(JSON.parse(raw)) : DEFAULT_CHART_PREFERENCES;
  } catch { return DEFAULT_CHART_PREFERENCES; }
}

export function saveChartPreferences(prefs: ChartPreferences, storage: StorageLike | null = defaultStorage()): ChartPreferences {
  const safe = parseChartPreferences(prefs);
  if (storage) { try { storage.setItem(CHART_PREFERENCES_STORAGE_KEY, JSON.stringify(safe)); } catch { /* Ignore quota. */ } }
  notify(); return safe;
}
export const updateChartPreferences = (patch: Partial<ChartPreferences>, storage: StorageLike | null = defaultStorage()): ChartPreferences => saveChartPreferences({ ...loadChartPreferences(storage), ...patch }, storage);
export const setChartLayoutPreference = (layout: ChartOrientation, storage: StorageLike | null = defaultStorage()): ChartPreferences => updateChartPreferences({ layout }, storage);
export const setChartModePreference = (mode: ChartModePref, storage: StorageLike | null = defaultStorage()): ChartPreferences => updateChartPreferences({ mode }, storage);
export function resetChartPreferences(storage: StorageLike | null = defaultStorage()): ChartPreferences {
  if (storage) { try { storage.removeItem(CHART_PREFERENCES_STORAGE_KEY); } catch { /* Ignore. */ } }
  notify(); return DEFAULT_CHART_PREFERENCES;
}

export function subscribeChartPreferences(listener: () => void): () => void {
  prefListeners.add(listener);
  const onStorage = (ev: StorageEvent): void => {
    if (ev.key === null || ev.key === CHART_PREFERENCES_STORAGE_KEY) { prefRevision += 1; listener(); }
  };
  const hasWin = typeof window !== "undefined" && typeof window.addEventListener === "function";
  if (hasWin) window.addEventListener("storage", onStorage);
  return () => {
    prefListeners.delete(listener);
    if (hasWin) window.removeEventListener("storage", onStorage);
  };
}

function checkSandhiDeg(subject: SandhiSubject, longitudeDeg: number): SandhiBadgeItem | null {
  const deg = normalizeDeg360(longitudeDeg) % 30;
  if (deg <= SANDHI_WINDOW_DEG) return { subject, degreeInSign: deg, orbDegrees: deg, edge: "Start" };
  if (deg >= 30 - SANDHI_WINDOW_DEG) return { subject, degreeInSign: deg, orbDegrees: 30 - deg, edge: "End" };
  return null;
}

/** Flags 0°00'–2°30' or 27°30'–30°00' Sandhi on Lagna (if TOB known), Saturn, Jupiter, or Mars. */
export function evaluateSandhiAlerts(chart: ChartOutput): readonly SandhiBadgeItem[] {
  const items: SandhiBadgeItem[] = [];
  if (!chart.input.birthTimeApproximate && !chart.badge.birthTimeApproximate) {
    const lagna = checkSandhiDeg("Lagna", chart.ascendantDeg);
    if (lagna) items.push(lagna);
  }
  for (const subject of SANDHI_GRAHAS) {
    const hit = chart.grahas.find((g) => g.graha === subject);
    const item = hit ? checkSandhiDeg(subject, hit.longitudeDeg) : null;
    if (item) items.push(item);
  }
  return items;
}

/** Flags Rahu/Ketu direct (`speed > 0`) or stationary (`speed === 0`) motion. */
export function getDirectStationaryNodes(chart: ChartOutput): readonly NodeStationItem[] {
  const out: NodeStationItem[] = [];
  for (const graha of ["Rahu", "Ketu"] as const) {
    const flag = chart.nodeMotionFlags.find((f) => f.graha === graha);
    const speed = flag?.speedDegPerDay ?? chart.grahas.find((g) => g.graha === graha)?.speedDegPerDay;
    if (speed === undefined || speed < 0) continue;
    out.push({ graha, speedDegPerDay: speed, status: speed > 0 ? "Direct" : "Stationary" });
  }
  return out;
}
