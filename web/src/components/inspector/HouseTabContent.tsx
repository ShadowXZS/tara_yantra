/** Pure extracted HouseInspector tab renderers & offline Jyotish helpers (<= 150 LOC). */
import { AiInsightCard } from "../ai/AiInsightCard";
import type { AiSummaryCacheEntry } from "../../ai/aiSummaryCache";
import { getGrahaName, getNakshatraName, getRashiName, getRelationLabel, getRetrogradeGlyph, translate } from "../../i18n/i18n";
import { RASHI_NAMES, getTransitStateAt, isValidIsoDate } from "../../state/timeTravel";
import type { ChartOutput, GrahaId, GrahaPosition, Language, RemedyGuardrailClass } from "../../types/contracts";
import type { ByokRequestState } from "../../types/state";
import { formatDDMMYYYY } from "../../utils/dateFormat";
import { NAKSHATRA_NAMES_EN as NAKSHATRAS, normalizeDeg360 as normDeg } from "../../utils/clientNormalize"; export { NAKSHATRAS, normDeg };
import type { FamilyChartMarker } from "../SouthIndianChart";

export type TransitCueFlag = "SadeSati" | "AshtamaShani";
export interface InspectorAiProps {
  readonly configured?: boolean | undefined; readonly providerLabel?: string | undefined; readonly modelId?: string | undefined;
  readonly state?: ByokRequestState | undefined; readonly cachedEntry?: AiSummaryCacheEntry | null | undefined;
  readonly onGenerate?: (() => void) | undefined; readonly onRefresh?: (() => void) | undefined; readonly onOpenSettings?: (() => void) | undefined;
}
export interface HouseTabBaseProps {
  readonly chart: ChartOutput; readonly house: number; readonly lang: Language; readonly cursorIso: string;
  readonly savBindus?: Readonly<Partial<Record<number, number>>> | undefined; readonly drishtiNotes?: readonly string[] | undefined;
  readonly transitFlags?: readonly TransitCueFlag[] | undefined; readonly activeDashaLabel?: string | undefined;
  readonly familyMarkers?: readonly FamilyChartMarker[] | undefined; readonly selectedGraha: GrahaId | null;
  readonly onSelectGraha: (g: GrahaId | null) => void; readonly ai?: InspectorAiProps | undefined;
}

