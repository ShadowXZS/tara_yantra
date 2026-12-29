import { useState, type KeyboardEvent } from "react";
import { formatCompactRelationGraha, getAscendantGlyph, getRetrogradeGlyph, translate } from "../i18n/i18n";
import type { ChartOutput, GrahaId, GrahaPosition, ImmediateRelation, Language } from "../types/contracts";

export interface FamilyChartMarker { readonly relation: ImmediateRelation; readonly graha: GrahaId; readonly signIndex: number; }
export interface ChartEventFlags { readonly activeFocus: boolean; readonly conjunction: boolean; readonly sandhi: boolean; readonly station: boolean; readonly timelineShift: boolean; readonly edgeLight: "beam" | "pulse" | "none"; readonly eventTypes: readonly string[]; }
export interface ChartCommonProps {
  readonly chart: ChartOutput; readonly language: Language; readonly selectedHouseNumber: number | null;
  readonly selectedGraha?: GrahaId | null; readonly onSelectHouse: (houseNumber: number) => void;
  readonly onSelectGraha?: (graha: GrahaId) => void; readonly familyMarkers?: readonly FamilyChartMarker[];
  readonly chalitSignByGraha?: Readonly<Partial<Record<GrahaId, number>>>; readonly motionReduced?: boolean;
  readonly timelineShiftHouses?: readonly number[]; readonly title?: string; readonly clientName?: string;
}

const SIGN_SLOTS: ReadonlyArray<{ readonly sign: number; readonly r: number; readonly c: number }> = [
  { sign: 11, r: 0, c: 0 }, { sign: 0, r: 0, c: 1 }, { sign: 1, r: 0, c: 2 }, { sign: 2, r: 0, c: 3 },
  { sign: 10, r: 1, c: 0 }, { sign: 3, r: 1, c: 3 }, { sign: 9, r: 2, c: 0 }, { sign: 4, r: 2, c: 3 },
  { sign: 8, r: 3, c: 0 }, { sign: 7, r: 3, c: 1 }, { sign: 6, r: 3, c: 2 }, { sign: 5, r: 3, c: 3 },
];
const SIGN_SHORT = ["Ar", "Ta", "Ge", "Ca", "Le", "Vi", "Li", "Sc", "Sa", "Cp", "Aq", "Pi"] as const;
const RASHI_NAMES = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const NAK_NAMES = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"] as const;

