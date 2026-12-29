/**
 * Deterministic `2026–2040` Time-Travel scrubber and exact boundary-jump engine.
 * Embeds Swiss Ephemeris Lahiri Saturn/Jupiter sign ingresses & stations (`2026–2040`)
 * plus pure UTC Vimshottari MD/AD/PD search; never reads `Date.now()` or local TZ.
 */
export const MIN_TIME_TRAVEL_DATE = "2026-01-01" as const;
export const MAX_TIME_TRAVEL_DATE = "2040-12-31" as const;
export const RASHI_NAMES = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const VIM_ORDER = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"] as const;
const VIM_YEARS = [7, 20, 6, 10, 7, 18, 16, 19, 17] as const;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;
const DAYS_PER_YEAR = 365.2425;

// Exact swisseph-rs 0.4.1 (Moshier, Lahiri) transitions 2026-01-01..2040-12-31: S=Sign, R=Rx, D=Direct.
const SATURN_RAW = "2026-07-27R11|2026-12-12D11|2027-06-03S0|2027-08-10R0|2027-10-21S11|2027-12-25D11|2028-02-24S0|2028-08-23R0|2029-01-06D0|2029-08-09S1|2029-09-07R1|2029-10-06S0|2030-01-20D0|2030-04-18S1|2030-09-21R1|2031-02-03D1|2031-10-06R1|2032-02-17D1|2032-05-31S2|2032-10-19R2|2033-03-02D2|2033-11-03R2|2034-03-17D2|2034-07-13S3|2034-11-17R3|2035-03-31D3|2035-12-01R3|2036-04-13D3|2036-08-28S4|2036-12-14R4|2037-04-28D4|2037-12-27R4|2038-05-12D4|2038-10-23S5|2039-01-09R5|2039-04-06S4|2039-05-26D4|2039-07-13S5|2040-01-22R5|2040-06-07D5";
const JUPITER_RAW = "2026-03-12D2|2026-06-02S3|2026-11-01S4|2026-12-14R4|2027-01-25S3|2027-04-14D3|2027-06-26S4|2027-11-27S5|2028-01-13R5|2028-02-29S4|2028-05-14D4|2028-07-25S5|2028-12-27S6|2029-02-11R6|2029-03-30S5|2029-06-14D5|2029-08-25S6|2030-01-25S7|2030-03-14R7|2030-05-02S6|2030-07-16D6|2030-09-23S7|2031-02-18S8|2031-04-16R8|2031-06-14S7|2031-08-17D7|2031-10-16S8|2032-03-06S9|2032-05-20R9|2032-08-13S8|2032-09-18D8|2032-10-24S9|2033-03-18S10|2033-06-26R10|2033-10-24D10|2034-03-29S11|2034-08-04R11|2034-11-30D11|2035-04-07S0|2035-09-10R0|2036-01-06D0|2036-04-15S1|2036-09-10S2|2036-10-15R2|2036-11-18S1|2037-02-10D1|2037-04-27S2|2037-09-17S3|2037-11-17R3|2038-01-18S2|2038-03-16D2|2038-05-12S3|2038-10-08S4|2038-12-18R4|2039-03-04S3|2039-04-18D3|2039-06-03S4|2039-11-05S5|2040-01-17R5|2040-04-07S4|2040-05-19D4|2040-06-30S5|2040-12-04S6";

export type TimeStepUnit = "day" | "week" | "month" | "year";
export type PlaybackStatus = "PAUSED" | "PLAYING";
export type TransitBoundaryKind = "SATURN_SHIFT" | "JUPITER_SHIFT" | "FAMILY_DASHA_CHANGE" | "MD_CHANGE" | "AD_CHANGE" | "PD_CHANGE";
export interface BoundaryEvent { readonly kind: TransitBoundaryKind; readonly dateIso: string; readonly label: string; readonly memberId?: string; }
export interface TimeTravelState {
  readonly cursorDateIso: string; readonly stepUnit: TimeStepUnit; readonly direction: 1 | -1;
  readonly playback: PlaybackStatus; readonly lastBoundaryLabel?: string; readonly boundaryNotice?: string;
}
export type BoundaryJumpResult =
  | { readonly status: "FOUND"; readonly state: TimeTravelState; readonly event: BoundaryEvent }
  | { readonly status: "NO_TRANSITION_BEFORE_MAX"; readonly state: TimeTravelState; readonly maxDateIso: typeof MAX_TIME_TRAVEL_DATE; readonly message: string };
