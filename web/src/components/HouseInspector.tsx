import type { KeyboardEvent } from "react";
import { getRetrogradeGlyph, translate } from "../i18n/i18n";
import type { InspectorTab, SheetDetent } from "../state/consultationStore";
import type { ChartOutput, GrahaId, GrahaPosition, Language } from "../types/contracts";

export type TransitCueFlag = "SadeSati" | "AshtamaShani";

export interface HouseInspectorProps {
  readonly chart: ChartOutput; readonly language: Language; readonly selectedHouseNumber: number;
  readonly selectedGraha: GrahaId | null; readonly activeTab: InspectorTab; readonly sheetDetent: SheetDetent;
  readonly onSelectHouse: (houseNumber: number) => void; readonly onSelectGraha: (graha: GrahaId | null) => void;
  readonly onTabChange: (tab: InspectorTab) => void; readonly onDetentChange: (detent: SheetDetent) => void;
  readonly savBindus?: Readonly<Partial<Record<number, number>>>; readonly drishtiNotes?: readonly string[];
  readonly transitFlags?: readonly TransitCueFlag[]; readonly viewportMode?: "desktop" | "mobile";
}

const TABS: readonly InspectorTab[] = ["summary", "planets", "dasha", "transits"];
const INSPECTOR_CSS = `
.ty-insp{background:var(--color-surface-elevated);color:var(--color-text-primary);border:1px solid var(--color-border-standard);box-shadow:var(--shadow-elevation-3);display:flex;flex-direction:column;font-family:var(--font-sans);overflow:auto}
.ty-insp-head,.ty-insp-nav{display:flex;align-items:center;gap:var(--space-2);padding:var(--space-2) var(--space-4);border-bottom:1px solid var(--color-border-subtle)}
.ty-insp-head{justify-content:space-between}.ty-insp-title{margin:0;font-size:var(--text-h2);font-weight:600}
.ty-insp-btn,.ty-insp-sel,.ty-insp-tab{border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);padding:0 var(--space-2);cursor:pointer}
.ty-insp-tab[aria-selected="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent);background:var(--color-surface-muted)}
.ty-insp-tabs{display:flex;gap:var(--space-1);padding:var(--space-2) var(--space-4);border-bottom:1px solid var(--color-border-subtle);overflow-x:auto}
.ty-insp-body{padding:var(--space-4);display:flex;flex-direction:column;gap:var(--space-2);font-size:var(--text-body-sm)}
.ty-insp-card{border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);background:var(--color-surface-base);margin:0}
.ty-insp-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}
@media (min-width: 768px){.ty-insp{width:var(--size-inspector-rail);min-width:var(--size-inspector-rail);position:sticky;top:var(--size-header-height);max-height:calc(100dvh - var(--size-header-height));border-radius:var(--radius-lg)}}
@media (max-width: 767px){.ty-insp{position:fixed;left:0;right:0;bottom:0;z-index:var(--z-sheet);height:92dvh;border-radius:var(--radius-xl) var(--radius-xl) 0 0;transition:transform var(--duration-sheet) var(--ease-standard)}.ty-insp[data-detent="peek"]{transform:translateY(calc(100% - 76px))}.ty-insp[data-detent="half"]{transform:translateY(48%)}.ty-insp[data-detent="full"]{transform:translateY(0)}}
`;

const nextDetent = (c: SheetDetent): SheetDetent => (c === "peek" ? "half" : c === "half" ? "full" : "peek");
const transitText = (f: TransitCueFlag): string => (f === "SadeSati" ? "Sade Sati" : "Ashtama Shani");

function PlanetRow(p: { readonly g: GrahaPosition; readonly chart: ChartOutput; readonly lang: Language; readonly sel: boolean; readonly onPick: () => void }) {
  const direct = p.chart.nodeMotionFlags.some((f) => f.graha === p.g.graha && f.isDirect);
  const alerts = p.chart.sandhiAlerts.filter((a) => a.graha === p.g.graha);
  const hSign = p.chart.houses.find((h) => h.houseNumber === p.g.houseNumber)?.signIndex;
  const chalit = hSign !== undefined && hSign !== p.g.signIndex;
  return (
    <button type="button" onClick={p.onPick} aria-pressed={p.sel} className="ty-touch-target ty-insp-btn" style={{ width: "100%", textAlign: "left", padding: "var(--space-2) var(--space-3)" }}>
      <strong>{translate(`chart.graha.${p.g.graha}`, p.lang)}</strong>{" "}
      <span className="ty-numeric">{`${p.g.degreeInSign.toFixed(2)}° · H${p.g.houseNumber}`}</span>
      {p.g.isRetrograde ? ` · ${translate("chart.retrogradeLabel", p.lang)} (${getRetrogradeGlyph(p.lang)})` : ""}
      {direct ? " · Direct node (speed > 0)" : ""}{p.g.isCombust ? ` · ${translate("chart.combustLabel", p.lang)}` : ""}{chalit ? " · Chalit Shift" : ""}
      {alerts.map((a) => ` · ${a.boundaryKind} Sandhi (${a.orbDegrees.toFixed(1)}°)`).join("")}
    </button>
  );
}

