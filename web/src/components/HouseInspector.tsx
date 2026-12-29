import { useRef, type KeyboardEvent, type TouchEvent } from "react";
import { getRetrogradeGlyph, translate } from "../i18n/i18n";
import type { InspectorTab, SheetDetent } from "../state/consultationStore";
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
  readonly familyMarkers?: readonly FamilyChartMarker[]; readonly viewportMode?: "desktop" | "mobile";
}

const TABS: readonly InspectorTab[] = ["summary", "planets", "dasha", "transits"];
const RASHIS = ["Aries / Mesha", "Taurus / Vrishabha", "Gemini / Mithuna", "Cancer / Karka", "Leo / Simha", "Virgo / Kanya", "Libra / Tula", "Scorpio / Vrishchika", "Sagittarius / Dhanu", "Capricorn / Makara", "Aquarius / Kumbha", "Pisces / Meena"] as const;
const LORDS: readonly GrahaId[] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const NAKSHATRAS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"] as const;
const VIM_ORDER: readonly GrahaId[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const VIM_YRS: readonly number[] = [7, 20, 6, 10, 7, 18, 16, 19, 17];
const MEANING: Record<GrahaId, string> = { Sun: "Vitality, authority, father", Moon: "Mind, comfort, mother", Mars: "Drive, courage, land", Mercury: "Intellect, trade, speech", Jupiter: "Wisdom, dharma, growth", Venus: "Harmony, arts, spouse", Saturn: "Discipline, karma, endurance", Rahu: "Ambition, foreign, disruption", Ketu: "Detachment, intuition, moksha" };
const HOUSE_CSS = `.ty-insp{background:var(--color-surface-elevated);color:var(--color-text-primary);border:1px solid var(--color-border-standard);box-shadow:var(--shadow-elevation-3);display:flex;flex-direction:column;font-family:var(--font-sans);overflow:auto}.ty-insp-head,.ty-insp-nav{display:flex;align-items:center;gap:var(--space-2);padding:var(--space-2) var(--space-4);border-bottom:1px solid var(--color-border-subtle)}.ty-insp-head{justify-content:space-between}.ty-insp-title{margin:0;font-size:var(--text-h2);font-weight:600}.ty-insp-sub{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}.ty-insp-btn,.ty-insp-sel,.ty-insp-tab{border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);padding:0 var(--space-2);cursor:pointer}.ty-insp-tab[aria-selected="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent);background:var(--color-surface-muted)}.ty-insp-tabs{display:flex;gap:var(--space-1);padding:var(--space-2) var(--space-4);border-bottom:1px solid var(--color-border-subtle);overflow-x:auto}.ty-insp-body{padding:var(--space-4);display:flex;flex-direction:column;gap:var(--space-2);font-size:var(--text-body-sm)}.ty-insp-card{border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);background:var(--color-surface-base);margin:0;display:grid;gap:var(--space-1)}.ty-insp-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}.ty-insp-list{margin:0;padding-left:var(--space-4);display:grid;gap:var(--space-1)}@media (min-width:768px){.ty-insp{width:var(--size-inspector-rail);min-width:var(--size-inspector-rail);position:sticky;top:var(--size-header-height);max-height:calc(100dvh - var(--size-header-height));border-radius:var(--radius-lg)}}@media (max-width:767px){.ty-insp{position:fixed;left:0;right:0;bottom:0;z-index:var(--z-sheet);height:92dvh;border-radius:var(--radius-xl) var(--radius-xl) 0 0;transition:transform var(--duration-sheet) var(--ease-standard)}.ty-insp[data-detent="peek"]{transform:translateY(calc(100% - 76px))}.ty-insp[data-detent="half"]{transform:translateY(48%)}.ty-insp[data-detent="full"]{transform:translateY(0)}}`;
const nextDetent = (c: SheetDetent): SheetDetent => (c === "peek" ? "half" : c === "half" ? "full" : "peek");
const transitText = (f: TransitCueFlag): string => (f === "SadeSati" ? "Sade Sati" : "Ashtama Shani");

export function resolveKpSubLord(longitudeDeg: number): GrahaId {
  const lon = ((longitudeDeg % 360) + 360) % 360;
  const nakSpan = 360 / 27;
  const nakIdx = Math.floor(lon / nakSpan);
  const start = nakIdx % 9;
  const offset = (lon - nakIdx * nakSpan) / nakSpan;
  let acc = 0;
  for (let i = 0; i < 9; i += 1) {
    const idx = (start + i) % 9;
    acc += (VIM_YRS[idx] ?? 0) / 120;
    if (offset <= acc + 1e-9) return VIM_ORDER[idx] ?? "Ketu";
  }
  return VIM_ORDER[start] ?? "Ketu";
}

function incomingDrishti(chart: ChartOutput, house: number): string[] {
  const out: string[] = [];
  for (const g of chart.grahas) {
    const dist = ((house - g.houseNumber + 12) % 12) + 1;
    const special = (g.graha === "Mars" && (dist === 4 || dist === 8)) || (g.graha === "Jupiter" && (dist === 5 || dist === 9)) || (g.graha === "Saturn" && (dist === 3 || dist === 10)) || ((g.graha === "Rahu" || g.graha === "Ketu") && (dist === 5 || dist === 9));
    if (dist === 7 || special) out.push(`${g.graha} (H${g.houseNumber}) casts ${dist}th${special ? " special" : ""} Drishti`);
  }
  return out;
}

function PlanetRow(p: { readonly g: GrahaPosition; readonly chart: ChartOutput; readonly lang: Language; readonly sel: boolean; readonly onPick: () => void }) {
  const { g, chart } = p;
  const nak = NAKSHATRAS[g.nakshatraIndex] ?? `Nak ${g.nakshatraIndex + 1}`;
  const sub = resolveKpSubLord(g.longitudeDeg);
  const direct = chart.nodeMotionFlags.some((f) => f.graha === g.graha && f.isDirect);
  const alerts = chart.sandhiAlerts.filter((a) => a.graha === g.graha);
  const status = [g.isRetrograde ? `${translate("chart.retrogradeLabel", p.lang)} (${getRetrogradeGlyph(p.lang)})` : "", direct ? "Direct" : "", g.isCombust ? translate("chart.combustLabel", p.lang) : "", ...alerts.map((a) => `${a.boundaryKind} Sandhi (${a.orbDegrees.toFixed(1)}°)`)].filter(Boolean).join(" · ") || "Direct";
  return (
    <button type="button" onClick={p.onPick} aria-pressed={p.sel} className="ty-touch-target ty-insp-btn" style={{ width: "100%", textAlign: "left", padding: "var(--space-2) var(--space-3)", display: "grid", gap: "2px" }}>
      <strong>{translate(`chart.graha.${g.graha}`, p.lang)} <span className="ty-numeric">{`${g.degreeInSign.toFixed(2)}° · H${g.houseNumber}`}</span></strong>
      <span className="ty-insp-sub ty-numeric">{`${nak} Pada ${g.pada} · KP Sub: ${sub} · ${status}`}</span>
      <span className="ty-insp-sub">{MEANING[g.graha]}</span>
    </button>
  );
}

function SummaryPanel(p: { readonly chart: ChartOutput; readonly house: number; readonly lang: Language; readonly savBindus: Readonly<Partial<Record<number, number>>> | undefined; readonly drishtiNotes: readonly string[] | undefined; readonly transitFlags: readonly TransitCueFlag[] | undefined; readonly activeDashaLabel: string | undefined; readonly familyMarkers: readonly FamilyChartMarker[] | undefined; readonly selectedGraha: GrahaId | null; readonly onSelectGraha: (g: GrahaId | null) => void }) {
  const ascSign = Math.floor((((p.chart.ascendantDeg % 360) + 360) % 360) / 30);
  const signIdx = (ascSign + p.house - 1) % 12;
  const lord = LORDS[signIdx] ?? "Sun";
  const lordPos = p.chart.grahas.find((g) => g.graha === lord);
  const occupants = p.chart.grahas.filter((g) => g.houseNumber === p.house);
  const overlays = (p.familyMarkers ?? []).filter((m) => m.signIndex === signIdx);
  const drishti = [...(p.drishtiNotes ?? []), ...incomingDrishti(p.chart, p.house)];
  const bindu = p.savBindus?.[p.house];
  return (
    <>
      <div className="ty-insp-card">
        <strong>{RASHIS[signIdx] ?? `Sign ${signIdx + 1}`}</strong>
        <div className="ty-numeric">{`Bhavadhipati: ${lord}${lordPos ? ` → H${lordPos.houseNumber} (${RASHIS[lordPos.signIndex] ?? ""})` : ""}`}</div>
        <div className={bindu !== undefined ? "ty-numeric" : "ty-insp-sub"}>{bindu !== undefined ? `SAV Bindus: ${bindu}` : "SAV Bindus: N/A"}</div>
        {p.activeDashaLabel ? <div className="ty-numeric">{`Active Dasha: ${p.activeDashaLabel}`}</div> : null}
      </div>
      {occupants.length > 0 ? occupants.map((g) => <PlanetRow key={g.graha} g={g} chart={p.chart} lang={p.lang} sel={p.selectedGraha === g.graha} onPick={() => p.onSelectGraha(g.graha)} />) : <p className="ty-insp-card ty-insp-sub">No natal planets placed in this house.</p>}
      {(p.transitFlags ?? []).map((f) => <div key={f} className="ty-insp-card ty-insp-warn"><span className="ty-cue-pulse" aria-hidden="true">● </span>{transitText(f)}</div>)}
      {drishti.length > 0 ? <div className="ty-insp-card"><strong>Incoming Graha Drishti</strong><ul className="ty-insp-list">{drishti.map((n) => <li key={n}>{n}</li>)}</ul></div> : null}
      {overlays.length > 0 ? <div className="ty-insp-card"><strong>Kutumba Overlays</strong><ul className="ty-insp-list">{overlays.map((m) => <li key={`${m.relation}-${m.graha}`}>{`${m.relation}: ${m.graha}`}</li>)}</ul></div> : null}
      {p.chart.remedyGuardrails.length > 0 ? <div className="ty-insp-card"><strong>Remedy Guardrails</strong>{p.chart.remedyGuardrails.map((r) => <p key={r.graha} className="ty-insp-sub">{`${r.graha}: ${r.classification}${r.notes ? ` — ${r.notes}` : ""}`}</p>)}</div> : null}
    </>
  );
}

function HouseControls(p: { readonly house: number; readonly lang: Language; readonly onSelectHouse: (h: number) => void }) {
  return (
    <div className="ty-insp-nav no-print">
      <button type="button" className="ty-touch-target ty-insp-btn" aria-label="Previous house" onClick={() => p.onSelectHouse(((p.house + 10) % 12) + 1)}>←</button>
      <select aria-label="Select house" className="ty-touch-target ty-insp-sel ty-numeric" value={p.house} onChange={(e) => p.onSelectHouse(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{translate("chart.houseLabel", p.lang, { house: i + 1 })}</option>)}</select>
      <button type="button" className="ty-touch-target ty-insp-btn" aria-label="Next house" onClick={() => p.onSelectHouse((p.house % 12) + 1)}>→</button>
    </div>
  );
}

function InspectorTabs(p: { readonly activeTab: InspectorTab; readonly lang: Language; readonly onTabChange: (t: InspectorTab) => void }) {
  const onKey = (idx: number, e: KeyboardEvent<HTMLButtonElement>): void => {
    if (e.key === "ArrowRight") p.onTabChange(TABS[(idx + 1) % TABS.length] ?? "summary");
    if (e.key === "ArrowLeft") p.onTabChange(TABS[(idx + TABS.length - 1) % TABS.length] ?? "summary");
    if (e.key === "Home") p.onTabChange("summary");
    if (e.key === "End") p.onTabChange("transits");
  };
  return <div role="tablist" aria-label="Inspector sections" className="ty-insp-tabs no-print">{TABS.map((tab, idx) => <button key={tab} type="button" role="tab" aria-selected={p.activeTab === tab} className="ty-touch-target ty-insp-tab" onClick={() => p.onTabChange(tab)} onKeyDown={(e) => onKey(idx, e)}>{translate(`inspector.tabs.${tab}`, p.lang)}</button>)}</div>;
}

export function HouseInspector(props: HouseInspectorProps) {
  const touchY = useRef<number | null>(null);
  const house = Math.min(12, Math.max(1, props.selectedHouseNumber));
  const isMobileFull = props.viewportMode === "mobile" && props.sheetDetent === "full";
  const toggleText = props.sheetDetent === "full" ? translate("inspector.collapseDetails", props.language) : translate("inspector.expandDetails", props.language);
  const onEscape = (e: KeyboardEvent<HTMLElement>): void => { if (e.key === "Escape" && props.sheetDetent !== "peek") props.onDetentChange("peek"); };
  const onTouchStart = (e: TouchEvent<HTMLElement>): void => { touchY.current = e.touches[0]?.clientY ?? null; };
  const onTouchEnd = (e: TouchEvent<HTMLElement>): void => {
    const startY = touchY.current; touchY.current = null;
    const endY = e.changedTouches[0]?.clientY ?? null;
    if (startY === null || endY === null || Math.abs(endY - startY) < 36) return;
    if (endY < startY) props.onDetentChange(props.sheetDetent === "peek" ? "half" : "full");
    else props.onDetentChange(props.sheetDetent === "full" ? "half" : "peek");
  };
  const body = (
    <>
      <div className="ty-insp-head"><h2 className="ty-insp-title ty-numeric">{translate("chart.houseLabel", props.language, { house })}</h2><button type="button" className="ty-touch-target ty-insp-btn no-print" onClick={() => props.onDetentChange(nextDetent(props.sheetDetent))}>{toggleText}</button></div>
      <HouseControls house={house} lang={props.language} onSelectHouse={props.onSelectHouse} />
      <InspectorTabs activeTab={props.activeTab} lang={props.language} onTabChange={props.onTabChange} />
      <div className="ty-insp-body" role="tabpanel">
        {props.chart.badge.birthTimeApproximate ? <p className="ty-insp-card ty-insp-warn" role="status">{translate("states.consultation.warningApproxTime", props.language)}</p> : null}
        {props.activeTab === "summary" ? <SummaryPanel chart={props.chart} house={house} lang={props.language} savBindus={props.savBindus} drishtiNotes={props.drishtiNotes} transitFlags={props.transitFlags} activeDashaLabel={props.activeDashaLabel} familyMarkers={props.familyMarkers} selectedGraha={props.selectedGraha} onSelectGraha={props.onSelectGraha} /> : null}
        {props.activeTab === "planets" ? props.chart.grahas.map((g) => <PlanetRow key={g.graha} g={g} chart={props.chart} lang={props.language} sel={props.selectedGraha === g.graha} onPick={() => props.onSelectGraha(g.graha)} />) : null}
        {props.activeTab === "dasha" ? <p className="ty-insp-card">{props.activeDashaLabel ? `Active Dasha: ${props.activeDashaLabel}` : translate("states.dasha.warningApproxTime", props.language)}</p> : null}
        {props.activeTab === "transits" ? <>{(props.transitFlags ?? []).map((f) => <div key={f} className="ty-insp-card ty-insp-warn"><span className="ty-cue-pulse" aria-hidden="true">● </span>{transitText(f)}</div>)}{props.chart.sandhiAlerts.map((a) => <div key={`${a.graha}-${a.boundaryKind}`} className="ty-insp-card">{`${a.graha} · ${a.boundaryKind} · ${a.orbDegrees.toFixed(1)}°`}</div>)}</> : null}
      </div>
    </>
  );
  return <><style>{HOUSE_CSS}</style>{props.viewportMode === "mobile" ? <section className="ty-insp" data-layout="mobile-sheet" data-detent={props.sheetDetent} role={isMobileFull ? "dialog" : "region"} aria-modal={isMobileFull ? true : undefined} aria-label="Chart details" onKeyDown={onEscape} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>{body}</section> : <aside className="ty-insp" data-layout="desktop-rail" data-detent={props.sheetDetent} aria-label="Chart details" onKeyDown={onEscape}>{body}</aside>}</>;
}