export interface BoundarySearchOptions {
  readonly events?: readonly BoundaryEvent[]; readonly direction?: 1 | -1;
  readonly birthDateIso?: string; readonly moonLongitudeDeg?: number;
}
export interface ActiveDashaInfo {
  readonly md: string; readonly ad: string; readonly pd: string;
  readonly label: string; readonly nextChangeDateIso: string | null; readonly nextChangeLabel: string | null;
}
interface RawTransit { readonly dateIso: string; readonly code: "S" | "R" | "D"; readonly signIndex: number; }

const parseTable = (raw: string): readonly RawTransit[] =>
  raw.split("|").map((tok) => ({
    dateIso: tok.slice(0, 10),
    code: tok.slice(10, 11) as "S" | "R" | "D",
    signIndex: Number(tok.slice(11)),
  }));
const SATURN_TABLE = parseTable(SATURN_RAW);
const JUPITER_TABLE = parseTable(JUPITER_RAW);
const normDeg = (deg: number): number => ((deg % 360) + 360) % 360;

function parseIsoDate(value: string): { readonly year: number; readonly month: number; readonly day: number } | null {
  const m = ISO_DATE_RE.exec(value.trim());
  if (!m) return null;
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return { year, month, day };
}
const formatIsoDate = (y: number, m: number, d: number): string =>
  `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
function toUtcMs(dateIso: string): number {
  const p = parseIsoDate(dateIso);
  return p ? Date.UTC(p.year, p.month - 1, p.day) : Date.UTC(2026, 0, 1);
}
export const isValidIsoDate = (value: string): boolean => parseIsoDate(value) !== null;
export const compareIsoDates = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
export function clampDateIso(dateIso: string): string {
  if (!isValidIsoDate(dateIso) || compareIsoDates(dateIso, MIN_TIME_TRAVEL_DATE) < 0) return MIN_TIME_TRAVEL_DATE;
  return compareIsoDates(dateIso, MAX_TIME_TRAVEL_DATE) > 0 ? MAX_TIME_TRAVEL_DATE : dateIso;
}
function addDaysUnclamped(dateIso: string, deltaDays: number): string {
  const next = new Date(toUtcMs(dateIso) + Math.trunc(deltaDays) * MS_PER_DAY);
  return formatIsoDate(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}
export const addDaysIso = (dateIso: string, deltaDays: number): string => clampDateIso(addDaysUnclamped(clampDateIso(dateIso), deltaDays));
export function addMonthsIso(dateIso: string, deltaMonths: number): string {
  const p = parseIsoDate(clampDateIso(dateIso));
  if (!p) return MIN_TIME_TRAVEL_DATE;
  const total = p.year * 12 + (p.month - 1) + Math.trunc(deltaMonths);
  const ny = Math.floor(total / 12); const nm = ((total % 12) + 12) % 12 + 1;
  return clampDateIso(formatIsoDate(ny, nm, Math.min(p.day, new Date(Date.UTC(ny, nm, 0)).getUTCDate())));
}
export const createInitialTimeTravelState = (cursorDateIso: string = MIN_TIME_TRAVEL_DATE): TimeTravelState =>
  ({ cursorDateIso: clampDateIso(cursorDateIso), stepUnit: "day", direction: 1, playback: "PAUSED" });
export const setCursorDate = (state: TimeTravelState, dateIso: string): TimeTravelState =>
  ({ cursorDateIso: clampDateIso(dateIso), stepUnit: state.stepUnit, direction: state.direction, playback: state.playback });
export const setStepUnit = (state: TimeTravelState, stepUnit: TimeStepUnit): TimeTravelState => ({ ...state, stepUnit });
export const setDirection = (state: TimeTravelState, direction: 1 | -1): TimeTravelState => ({ ...state, direction });
export const setPlayback = (state: TimeTravelState, playback: PlaybackStatus): TimeTravelState => ({ ...state, playback });
export function stepTimeTravel(state: TimeTravelState, delta: number, unitOverride?: TimeStepUnit): TimeTravelState {
  const unit = unitOverride ?? state.stepUnit; const step = Math.trunc(delta);
  if (step === 0) return state;
  const nextCursor = unit === "day" ? addDaysIso(state.cursorDateIso, step)
    : unit === "week" ? addDaysIso(state.cursorDateIso, step * 7)
    : unit === "month" ? addMonthsIso(state.cursorDateIso, step) : addMonthsIso(state.cursorDateIso, step * 12);
  return { cursorDateIso: nextCursor, stepUnit: state.stepUnit, direction: step > 0 ? 1 : -1, playback: state.playback };
}
export function tickTimeTravel(state: TimeTravelState): TimeTravelState {
  if (state.playback !== "PLAYING") return state;
  const next = stepTimeTravel(state, state.direction);
  return next.cursorDateIso === state.cursorDateIso ? { ...state, playback: "PAUSED" } : next;
}
export const cursorToNormalizedProgress = (dateIso: string): number =>
  (toUtcMs(clampDateIso(dateIso)) - toUtcMs(MIN_TIME_TRAVEL_DATE)) / (toUtcMs(MAX_TIME_TRAVEL_DATE) - toUtcMs(MIN_TIME_TRAVEL_DATE));
export function normalizedProgressToCursor(ratio: number): string {
  const clamped = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  const totalDays = Math.round((toUtcMs(MAX_TIME_TRAVEL_DATE) - toUtcMs(MIN_TIME_TRAVEL_DATE)) / MS_PER_DAY);
  return addDaysIso(MIN_TIME_TRAVEL_DATE, Math.round(clamped * totalDays));
}
export function getTransitStateAt(planet: "Saturn" | "Jupiter", dateIso: string): { readonly signIndex: number; readonly signName: string; readonly isRetrograde: boolean } {
  const cursor = clampDateIso(dateIso);
  const table = planet === "Saturn" ? SATURN_TABLE : JUPITER_TABLE;
  let signIndex = planet === "Saturn" ? 11 : 2;
  let isRetrograde = planet === "Jupiter";
  for (const ev of table) {
    if (ev.dateIso > cursor) break;
    signIndex = ev.signIndex;
    if (ev.code === "R") isRetrograde = true;
    else if (ev.code === "D") isRetrograde = false;
  }
  return { signIndex, signName: RASHI_NAMES[signIndex] ?? "Aries", isRetrograde };
}
function sadeSatiTag(prevSign: number, nextSign: number, moonLon?: number): string {
  if (moonLon === undefined || !Number.isFinite(moonLon)) return "";
  const moonSign = Math.floor(normDeg(moonLon) / 30);
  const rel = (s: number): number => (s - moonSign + 12) % 12;
  const nextRel = rel(nextSign);
  if (nextRel === 11) return " (Sade Sati Rising)";
  if (nextRel === 0) return " (Sade Sati Peak)";
  if (nextRel === 1) return " (Sade Sati Setting)";
  const prevRel = rel(prevSign);
  return prevRel === 11 || prevRel === 0 || prevRel === 1 ? " (Sade Sati Ends)" : "";
}
function transitTableToEvents(planet: "Saturn" | "Jupiter", moonLon?: number): readonly BoundaryEvent[] {
  const table = planet === "Saturn" ? SATURN_TABLE : JUPITER_TABLE;
  const kind: TransitBoundaryKind = planet === "Saturn" ? "SATURN_SHIFT" : "JUPITER_SHIFT";
  let prevSign = planet === "Saturn" ? 11 : 2;
  return table.map((ev) => {
    const sign = RASHI_NAMES[ev.signIndex] ?? "Aries";
    const tag = planet === "Saturn" && ev.code === "S" ? sadeSatiTag(prevSign, ev.signIndex, moonLon) : "";
    const label = ev.code === "S" ? `${planet} enters ${sign}${tag}` : `${planet} stations ${ev.code === "R" ? "Retrograde" : "Direct"} in ${sign}`;
    prevSign = ev.signIndex;
    return { kind, dateIso: ev.dateIso, label };
  });
}
function resolveVimAtYears(startIdx: number, totalYears: number): { readonly md: string; readonly ad: string; readonly pd: string; readonly endYears: number } {
  let rem = Math.max(0, totalYears); let acc = 0;
  for (let i = 0; i < 27; i += 1) {
    const mdIdx = (startIdx + i) % 9; const mdY = VIM_YEARS[mdIdx] ?? 7;
    if (rem >= mdY) { rem -= mdY; acc += mdY; continue; }
    for (let j = 0; j < 9; j += 1) {
      const adIdx = (mdIdx + j) % 9; const adY = (mdY * (VIM_YEARS[adIdx] ?? 7)) / 120;
      if (rem >= adY) { rem -= adY; acc += adY; continue; }
      for (let k = 0; k < 9; k += 1) {
        const pdIdx = (adIdx + k) % 9; const pdY = (adY * (VIM_YEARS[pdIdx] ?? 7)) / 120;
        if (rem < pdY) return { md: VIM_ORDER[mdIdx] ?? "Ketu", ad: VIM_ORDER[adIdx] ?? "Ketu", pd: VIM_ORDER[pdIdx] ?? "Ketu", endYears: acc + pdY };
        rem -= pdY; acc += pdY;
      }
    }
  }
  return { md: "Mercury", ad: "Mercury", pd: "Mercury", endYears: totalYears + 1 };
}
export function computeActiveDashaInfo(birthDateIso: string | undefined, moonLon: number | undefined, cursorDateIso: string): ActiveDashaInfo | null {
  if (!birthDateIso || moonLon === undefined || !isValidIsoDate(birthDateIso) || !Number.isFinite(moonLon)) return null;
  const cursor = clampDateIso(cursorDateIso);
  const lon = normDeg(moonLon); const span = 360 / 27; const nakIdx = Math.floor(lon / span);
  const startIdx = nakIdx % 9; const elapsedY = ((lon - nakIdx * span) / span) * (VIM_YEARS[startIdx] ?? 7);
  const ageY = (toUtcMs(cursor) - toUtcMs(birthDateIso)) / (DAYS_PER_YEAR * MS_PER_DAY);
  const cur = resolveVimAtYears(startIdx, Math.max(0, ageY + elapsedY));
  const rawDays = Math.ceil((cur.endYears - elapsedY) * DAYS_PER_YEAR);
  let nextDate = addDaysUnclamped(birthDateIso, rawDays);
  if (compareIsoDates(nextDate, cursor) <= 0) nextDate = addDaysUnclamped(cursor, 1);
  let nxt = cur;
  for (let tries = 0; tries < 4 && compareIsoDates(nextDate, MAX_TIME_TRAVEL_DATE) <= 0; tries += 1) {
    nxt = resolveVimAtYears(startIdx, Math.max(0, (toUtcMs(nextDate) - toUtcMs(birthDateIso)) / (DAYS_PER_YEAR * MS_PER_DAY) + elapsedY));
    if (nxt.md !== cur.md || nxt.ad !== cur.ad || nxt.pd !== cur.pd) break;
    nextDate = addDaysUnclamped(nextDate, 1);
  }
  if (compareIsoDates(nextDate, MAX_TIME_TRAVEL_DATE) > 0) return { md: cur.md, ad: cur.ad, pd: cur.pd, label: `${cur.md} – ${cur.ad} – ${cur.pd}`, nextChangeDateIso: null, nextChangeLabel: null };
  return { md: cur.md, ad: cur.ad, pd: cur.pd, label: `${cur.md} – ${cur.ad} – ${cur.pd}`, nextChangeDateIso: nextDate, nextChangeLabel: `Dasha change: ${nxt.md} – ${nxt.ad} – ${nxt.pd}` };
}
export function formatBoundaryKindLabel(kind: TransitBoundaryKind): string {
  if (kind === "SATURN_SHIFT") return "Saturn shift";
  if (kind === "JUPITER_SHIFT") return "Jupiter shift";
  return kind === "MD_CHANGE" ? "Mahadasha change" : kind === "AD_CHANGE" ? "Antardasha change" : kind === "PD_CHANGE" ? "Pratyantardasha change" : "Dasha change";
}
export function buildNoTransitionMessage(kind: TransitBoundaryKind, direction: 1 | -1 = 1): string {
  return direction === 1
    ? `No ${formatBoundaryKindLabel(kind)} occurs before ${MAX_TIME_TRAVEL_DATE}.`
    : `No earlier ${formatBoundaryKindLabel(kind)} occurs after ${MIN_TIME_TRAVEL_DATE}.`;
}
export function findNextBoundary(cursorDateIso: string, kind: TransitBoundaryKind, events: readonly BoundaryEvent[], direction: 1 | -1 = 1): BoundaryEvent | null {
  const cursor = clampDateIso(cursorDateIso);
  const candidates = events
    .filter((ev) => ev.kind === kind && isValidIsoDate(ev.dateIso) && compareIsoDates(ev.dateIso, MIN_TIME_TRAVEL_DATE) >= 0 && compareIsoDates(ev.dateIso, MAX_TIME_TRAVEL_DATE) <= 0 && (direction === 1 ? compareIsoDates(ev.dateIso, cursor) > 0 : compareIsoDates(ev.dateIso, cursor) < 0))
    .sort((a, b) => compareIsoDates(a.dateIso, b.dateIso) * direction);
  return candidates[0] ?? null;
}
export function resolveBoundaryJump(state: TimeTravelState, kind: TransitBoundaryKind, options?: BoundarySearchOptions): BoundaryJumpResult {
  const direction = options?.direction ?? 1;
  const pool: BoundaryEvent[] = [...(options?.events ?? [])];
  if (kind === "SATURN_SHIFT") pool.push(...transitTableToEvents("Saturn", options?.moonLongitudeDeg));
  else if (kind === "JUPITER_SHIFT") pool.push(...transitTableToEvents("Jupiter"));
  else if (direction === 1) {
    const dasha = computeActiveDashaInfo(options?.birthDateIso, options?.moonLongitudeDeg, state.cursorDateIso);
    if (dasha?.nextChangeDateIso && dasha.nextChangeLabel) pool.push({ kind, dateIso: dasha.nextChangeDateIso, label: dasha.nextChangeLabel });
  }
  const match = findNextBoundary(state.cursorDateIso, kind, pool, direction);
  if (!match) {
    const message = buildNoTransitionMessage(kind, direction);
    return { status: "NO_TRANSITION_BEFORE_MAX", maxDateIso: MAX_TIME_TRAVEL_DATE, message, state: { cursorDateIso: state.cursorDateIso, stepUnit: state.stepUnit, direction: state.direction, playback: "PAUSED", boundaryNotice: message } };
  }
  return { status: "FOUND", event: match, state: { cursorDateIso: clampDateIso(match.dateIso), stepUnit: state.stepUnit, direction, playback: "PAUSED", lastBoundaryLabel: match.label } };
}
export function jumpToBoundary(state: TimeTravelState, kind: TransitBoundaryKind, events: readonly BoundaryEvent[], direction: 1 | -1 = 1): TimeTravelState {
  const match = findNextBoundary(state.cursorDateIso, kind, events, direction);
  if (!match) {
    return { cursorDateIso: state.cursorDateIso, stepUnit: state.stepUnit, direction: state.direction, playback: "PAUSED", boundaryNotice: buildNoTransitionMessage(kind, direction) };
  }
  return { cursorDateIso: clampDateIso(match.dateIso), stepUnit: state.stepUnit, direction, playback: "PAUSED", lastBoundaryLabel: match.label };
}
