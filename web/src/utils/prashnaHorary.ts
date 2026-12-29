/**
 * Deterministic KP 1–249 Sub-Lord & 1–108 Nakshatra Pada / Navamsa horary engine.
 * Pure TypeScript: mirrors `crates/jyotish-core/src/{kp.rs,prashna.rs}` in integer arcseconds.
 */
import type { GrahaId, Language } from "../types/contracts";
import { NAKSHATRA_NAMES_EN, RASHI_NAMES_EN, normalizeDeg360, stripPersonalNamesRecursive } from "./clientNormalize";
import { formatDDMMYYYY } from "./dateFormat";

export type HoraryScheme = "Kp249" | "Kp108";

export interface HorarySegment {
  readonly number: number; readonly signIndex: number; readonly nakshatraIndex: number;
  readonly pada: number; readonly navamsaSignIndex: number;
  readonly signLord: GrahaId; readonly starLord: GrahaId; readonly subLord: GrahaId;
  readonly startArcsec: number; readonly endArcsec: number;
  readonly startDeg: number; readonly endDeg: number;
}
export type Kp249Segment = HorarySegment;
export type Kp108Segment = HorarySegment;

export interface HoraryClampResult {
  readonly value: number; readonly min: 1; readonly max: 108 | 249;
  readonly wasOutOfRange: boolean; readonly rawInput: number;
}

export interface KpRulingPlanetsData {
  readonly dayLord: GrahaId;
  readonly moonSignLord: GrahaId; readonly moonStarLord: GrahaId; readonly moonSubLord: GrahaId;
  readonly lagnaSignLord: GrahaId; readonly lagnaStarLord: GrahaId; readonly lagnaSubLord: GrahaId;
  readonly uniqueRulers: readonly GrahaId[];
}

export interface PrashnaHoraryInput {
  readonly scheme: HoraryScheme; readonly rawSeed: number;
  readonly now?: Date; readonly latitudeDeg?: number; readonly longitudeDeg?: number;
}

export interface PrashnaHoraryResult {
  readonly scheme: HoraryScheme; readonly seed: number; readonly requestedSeed: number;
  readonly minSeed: 1; readonly maxSeed: 108 | 249; readonly wasClamped: boolean;
  readonly lagnaDeg: number; readonly signIndex: number; readonly degreeInSign: number;
  readonly nakshatraIndex: number; readonly pada: number; readonly navamsaSignIndex: number;
  readonly signLord: GrahaId; readonly starLord: GrahaId; readonly subLord: GrahaId;
  readonly arudhaMod12: number; readonly arudhaSignIndex: number;
  readonly moonLonDeg: number; readonly rulingPlanets: KpRulingPlanetsData;
  readonly latitudeDeg: number; readonly longitudeDeg: number;
  readonly capturedAtIso: string; readonly capturedDateIso: string;
  readonly capturedDisplayDate: string; readonly capturedTimeUtc: string;
}

const CIRCLE_ARCSEC = 1_296_000; const SIGN_ARCSEC = 108_000;
const NAK_ARCSEC = 48_000; const PADA_ARCSEC = 12_000;
const VIM_YEARS: readonly number[] = [7, 20, 6, 10, 7, 18, 16, 19, 17];
const VIM_LORDS: readonly GrahaId[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const SIGN_LORDS: readonly GrahaId[] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const WEEKDAY_LORDS: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];

function make249(num: number, sign: number, nak: number, subIdx: number, sArc: number, eArc: number): HorarySegment {
  const padaIdx = Math.min(107, Math.floor(sArc / PADA_ARCSEC));
  return {
    number: num, signIndex: sign, nakshatraIndex: nak, pada: (padaIdx % 4) + 1, navamsaSignIndex: padaIdx % 12,
    signLord: SIGN_LORDS[sign % 12] ?? "Mars", starLord: VIM_LORDS[nak % 9] ?? "Ketu", subLord: VIM_LORDS[subIdx % 9] ?? "Ketu",
    startArcsec: sArc, endArcsec: eArc, startDeg: sArc / 3600, endDeg: eArc / 3600,
  };
}

