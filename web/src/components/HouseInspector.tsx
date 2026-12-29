import { useRef, type KeyboardEvent, type TouchEvent } from "react";
import { getRetrogradeGlyph, translate } from "../i18n/i18n";
import type { InspectorTab, SheetDetent } from "../state/consultationStore";
import { RASHI_NAMES, clampDateIso, getTransitStateAt, isValidIsoDate } from "../state/timeTravel";
import type { ChartOutput, GrahaId, GrahaPosition, Language } from "../types/contracts";
import type { FamilyChartMarker } from "./SouthIndianChart";

export type TransitCueFlag = "SadeSati" | "AshtamaShani";
export interface HouseInspectorProps {
  readonly chart: ChartOutput; readonly language: Language; readonly selectedHouseNumber: number;
  readonly selectedGraha: GrahaId | null; readonly activeTab: InspectorTab; readonly sheetDetent: SheetDetent;
  readonly onSelectHouse: (houseNumber: number) => void; readonly onSelectGraha: (graha: GrahaId | null) => void;
  readonly onTabChange: (tab: InspectorTab) => void; readonly onDetentChange: (detent: SheetDetent) => void;
  readonly savBindus?: Readonly<Partial<Record<number, number>>>; readonly drishtiNotes?: readonly string[];
  readonly transitFlags?: readonly TransitCueFlag[]; readonly activeDashaLabel?: string;
  readonly cursorDateIso?: string; readonly familyMarkers?: readonly FamilyChartMarker[]; readonly viewportMode?: "desktop" | "mobile";
}

