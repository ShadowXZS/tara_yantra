/**
 * Deterministic `2026–2040` Time-Travel scrubber and boundary-jump logic.
 * Pure UTC calendar arithmetic: never reads `Date.now()` or local timezone offsets.
 */

export const MIN_TIME_TRAVEL_DATE = "2026-01-01" as const;
export const MAX_TIME_TRAVEL_DATE = "2040-12-31" as const;

export type TimeStepUnit = "day" | "week" | "month" | "year";
export type PlaybackStatus = "PAUSED" | "PLAYING";

export type TransitBoundaryKind =
  | "SATURN_SHIFT"
  | "JUPITER_SHIFT"
  | "FAMILY_DASHA_CHANGE"
  | "MD_CHANGE"
  | "AD_CHANGE"
  | "PD_CHANGE";

export interface BoundaryEvent {
  readonly kind: TransitBoundaryKind;
  readonly dateIso: string;
  readonly label: string;
  readonly memberId?: string;
}

export interface TimeTravelState {
  readonly cursorDateIso: string;
  readonly stepUnit: TimeStepUnit;
  readonly direction: 1 | -1;
  readonly playback: PlaybackStatus;
  readonly lastBoundaryLabel?: string;
}

interface DateParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function parseIsoDate(value: string): DateParts | null {
  const match = ISO_DATE_RE.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function formatIsoDate(year: number, month: number, day: number): string {
  const yyyy = String(year).padStart(4, "0");
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function toUtcMs(dateIso: string): number {
  const parts = parseIsoDate(dateIso);
  if (!parts) return toUtcMs(MIN_TIME_TRAVEL_DATE);
  return Date.UTC(parts.year, parts.month - 1, parts.day);
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isValidIsoDate(value: string): boolean {
  return parseIsoDate(value) !== null;
}

export function compareIsoDates(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function clampDateIso(dateIso: string): string {
  if (!isValidIsoDate(dateIso)) return MIN_TIME_TRAVEL_DATE;
  if (compareIsoDates(dateIso, MIN_TIME_TRAVEL_DATE) < 0) return MIN_TIME_TRAVEL_DATE;
  if (compareIsoDates(dateIso, MAX_TIME_TRAVEL_DATE) > 0) return MAX_TIME_TRAVEL_DATE;
  return dateIso;
}

export function addDaysIso(dateIso: string, deltaDays: number): string {
  const baseMs = toUtcMs(clampDateIso(dateIso));
  const next = new Date(baseMs + Math.trunc(deltaDays) * MS_PER_DAY);
  return clampDateIso(
    formatIsoDate(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()),
  );
}

export function addMonthsIso(dateIso: string, deltaMonths: number): string {
  const parts = parseIsoDate(clampDateIso(dateIso));
  if (!parts) return MIN_TIME_TRAVEL_DATE;
  const totalMonths = parts.year * 12 + (parts.month - 1) + Math.trunc(deltaMonths);
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12 + 12) % 12 + 1;
  const nextDay = Math.min(parts.day, daysInMonth(nextYear, nextMonth));
  return clampDateIso(formatIsoDate(nextYear, nextMonth, nextDay));
}

export function createInitialTimeTravelState(
  cursorDateIso: string = MIN_TIME_TRAVEL_DATE,
): TimeTravelState {
  return {
    cursorDateIso: clampDateIso(cursorDateIso),
    stepUnit: "day",
    direction: 1,
    playback: "PAUSED",
  };
}

export function setCursorDate(state: TimeTravelState, dateIso: string): TimeTravelState {
  const nextCursor = clampDateIso(dateIso);
  return {
    cursorDateIso: nextCursor,
    stepUnit: state.stepUnit,
    direction: state.direction,
    playback: state.playback,
  };
}

export function setStepUnit(state: TimeTravelState, stepUnit: TimeStepUnit): TimeTravelState {
  return { ...state, stepUnit };
}

export function setDirection(state: TimeTravelState, direction: 1 | -1): TimeTravelState {
  return { ...state, direction };
}

export function setPlayback(state: TimeTravelState, playback: PlaybackStatus): TimeTravelState {
  return { ...state, playback };
}

export function stepTimeTravel(
  state: TimeTravelState,
  delta: number,
  unitOverride?: TimeStepUnit,
): TimeTravelState {
  const unit = unitOverride ?? state.stepUnit;
  const step = Math.trunc(delta);
  if (step === 0) return state;
  let nextCursor = state.cursorDateIso;
  switch (unit) {
    case "day":
      nextCursor = addDaysIso(state.cursorDateIso, step);
      break;
    case "week":
      nextCursor = addDaysIso(state.cursorDateIso, step * 7);
      break;
    case "month":
      nextCursor = addMonthsIso(state.cursorDateIso, step);
      break;
    case "year":
      nextCursor = addMonthsIso(state.cursorDateIso, step * 12);
      break;
  }
  return {
    cursorDateIso: nextCursor,
    stepUnit: state.stepUnit,
    direction: step > 0 ? 1 : -1,
    playback: state.playback,
  };
}

export function tickTimeTravel(state: TimeTravelState): TimeTravelState {
  if (state.playback !== "PLAYING") return state;
  const next = stepTimeTravel(state, state.direction);
  if (next.cursorDateIso === state.cursorDateIso) {
    return { ...state, playback: "PAUSED" };
  }
  return next;
}

export function cursorToNormalizedProgress(dateIso: string): number {
  const minMs = toUtcMs(MIN_TIME_TRAVEL_DATE);
  const maxMs = toUtcMs(MAX_TIME_TRAVEL_DATE);
  const curMs = toUtcMs(clampDateIso(dateIso));
  return (curMs - minMs) / (maxMs - minMs);
}

export function normalizedProgressToCursor(ratio: number): string {
  const clampedRatio = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  const minMs = toUtcMs(MIN_TIME_TRAVEL_DATE);
  const maxMs = toUtcMs(MAX_TIME_TRAVEL_DATE);
  const totalDays = Math.round((maxMs - minMs) / MS_PER_DAY);
  return addDaysIso(MIN_TIME_TRAVEL_DATE, Math.round(clampedRatio * totalDays));
}

export function findNextBoundary(
  cursorDateIso: string,
  kind: TransitBoundaryKind,
  events: readonly BoundaryEvent[],
  direction: 1 | -1 = 1,
): BoundaryEvent | null {
  const cursor = clampDateIso(cursorDateIso);
  const candidates = events
    .filter((event) => {
      if (event.kind !== kind || !isValidIsoDate(event.dateIso)) return false;
      if (compareIsoDates(event.dateIso, MIN_TIME_TRAVEL_DATE) < 0) return false;
      if (compareIsoDates(event.dateIso, MAX_TIME_TRAVEL_DATE) > 0) return false;
      const cmp = compareIsoDates(event.dateIso, cursor);
      return direction === 1 ? cmp > 0 : cmp < 0;
    })
    .sort((a, b) => compareIsoDates(a.dateIso, b.dateIso) * direction);
  return candidates[0] ?? null;
}

export function jumpToBoundary(
  state: TimeTravelState,
  kind: TransitBoundaryKind,
  events: readonly BoundaryEvent[],
  direction: 1 | -1 = 1,
): TimeTravelState {
  const match = findNextBoundary(state.cursorDateIso, kind, events, direction);
  if (!match) return { ...state, playback: "PAUSED" };
  return {
    cursorDateIso: clampDateIso(match.dateIso),
    stepUnit: state.stepUnit,
    direction,
    playback: "PAUSED",
    lastBoundaryLabel: match.label,
  };
}