function buildKp249Table(): readonly HorarySegment[] {
  const out: HorarySegment[] = [];
  for (let nak = 0; nak < 27; nak += 1) {
    let cur = nak * NAK_ARCSEC;
    for (let step = 0; step < 9; step += 1) {
      const subIdx = (nak + step) % 9;
      const end = cur + (VIM_YEARS[subIdx] ?? 0) * 400;
      const sSign = Math.floor(cur / SIGN_ARCSEC); const eSign = Math.floor((end - 1) / SIGN_ARCSEC);
      if (sSign === eSign) {
        out.push(make249(out.length + 1, sSign, nak, subIdx, cur, end));
      } else {
        const split = eSign * SIGN_ARCSEC;
        out.push(make249(out.length + 1, sSign, nak, subIdx, cur, split));
        out.push(make249(out.length + 1, eSign, nak, subIdx, split, end));
      }
      cur = end;
    }
  }
  return out;
}

function resolveSubLordByArcsec(arcsec: number): GrahaId {
  const safe = Math.min(CIRCLE_ARCSEC - 1, Math.max(0, Math.floor(arcsec)));
  return KP_249_SEGMENTS.find((s) => safe >= s.startArcsec && safe < s.endArcsec)?.subLord ?? "Mercury";
}

function buildKp108Table(): readonly HorarySegment[] {
  return Array.from({ length: 108 }, (_, idx) => {
    const startArcsec = idx * PADA_ARCSEC; const endArcsec = startArcsec + PADA_ARCSEC;
    const signIndex = Math.floor(startArcsec / SIGN_ARCSEC); const nakshatraIndex = Math.floor(idx / 4);
    return {
      number: idx + 1, signIndex, nakshatraIndex, pada: (idx % 4) + 1, navamsaSignIndex: idx % 12,
      signLord: SIGN_LORDS[signIndex % 12] ?? "Mars", starLord: VIM_LORDS[nakshatraIndex % 9] ?? "Ketu",
      subLord: resolveSubLordByArcsec(startArcsec + 1),
      startArcsec, endArcsec, startDeg: startArcsec / 3600, endDeg: endArcsec / 3600,
    };
  });
}

export const KP_249_SEGMENTS: readonly HorarySegment[] = buildKp249Table();
export const KP_108_SEGMENTS: readonly HorarySegment[] = buildKp108Table();

export function getHoraryMax(scheme: HoraryScheme): 108 | 249 {
  return scheme === "Kp249" ? 249 : 108;
}

export function clampHorarySeed(scheme: HoraryScheme, rawValue: number): HoraryClampResult {
  const max = getHoraryMax(scheme);
  if (!Number.isFinite(rawValue)) return { value: 1, min: 1, max, wasOutOfRange: true, rawInput: rawValue };
  const rounded = Math.round(rawValue);
  if (rounded < 1) return { value: 1, min: 1, max, wasOutOfRange: true, rawInput: rawValue };
  if (rounded > max) return { value: max, min: 1, max, wasOutOfRange: true, rawInput: rawValue };
  return { value: rounded, min: 1, max, wasOutOfRange: false, rawInput: rawValue };
}