function SummaryPanel(p: { readonly chart: ChartOutput; readonly house: number; readonly savBindus: Readonly<Partial<Record<number, number>>> | undefined; readonly drishtiNotes: readonly string[] | undefined; readonly transitFlags: readonly TransitCueFlag[] | undefined }) {
  const cusp = p.chart.houses.find((h) => h.houseNumber === p.house);
  const count = p.chart.grahas.filter((g) => g.houseNumber === p.house).length;
  const bindu = p.savBindus?.[p.house];
  return (
    <>
      <div className="ty-insp-card">
        <div className="ty-numeric">{cusp ? `Cusp: ${cusp.longitudeDeg.toFixed(2)}°` : "Cusp: —"}</div>
        {bindu !== undefined ? <div className="ty-numeric">{`SAV bindus: ${bindu}`}</div> : null}
        <div>{`Planets in house: ${count}`}</div>
      </div>
      {(p.transitFlags ?? []).map((f) => <div key={f} className="ty-insp-card ty-insp-warn"><span className="ty-cue-pulse" aria-hidden="true">● </span>{transitText(f)}</div>)}
      {(p.drishtiNotes ?? []).length > 0 ? <div className="ty-insp-card"><strong>Drishti</strong><ul>{(p.drishtiNotes ?? []).map((n) => <li key={n}>{n}</li>)}</ul></div> : null}
      {p.chart.remedyGuardrails.length > 0 ? (
        <div className="ty-insp-card"><strong>Remedy Guardrails</strong>{p.chart.remedyGuardrails.map((r) => <p key={r.graha} style={{ margin: "var(--space-1) 0 0" }}>{`${r.graha}: ${r.classification}${r.notes ? ` — ${r.notes}` : ""}`}</p>)}</div>
      ) : null}
    </>
  );
}

function TransitsPanel(p: { readonly chart: ChartOutput; readonly transitFlags: readonly TransitCueFlag[] | undefined }) {
  return (
    <>
      {(p.transitFlags ?? []).map((f) => <div key={f} className="ty-insp-card ty-insp-warn"><span className="ty-cue-pulse" aria-hidden="true">● </span>{transitText(f)}</div>)}
      {p.chart.sandhiAlerts.map((a) => <div key={`${a.graha}-${a.boundaryKind}`} className="ty-insp-card">{`${a.graha} · ${a.boundaryKind} · `}<span className="ty-numeric">{`${a.orbDegrees.toFixed(1)}°`}</span></div>)}
    </>
  );
}

function HouseControls(p: { readonly house: number; readonly lang: Language; readonly onSelectHouse: (h: number) => void }) {
  return (
    <div className="ty-insp-nav no-print">
      <button type="button" className="ty-touch-target ty-insp-btn" aria-label="Previous house" onClick={() => p.onSelectHouse(((p.house + 10) % 12) + 1)}>←</button>
      <select aria-label="Select house" className="ty-touch-target ty-insp-sel ty-numeric" value={p.house} onChange={(e) => p.onSelectHouse(Number(e.target.value))}>
        {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{translate("chart.houseLabel", p.lang, { house: i + 1 })}</option>)}
      </select>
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
  return (
    <div role="tablist" aria-label="Inspector sections" className="ty-insp-tabs no-print">
      {TABS.map((tab, idx) => (
        <button key={tab} type="button" role="tab" aria-selected={p.activeTab === tab} className="ty-touch-target ty-insp-tab" onClick={() => p.onTabChange(tab)} onKeyDown={(e) => onKey(idx, e)}>
          {translate(`inspector.tabs.${tab}`, p.lang)}
        </button>
      ))}
    </div>
  );
}

export function HouseInspector(props: HouseInspectorProps) {
  const house = Math.min(12, Math.max(1, props.selectedHouseNumber));
  const isMobileFull = props.viewportMode === "mobile" && props.sheetDetent === "full";
  const toggleText = props.sheetDetent === "full" ? translate("inspector.collapseDetails", props.language) : translate("inspector.expandDetails", props.language);
  const onEscape = (e: KeyboardEvent<HTMLElement>): void => { if (e.key === "Escape" && props.sheetDetent !== "peek") props.onDetentChange("peek"); };
  const body = (
    <>
      <div className="ty-insp-head">
        <h2 className="ty-insp-title ty-numeric">{translate("chart.houseLabel", props.language, { house })}</h2>
        <button type="button" className="ty-touch-target ty-insp-btn no-print" onClick={() => props.onDetentChange(nextDetent(props.sheetDetent))}>{toggleText}</button>
      </div>
      <HouseControls house={house} lang={props.language} onSelectHouse={props.onSelectHouse} />
      <InspectorTabs activeTab={props.activeTab} lang={props.language} onTabChange={props.onTabChange} />
      <div className="ty-insp-body" role="tabpanel">
        {props.chart.badge.birthTimeApproximate ? <p className="ty-insp-card ty-insp-warn" role="status">{translate("states.consultation.warningApproxTime", props.language)}</p> : null}
        {props.activeTab === "summary" ? <SummaryPanel chart={props.chart} house={house} savBindus={props.savBindus} drishtiNotes={props.drishtiNotes} transitFlags={props.transitFlags} /> : null}
        {props.activeTab === "planets" ? props.chart.grahas.map((g) => <PlanetRow key={g.graha} g={g} chart={props.chart} lang={props.language} sel={props.selectedGraha === g.graha} onPick={() => props.onSelectGraha(g.graha)} />) : null}
        {props.activeTab === "dasha" ? <p className="ty-insp-card">{translate("states.dasha.warningApproxTime", props.language)}</p> : null}
        {props.activeTab === "transits" ? <TransitsPanel chart={props.chart} transitFlags={props.transitFlags} /> : null}
      </div>
    </>
  );
  return (
    <>
      <style>{INSPECTOR_CSS}</style>
      {props.viewportMode === "mobile" ? (
        <section className="ty-insp" data-layout="mobile-sheet" data-detent={props.sheetDetent} role={isMobileFull ? "dialog" : "region"} aria-modal={isMobileFull ? true : undefined} aria-label="Chart details" onKeyDown={onEscape}>{body}</section>
      ) : (
        <aside className="ty-insp" data-layout="desktop-rail" data-detent={props.sheetDetent} aria-label="Chart details" onKeyDown={onEscape}>{body}</aside>
      )}
    </>
  );
}
