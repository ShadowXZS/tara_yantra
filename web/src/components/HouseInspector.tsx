import { useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import { getRashiName, translate } from "../i18n/i18n";
import type { InspectorTab, SheetDetent } from "../state/consultationStore";
import { clampDateIso, isValidIsoDate } from "../state/timeTravel";
import type { ChartOutput, GrahaId, Language, MultiDashaResult, MultiDashaSystemId } from "../types/contracts";
import { formatDDMMYYYY, getLocalTodayIso } from "../utils/dateFormat";
import { DASHA_CATEGORIES, computeMultiDashaOnDemand, formatDashaDateRange, getActiveDashaStackList, getDashaCatalogEntry, getDashaCategoryLabel, getDashaIdentifierLabel, getDashaLevelLabel, getDashaSystemLabel, getDashaSystemsByCategory, isMultiDashaSystemId } from "../utils/dashaSystems";
import { ShastricTermHint, type ShastricTermKey } from "./common/ShastricTermHint";
import type { FamilyChartMarker } from "./SouthIndianChart";
import { DashaTabContent, GRAHA_MEANING, NAKSHATRAS, PlanetsTabContent, SummaryTabContent, TransitsTabContent, getDrishtiHouses, getPlanetBadges, resolveKpSubLord, type InspectorAiProps, type TransitCueFlag } from "./inspector/HouseTabContent";

export { GRAHA_MEANING, NAKSHATRAS, getDrishtiHouses, getPlanetBadges, resolveKpSubLord };
export type { TransitCueFlag };
export interface HouseInspectorProps {
  readonly chart: ChartOutput; readonly language: Language; readonly selectedHouseNumber: number; readonly selectedGraha: GrahaId | null;
  readonly activeTab: InspectorTab; readonly sheetDetent: SheetDetent; readonly onSelectHouse: (houseNumber: number) => void;
  readonly onSelectGraha: (graha: GrahaId | null) => void; readonly onTabChange: (tab: InspectorTab) => void; readonly onDetentChange: (detent: SheetDetent) => void;
  readonly savBindus?: Readonly<Partial<Record<number, number>>>; readonly drishtiNotes?: readonly string[]; readonly transitFlags?: readonly TransitCueFlag[];
  readonly activeDashaLabel?: string; readonly cursorDateIso?: string; readonly familyMarkers?: readonly FamilyChartMarker[]; readonly viewportMode?: "desktop" | "tablet-portrait" | "mobile";
  readonly activeDashaSystem?: MultiDashaSystemId; readonly onDashaSystemChange?: (next: MultiDashaSystemId) => void;
  readonly aiConfigured?: boolean; readonly aiProviderLabel?: string; readonly aiModelId?: string; readonly aiState?: InspectorAiProps["state"];
  readonly aiCachedEntry?: InspectorAiProps["cachedEntry"]; readonly onGenerateAi?: () => void; readonly onRefreshAi?: () => void; readonly onOpenAiSettings?: () => void;
}
const TABS: readonly InspectorTab[] = ["summary", "planets", "dasha", "transits"];
const TAB_HINT: Record<InspectorTab, ShastricTermKey> = { summary: "lagna", planets: "nakshatra", dasha: "mahadashaAntardasha", transits: "gochara" };
const HOUSE_CSS = `
.ty-insp{box-sizing:border-box;width:100%;max-width:100%;min-width:0;min-height:0;background:var(--color-surface-elevated);color:var(--color-text-primary);border:1px solid var(--color-border-standard);box-shadow:var(--shadow-elevation-3);display:flex;flex-direction:column;font-family:var(--font-sans);overflow:hidden}
.shrink-0{flex-shrink:0}.flex-1{flex:1 1 0%}.min-h-0{min-height:0}.overflow-y-auto{overflow-y:auto}.overscroll-contain{overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
.ty-insp-head,.ty-insp-nav{flex-shrink:0;display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);padding:var(--space-3) var(--space-4);border-bottom:1px solid var(--color-border-subtle);min-width:0}
.ty-insp-head{justify-content:space-between}.ty-insp-head-mob{cursor:pointer}.ty-insp-title{margin:0;font-size:var(--text-h2);font-weight:600;min-width:0;overflow-wrap:break-word}
.ty-insp-sub{margin:0;min-width:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal);white-space:normal;overflow-wrap:anywhere;word-break:break-word}
.ty-insp-btn,.ty-insp-sel,.ty-insp-tab{border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);padding:0 var(--space-2);cursor:pointer;min-width:0}.ty-insp-btn:hover,.ty-insp-sel:hover,.ty-insp-tab:hover{border-color:var(--color-border-accent)}
.ty-insp-planet{width:100%;max-width:100%;min-width:0;flex:0 0 auto;height:auto;overflow:visible;box-sizing:border-box;text-align:start;padding:var(--space-2) var(--space-3);display:flex;flex-direction:column;align-items:stretch;gap:var(--space-1);white-space:normal;overflow-wrap:anywhere;word-break:break-word;line-height:var(--leading-normal)}.ty-insp-planet>span{flex:0 0 auto;min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere;word-break:break-word}.ty-insp-planet-head{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:var(--space-1) var(--space-2);min-width:0;max-width:100%}
.ty-insp-sel{flex:1;min-width:0}.ty-insp-tab{flex:1 1 0%;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ty-insp-tab[aria-selected="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent);background:var(--color-surface-muted)}
.ty-insp-tabs{position:sticky;top:0;z-index:2;flex-shrink:0;display:flex;gap:var(--space-1);padding:var(--space-2) var(--space-4);border-bottom:1px solid var(--color-border-subtle);background:var(--color-surface-elevated);overflow-x:auto;min-width:0}
.ty-insp-body{flex:1 1 auto;min-height:0;min-width:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding:var(--space-4);display:flex;flex-direction:column;gap:var(--space-3);font-size:var(--text-body-sm)}.ty-insp-body>*{flex:0 0 auto;min-width:0;max-width:100%}
.ty-insp-card{min-width:0;max-width:100%;box-sizing:border-box;border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);background:var(--color-surface-base);margin:0;display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-1);overflow-wrap:anywhere;word-break:break-word;line-height:var(--leading-normal)}.ty-insp-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}
.ty-insp[data-ai-inline="hidden"] .ty-insp-body .ty-ai-card{display:none}.ty-insp-list{margin:0;min-width:0;padding-inline-start:var(--space-4);display:grid;gap:var(--space-1);overflow-wrap:anywhere;word-break:break-word}.ty-insp-backdrop{position:fixed;inset:0;z-index:calc(var(--z-sheet) - 1);background:var(--color-surface-scrim)}
.ty-insp[data-layout="tablet-portrait-stack"]{position:static;width:100%;min-width:0;max-width:100%;max-height:none;border-radius:var(--radius-lg)}
@media (min-width:768px) and (max-width:1023px),(min-width:768px) and (max-width:1199px) and (orientation:portrait){.ty-insp{position:static;width:100%;min-width:0;max-height:none;border-radius:var(--radius-lg)}}
@media (min-width:1024px) and (max-width:1199px) and (orientation:landscape){.ty-insp{width:100%;min-width:0;max-width:340px;min-height:0;position:sticky;top:var(--space-4);align-self:start;max-height:calc(100dvh - var(--space-8));border-radius:var(--radius-lg)}.ty-insp-body{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden}}
@media (min-width:1200px){.ty-insp{width:var(--size-inspector-rail);min-width:var(--size-inspector-rail);min-height:0;position:sticky;top:var(--space-4);align-self:start;max-height:calc(100dvh - var(--space-8));border-radius:var(--radius-lg)}.ty-insp-body{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden}}
@media (max-width:767px){.ty-insp{position:fixed;left:0;right:0;bottom:0;z-index:var(--z-sheet);height:92dvh;border-radius:var(--radius-xl) var(--radius-xl) 0 0;transition:transform var(--duration-sheet) var(--ease-standard)}.ty-insp[data-detent="peek"]{transform:translateY(calc(100% - 76px))}.ty-insp[data-detent="half"]{transform:translateY(48%)}.ty-insp[data-detent="full"]{transform:translateY(0)}}
`;
let bodyLockCount = 0; let savedOverflow = ""; let savedOverscroll = "";
/** Ref-counted, idempotent document.body scroll lock for mobile focused overlay mode. */
export function acquireBodyScrollLock(): () => void {
  if (typeof document === "undefined" || !document.body?.style) return () => undefined;
  if (bodyLockCount === 0) { savedOverflow = document.body.style.overflow; savedOverscroll = document.body.style.overscrollBehavior; document.body.style.overflow = "hidden"; document.body.style.overscrollBehavior = "none"; }
  bodyLockCount += 1; let released = false;
  return () => { if (released) return; released = true; bodyLockCount = Math.max(0, bodyLockCount - 1); if (bodyLockCount === 0 && typeof document !== "undefined" && document.body?.style) { document.body.style.overflow = savedOverflow; document.body.style.overscrollBehavior = savedOverscroll; } };
}
const resolveCursor = (chart: ChartOutput, exp?: string): string =>
  exp && isValidIsoDate(exp) ? clampDateIso(exp) : (isValidIsoDate(chart.badge.computedAtIso?.slice(0, 10) ?? "") ? chart.badge.computedAtIso.slice(0, 10) : getLocalTodayIso());
function HouseControls(p: { readonly house: number; readonly lang: Language; readonly onSelectHouse: (h: number) => void }) {
  return (
    <div className="ty-insp-nav no-print">
      <button type="button" className="ty-touch-target ty-insp-btn" aria-label={translate("ui.prevHouse", p.lang)} onClick={() => p.onSelectHouse(((p.house + 10) % 12) + 1)}>←</button>
      <select aria-label={translate("ui.selectHouse", p.lang)} className="ty-touch-target ty-insp-sel ty-numeric" value={p.house} onChange={(e) => p.onSelectHouse(Number(e.target.value))}>{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{translate("chart.houseLabel", p.lang, { house: i + 1 })}</option>)}</select>
      <button type="button" className="ty-touch-target ty-insp-btn" aria-label={translate("ui.nextHouse", p.lang)} onClick={() => p.onSelectHouse((p.house % 12) + 1)}>→</button>
    </div>
  );
}
function InspectorTabs(p: { readonly activeTab: InspectorTab; readonly lang: Language; readonly onTabChange: (t: InspectorTab) => void }) {
  const onKey = (idx: number, e: KeyboardEvent<HTMLButtonElement>): void => {
    if (e.key === "ArrowRight") p.onTabChange(TABS[(idx + 1) % TABS.length] ?? "summary");
    if (e.key === "ArrowLeft") p.onTabChange(TABS[(idx + TABS.length - 1) % TABS.length] ?? "summary");
    if (e.key === "Home") p.onTabChange("summary"); if (e.key === "End") p.onTabChange("transits");
  };
  const activeIdx = Math.max(0, TABS.indexOf(p.activeTab));
  return (
    <div role="tablist" aria-label={translate("ui.inspectorAria", p.lang)} className="ty-insp-tabs shrink-0 no-print">
      {TABS.map((tab, idx) => <button key={tab} type="button" role="tab" aria-selected={p.activeTab === tab} className="ty-touch-target ty-insp-tab ty-seg-opt" onClick={() => p.onTabChange(tab)} onKeyDown={(e) => onKey(idx, e)}>{translate(`inspector.tabs.${tab}`, p.lang)}</button>)}
      <span className="ty-tab-indicator" aria-hidden="true" style={{ width: "calc((100% - 32px) / 4)", transform: `translateX(${activeIdx * 100}%)` }} />
    </div>
  );
}
function MultiDashaPanel(p: { readonly chart: ChartOutput; readonly lang: Language; readonly cursorIso: string; readonly system: MultiDashaSystemId; readonly onChange: (s: MultiDashaSystemId) => void; readonly fallback: Parameters<typeof DashaTabContent>[0] }) {
  const [res, setRes] = useState<MultiDashaResult | null>(null);
  useEffect(() => {
    if (p.system === "Vimshottari") { setRes(null); return; }
    const out = computeMultiDashaOnDemand(p.system, p.chart, p.cursorIso, 3);
    setRes(out.ok ? out.result : null);
  }, [p.system, p.chart, p.cursorIso]);
  const meta = getDashaCatalogEntry(p.system); const stack = getActiveDashaStackList(res);
  const selector = (
    <div className="ty-insp-card ty-numeric" data-dasha-selector-card="true">
      <label className="ty-insp-sub" htmlFor="ty-insp-dasha-sel">{translate("dasha.selectorLabel", p.lang)}</label>
      <select id="ty-insp-dasha-sel" data-dasha-selector="true" aria-label={translate("dasha.selectorAria", p.lang)} className="ty-touch-target ty-insp-sel ty-numeric" value={p.system} onChange={(e) => { if (isMultiDashaSystemId(e.target.value)) p.onChange(e.target.value); }}>
        {DASHA_CATEGORIES.map((cat) => <optgroup key={cat} label={getDashaCategoryLabel(cat, p.lang)}>{getDashaSystemsByCategory(cat).map((it) => <option key={it.id} value={it.id}>{getDashaSystemLabel(it.id, p.lang)}</option>)}</optgroup>)}
      </select>
    </div>
  );
  if (p.system === "Vimshottari") return <>{selector}<DashaTabContent {...p.fallback} /></>;
  const modeLabel = res?.meta.kalaMode ? translate(res.meta.kalaMode === "Savya" ? "dasha.savya" : "dasha.apasavya", p.lang) : null;
  return (
    <>{selector}
      <div className="ty-insp-card ty-numeric"><strong>{getDashaSystemLabel(p.system, p.lang)}</strong><span className="ty-insp-sub">{`${getDashaCategoryLabel(meta.category, p.lang)} · ${translate("dasha.cycleYears", p.lang, { years: res?.meta.cycleYears ?? meta.cycleYears })}`}</span>{modeLabel ? <span className="ty-insp-sub">{`${translate("dasha.kalaMode", p.lang)}: ${modeLabel}${res?.meta.dehaSignIndex !== undefined ? ` · ${translate("dasha.deha", p.lang)}: ${getRashiName(res.meta.dehaSignIndex, p.lang)}` : ""}${res?.meta.jeevaSignIndex !== undefined ? ` · ${translate("dasha.jeeva", p.lang)}: ${getRashiName(res.meta.jeevaSignIndex, p.lang)}` : ""}`}</span> : null}</div>
      {stack.length > 0 ? stack.map((it) => <div key={`${it.level}-${it.startIso}`} className="ty-insp-card ty-numeric"><strong>{`${getDashaLevelLabel(it.level, p.lang)}: ${getDashaIdentifierLabel(it, p.lang)}`}</strong><span>{formatDashaDateRange(it)}</span></div>) : <p className="ty-insp-card ty-insp-sub ty-numeric">{`${translate("dasha.activePeriod", p.lang)}: ${formatDDMMYYYY(p.cursorIso)}`}</p>}
    </>
  );
}
function buildTabProps(props: HouseInspectorProps, house: number, cursorIso: string) {
  const ai: InspectorAiProps = { configured: props.aiConfigured, providerLabel: props.aiProviderLabel, modelId: props.aiModelId, state: props.aiState, cachedEntry: props.aiCachedEntry, onGenerate: props.onGenerateAi, onRefresh: props.onRefreshAi, onOpenSettings: props.onOpenAiSettings };
  return { chart: props.chart, house, lang: props.language, cursorIso, savBindus: props.savBindus, drishtiNotes: props.drishtiNotes, transitFlags: props.transitFlags, activeDashaLabel: props.activeDashaLabel, familyMarkers: props.familyMarkers, selectedGraha: props.selectedGraha, onSelectGraha: props.onSelectGraha, ai };
}
export function HouseInspector(props: HouseInspectorProps) {
  const touchY = useRef<number | null>(null); const [localSys, setLocalSys] = useState<MultiDashaSystemId>("Vimshottari");
  const house = Math.min(12, Math.max(1, props.selectedHouseNumber)); const cursorIso = resolveCursor(props.chart, props.cursorDateIso);
  const dashaSys = props.activeDashaSystem ?? localSys;
  const setDashaSys = (next: MultiDashaSystemId): void => { if (props.activeDashaSystem === undefined) setLocalSys(next); props.onDashaSystemChange?.(next); };
  const isMob = props.viewportMode === "mobile"; const isTabPortrait = props.viewportMode === "tablet-portrait"; const isMobFull = isMob && props.sheetDetent === "full";
  useEffect(() => (isMobFull ? acquireBodyScrollLock() : undefined), [isMobFull]);
  const toggleFocus = (): void => props.onDetentChange(isMobFull ? "peek" : "full");
  const onEsc = (e: KeyboardEvent<HTMLElement>): void => { if (e.key === "Escape" && props.sheetDetent !== "peek") props.onDetentChange("peek"); };
  const onTouchEnd = (e: TouchEvent<HTMLElement>): void => {
    const s = touchY.current; touchY.current = null; const end = e.changedTouches[0]?.clientY ?? null;
    if (s !== null && end !== null && Math.abs(end - s) >= 36) props.onDetentChange(end < s ? (props.sheetDetent === "peek" ? "half" : "full") : (props.sheetDetent === "full" ? "half" : "peek"));
  };
  const tabProps = buildTabProps(props, house, cursorIso);
  const panel = props.activeTab === "summary" ? <SummaryTabContent {...tabProps} /> : props.activeTab === "planets" ? <PlanetsTabContent {...tabProps} /> : props.activeTab === "dasha" ? <MultiDashaPanel chart={props.chart} lang={props.language} cursorIso={cursorIso} system={dashaSys} onChange={setDashaSys} fallback={tabProps} /> : <TransitsTabContent {...tabProps} />;
  const body = (
    <>
      <div className={isMob ? "ty-insp-head ty-insp-head-mob shrink-0" : "ty-insp-head"} onClick={isMob ? toggleFocus : undefined}>
        <h2 className="ty-insp-title ty-numeric">{translate("chart.houseLabel", props.language, { house })}</h2>
        {isMob ? <button type="button" data-mobile-focus-toggle="true" className="ty-touch-target ty-insp-btn" aria-label={translate(isMobFull ? "inspector.closeFocus" : "inspector.focusDetails", props.language)} onClick={(e) => { e.stopPropagation(); toggleFocus(); }}>{translate(isMobFull ? "inspector.closeFocus" : "inspector.focusDetails", props.language)}</button> : null}
      </div>
      <HouseControls house={house} lang={props.language} onSelectHouse={props.onSelectHouse} />
      <InspectorTabs activeTab={props.activeTab} lang={props.language} onTabChange={props.onTabChange} />
      <div className="ty-insp-nav shrink-0 no-print" style={{ justifyContent: "space-between", flexWrap: "wrap" }}><ShastricTermHint term={TAB_HINT[props.activeTab]} language={props.language} /><span className="ty-insp-sub ty-numeric">{formatDDMMYYYY(cursorIso)}</span></div>
      <div key={props.activeTab} className="ty-insp-body ty-tab-panel flex-1 min-h-0 overflow-y-auto overscroll-contain" role="tabpanel" data-inspector-panel={props.activeTab} tabIndex={0}>
        {props.chart.badge.birthTimeApproximate ? <p className="ty-insp-card ty-insp-warn" role="status">{translate("states.consultation.warningApproxTime", props.language)}</p> : null}
        {panel}
      </div>
    </>
  );
  return (
    <><style>{HOUSE_CSS}</style>
      {isMobFull ? <div className="ty-insp-backdrop no-print" data-focus-backdrop="true" aria-hidden="true" onClick={() => props.onDetentChange("peek")} /> : null}
      {isMob ? <section className="ty-insp" data-layout="mobile-sheet" data-overflow-safe="true" data-detent={props.sheetDetent} data-focus-mode={isMobFull ? "active" : "inactive"} data-ai-inline="hidden" role={isMobFull ? "dialog" : "region"} aria-modal={isMobFull ? true : undefined} aria-label={translate("ui.chartDetailsAria", props.language)} onKeyDown={onEsc} onTouchStart={(e) => { touchY.current = e.touches[0]?.clientY ?? null; }} onTouchEnd={onTouchEnd}>{body}</section> : <aside className="ty-insp" data-layout={isTabPortrait ? "tablet-portrait-stack" : "desktop-rail"} data-orientation={isTabPortrait ? "portrait" : undefined} data-overflow-safe="true" data-detent={props.sheetDetent} data-ai-inline="hidden" aria-label={translate("ui.chartDetailsAria", props.language)} onKeyDown={onEsc}>{body}</aside>}
    </>
  );
}