/** Deterministic 1-click horary seed derived purely from UTC timestamp and clinic coordinates. */
export function pickOneClickHorarySeed(scheme: HoraryScheme, nowMs: number, latDeg: number, lonDeg: number): number {
  const max = getHoraryMax(scheme);
  const safeMs = Number.isFinite(nowMs) ? Math.floor(nowMs / 1000) : 0;
  const latTerm = Math.round((Number.isFinite(latDeg) ? latDeg : 12.9716) * 1000);
  const lonTerm = Math.round((Number.isFinite(lonDeg) ? lonDeg : 77.5946) * 1000);
  let h = (safeMs ^ Math.imul(latTerm, 2654435761) ^ Math.imul(lonTerm, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 2246822507) >>> 0;
  return (h % max) + 1;
}

export function resolveKpTriad(lonDeg: number): { readonly sign: GrahaId; readonly star: GrahaId; readonly sub: GrahaId } {
  const arcsec = Math.min(CIRCLE_ARCSEC - 1, Math.floor(normalizeDeg360(lonDeg) * 3600));
  const seg = KP_249_SEGMENTS.find((s) => arcsec >= s.startArcsec && arcsec < s.endArcsec) ?? KP_249_SEGMENTS[0]!;
  return { sign: seg.signLord, star: seg.starLord, sub: seg.subLord };
}

export function resolveKpRulingPlanets(now: Date, moonLonDeg: number, lagnaLonDeg: number): KpRulingPlanetsData {
  const dayLord = WEEKDAY_LORDS[now.getUTCDay() % 7] ?? "Sun";
  const moon = resolveKpTriad(moonLonDeg); const lagna = resolveKpTriad(lagnaLonDeg);
  const uniqueRulers: GrahaId[] = [];
  for (const g of [dayLord, lagna.sign, lagna.star, lagna.sub, moon.sign, moon.star, moon.sub]) {
    if (!uniqueRulers.includes(g)) uniqueRulers.push(g);
  }
  return {
    dayLord, moonSignLord: moon.sign, moonStarLord: moon.star, moonSubLord: moon.sub,
    lagnaSignLord: lagna.sign, lagnaStarLord: lagna.star, lagnaSubLord: lagna.sub, uniqueRulers,
  };
}

export function estimateSiderealMoonLon(now: Date): number {
  return normalizeDeg360(218.316 + ((now.getTime() - Date.UTC(2000, 0, 1, 12)) / 86_400_000) * 13.176396 - 24.2);
}

export function resolvePrashnaHorary(input: PrashnaHoraryInput): PrashnaHoraryResult {
  const now = input.now ?? new Date();
  const latitudeDeg = Number.isFinite(input.latitudeDeg) ? (input.latitudeDeg ?? 12.9716) : 12.9716;
  const longitudeDeg = Number.isFinite(input.longitudeDeg) ? (input.longitudeDeg ?? 77.5946) : 77.5946;
  const clamped = clampHorarySeed(input.scheme, input.rawSeed);
  const seg = (input.scheme === "Kp249" ? KP_249_SEGMENTS : KP_108_SEGMENTS)[clamped.value - 1]!;
  const moonLonDeg = estimateSiderealMoonLon(now);
  const capturedAtIso = now.toISOString(); const capturedDateIso = capturedAtIso.slice(0, 10);
  return {
    scheme: input.scheme, seed: clamped.value, requestedSeed: input.rawSeed,
    minSeed: 1, maxSeed: clamped.max, wasClamped: clamped.wasOutOfRange,
    lagnaDeg: seg.startDeg, signIndex: seg.signIndex, degreeInSign: seg.startDeg % 30,
    nakshatraIndex: seg.nakshatraIndex, pada: seg.pada, navamsaSignIndex: seg.navamsaSignIndex,
    signLord: seg.signLord, starLord: seg.starLord, subLord: seg.subLord,
    arudhaMod12: clamped.value % 12, arudhaSignIndex: (clamped.value + 11) % 12,
    moonLonDeg, rulingPlanets: resolveKpRulingPlanets(now, moonLonDeg, seg.startDeg),
    latitudeDeg, longitudeDeg, capturedAtIso, capturedDateIso,
    capturedDisplayDate: formatDDMMYYYY(capturedDateIso), capturedTimeUtc: capturedAtIso.slice(11, 19),
  };
}

/** Builds a strictly name-free AI prompt context for the resolved horary reading. */
export function buildPrashnaPromptContext(
  r: PrashnaHoraryResult, queryHouse: number, language: Language, redactNames: readonly string[] = [],
): string {
  const mode = r.scheme === "Kp249" ? "KP 1-249 Sub-Lord" : "1-108 Nakshatra Pada / Navamsa";
  const rp = r.rulingPlanets;
  const raw = [
    `Locale: ${language}. Mode: ${mode}. Seed: ${r.seed}/${r.maxSeed}. QueryHouse: H${queryHouse}.`,
    `ActiveDate: ${r.capturedDisplayDate} ${r.capturedTimeUtc} UTC. Location: ${r.latitudeDeg.toFixed(4)}, ${r.longitudeDeg.toFixed(4)}.`,
    `HoraryLagna: ${RASHI_NAMES_EN[r.signIndex] ?? "Aries"} ${r.degreeInSign.toFixed(2)} deg | Nakshatra: ${NAKSHATRA_NAMES_EN[r.nakshatraIndex] ?? "Ashwini"} Pada ${r.pada} | Navamsa: ${RASHI_NAMES_EN[r.navamsaSignIndex] ?? "Aries"} | Arudha: ${RASHI_NAMES_EN[r.arudhaSignIndex] ?? "Pisces"} (${r.arudhaMod12}).`,
    `Lords: Sign=${r.signLord}, Star=${r.starLord}, Sub=${r.subLord}.`,
    `RulingPlanets: Day=${rp.dayLord}, Moon(${rp.moonSignLord}/${rp.moonStarLord}/${rp.moonSubLord}), Lagna(${rp.lagnaSignLord}/${rp.lagnaStarLord}/${rp.lagnaSubLord}).`,
    "Privacy: No personal names included.",
  ].join(" ");
  const tokens = redactNames.flatMap((n) => [n.trim(), ...n.trim().split(/\s+/)]).filter((t) => t.length >= 3).sort((a, b) => b.length - a.length);
  return String(stripPersonalNamesRecursive(raw, tokens));
}
