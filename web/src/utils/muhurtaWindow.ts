/**
 * Deterministic Muhurta scan window arithmetic (`-60d`, `+60d`, `+1y` clamped to 5 years).
 * Pure TypeScript using UTC day math and `formatDDMMYYYY` (zero timezone drift, zero DOM/IO).
 */
import { formatDDMMYYYY } from "./dateFormat";

export const MUHURTA_WINDOW_DAYS = 60 as const;
export const MUHURTA_STEP_DAYS = 60 as const;
export const MUHURTA_YEAR_STEP_DAYS = 365 as const;
export const MUHURTA_MAX_HORIZON_YEARS = 5 as const;
export const MUHURTA_MAX_HORIZON_DAYS = MUHURTA_MAX_HORIZON_YEARS * MUHURTA_YEAR_STEP_DAYS;
export const DEFAULT_MUHURTA_BASELINE_ISO = "2026-12-29" as const;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export interface MuhurtaWindowState {
  readonly baselineDateIso: string;
  readonly startDateIso: string;
  readonly endDateIso: string;
  readonly horizonStartIso: string;
  readonly horizonEndIso: string;
  readonly maxStartDateIso: string;
  readonly windowDays: number;
  readonly offsetDays: number;
  readonly displayStart: string;
  readonly displayEnd: string;
  readonly displayRange: string;
  readonly displayHorizonEnd: string;
  readonly isAtMinBound: boolean;
  readonly isAtMaxBound: boolean;
  readonly canStepBack: boolean;
  readonly canStepForward: boolean;
  readonly clampedMin: boolean;
  readonly clampedMax: boolean;
}

function parseIsoUtcMs(iso: string): number | null {
  const match = ISO_DATE_RE.exec(iso.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!Number.isInteger(y) || y < 1 || y > 9999 || m < 1 || m > 12 || d < 1 || d > 31) {
    return null;
  }
  const ms = Date.UTC(y, m - 1, d);
  const dt = new Date(ms);
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
    ? ms
    : null;
}

function utcMsToIso(ms: number): string {
  const dt = new Date(ms);
  const y = String(dt.getUTCFullYear()).padStart(4, "0");
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeBaseline(raw: string): string {
  return isValidIsoDate(raw) ? raw.trim() : DEFAULT_MUHURTA_BASELINE_ISO;
}

/** Returns `true` when `iso` is a valid strict `YYYY-MM-DD` Gregorian calendar date. */
export function isValidIsoDate(iso: string): boolean {
  return parseIsoUtcMs(iso) !== null;
}

/** Adds an integer day offset to an ISO `YYYY-MM-DD` date in pure UTC (no DST drift). */
export function addUtcDays(isoDate: string, deltaDays: number): string {
  const baseMs = parseIsoUtcMs(isoDate) ?? parseIsoUtcMs(DEFAULT_MUHURTA_BASELINE_ISO) ?? 0;
  return utcMsToIso(baseMs + Math.trunc(deltaDays) * MS_PER_DAY);
}

/** Returns the signed whole-day difference (`toIso - fromIso`) in pure UTC. */
export function diffUtcDays(fromIso: string, toIso: string): number {
  const a = parseIsoUtcMs(fromIso) ?? 0;
  const b = parseIsoUtcMs(toIso) ?? 0;
  return Math.round((b - a) / MS_PER_DAY);
}

/** Formats a Muhurta scan window's active range as `DD/MM/YYYY – DD/MM/YYYY`. */
export function formatMuhurtaRange(
  window: Pick<MuhurtaWindowState, "startDateIso" | "endDateIso">,
): string {
  return `${formatDDMMYYYY(window.startDateIso)} – ${formatDDMMYYYY(window.endDateIso)}`;
}

function buildWindowState(
  baselineIso: string,
  rawStartIso: string,
  windowDays: number,
): MuhurtaWindowState {
  const days = Math.max(1, Math.min(MUHURTA_MAX_HORIZON_DAYS, Math.trunc(windowDays)));
  const spanOffset = days - 1;
  const horizonEndIso = addUtcDays(baselineIso, MUHURTA_MAX_HORIZON_DAYS);
  const maxStartDateIso = addUtcDays(horizonEndIso, -spanOffset);
  const rawOffset = diffUtcDays(baselineIso, rawStartIso);
  const maxOffset = MUHURTA_MAX_HORIZON_DAYS - spanOffset;
  const offsetDays = Math.max(0, Math.min(maxOffset, rawOffset));
  const startDateIso = addUtcDays(baselineIso, offsetDays);
  const endDateIso = addUtcDays(startDateIso, spanOffset);
  const displayStart = formatDDMMYYYY(startDateIso);
  const displayEnd = formatDDMMYYYY(endDateIso);
  const isAtMinBound = offsetDays === 0;
  const isAtMaxBound = offsetDays === maxOffset;

  return {
    baselineDateIso: baselineIso, startDateIso, endDateIso, horizonStartIso: baselineIso,
    horizonEndIso, maxStartDateIso, windowDays: days, offsetDays, displayStart, displayEnd,
    displayRange: `${displayStart} – ${displayEnd}`,
    displayHorizonEnd: formatDDMMYYYY(horizonEndIso),
    isAtMinBound, isAtMaxBound, canStepBack: !isAtMinBound, canStepForward: !isAtMaxBound,
    clampedMin: rawOffset < 0, clampedMax: rawOffset > maxOffset,
  };
}

/** Creates a clamped Muhurta scan window anchored to `baselineDateIso` (`5-year` ceiling). */
export function createMuhurtaWindow(
  baselineDateIso: string,
  startDateIso?: string,
  windowDays: number = MUHURTA_WINDOW_DAYS,
): MuhurtaWindowState {
  const baseline = normalizeBaseline(baselineDateIso);
  const rawStart = startDateIso && isValidIsoDate(startDateIso) ? startDateIso.trim() : baseline;
  return buildWindowState(baseline, rawStart, windowDays);
}

/** Shifts a Muhurta scan window by `deltaDays`, clamping strictly to `[baseline, baseline + 5y]`. */
export function shiftMuhurtaWindow(
  current: MuhurtaWindowState,
  deltaDays: number,
): MuhurtaWindowState {
  const candidateStart = addUtcDays(current.startDateIso, deltaDays);
  return buildWindowState(current.baselineDateIso, candidateStart, current.windowDays);
}

/** Moves the active scan window backward by 60 days, clamped at the baseline start date. */
export function shiftMuhurtaPrevious60(current: MuhurtaWindowState): MuhurtaWindowState {
  return shiftMuhurtaWindow(current, -MUHURTA_STEP_DAYS);
}

/** Moves the active scan window forward by 60 days, clamped at the 5-year horizon ceiling. */
export function shiftMuhurtaNext60(current: MuhurtaWindowState): MuhurtaWindowState {
  return shiftMuhurtaWindow(current, MUHURTA_STEP_DAYS);
}

/** Moves the active scan window forward by 1 year (365 days), clamped at the 5-year ceiling. */
export function shiftMuhurtaNextYear(current: MuhurtaWindowState): MuhurtaWindowState {
  return shiftMuhurtaWindow(current, MUHURTA_YEAR_STEP_DAYS);
}