export function hasTightConjunction(grahas: readonly GrahaPosition[]): boolean {
  for (let i = 0; i < grahas.length; i += 1) {
    for (let j = i + 1; j < grahas.length; j += 1) {
      const a = grahas[i]; const b = grahas[j]; if (!a || !b) continue;
      const d = Math.abs(a.longitudeDeg - b.longitudeDeg) % 360;
      if (Math.min(d, 360 - d) <= 5) return true;
    }
  }
  return false;
}
export function isGrahaChalitShifted(g: GrahaPosition, chart: ChartOutput, chalitMap: Readonly<Partial<Record<GrahaId, number>>>): boolean {
  const explicit = chalitMap[g.graha]; const hSign = chart.houses.find((h) => h.houseNumber === g.houseNumber)?.signIndex;
  return (explicit !== undefined && explicit !== g.signIndex) || (hSign !== undefined && hSign !== g.signIndex);
}
/** Shared North/South event-only animation classifier (focus, ±5° conjunction, Sandhi, station, timeline shift). */
export function getChartEventFlags(grahas: readonly GrahaPosition[], chart: ChartOutput, isSelected: boolean, timelineShift: boolean): ChartEventFlags {
  const conjunction = hasTightConjunction(grahas);
  const sandhi = grahas.some((g) => chart.sandhiAlerts.some((a) => a.graha === g.graha));
  const station = grahas.some((g) => g.isRetrograde || chart.nodeMotionFlags.some((f) => f.graha === g.graha && f.isDirect));
  const eventTypes = [...(isSelected ? ["focus"] : []), ...(conjunction ? ["conjunction"] : []), ...(sandhi ? ["sandhi"] : []), ...(station ? ["station"] : []), ...(timelineShift ? ["timeline-shift"] : [])];
  return { activeFocus: isSelected, conjunction, sandhi, station, timelineShift, edgeLight: isSelected ? "beam" : eventTypes.length > 0 ? "pulse" : "none", eventTypes };
}
export function formatGrahaToken(g: GrahaPosition, chart: ChartOutput, language: Language, chalit: boolean): string {
  const short = translate(`chart.grahaShort.${g.graha}`, language);
  const direct = chart.nodeMotionFlags.some((f) => f.graha === g.graha && f.isDirect);
  return `${short}${g.isRetrograde ? ` ${getRetrogradeGlyph(language)}` : ""}${direct ? " D" : ""}${chalit ? " ⇆" : ""}`;
}
function moveGridFocus(current: number, key: string): number | null {
  const slot = SIGN_SLOTS[current]; if (!slot) return null;
  const dr = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0; const dc = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
  if (dr === 0 && dc === 0) return null;
  const target = SIGN_SLOTS.findIndex((s) => s.r === slot.r + dr && s.c === slot.c + dc);
  return target >= 0 ? target : null;
}
function cellLabel(house: number, sign: string, asc: string | null, ev: ChartEventFlags, chalit: boolean, lang: Language): string {
  return `${translate("chart.houseLabel", lang, { house })} ${sign}${asc ? ` ${asc}` : ""}${ev.conjunction ? " ±5°" : ""}${chalit ? " Chalit shift" : ""}${ev.sandhi ? " Sandhi" : ""}${ev.timelineShift ? " Shift" : ""}`;
}
function resolveClientDisplay(clientName: string | undefined, clientId: string): string {
  const explicit = clientName?.trim();
  if (explicit) return explicit.length > 22 ? `${explicit.slice(0, 21)}…` : explicit;
  const clean = clientId.trim();
  if (!clean || clean === "primary" || /^c-?\d+$/i.test(clean)) return "Natal Chart";
  const titled = clean.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return titled.length > 22 ? `${titled.slice(0, 21)}…` : titled;
}
function SouthCenterEmblem(p: { readonly chart: ChartOutput; readonly ascSign: number; readonly clientName?: string | undefined }) {
  const moon = p.chart.grahas.find((g) => g.graha === "Moon"); const lagnaDeg = (((p.chart.ascendantDeg % 30) + 30) % 30).toFixed(1);
  const lagnaName = RASHI_NAMES[p.ascSign] ?? "Aries"; const moonSign = moon ? (RASHI_NAMES[moon.signIndex] ?? "Aries") : "Pending";
  const nakText = moon ? `${NAK_NAMES[moon.nakshatraIndex] ?? "Ashwini"} · Pada ${moon.pada}` : "Pending"; const name = resolveClientDisplay(p.clientName, p.chart.input.clientId);
  return (
    <g data-center-emblem="true" aria-label={`${name}, Lagna ${lagnaName}, Moon ${moonSign}, ${nakText}`}>
      <rect x={100} y={100} width={200} height={200} fill="var(--color-surface-base)" stroke="var(--color-border-standard)" strokeWidth={1} />
      <rect x={110} y={110} width={180} height={180} rx={8} fill="var(--color-surface-elevated)" stroke="var(--color-border-subtle)" strokeWidth={1} />
      <line x1={142} y1={110} x2={258} y2={110} stroke="var(--color-border-accent)" strokeWidth={2} />
      <image href="/logo.svg" x={186} y={118} width={28} height={28} />
      <text x={200} y={162} textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--color-text-primary)">{name}</text>
      <line x1={128} y1={172} x2={272} y2={172} stroke="var(--color-border-subtle)" strokeWidth={1} />
      <text x={200} y={190} textAnchor="middle" fontSize="8.5" fontWeight="600" fill="var(--color-text-muted)">LAGNA</text>
      <text x={200} y={206} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--color-text-accent)" className="ty-numeric">{`${lagnaName} · ${lagnaDeg}°`}</text>
      <text x={200} y={226} textAnchor="middle" fontSize="8.5" fontWeight="600" fill="var(--color-text-muted)">MOON SIGN</text>
      <text x={200} y={242} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--color-text-primary)">{moonSign}</text>
      <text x={200} y={262} textAnchor="middle" fontSize="8.5" fontWeight="600" fill="var(--color-text-muted)">NAKSHATRA</text>
      <text x={200} y={278} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="var(--color-text-primary)" className="ty-numeric">{nakText}</text>
    </g>
  );
}
function SouthCell(props: {
  readonly slot: { readonly sign: number; readonly r: number; readonly c: number };
  readonly houseNumber: number; readonly isAsc: boolean; readonly isSelected: boolean; readonly isFocused: boolean;
  readonly timelineShift: boolean; readonly grahas: readonly GrahaPosition[]; readonly markers: readonly FamilyChartMarker[];
  readonly chart: ChartOutput; readonly language: Language; readonly chalitMap: Readonly<Partial<Record<GrahaId, number>>>;
  readonly onSelect: () => void; readonly onKeyDown: (e: KeyboardEvent<SVGGElement>) => void;
}) {
  const x = props.slot.c * 100; const y = props.slot.r * 100;
  const ev = getChartEventFlags(props.grahas, props.chart, props.isSelected, props.timelineShift);
  const chalit = props.grahas.some((g) => isGrahaChalitShifted(g, props.chart, props.chalitMap));
  const asc = props.isAsc ? getAscendantGlyph(props.language) : null; const signCode = SIGN_SHORT[props.slot.sign] ?? "";
  return (
    <g role="button" tabIndex={props.isFocused ? 0 : -1} aria-label={cellLabel(props.houseNumber, signCode, asc, ev, chalit, props.language)} aria-pressed={props.isSelected}
      data-house={props.houseNumber} data-sign-index={props.slot.sign} data-conjunction={ev.conjunction ? "true" : "false"}
      data-chalit-shift={chalit ? "true" : "false"} data-sandhi={ev.sandhi ? "true" : "false"}
      data-edge-light={ev.edgeLight} data-event-types={ev.eventTypes.join(",")}
      onClick={props.onSelect} onKeyDown={props.onKeyDown} style={{ cursor: "pointer" }}>
      <rect x={x} y={y} width={100} height={100} fill={props.isSelected ? "var(--color-surface-muted)" : "var(--color-surface-elevated)"} stroke={props.isSelected ? "var(--color-border-accent)" : "var(--color-border-standard)"} strokeWidth={props.isSelected ? 1.5 : 1} />
      {ev.conjunction ? <rect x={x + 2} y={y + 2} width={96} height={96} className="ty-edge-pulse" /> : null}
      {ev.sandhi ? <rect x={x + 3.5} y={y + 3.5} width={93} height={93} className="ty-edge-pulse-warn" /> : null}
      {ev.station ? <rect x={x + 5} y={y + 5} width={90} height={90} className="ty-edge-pulse-station" /> : null}
      {ev.timelineShift ? <rect x={x + 6.5} y={y + 6.5} width={87} height={87} className="ty-edge-pulse-shift" /> : null}
      {props.isSelected ? <><rect x={x + 1.5} y={y + 1.5} width={97} height={97} className="ty-edge-beam-track" /><rect x={x + 1.5} y={y + 1.5} width={97} height={97} pathLength={100} className="ty-edge-beam" /></> : null}
      {!props.isSelected && props.isFocused ? <rect x={x + 1.5} y={y + 1.5} width={97} height={97} className="ty-edge-focus" /> : null}
      <text x={x + 7} y={y + 15} fontSize="10" fill="var(--color-text-muted)" className="ty-numeric">{`H${props.houseNumber} ${signCode}`}</text>
      {asc ? <text x={x + 93} y={y + 15} textAnchor="end" fontSize="11" fontWeight="700" fill="var(--color-text-accent)">{asc}</text> : null}
      {ev.conjunction ? <text x={x + 93} y={y + 92} textAnchor="end" fontSize="9" fontWeight="600" fill="var(--color-text-accent)">±5°</text> : null}
      {ev.sandhi ? <text x={x + 7} y={y + 92} fontSize="9" fontWeight="600" fill="var(--color-warning-text)">S</text> : null}
      {props.grahas.slice(0, 6).map((g, i) => <text key={g.graha} x={x + (i < 4 ? 8 : 54)} y={y + 32 + (i % 4) * 14} fontSize={props.grahas.length > 4 ? "9.5" : "11"} fontWeight="500" fill={props.chart.sandhiAlerts.some((a) => a.graha === g.graha) ? "var(--color-warning-text)" : "var(--color-text-primary)"} className="ty-numeric">{formatGrahaToken(g, props.chart, props.language, isGrahaChalitShifted(g, props.chart, props.chalitMap))}</text>)}
      {props.markers.slice(0, 2).map((m, i) => <text key={`${m.relation}-${m.graha}`} x={x + 92} y={y + 32 + i * 14} textAnchor="end" fontSize="10" fill="var(--color-text-accent)">{formatCompactRelationGraha(m.relation, m.graha, props.language)}</text>)}
    </g>
  );
}
export function SouthIndianChart(props: ChartCommonProps) {
  const ascSign = Math.floor((((props.chart.ascendantDeg % 360) + 360) % 360) / 30);
  const [focusIdx, setFocusIdx] = useState(0);
  const heading = props.title ?? translate("chart.southIndian", props.language);
  const handleKey = (idx: number, house: number, e: KeyboardEvent<SVGGElement>): void => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); props.onSelectHouse(house); return; }
    const next = moveGridFocus(idx, e.key);
    if (next !== null) { e.preventDefault(); setFocusIdx(next); }
  };
  return (
    <section role="grid" aria-label={heading} data-motion={props.motionReduced ? "reduce" : "active"} className="ty-print-avoid-break" style={{ width: "100%", maxWidth: 520 }}>
      <svg viewBox="0 0 400 400" width="100%" role="presentation" style={{ display: "block", borderRadius: "var(--radius-md)", border: "1px solid var(--color-border-standard)", background: "var(--color-surface-elevated)" }}>
        {SIGN_SLOTS.map((slot, idx) => {
          const houseNumber = ((slot.sign - ascSign + 12) % 12) + 1;
          return <SouthCell key={slot.sign} slot={slot} houseNumber={houseNumber} isAsc={slot.sign === ascSign} isSelected={props.selectedHouseNumber === houseNumber} isFocused={focusIdx === idx} timelineShift={Boolean(props.timelineShiftHouses?.includes(houseNumber))} grahas={props.chart.grahas.filter((g) => g.signIndex === slot.sign)} markers={(props.familyMarkers ?? []).filter((m) => m.signIndex === slot.sign)} chart={props.chart} language={props.language} chalitMap={props.chalitSignByGraha ?? {}} onSelect={() => { setFocusIdx(idx); props.onSelectHouse(houseNumber); }} onKeyDown={(e) => handleKey(idx, houseNumber, e)} />;
        })}
        <SouthCenterEmblem chart={props.chart} ascSign={ascSign} clientName={props.clientName} />
      </svg>
    </section>
  );
}