const TABS: readonly InspectorTab[] = ["summary", "planets", "dasha", "transits"];
const SK_RASHIS = ["Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya", "Tula", "Vrishchika", "Dhanu", "Makara", "Kumbha", "Meena"] as const;
const LORDS: readonly GrahaId[] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
export const NAKSHATRAS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"] as const;
const VIM_ORDER: readonly GrahaId[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const VIM_YRS: readonly number[] = [7, 20, 6, 10, 7, 18, 16, 19, 17];
const SEVEN: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
const KAKSHYA: ReadonlyArray<readonly [string, number]> = [["Saturn", 6], ["Jupiter", 4], ["Mars", 2], ["Sun", 0], ["Venus", 5], ["Mercury", 3], ["Moon", 1], ["Lagna", 7]];
const EXALT: Partial<Record<GrahaId, number>> = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
const DEBIL: Partial<Record<GrahaId, number>> = { Sun: 6, Moon: 7, Mars: 3, Mercury: 11, Jupiter: 9, Venus: 5, Saturn: 0 };
export const GRAHA_MEANING: Record<GrahaId, string> = { Sun: "Vitality, authority, father", Moon: "Mind, comfort, mother", Mars: "Drive, courage, land", Mercury: "Intellect, trade, speech", Jupiter: "Wisdom, dharma, growth", Venus: "Harmony, arts, spouse", Saturn: "Discipline, karma, endurance", Rahu: "Ambition, foreign, disruption", Ketu: "Detachment, intuition, moksha" };
// Exact BPHS Parashara bindu masks matching strengths.rs (grand total = 337).
const BAV_MASKS: ReadonlyArray<readonly number[]> = [[1995,1572,1995,3892,1328,2144,1995,3628],[1764,1637,1846,1757,3785,1884,1076,1572],[1588,1060,1739,1076,3616,3232,1993,1573],[3376,1706,1995,3893,3232,1439,1995,1707],[1999,1362,1739,1851,1743,1842,2100,1915],[3200,3487,3380,1332,1936,1951,1948,1439],[1739,1060,3636,4000,3120,3104,1076,1581]];
const HOUSE_CSS = `.ty-insp{background:var(--color-surface-elevated);color:var(--color-text-primary);border:1px solid var(--color-border-standard);box-shadow:var(--shadow-elevation-3);display:flex;flex-direction:column;font-family:var(--font-sans);overflow:auto}.ty-insp-head,.ty-insp-nav{display:flex;align-items:center;gap:var(--space-2);padding:var(--space-2) var(--space-4);border-bottom:1px solid var(--color-border-subtle)}.ty-insp-head{justify-content:space-between}.ty-insp-title{margin:0;font-size:var(--text-h2);font-weight:600}.ty-insp-sub{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}.ty-insp-btn,.ty-insp-sel,.ty-insp-tab{border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);padding:0 var(--space-2);cursor:pointer}.ty-insp-tab{flex:1;min-width:68px}.ty-insp-tab[aria-selected="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent);background:var(--color-surface-muted)}.ty-insp-tabs{position:relative;display:flex;gap:var(--space-1);padding:var(--space-2) var(--space-4);border-bottom:1px solid var(--color-border-subtle);overflow-x:auto}.ty-insp-body{padding:var(--space-4);display:flex;flex-direction:column;gap:var(--space-2);font-size:var(--text-body-sm)}.ty-insp-card{border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);background:var(--color-surface-base);margin:0;display:grid;gap:var(--space-1)}.ty-insp-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}.ty-insp-list{margin:0;padding-left:var(--space-4);display:grid;gap:var(--space-1)}@media (min-width:768px){.ty-insp{width:var(--size-inspector-rail);min-width:var(--size-inspector-rail);position:sticky;top:var(--size-header-height);max-height:calc(100dvh - var(--size-header-height));border-radius:var(--radius-lg)}}@media (max-width:767px){.ty-insp{position:fixed;left:0;right:0;bottom:0;z-index:var(--z-sheet);height:92dvh;border-radius:var(--radius-xl) var(--radius-xl) 0 0;transition:transform var(--duration-sheet) var(--ease-standard)}.ty-insp[data-detent="peek"]{transform:translateY(calc(100% - 76px))}.ty-insp[data-detent="half"]{transform:translateY(48%)}.ty-insp[data-detent="full"]{transform:translateY(0)}}`;
const MS_DAY = 86_400_000; const DPY = 365.25; const norm = (d: number): number => ((d % 360) + 360) % 360;
const rashiPair = (i: number): string => `${RASHI_NAMES[i] ?? "Aries"} / ${SK_RASHIS[i] ?? "Mesha"}`; const isoUtc = (iso: string): number => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim()); return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Date.UTC(2026, 0, 1); };
const fmtIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10); const nextDetent = (c: SheetDetent): SheetDetent => (c === "peek" ? "half" : c === "half" ? "full" : "peek");
const resolveCursor = (chart: ChartOutput, exp?: string): string => exp && isValidIsoDate(exp) ? clampDateIso(exp) : (isValidIsoDate(chart.badge.computedAtIso?.slice(0, 10) ?? "") ? chart.badge.computedAtIso.slice(0, 10) : "2026-12-29");
const aspectsHouse = (g: GrahaId, from: number, to: number): number | null => { const d = ((to - from + 12) % 12) + 1; return d === 7 || (g === "Mars" && (d === 4 || d === 8)) || (g === "Jupiter" && (d === 5 || d === 9)) || (g === "Saturn" && (d === 3 || d === 10)) || ((g === "Rahu" || g === "Ketu") && (d === 5 || d === 9)) ? d : null; };

