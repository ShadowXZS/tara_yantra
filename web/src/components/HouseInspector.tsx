import { useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import { translate } from "../i18n/i18n";
import type { InspectorTab, SheetDetent } from "../state/consultationStore";
import { clampDateIso, isValidIsoDate } from "../state/timeTravel";
import type { ChartOutput, GrahaId, Language } from "../types/contracts";
import { formatDDMMYYYY } from "../utils/dateFormat";
import { ShastricTermHint, type ShastricTermKey } from "./common/ShastricTermHint";
import type { FamilyChartMarker } from "./SouthIndianChart";
import {
  DashaTabContent, GRAHA_MEANING, NAKSHATRAS, PlanetsTabContent, SummaryTabContent,
  TransitsTabContent, getDrishtiHouses, getPlanetBadges, resolveKpSubLord,
  type InspectorAiProps, type TransitCueFlag,
} from "./inspector/HouseTabContent";

export { GRAHA_MEANING, NAKSHATRAS, getDrishtiHouses, getPlanetBadges, resolveKpSubLord };
export type { TransitCueFlag };

export interface HouseInspectorProps {
  readonly chart: ChartOutput; readonly language: Language; readonly selectedHouseNumber: number;
  readonly selectedGraha: GrahaId | null; readonly activeTab: InspectorTab; readonly sheetDetent: SheetDetent;
  readonly onSelectHouse: (houseNumber: number) => void; readonly onSelectGraha: (graha: GrahaId | null) => void;
  readonly onTabChange: (tab: InspectorTab) => void; readonly onDetentChange: (detent: SheetDetent) => void;
  readonly savBindus?: Readonly<Partial<Record<number, number>>>; readonly drishtiNotes?: readonly string[];
  readonly transitFlags?: readonly TransitCueFlag[]; readonly activeDashaLabel?: string;
  readonly cursorDateIso?: string; readonly familyMarkers?: readonly FamilyChartMarker[]; readonly viewportMode?: "desktop" | "mobile";
  readonly aiConfigured?: boolean; readonly aiProviderLabel?: string; readonly aiModelId?: string;
  readonly aiState?: InspectorAiProps["state"]; readonly aiCachedEntry?: InspectorAiProps["cachedEntry"];
  readonly onGenerateAi?: () => void; readonly onRefreshAi?: () => void; readonly onOpenAiSettings?: () => void;
  readonly onToggleAiSummary?: (open: boolean) => void;
}

const TABS: readonly InspectorTab[] = ["summary", "planets", "dasha", "transits"];
const TAB_HINT: Record<InspectorTab, ShastricTermKey> = { summary: "lagna", planets: "nakshatra", dasha: "mahadashaAntardasha", transits: "gochara" };
const HOUSE_CSS = `
.ty-insp{box-sizing:border-box;background:var(--color-surface-elevated);color:var(--color-text-primary);border:1px solid var(--color-border-standard);box-shadow:var(--shadow-elevation-3);display:flex;flex-direction:column;font-family:var(--font-sans);overflow:auto}
.ty-insp-head,.ty-insp-nav{display:flex;align-items:center;gap:var(--space-2);padding:var(--space-3) var(--space-4);border-bottom:1px solid var(--color-border-subtle)}
.ty-insp-head{justify-content:space-between}
.ty-insp-title{margin:0;font-size:var(--text-h2);font-weight:600}
.ty-insp-sub{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-snug)}
.ty-insp-btn,.ty-insp-sel,.ty-insp-tab{border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);padding:0 var(--space-2);cursor:pointer}
.ty-insp-btn:hover,.ty-insp-sel:hover,.ty-insp-tab:hover{border-color:var(--color-border-accent)}
.ty-insp-sel{flex:1;min-width:0}
.ty-insp-tab{flex:1;min-width:68px}
.ty-insp-tab[aria-selected="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent);background:var(--color-surface-muted)}
.ty-insp-tabs{position:relative;display:flex;gap:var(--space-1);padding:var(--space-2) var(--space-4);border-bottom:1px solid var(--color-border-subtle);overflow-x:auto}
.ty-insp-body{padding:var(--space-4);display:flex;flex-direction:column;gap:var(--space-3);font-size:var(--text-body-sm)}
.ty-insp-card{border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);background:var(--color-surface-base);margin:0;display:grid;gap:var(--space-1)}
.ty-insp-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}
.ty-insp-pill{border:1px solid var(--color-border-accent);border-radius:var(--radius-xl);background:var(--color-surface-elevated);color:var(--color-text-accent);font-size:var(--text-label);font-weight:600;padding:0 var(--space-3);cursor:pointer}
.ty-insp-pill[aria-expanded="true"]{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}
.ty-insp[data-ai-inline="hidden"] .ty-insp-body .ty-ai-card{display:none}
.ty-insp-list{margin:0;padding-left:var(--space-4);display:grid;gap:var(--space-1)}
@media (min-width:768px){.ty-insp{width:var(--size-inspector-rail);min-width:var(--size-inspector-rail);position:sticky;top:var(--space-4);align-self:start;max-height:calc(100dvh - var(--space-8));border-radius:var(--radius-lg)}}
@media (max-width:767px){.ty-insp{position:fixed;left:0;right:0;bottom:0;z-index:var(--z-sheet);height:92dvh;border-radius:var(--radius-xl) var(--radius-xl) 0 0;transition:transform var(--duration-sheet) var(--ease-standard)}.ty-insp[data-detent="peek"]{transform:translateY(calc(100% - 76px))}.ty-insp[data-detent="half"]{transform:translateY(48%)}.ty-insp[data-detent="full"]{transform:translateY(0)}}
`;

const resolveCursor = (chart: ChartOutput, exp?: string): string =>
  exp && isValidIsoDate(exp) ? clampDateIso(exp) : (isValidIsoDate(chart.badge.computedAtIso?.slice(0, 10) ?? "") ? chart.badge.computedAtIso.slice(0, 10) : "2026-12-29");

function HouseControls(p: { readonly house: number; readonly lang: Language; readonly onSelectHouse: (h: number) => void }) {
  return (
    <div className="ty-insp-nav no-print">
      <button type="button" className="ty-touch-target ty-insp-btn" aria-label={translate("ui.prevHouse", p.lang)} onClick={() => p.onSelectHouse(((p.house + 10) % 12) + 1)}>←</button>
      <select aria-label={translate("ui.selectHouse", p.lang)} className="ty-touch-target ty-insp-sel ty-numeric" value={p.house} onChange={(e) => p.onSelectHouse(Number(e.target.value))}>
        {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{translate("chart.houseLabel", p.lang, { house: i + 1 })}</option>)}
      </select>
      <button type="button" className="ty-touch-target ty-insp-btn" aria-label={translate("ui.nextHouse", p.lang)} onClick={() => p.onSelectHouse((p.house % 12) + 1)}>→</button>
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
  const activeIdx = Math.max(0, TABS.indexOf(p.activeTab));
  return (
    <div role="tablist" aria-label={translate("ui.inspectorAria", p.lang)} className="ty-insp-tabs no-print">
      {TABS.map((tab, idx) => (
        <button key={tab} type="button" role="tab" aria-selected={p.activeTab === tab} className="ty-touch-target ty-insp-tab ty-seg-opt" onClick={() => p.onTabChange(tab)} onKeyDown={(e) => onKey(idx, e)}>
          {translate(`inspector.tabs.${tab}`, p.lang)}
        </button>
      ))}
      <span className="ty-tab-indicator" aria-hidden="true" style={{ width: "calc((100% - 32px) / 4)", transform: `translateX(${activeIdx * 100}%)` }} />
    </div>
  );
}

function renderInspectorTab(activeTab: InspectorTab, tabProps: Parameters<typeof SummaryTabContent>[0]) {
  if (activeTab === "summary") return <SummaryTabContent {...tabProps} />;
  if (activeTab === "planets") return <PlanetsTabContent {...tabProps} />;
  if (activeTab === "dasha") return <DashaTabContent {...tabProps} />;
  return <TransitsTabContent {...tabProps} />;
}

function buildTabProps(props: HouseInspectorProps, house: number, cursorIso: string) {
  const ai: InspectorAiProps = {
    configured: props.aiConfigured, providerLabel: props.aiProviderLabel, modelId: props.aiModelId,
    state: props.aiState, cachedEntry: props.aiCachedEntry,
    onGenerate: props.onGenerateAi, onRefresh: props.onRefreshAi, onOpenSettings: props.onOpenAiSettings,
  };
  return {
    chart: props.chart, house, lang: props.language, cursorIso, savBindus: props.savBindus,
    drishtiNotes: props.drishtiNotes, transitFlags: props.transitFlags, activeDashaLabel: props.activeDashaLabel,
    familyMarkers: props.familyMarkers, selectedGraha: props.selectedGraha, onSelectGraha: props.onSelectGraha, ai,
  };
}

export function HouseInspector(props: HouseInspectorProps) {
  const touchY = useRef<number | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const house = Math.min(12, Math.max(1, props.selectedHouseNumber));
  const cursorIso = resolveCursor(props.chart, props.cursorDateIso);
  const isMobFull = props.viewportMode === "mobile" && props.sheetDetent === "full";
  const toggleAi = (): void => { const next = !aiOpen; setAiOpen(next); props.onToggleAiSummary?.(next); if (next && props.activeTab !== "summary") props.onTabChange("summary"); };
  const onEsc = (e: KeyboardEvent<HTMLElement>): void => { if (e.key === "Escape" && props.sheetDetent !== "peek") props.onDetentChange("peek"); };
  const onTouchEnd = (e: TouchEvent<HTMLElement>): void => {
    const s = touchY.current; touchY.current = null; const end = e.changedTouches[0]?.clientY ?? null;
    if (s !== null && end !== null && Math.abs(end - s) >= 36) props.onDetentChange(end < s ? (props.sheetDetent === "peek" ? "half" : "full") : (props.sheetDetent === "full" ? "half" : "peek"));
  };
  const body = (
    <>
      <div className="ty-insp-head">
        <h2 className="ty-insp-title ty-numeric">{translate("chart.houseLabel", props.language, { house })}</h2>
        <button type="button" data-pill="house-ai-summary" className="ty-touch-target ty-insp-pill no-print" aria-expanded={aiOpen} aria-label={translate(aiOpen ? "chartView.aiSummaryHideAria" : "chartView.aiSummaryShowAria", props.language)} onClick={toggleAi}>{translate("chartView.aiSummaryPill", props.language)}</button>
      </div>
      <HouseControls house={house} lang={props.language} onSelectHouse={props.onSelectHouse} />
      <InspectorTabs activeTab={props.activeTab} lang={props.language} onTabChange={props.onTabChange} />
      <div className="ty-insp-nav no-print" style={{ justifyContent: "space-between", flexWrap: "wrap" }}><ShastricTermHint term={TAB_HINT[props.activeTab]} language={props.language} /><span className="ty-insp-sub ty-numeric">{formatDDMMYYYY(cursorIso)}</span></div>
      <div key={props.activeTab} className="ty-insp-body ty-tab-panel" role="tabpanel">
        {props.chart.badge.birthTimeApproximate ? <p className="ty-insp-card ty-insp-warn" role="status">{translate("states.consultation.warningApproxTime", props.language)}</p> : null}
        {renderInspectorTab(props.activeTab, buildTabProps(props, house, cursorIso))}
      </div>
    </>
  );
  return (
    <><style>{HOUSE_CSS}</style>
      {props.viewportMode === "mobile"
        ? <section className="ty-insp" data-layout="mobile-sheet" data-detent={props.sheetDetent} data-ai-inline={aiOpen ? "visible" : "hidden"} role={isMobFull ? "dialog" : "region"} aria-modal={isMobFull ? true : undefined} aria-label={translate("ui.chartDetailsAria", props.language)} onKeyDown={onEsc} onTouchStart={(e) => { touchY.current = e.touches[0]?.clientY ?? null; }} onTouchEnd={onTouchEnd}>{body}</section>
        : <aside className="ty-insp" data-layout="desktop-rail" data-detent={props.sheetDetent} data-ai-inline={aiOpen ? "visible" : "hidden"} aria-label={translate("ui.chartDetailsAria", props.language)} onKeyDown={onEsc}>{body}</aside>}
    </>
  );
}