export const SK_RASHIS = ["Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya", "Tula", "Vrishchika", "Dhanu", "Makara", "Kumbha", "Meena"] as const;
export const LORDS: readonly GrahaId[] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const VIM_ORDER: readonly GrahaId[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const VIM_YRS: readonly number[] = [7, 20, 6, 10, 7, 18, 16, 19, 17];
const SEVEN: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
const KAKSHYA: ReadonlyArray<readonly [string, number]> = [["Saturn", 6], ["Jupiter", 4], ["Mars", 2], ["Sun", 0], ["Venus", 5], ["Mercury", 3], ["Moon", 1], ["Lagna", 7]];
const EXALT: Partial<Record<GrahaId, number>> = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
const DEBIL: Partial<Record<GrahaId, number>> = { Sun: 6, Moon: 7, Mars: 3, Mercury: 11, Jupiter: 9, Venus: 5, Saturn: 0 };
const REM_CLASS_LBL: Record<Language, Record<RemedyGuardrailClass, string>> = { en: { Yogakaraka: "Yogakaraka", FunctionalBenefic: "Functional Benefic", FunctionalMalefic: "Functional Malefic", Maraka: "Maraka", Badhaka: "Badhaka" }, kn: { Yogakaraka: "ಯೋಗಕಾರಕ", FunctionalBenefic: "ಶುಭ ಕಾರಕ", FunctionalMalefic: "ಪಾಪ ಕಾರಕ", Maraka: "ಮಾರಕ", Badhaka: "ಬಾಧಕ" }, hi: { Yogakaraka: "योगकारक", FunctionalBenefic: "शुभ कारक", FunctionalMalefic: "पाप कारक", Maraka: "मारक", Badhaka: "बाधक" } };
const locKLord = (k: string, lang: Language): string => (k === "Lagna" ? translate("chartView.lagna", lang) : SEVEN.includes(k as GrahaId) ? getGrahaName(k as GrahaId, lang) : k);
export const GRAHA_MEANING: Record<GrahaId, string> = { Sun: "Vitality, Authority, Father", Moon: "Mind, Comfort, Mother", Mars: "Drive, Courage, Land", Mercury: "Intellect, Trade, Speech", Jupiter: "Wisdom, Dharma, Growth", Venus: "Harmony, Arts, Spouse", Saturn: "Discipline, Karma, Endurance", Rahu: "Ambition, Foreign, Disruption", Ketu: "Detachment, Intuition, Moksha" };
const GRAHA_PLAIN: Record<GrahaId, string> = { Sun: "confidence and visibility", Moon: "emotional focus and care", Mars: "direct action and energy", Mercury: "analysis, speech, and trade", Jupiter: "guidance, luck, and learning", Venus: "comfort, rapport, and taste", Saturn: "steady effort and responsibility", Rahu: "strong drive and unconventional turns", Ketu: "reflection and letting go" };
export const HOUSE_INFO: Readonly<Record<number, { readonly theme: string; readonly karaka: GrahaId; readonly plain: string }>> = {
  1: { theme: "Self, health, outlook", karaka: "Sun", plain: "How you appear, act, and begin new chapters." }, 2: { theme: "Money, speech, family", karaka: "Jupiter", plain: "Savings, daily voice, values, and close family ties." },
  3: { theme: "Effort, courage, siblings", karaka: "Mars", plain: "Initiative, short trips, communication, and siblings." }, 4: { theme: "Home, peace, property", karaka: "Moon", plain: "Inner calm, mother, living space, and emotional roots." },
  5: { theme: "Learning, children, creativity", karaka: "Jupiter", plain: "Study, creative work, romance, and children." }, 6: { theme: "Work, habits, hurdles", karaka: "Saturn", plain: "Daily routine, service, health upkeep, and resolving debts." },
  7: { theme: "Partnership, marriage, trade", karaka: "Venus", plain: "Spouse, partners, agreements, and public dealing." }, 8: { theme: "Change, shared funds, depth", karaka: "Saturn", plain: "Transitions, joint finances, research, and endurance." },
  9: { theme: "Guidance, purpose, travel", karaka: "Jupiter", plain: "Mentors, father, higher study, ethics, and long travel." }, 10: { theme: "Career, duty, reputation", karaka: "Saturn", plain: "Profession, visible results, leadership, and public role." },
  11: { theme: "Gains, network, goals", karaka: "Jupiter", plain: "Income flow, friends, groups, and long-term aims." }, 12: { theme: "Rest, release, distant lands", karaka: "Saturn", plain: "Expenses, solitude, sleep, foreign ties, and letting go." },
};
// Exact BPHS Parashara bindu masks matching strengths.rs (grand total = 337).
const BAV_MASKS: ReadonlyArray<readonly number[]> = [[1995,1572,1995,3892,1328,2144,1995,3628],[1764,1637,1846,1757,3785,1884,1076,1572],[1588,1060,1739,1076,3616,3232,1993,1573],[3376,1706,1995,3893,3232,1439,1995,1707],[1999,1362,1739,1851,1743,1842,2100,1915],[3200,3487,3380,1332,1936,1951,1948,1439],[1739,1060,3636,4000,3120,3104,1076,1581]];
const MS_DAY = 86_400_000; const DPY = 365.25;
export const rashiPair = (i: number): string => `${RASHI_NAMES[i] ?? "Aries"} / ${SK_RASHIS[i] ?? "Mesha"}`;
export const houseSignIndex = (chart: ChartOutput, house: number): number => (Math.floor(normDeg(chart.ascendantDeg) / 30) + house - 1) % 12;
const isoUtc = (iso: string): number => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim()); return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Date.UTC(2026, 0, 1); };
const fmtIso = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const aspectsHouse = (g: GrahaId, from: number, to: number): number | null => { const d = ((to - from + 12) % 12) + 1; return d === 7 || (g === "Mars" && (d === 4 || d === 8)) || (g === "Jupiter" && (d === 5 || d === 9)) || (g === "Saturn" && (d === 3 || d === 10)) || ((g === "Rahu" || g === "Ketu") && (d === 5 || d === 9)) ? d : null; };
const ruledHouses = (chart: ChartOutput, g: GrahaId): number[] => Array.from({ length: 12 }, (_, i) => i + 1).filter((h) => LORDS[houseSignIndex(chart, h)] === g);
export function resolveKpSubLord(longitudeDeg: number): GrahaId {
  const span = 360 / 27; const lon = normDeg(longitudeDeg); const nak = Math.floor(lon / span); const start = nak % 9; const off = (lon - nak * span) / span; let acc = 0;
  for (let i = 0; i < 9; i += 1) { const idx = (start + i) % 9; acc += (VIM_YRS[idx] ?? 0) / 120; if (off <= acc + 1e-9) return VIM_ORDER[idx] ?? "Ketu"; }
  return VIM_ORDER[start] ?? "Ketu";
}
export function getDrishtiHouses(g: GrahaPosition): number[] {
  const off = g.graha === "Mars" ? [4, 7, 8] : g.graha === "Jupiter" || g.graha === "Rahu" || g.graha === "Ketu" ? [5, 7, 9] : g.graha === "Saturn" ? [3, 7, 10] : [7];
  return off.map((d) => ((g.houseNumber - 1 + d - 1) % 12) + 1);
}
export function getPlanetBadges(g: GrahaPosition, chart: ChartOutput, lang: Language): string[] {
  const direct = chart.nodeMotionFlags.some((f) => f.graha === g.graha && f.isDirect);
  const d9 = Math.floor(normDeg(g.longitudeDeg) / (30 / 9)) % 12;
  const alerts = chart.sandhiAlerts.filter((a) => a.graha === g.graha).map((a) => `${a.boundaryKind} Sandhi (${a.orbDegrees.toFixed(1)}°)`);
  return [g.isRetrograde ? `Vakra (${translate("chart.retrogradeLabel", lang)} ${getRetrogradeGlyph(lang)})` : "", direct ? "Direct" : "", g.isCombust ? `Asta (${translate("chart.combustLabel", lang)})` : "", EXALT[g.graha] === g.signIndex ? "Uchcha" : "", DEBIL[g.graha] === g.signIndex ? "Neecha" : "", LORDS[g.signIndex] === g.graha ? "Swakshetra" : "", d9 === g.signIndex ? "Vargottama" : "", ...alerts].filter(Boolean);
}
export const incomingDrishti = (chart: ChartOutput, house: number): string[] => {
  const tgt = houseSignIndex(chart, house);
  return chart.grahas.flatMap((g) => { const d = aspectsHouse(g.graha, g.signIndex, tgt); return d ? [`${g.graha} (H${g.houseNumber}) casts ${d}th Drishti`] : []; });
};
export function describePlanetInHouse(g: GrahaId, house: number, lord: GrahaId, lordHouse?: number): string {
  const info = HOUSE_INFO[house] ?? HOUSE_INFO[1]!;
  return `${g} in H${house}: Brings ${GRAHA_PLAIN[g]} into ${info.theme.toLowerCase()} (guided by ${lord}${lordHouse ? ` in H${lordHouse}` : ""}).`;
}
function findSub(startMs: number, spanMs: number, startIdx: number, targetMs: number) {
  let s = startMs;
  for (let i = 0; i < 9; i += 1) { const idx = (startIdx + i) % 9; const d = (spanMs * (VIM_YRS[idx] ?? 7)) / 120; if (targetMs < s + d || i === 8) return { idx, s, d, lord: VIM_ORDER[idx] ?? "Ketu" }; s += d; }
  return { idx: startIdx, s: startMs, d: spanMs / 9, lord: VIM_ORDER[startIdx] ?? "Ketu" };
}
function computeVimStack(birthIso: string, moonLon: number, cursorIso: string) {
  const bMs = isoUtc(birthIso); const tMs = Math.max(bMs, isoUtc(cursorIso)); const span = 360 / 27; const lon = normDeg(moonLon);
  const nak = Math.floor(lon / span); const sIdx = nak % 9; const el = (lon - nak * span) / span;
  const balY = (VIM_YRS[sIdx] ?? 7) * (1 - el); const yr = Math.floor(balY); const mo = Math.floor((balY - yr) * 12); const dy = Math.floor(((balY - yr) * 12 - mo) * 30.4375);
  let mS = bMs - el * (VIM_YRS[sIdx] ?? 7) * DPY * MS_DAY;
  for (let i = 0; i < 27; i += 1) {
    const mi = (sIdx + i) % 9; const mMs = (VIM_YRS[mi] ?? 7) * DPY * MS_DAY; const mE = mS + mMs;
    if (tMs >= mE) { mS = mE; continue; }
    const ad = findSub(mS, mMs, mi, tMs); const pd = findSub(ad.s, ad.d, ad.idx, tMs);
    const sd = findSub(pd.s, pd.d, pd.idx, tMs); const prd = findSub(sd.s, sd.d, sd.idx, tMs);
    const range = (p: { readonly lord: GrahaId; readonly s: number; readonly d: number }) => ({ lord: p.lord, s: fmtIso(Math.max(bMs, p.s)), e: fmtIso(p.s + p.d) });
    return { balText: `${VIM_ORDER[sIdx]} (${NAKSHATRAS[nak]}) · ${yr}y ${mo}m ${dy}d`, md: range({ lord: VIM_ORDER[mi] ?? "Ketu", s: mS, d: mMs }), ad: range(ad), pd: range(pd), sd: range(sd), prd: range(prd) };
  }
  return null;
}
export function computeHouseAv(chart: ChartOutput, signIdx: number, overrideSav?: number) {
  const refs = [...SEVEN.map((g) => chart.grahas.find((p) => p.graha === g)?.signIndex ?? -1), Math.floor(normDeg(chart.ascendantDeg) / 30)];
  let sav = 0; const bav: Array<{ readonly g: GrahaId; readonly bindus: number; readonly mask: number }> = [];
  for (let t = 0; t < 7; t += 1) {
    let mask = 0; let cnt = 0; const row = BAV_MASKS[t] ?? [];
    for (let c = 0; c < 8; c += 1) { const r = refs[c]; if (r !== undefined && r >= 0 && ((row[c] ?? 0) & (1 << ((signIdx - r + 12) % 12))) !== 0) { mask |= 1 << c; cnt += 1; } }
    sav += cnt; bav.push({ g: SEVEN[t] ?? "Sun", bindus: cnt, mask });
  }
  const f = chart.grahas.find((g) => g.signIndex === signIdx && SEVEN.includes(g.graha)) ?? chart.grahas.find((g) => g.graha === "Saturn") ?? chart.grahas[0];
  const k = KAKSHYA[f ? Math.min(7, Math.max(0, Math.floor((normDeg(f.longitudeDeg) % 30) / 3.75))) : 0] ?? ["Saturn", 6];
  return { sav: overrideSav ?? (chart.grahas.length > 0 ? sav : undefined), bav, kLord: k[0], kHas: ((bav.find((b) => b.g === (f?.graha ?? "Saturn"))?.mask ?? 0) & (1 << k[1])) !== 0, kFocal: f?.graha ?? "Saturn" };
}
function computeGochara(chart: ChartOutput, house: number, cursorIso: string) {
  const asc = Math.floor(normDeg(chart.ascendantDeg) / 30); const tgt = (asc + house - 1) % 12; const d = (isoUtc(cursorIso) - Date.UTC(2000, 0, 1)) / MS_DAY;
  const sat = getTransitStateAt("Saturn", cursorIso); const jup = getTransitStateAt("Jupiter", cursorIso);
  const rah = normDeg(819.7 - d * 0.05295); const sun = normDeg(256.4 + d * 0.98564); const mar = normDeg(331.6 + d * 0.52403);
  const list: ReadonlyArray<readonly [GrahaId, number, boolean]> = [["Saturn", sat.signIndex, sat.isRetrograde], ["Jupiter", jup.signIndex, jup.isRetrograde], ["Rahu", Math.floor(rah / 30), true], ["Ketu", Math.floor(normDeg(rah + 180) / 30), true], ["Mars", Math.floor(mar / 30), false], ["Sun", Math.floor(sun / 30), false]];
  const mSign = chart.grahas.find((g) => g.graha === "Moon")?.signIndex; const rel = mSign !== undefined ? (sat.signIndex - mSign + 12) % 12 : -1;
  const sade = rel === 11 ? "Sade Sati: Rising (12th from Moon)" : rel === 0 ? "Sade Sati: Peak (Janma)" : rel === 1 ? "Sade Sati: Setting (2nd from Moon)" : rel === 7 ? "Ashtama Shani (8th from Moon)" : rel === 3 ? "Kantaka Shani (4th from Moon)" : `Inactive (Saturn in ${RASHI_NAMES[sat.signIndex] ?? "Pisces"})`;
  const occ = list.filter((e) => e[1] === tgt).map((e) => `${e[0]}${e[2] ? " (Rx)" : ""} in ${RASHI_NAMES[e[1]] ?? ""}`);
  const asp = list.flatMap((e) => { const dist = aspectsHouse(e[0], e[1], tgt); return dist ? [`${e[0]} (H${((e[1] - asc + 12) % 12) + 1} · ${RASHI_NAMES[e[1]] ?? ""}) casts ${dist}th aspect`] : []; });
  return { sade, occ, asp, all: list.map((e) => `${e[0]}: ${RASHI_NAMES[e[1]] ?? ""}${e[2] ? " (Rx)" : ""} (H${((e[1] - asc + 12) % 12) + 1})`) };
}
function PlanetRow(p: { readonly g: GrahaPosition; readonly chart: ChartOutput; readonly lang: Language; readonly sel: boolean; readonly lord: GrahaId; readonly lordHouse?: number | undefined; readonly onPick: () => void }) {
  const { g, chart, lang } = p; const badges = lang === "en" ? (getPlanetBadges(g, chart, lang).join(" · ") || "Direct") : ([g.isRetrograde ? translate("chart.retrogradeLabel", lang) : "", g.isCombust ? translate("chart.combustLabel", lang) : ""].filter(Boolean).join(" · ") || translate("chartView.direct", lang));
  return <button type="button" onClick={p.onPick} aria-pressed={p.sel} className="ty-touch-target ty-insp-btn ty-card-lift" style={{ width: "100%", textAlign: "left", padding: "var(--space-2) var(--space-3)", display: "grid", gap: "var(--space-1)" }}><strong>{getGrahaName(g.graha, lang)} <span className="ty-numeric">{`${g.degreeInSign.toFixed(2)}° · H${g.houseNumber}`}</span></strong><span className="ty-insp-sub ty-numeric">{`${getNakshatraName(g.nakshatraIndex, lang)} ${translate("chartView.padaLabel", lang, { pada: g.pada })} · ${lang === "en" ? `KP Sub: ${resolveKpSubLord(g.longitudeDeg)}` : getGrahaName(resolveKpSubLord(g.longitudeDeg), lang)} · ${badges}`}</span><span className="ty-insp-sub ty-numeric">{lang === "en" ? `${GRAHA_MEANING[g.graha]} · Drishti: H${getDrishtiHouses(g).join(", H")}` : `${getGrahaName(g.graha, lang)} · ${getDrishtiHouses(g).join(", ")}`}</span><span className="ty-insp-sub">{`${translate("inspector.note", lang)}: ${lang === "en" ? describePlanetInHouse(g.graha, g.houseNumber, p.lord, p.lordHouse) : `${getGrahaName(g.graha, lang)} → ${translate("chart.houseLabel", lang, { house: g.houseNumber })}`}`}</span></button>;
}
export function SummaryTabContent(p: HouseTabBaseProps) {
  const sIdx = houseSignIndex(p.chart, p.house); const lord = LORDS[sIdx] ?? "Sun"; const lPos = p.chart.grahas.find((g) => g.graha === lord);
  const info = HOUSE_INFO[p.house] ?? HOUSE_INFO[1]!; const occ = p.chart.grahas.filter((g) => g.houseNumber === p.house);
  const dr = [...(p.drishtiNotes ?? []), ...incomingDrishti(p.chart, p.house)]; const av = computeHouseAv(p.chart, sIdx, p.savBindus?.[p.house]);
  const ov = (p.familyMarkers ?? []).filter((m) => m.signIndex === sIdx);
  return <><div className="ty-insp-card ty-card-lift"><strong>{p.lang === "en" ? rashiPair(sIdx) : getRashiName(sIdx, p.lang)}</strong><div className="ty-numeric">{`${p.lang === "en" ? "Bhavadhipati" : translate("chartView.lordLabel", p.lang)}: ${getGrahaName(lord, p.lang)}${lPos ? ` → ${translate("chart.houseLabel", p.lang, { house: lPos.houseNumber })} (${getRashiName(lPos.signIndex, p.lang)})` : ""}`}</div><div className="ty-numeric">{`${p.lang === "en" ? "SAV Bindus" : "SAV"}: ${av.sav ?? "—"} · ${translate("chartView.karakaLabel", p.lang)}: ${getGrahaName(info.karaka, p.lang)}`}</div>{p.lang === "en" ? <span className="ty-insp-sub">{`${info.theme}. ${info.plain}`}</span> : null}{p.activeDashaLabel ? <div className="ty-numeric">{`${translate("ui.activeDasha", p.lang)}: ${p.activeDashaLabel}`}</div> : null}</div>{occ.length > 0 ? occ.map((g) => <PlanetRow key={g.graha} g={g} chart={p.chart} lang={p.lang} lord={lord} lordHouse={lPos?.houseNumber} sel={p.selectedGraha === g.graha} onPick={() => p.onSelectGraha(g.graha)} />) : <p className="ty-insp-card ty-insp-sub">{translate("ui.noPlanetsInHouse", p.lang, { house: p.house })}</p>}{(p.transitFlags ?? []).map((f) => <div key={f} className="ty-insp-card ty-card-lift ty-insp-warn"><span className="ty-cue-pulse" aria-hidden="true">● </span>{translate(f === "SadeSati" ? "ui.phasePeak" : "ui.phaseAshtama", p.lang)}</div>)}{dr.length > 0 ? <div className="ty-insp-card ty-card-lift"><strong>{translate("ui.incomingDrishti", p.lang)}</strong><ul className="ty-insp-list">{dr.map((n) => <li key={n}>{n}</li>)}</ul></div> : null}{ov.length > 0 ? <div className="ty-insp-card ty-card-lift"><strong>{translate("ui.kutumbaOverlays", p.lang)}</strong><ul className="ty-insp-list">{ov.map((m) => <li key={`${m.relation}-${m.graha}`}>{`${getRelationLabel(m.relation, p.lang)}: ${getGrahaName(m.graha, p.lang)}`}</li>)}</ul></div> : null}{p.chart.remedyGuardrails.length > 0 ? <div className="ty-insp-card ty-card-lift"><strong>{translate("ui.remedyGuardrails", p.lang)}</strong>{p.chart.remedyGuardrails.map((r) => <p key={r.graha} className="ty-insp-sub">{`${getGrahaName(r.graha, p.lang)}: ${REM_CLASS_LBL[p.lang][r.classification]}${p.lang === "en" && r.notes ? ` — ${r.notes}` : ""}`}</p>)}</div> : null}<AiInsightCard title={translate("ai.title", p.lang)} language={p.lang} configured={p.ai?.configured ?? false} state={p.ai?.state ?? { status: "IDLE" }} onOpenSettings={p.ai?.onOpenSettings ?? (() => undefined)} {...(p.ai?.providerLabel ? { providerLabel: p.ai.providerLabel } : {})} {...(p.ai?.modelId ? { modelId: p.ai.modelId } : {})} {...(p.ai?.cachedEntry !== undefined ? { cachedEntry: p.ai.cachedEntry } : {})} {...(p.ai?.onGenerate ? { onGenerate: p.ai.onGenerate } : {})} {...(p.ai?.onRefresh ? { onRefresh: p.ai.onRefresh } : {})} /></>;
}
export function PlanetsTabContent(p: HouseTabBaseProps) {
  const sIdx = houseSignIndex(p.chart, p.house); const lord = LORDS[sIdx] ?? "Sun"; const lPos = p.chart.grahas.find((g) => g.graha === lord);
  const occ = p.chart.grahas.filter((g) => g.houseNumber === p.house); const dr = incomingDrishti(p.chart, p.house); const info = HOUSE_INFO[p.house] ?? HOUSE_INFO[1]!;
  if (occ.length > 0) return <><p className="ty-insp-sub ty-numeric">{translate("ui.showingPlanets", p.lang, { count: occ.length, house: p.house, rashi: getRashiName(sIdx, p.lang) })}</p>{occ.map((g) => <PlanetRow key={g.graha} g={g} chart={p.chart} lang={p.lang} lord={lord} lordHouse={lPos?.houseNumber} sel={p.selectedGraha === g.graha} onPick={() => p.onSelectGraha(g.graha)} />)}</>;
  return <><div className="ty-insp-card ty-card-lift"><strong>{translate("ui.noPlanetsInHouse", p.lang, { house: p.house })}</strong><span className="ty-numeric">{`${p.lang === "en" ? "Bhavadhipati" : translate("chartView.lordLabel", p.lang)}: ${getGrahaName(lord, p.lang)}${lPos ? ` → ${translate("chart.houseLabel", p.lang, { house: lPos.houseNumber })}` : ""}`}</span>{p.lang === "en" ? <span className="ty-insp-sub">{`${translate("inspector.note", p.lang)}: An empty house is still active. Read ${info.theme.toLowerCase()} through ${lord}${lPos ? ` in House ${lPos.houseNumber}` : ""} and any incoming aspects below.`}</span> : null}</div><div className="ty-insp-card ty-card-lift"><strong>{translate("ui.incomingAspects", p.lang, { house: p.house })}</strong>{dr.length > 0 ? <ul className="ty-insp-list">{dr.map((x) => <li key={x}>{x}</li>)}</ul> : <span className="ty-insp-sub">{translate("ui.noDirectAspect", p.lang, { house: p.house })}</span>}</div></>;
}
export function DashaTabContent(p: HouseTabBaseProps) {
  const moon = p.chart.grahas.find((g) => g.graha === "Moon"); const info = HOUSE_INFO[p.house] ?? HOUSE_INFO[1]!;
  const st = moon && isValidIsoDate(p.chart.input.birthDateIso) ? computeVimStack(p.chart.input.birthDateIso, moon.longitudeDeg, p.cursorIso) : null;
  if (!st) return <p className="ty-insp-card">{p.activeDashaLabel ? `${translate("ui.activeDasha", p.lang)}: ${p.activeDashaLabel}` : translate("states.dasha.warningApproxTime", p.lang)}</p>;
  const link = (g: GrahaId) => { const pos = p.chart.grahas.find((x) => x.graha === g); const rh = ruledHouses(p.chart, g); return `${getGrahaName(g, p.lang)}: H${pos?.houseNumber ?? "?"} (${rh.join(", ") || "?"})`; };
  return <><div className="ty-insp-card ty-card-lift"><strong>{translate("ui.birthBalance", p.lang)}</strong><span className="ty-numeric">{p.lang === "en" ? st.balText : `${getGrahaName(st.md.lord, p.lang)}`}</span></div>{([["Mahadasha (MD)", st.md], ["Antardasha (AD)", st.ad], ["Pratyantardasha (PD)", st.pd], ["Sookshma (SD)", st.sd], ["Prana (PrD)", st.prd]] as const).map(([lbl, item]) => <div key={lbl} className="ty-insp-card ty-card-lift"><strong>{`${p.lang === "en" ? lbl : translate("timeTravel.dashaLabel", p.lang)}: ${getGrahaName(item.lord, p.lang)}`}</strong><span className="ty-numeric">{`${formatDDMMYYYY(item.s)} ${p.lang === "en" ? "to" : "–"} ${formatDDMMYYYY(item.e)}`}</span></div>)}<div className="ty-insp-card ty-card-lift"><strong>{translate("ui.houseLink", p.lang, { house: p.house })}</strong><ul className="ty-insp-list ty-numeric"><li>{link(st.md.lord)}</li><li>{link(st.ad.lord)}</li><li>{link(st.pd.lord)}</li></ul></div>{p.lang === "en" ? <div className="ty-insp-card ty-card-lift"><strong>{translate("inspector.note", p.lang)}</strong><span className="ty-insp-sub">{`${st.md.lord} sets the broad theme (${GRAHA_PLAIN[st.md.lord]}), ${st.ad.lord} shapes the current chapter (${GRAHA_PLAIN[st.ad.lord]}), and ${st.pd.lord} highlights immediate priorities (${GRAHA_PLAIN[st.pd.lord]}). Watch how these touch ${info.theme.toLowerCase()}.`}</span></div> : null}{p.activeDashaLabel ? <p className="ty-insp-sub ty-numeric">{`${translate("ui.syncedDasha", p.lang)}: ${p.activeDashaLabel}`}</p> : null}</>;
}
export function TransitsTabContent(p: HouseTabBaseProps) {
  const sIdx = houseSignIndex(p.chart, p.house); const go = computeGochara(p.chart, p.house, p.cursorIso);
  const av = computeHouseAv(p.chart, sIdx, p.savBindus?.[p.house]); const asp = [...go.asp, ...incomingDrishti(p.chart, p.house)];
  const savTone = av.sav === undefined ? "data unavailable" : av.sav >= 28 ? "supportive buffer for steady results" : av.sav >= 25 ? "balanced capacity with steady effort" : "leaner buffer, so move step by step";
  return <><div className="ty-insp-card ty-card-lift ty-insp-warn"><strong>{translate("ui.sadeSatiHeading", p.lang, { date: formatDDMMYYYY(p.cursorIso) })}</strong><span>{p.lang === "en" ? go.sade : translate(go.sade.includes("Peak") ? "ui.phasePeak" : go.sade.includes("Rising") ? "ui.phaseRising" : go.sade.includes("Setting") ? "ui.phaseSetting" : go.sade.includes("Ashtama") ? "ui.phaseAshtama" : "ui.phaseClear", p.lang)}</span>{(p.transitFlags ?? []).map((f) => <span key={f}>{translate(f === "SadeSati" ? "ui.phasePeak" : "ui.phaseAshtama", p.lang)}</span>)}</div><div className="ty-insp-card ty-card-lift ty-numeric"><strong>{translate("ui.ashtakavargaHeading", p.lang, { house: p.house, rashi: getRashiName(sIdx, p.lang) })}</strong><span>{`${p.lang === "en" ? "SAV Bindus" : "SAV"}: ${av.sav ?? "—"}`}</span><span>{`${p.lang === "en" ? "Kakshya: " : ""}${locKLord(av.kLord, p.lang)} · ${av.kHas ? "+1" : "0"}`}</span><span className="ty-insp-sub">{`${p.lang === "en" ? "BAV: " : ""}${av.bav.map((b) => `${translate(`chart.grahaShort.${b.g}`, p.lang)} ${b.bindus}`).join(" · ")}`}</span></div><div className="ty-insp-card ty-card-lift"><strong>{translate("ui.gocharaHeading", p.lang, { house: p.house })}</strong>{go.occ.length > 0 ? <ul className="ty-insp-list">{go.occ.map((x) => <li key={x}>{x}</li>)}</ul> : <span className="ty-insp-sub">{translate("ui.noMajorTransit", p.lang, { house: p.house })}</span>}</div><div className="ty-insp-card ty-card-lift"><strong>{translate("ui.incomingAspects", p.lang, { house: p.house })}</strong>{asp.length > 0 ? <ul className="ty-insp-list">{asp.map((x) => <li key={x}>{x}</li>)}</ul> : <span className="ty-insp-sub">{translate("ui.noTransitAspect", p.lang)}</span>}</div>{p.lang === "en" ? <div className="ty-insp-card ty-card-lift"><strong>{translate("inspector.note", p.lang)}</strong><span className="ty-insp-sub">{`House ${p.house} holds ${av.sav ?? "N/A"} SAV points (${savTone}). ${go.occ.length > 0 ? `Active transits (${go.occ.join(", ")}) bring direct movement here.` : "Without planets inside this house right now, watch incoming aspects and its lord."} ${go.sade}.`}</span></div> : null}{p.chart.sandhiAlerts.map((a) => <div key={`${a.graha}-${a.boundaryKind}`} className="ty-insp-card ty-card-lift ty-numeric">{`${getGrahaName(a.graha, p.lang)} · ${a.orbDegrees.toFixed(1)}°`}</div>)}</>;
}