export function resolveKpSubLord(longitudeDeg: number): GrahaId {
  const span = 360 / 27; const lon = norm(longitudeDeg); const nak = Math.floor(lon / span);
  const start = nak % 9; const off = (lon - nak * span) / span; let acc = 0;
  for (let i = 0; i < 9; i += 1) { const idx = (start + i) % 9; acc += (VIM_YRS[idx] ?? 0) / 120; if (off <= acc + 1e-9) return VIM_ORDER[idx] ?? "Ketu"; }
  return VIM_ORDER[start] ?? "Ketu";
}
export function getDrishtiHouses(g: GrahaPosition): number[] {
  const off = g.graha === "Mars" ? [4, 7, 8] : g.graha === "Jupiter" || g.graha === "Rahu" || g.graha === "Ketu" ? [5, 7, 9] : g.graha === "Saturn" ? [3, 7, 10] : [7];
  return off.map((d) => ((g.houseNumber - 1 + d - 1) % 12) + 1);
}
export function getPlanetBadges(g: GrahaPosition, chart: ChartOutput, lang: Language): string[] {
  const direct = chart.nodeMotionFlags.some((f) => f.graha === g.graha && f.isDirect);
  const d9 = Math.floor(norm(g.longitudeDeg) / (30 / 9)) % 12;
  const alerts = chart.sandhiAlerts.filter((a) => a.graha === g.graha).map((a) => `${a.boundaryKind} Sandhi (${a.orbDegrees.toFixed(1)}°)`);
  return [g.isRetrograde ? `Vakra (${translate("chart.retrogradeLabel", lang)} ${getRetrogradeGlyph(lang)})` : "", direct ? "Direct" : "", g.isCombust ? `Asta (${translate("chart.combustLabel", lang)})` : "", EXALT[g.graha] === g.signIndex ? "Uchcha" : "", DEBIL[g.graha] === g.signIndex ? "Neecha" : "", LORDS[g.signIndex] === g.graha ? "Swakshetra" : "", d9 === g.signIndex ? "Vargottama" : "", ...alerts].filter(Boolean);
}
function computeVimStack(birthIso: string, moonLon: number, cursorIso: string) {
  const bMs = isoUtc(birthIso); const tMs = Math.max(bMs, isoUtc(cursorIso));
  const span = 360 / 27; const lon = norm(moonLon); const nak = Math.floor(lon / span);
  const sIdx = nak % 9; const el = (lon - nak * span) / span;
  const balY = (VIM_YRS[sIdx] ?? 7) * (1 - el); const yr = Math.floor(balY); const mo = Math.floor((balY - yr) * 12); const dy = Math.floor(((balY - yr) * 12 - mo) * 30.4375);
  let mS = bMs - el * (VIM_YRS[sIdx] ?? 7) * DPY * MS_DAY;
  for (let i = 0; i < 27; i += 1) {
    const mi = (sIdx + i) % 9; const mMs = (VIM_YRS[mi] ?? 7) * DPY * MS_DAY; const mE = mS + mMs;
    if (tMs >= mE) { mS = mE; continue; }
    let aS = mS;
    for (let j = 0; j < 9; j += 1) {
      const ai = (mi + j) % 9; const aMs = (mMs * (VIM_YRS[ai] ?? 7)) / 120; const aE = aS + aMs;
      if (tMs >= aE) { aS = aE; continue; }
      let pS = aS;
      for (let k = 0; k < 9; k += 1) {
        const pi = (ai + k) % 9; const pMs = (aMs * (VIM_YRS[pi] ?? 7)) / 120; const pE = pS + pMs;
        if (tMs < pE) return { balText: `${VIM_ORDER[sIdx]} (${NAKSHATRAS[nak]}) · ${yr}y ${mo}m ${dy}d`, md: { lord: VIM_ORDER[mi] ?? "Ketu", s: fmtIso(Math.max(bMs, mS)), e: fmtIso(mE) }, ad: { lord: VIM_ORDER[ai] ?? "Ketu", s: fmtIso(Math.max(bMs, aS)), e: fmtIso(aE) }, pd: { lord: VIM_ORDER[pi] ?? "Ketu", s: fmtIso(Math.max(bMs, pS)), e: fmtIso(pE) } };
        pS = pE;
      }
    }
  }
  return null;
}
function computeHouseAv(chart: ChartOutput, signIdx: number, overrideSav?: number) {
  const refs = [...SEVEN.map((g) => chart.grahas.find((p) => p.graha === g)?.signIndex ?? -1), Math.floor(norm(chart.ascendantDeg) / 30)];
  let sav = 0; const bav: Array<{ readonly g: GrahaId; readonly bindus: number; readonly mask: number }> = [];
  for (let t = 0; t < 7; t += 1) {
    let mask = 0; let cnt = 0; const row = BAV_MASKS[t] ?? [];
    for (let c = 0; c < 8; c += 1) { const r = refs[c]; if (r !== undefined && r >= 0 && ((row[c] ?? 0) & (1 << ((signIdx - r + 12) % 12))) !== 0) { mask |= 1 << c; cnt += 1; } }
    sav += cnt; bav.push({ g: SEVEN[t] ?? "Sun", bindus: cnt, mask });
  }
  const f = chart.grahas.find((g) => g.signIndex === signIdx && SEVEN.includes(g.graha)) ?? chart.grahas.find((g) => g.graha === "Saturn") ?? chart.grahas[0];
  const k = KAKSHYA[f ? Math.min(7, Math.max(0, Math.floor((norm(f.longitudeDeg) % 30) / 3.75))) : 0] ?? ["Saturn", 6];
  return { sav: overrideSav ?? (chart.grahas.length > 0 ? sav : undefined), bav, kLord: k[0], kHas: ((bav.find((b) => b.g === (f?.graha ?? "Saturn"))?.mask ?? 0) & (1 << k[1])) !== 0, kFocal: f?.graha ?? "Saturn" };
}
function computeGochara(chart: ChartOutput, house: number, cursorIso: string) {
  const asc = Math.floor(norm(chart.ascendantDeg) / 30); const tgt = (asc + house - 1) % 12;
  const d = (isoUtc(cursorIso) - Date.UTC(2000, 0, 1)) / MS_DAY;
  const sat = getTransitStateAt("Saturn", cursorIso); const jup = getTransitStateAt("Jupiter", cursorIso);
  const rah = norm(819.7 - d * 0.05295); const sun = norm(256.4 + d * 0.98564); const mar = norm(331.6 + d * 0.52403);
  const list: ReadonlyArray<readonly [GrahaId, number, boolean]> = [["Saturn", sat.signIndex, sat.isRetrograde], ["Jupiter", jup.signIndex, jup.isRetrograde], ["Rahu", Math.floor(rah / 30), true], ["Ketu", Math.floor(norm(rah + 180) / 30), true], ["Mars", Math.floor(mar / 30), false], ["Sun", Math.floor(sun / 30), false]];
  const mSign = chart.grahas.find((g) => g.graha === "Moon")?.signIndex; const rel = mSign !== undefined ? (sat.signIndex - mSign + 12) % 12 : -1;
  const sade = rel === 11 ? "Sade Sati — Rising (12th from Moon)" : rel === 0 ? "Sade Sati — Peak (Janma)" : rel === 1 ? "Sade Sati — Setting (2nd from Moon)" : rel === 7 ? "Ashtama Shani (8th from Moon)" : rel === 3 ? "Kantaka Shani (4th from Moon)" : `Inactive (Saturn in ${RASHI_NAMES[sat.signIndex] ?? "Pisces"})`;
  const occ = list.filter((e) => e[1] === tgt).map((e) => `${e[0]}${e[2] ? " (Rx)" : ""} in ${RASHI_NAMES[e[1]] ?? ""}`);
  const asp = list.flatMap((e) => { const dist = aspectsHouse(e[0], e[1], tgt); return dist ? [`${e[0]} (H${((e[1] - asc + 12) % 12) + 1} · ${RASHI_NAMES[e[1]] ?? ""}) casts ${dist}th aspect`] : []; });
  return { sade, occ, asp, all: list.map((e) => `${e[0]}: ${RASHI_NAMES[e[1]] ?? ""}${e[2] ? " (Rx)" : ""} (H${((e[1] - asc + 12) % 12) + 1})`) };
}
const incomingDrishti = (chart: ChartOutput, house: number): string[] => { const tgt = (Math.floor(norm(chart.ascendantDeg) / 30) + house - 1) % 12; return chart.grahas.flatMap((g) => { const d = aspectsHouse(g.graha, g.signIndex, tgt); return d ? [`${g.graha} (H${g.houseNumber}) casts ${d}th Drishti`] : []; }); };
function PlanetRow(p: { readonly g: GrahaPosition; readonly chart: ChartOutput; readonly lang: Language; readonly sel: boolean; readonly onPick: () => void }) {
  const { g, chart, lang } = p; const badges = getPlanetBadges(g, chart, lang).join(" · ") || "Direct";
  return <button type="button" onClick={p.onPick} aria-pressed={p.sel} className="ty-touch-target ty-insp-btn ty-card-lift" style={{ width: "100%", textAlign: "left", padding: "var(--space-2) var(--space-3)", display: "grid", gap: "2px" }}><strong>{translate(`chart.graha.${g.graha}`, lang)} <span className="ty-numeric">{`${g.degreeInSign.toFixed(2)}° · H${g.houseNumber}`}</span></strong><span className="ty-insp-sub ty-numeric">{`${NAKSHATRAS[g.nakshatraIndex] ?? `Nak ${g.nakshatraIndex + 1}`} Pada ${g.pada} · KP Sub: ${resolveKpSubLord(g.longitudeDeg)} · ${badges}`}</span><span className="ty-insp-sub ty-numeric">{`${GRAHA_MEANING[g.graha]} · Drishti: H${getDrishtiHouses(g).join(", H")}`}</span></button>;
}
function DashaPanel(p: { readonly chart: ChartOutput; readonly cursorIso: string; readonly label?: string | undefined; readonly lang: Language }) {
  const moon = p.chart.grahas.find((g) => g.graha === "Moon");
  const st = moon && isValidIsoDate(p.chart.input.birthDateIso) ? computeVimStack(p.chart.input.birthDateIso, moon.longitudeDeg, p.cursorIso) : null;
  if (!st) return <p className="ty-insp-card">{p.label ? `Active Dasha: ${p.label}` : translate("states.dasha.warningApproxTime", p.lang)}</p>;
  return <><div className="ty-insp-card ty-card-lift"><strong>Birth Balance</strong><span className="ty-numeric">{st.balText}</span></div><div className="ty-insp-card ty-card-lift"><strong>{`Mahadasha (MD): ${st.md.lord}`}</strong><span className="ty-numeric">{`${st.md.s} to ${st.md.e}`}</span></div><div className="ty-insp-card ty-card-lift"><strong>{`Antardasha (AD): ${st.ad.lord}`}</strong><span className="ty-numeric">{`${st.ad.s} to ${st.ad.e}`}</span></div><div className="ty-insp-card ty-card-lift"><strong>{`Pratyantardasha (PD): ${st.pd.lord}`}</strong><span className="ty-numeric">{`${st.pd.s} to ${st.pd.e}`}</span></div>{p.label ? <p className="ty-insp-sub ty-numeric">{`Synced Dasha: ${p.label}`}</p> : null}</>;
}
function TransitsPanel(p: { readonly chart: ChartOutput; readonly house: number; readonly cursorIso: string; readonly sav?: number | undefined; readonly flags?: readonly TransitCueFlag[] | undefined }) {
  const signIdx = (Math.floor(norm(p.chart.ascendantDeg) / 30) + p.house - 1) % 12;
  const go = computeGochara(p.chart, p.house, p.cursorIso); const av = computeHouseAv(p.chart, signIdx, p.sav); const asp = [...go.asp, ...incomingDrishti(p.chart, p.house)];
  return <><div className="ty-insp-card ty-card-lift ty-insp-warn"><strong>{`Sade Sati & Saturn Status (${p.cursorIso})`}</strong><span>{go.sade}</span>{(p.flags ?? []).map((f) => <span key={f}>{f === "SadeSati" ? "Flag: Sade Sati" : "Flag: Ashtama Shani"}</span>)}</div><div className="ty-insp-card ty-card-lift ty-numeric"><strong>{`Ashtakavarga — House ${p.house} (${RASHI_NAMES[signIdx] ?? ""})`}</strong><span>{`SAV Bindus: ${av.sav ?? "N/A"}`}</span><span>{`Kakshya (${av.kFocal}): ${av.kLord} · ${av.kHas ? "Bindu Present (+1)" : "No Bindu (0)"}`}</span><span className="ty-insp-sub">{`BAV: ${av.bav.map((b) => `${b.g.slice(0, 2)} ${b.bindus}`).join(" · ")}`}</span></div><div className="ty-insp-card ty-card-lift"><strong>{`Gochara Occupying House ${p.house}`}</strong>{go.occ.length > 0 ? <ul className="ty-insp-list">{go.occ.map((x) => <li key={x}>{x}</li>)}</ul> : <span className="ty-insp-sub">{go.all.join(" · ")}</span>}</div><div className="ty-insp-card ty-card-lift"><strong>{`Incoming Aspects on House ${p.house}`}</strong><ul className="ty-insp-list">{asp.map((x) => <li key={x}>{x}</li>)}</ul></div>{p.chart.sandhiAlerts.map((a) => <div key={`${a.graha}-${a.boundaryKind}`} className="ty-insp-card ty-card-lift ty-numeric">{`${a.graha} · ${a.boundaryKind} · ${a.orbDegrees.toFixed(1)}°`}</div>)}</>;
}
function SummaryPanel(p: { readonly chart: ChartOutput; readonly house: number; readonly lang: Language; readonly savBindus?: Readonly<Partial<Record<number, number>>> | undefined; readonly drishtiNotes?: readonly string[] | undefined; readonly transitFlags?: readonly TransitCueFlag[] | undefined; readonly activeDashaLabel?: string | undefined; readonly familyMarkers?: readonly FamilyChartMarker[] | undefined; readonly selectedGraha: GrahaId | null; readonly onSelectGraha: (g: GrahaId | null) => void }) {
  const sIdx = (Math.floor(norm(p.chart.ascendantDeg) / 30) + p.house - 1) % 12; const lord = LORDS[sIdx] ?? "Sun"; const lPos = p.chart.grahas.find((g) => g.graha === lord);
  const occ = p.chart.grahas.filter((g) => g.houseNumber === p.house); const dr = [...(p.drishtiNotes ?? []), ...incomingDrishti(p.chart, p.house)];
  const av = computeHouseAv(p.chart, sIdx, p.savBindus?.[p.house]); const ov = (p.familyMarkers ?? []).filter((m) => m.signIndex === sIdx);
  return <><div className="ty-insp-card ty-card-lift"><strong>{rashiPair(sIdx)}</strong><div className="ty-numeric">{`Bhavadhipati: ${lord}${lPos ? ` → H${lPos.houseNumber} (${rashiPair(lPos.signIndex)})` : ""}`}</div><div className="ty-numeric">{`SAV Bindus: ${av.sav ?? "N/A"}`}</div>{p.activeDashaLabel ? <div className="ty-numeric">{`Active Dasha: ${p.activeDashaLabel}`}</div> : null}</div>{occ.length > 0 ? occ.map((g) => <PlanetRow key={g.graha} g={g} chart={p.chart} lang={p.lang} sel={p.selectedGraha === g.graha} onPick={() => p.onSelectGraha(g.graha)} />) : <p className="ty-insp-card ty-insp-sub">No natal planets placed in this house.</p>}{(p.transitFlags ?? []).map((f) => <div key={f} className="ty-insp-card ty-card-lift ty-insp-warn"><span className="ty-cue-pulse" aria-hidden="true">● </span>{f === "SadeSati" ? "Sade Sati" : "Ashtama Shani"}</div>)}{dr.length > 0 ? <div className="ty-insp-card ty-card-lift"><strong>Incoming Graha Drishti</strong><ul className="ty-insp-list">{dr.map((n) => <li key={n}>{n}</li>)}</ul></div> : null}{ov.length > 0 ? <div className="ty-insp-card ty-card-lift"><strong>Kutumba Overlays</strong><ul className="ty-insp-list">{ov.map((m) => <li key={`${m.relation}-${m.graha}`}>{`${m.relation}: ${m.graha}`}</li>)}</ul></div> : null}{p.chart.remedyGuardrails.length > 0 ? <div className="ty-insp-card ty-card-lift"><strong>Remedy Guardrails</strong>{p.chart.remedyGuardrails.map((r) => <p key={r.graha} className="ty-insp-sub">{`${r.graha}: ${r.classification}${r.notes ? ` — ${r.notes}` : ""}`}</p>)}</div> : null}</>;
}
function HouseControls(p: { readonly house: number; readonly lang: Language; readonly onSelectHouse: (h: number) => void }) {
  return <div className="ty-insp-nav no-print"><button type="button" className="ty-touch-target ty-insp-btn" aria-label="Previous house" onClick={() => p.onSelectHouse(((p.house + 10) % 12) + 1)}>←</button><select aria-label="Select house" className="ty-touch-target ty-insp-sel ty-numeric" value={p.house} onChange={(e) => p.onSelectHouse(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{translate("chart.houseLabel", p.lang, { house: i + 1 })}</option>)}</select><button type="button" className="ty-touch-target ty-insp-btn" aria-label="Next house" onClick={() => p.onSelectHouse((p.house % 12) + 1)}>→</button></div>;
}
function InspectorTabs(p: { readonly activeTab: InspectorTab; readonly lang: Language; readonly onTabChange: (t: InspectorTab) => void }) {
  const onKey = (idx: number, e: KeyboardEvent<HTMLButtonElement>): void => { if (e.key === "ArrowRight") p.onTabChange(TABS[(idx + 1) % TABS.length] ?? "summary"); if (e.key === "ArrowLeft") p.onTabChange(TABS[(idx + TABS.length - 1) % TABS.length] ?? "summary"); if (e.key === "Home") p.onTabChange("summary"); if (e.key === "End") p.onTabChange("transits"); };
  const activeIdx = Math.max(0, TABS.indexOf(p.activeTab));
  return <div role="tablist" aria-label="Inspector sections" className="ty-insp-tabs no-print">{TABS.map((tab, idx) => <button key={tab} type="button" role="tab" aria-selected={p.activeTab === tab} className="ty-touch-target ty-insp-tab ty-seg-opt" onClick={() => p.onTabChange(tab)} onKeyDown={(e) => onKey(idx, e)}>{translate(`inspector.tabs.${tab}`, p.lang)}</button>)}<span className="ty-tab-indicator" aria-hidden="true" style={{ width: "calc((100% - 32px) / 4)", transform: `translateX(${activeIdx * 100}%)` }} /></div>;
}
export function HouseInspector(props: HouseInspectorProps) {
  const touchY = useRef<number | null>(null); const house = Math.min(12, Math.max(1, props.selectedHouseNumber));
  const cursorIso = resolveCursor(props.chart, props.cursorDateIso); const isMobFull = props.viewportMode === "mobile" && props.sheetDetent === "full";
  const toggleText = props.sheetDetent === "full" ? translate("inspector.collapseDetails", props.language) : translate("inspector.expandDetails", props.language);
  const onEsc = (e: KeyboardEvent<HTMLElement>): void => { if (e.key === "Escape" && props.sheetDetent !== "peek") props.onDetentChange("peek"); };
  const onTouchEnd = (e: TouchEvent<HTMLElement>): void => { const s = touchY.current; touchY.current = null; const end = e.changedTouches[0]?.clientY ?? null; if (s !== null && end !== null && Math.abs(end - s) >= 36) props.onDetentChange(end < s ? (props.sheetDetent === "peek" ? "half" : "full") : (props.sheetDetent === "full" ? "half" : "peek")); };
  const body = (<><div className="ty-insp-head"><h2 className="ty-insp-title ty-numeric">{translate("chart.houseLabel", props.language, { house })}</h2><button type="button" className="ty-touch-target ty-insp-btn ty-seg-opt no-print" onClick={() => props.onDetentChange(nextDetent(props.sheetDetent))}>{toggleText}</button></div><HouseControls house={house} lang={props.language} onSelectHouse={props.onSelectHouse} /><InspectorTabs activeTab={props.activeTab} lang={props.language} onTabChange={props.onTabChange} /><div key={props.activeTab} className="ty-insp-body ty-tab-panel" role="tabpanel">{props.chart.badge.birthTimeApproximate ? <p className="ty-insp-card ty-insp-warn" role="status">{translate("states.consultation.warningApproxTime", props.language)}</p> : null}{props.activeTab === "summary" ? <SummaryPanel chart={props.chart} house={house} lang={props.language} savBindus={props.savBindus} drishtiNotes={props.drishtiNotes} transitFlags={props.transitFlags} activeDashaLabel={props.activeDashaLabel} familyMarkers={props.familyMarkers} selectedGraha={props.selectedGraha} onSelectGraha={props.onSelectGraha} /> : null}{props.activeTab === "planets" ? props.chart.grahas.map((g) => <PlanetRow key={g.graha} g={g} chart={props.chart} lang={props.language} sel={props.selectedGraha === g.graha} onPick={() => props.onSelectGraha(g.graha)} />) : null}{props.activeTab === "dasha" ? <DashaPanel chart={props.chart} cursorIso={cursorIso} label={props.activeDashaLabel} lang={props.language} /> : null}{props.activeTab === "transits" ? <TransitsPanel chart={props.chart} house={house} cursorIso={cursorIso} sav={props.savBindus?.[house]} flags={props.transitFlags} /> : null}</div></>);
  return <><style>{HOUSE_CSS}</style>{props.viewportMode === "mobile" ? <section className="ty-insp" data-layout="mobile-sheet" data-detent={props.sheetDetent} role={isMobFull ? "dialog" : "region"} aria-modal={isMobFull ? true : undefined} aria-label="Chart details" onKeyDown={onEsc} onTouchStart={(e) => { touchY.current = e.touches[0]?.clientY ?? null; }} onTouchEnd={onTouchEnd}>{body}</section> : <aside className="ty-insp" data-layout="desktop-rail" data-detent={props.sheetDetent} aria-label="Chart details" onKeyDown={onEsc}>{body}</aside>}</>;
}
