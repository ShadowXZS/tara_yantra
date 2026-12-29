import { useEffect, useState } from "react";
import { buildChartBirthSignature, readCachedAiSummary, type AiSummaryCacheEntry } from "../ai/aiSummaryCache";
import { getGrahaName, getNakshatraName, getRashiName, translate } from "../i18n/i18n";
import { projectChartForMode, type ChartDisplayMode } from "../state/consultationStore";
import { getActiveByokConfig, isByokConfigured } from "../storage/localPrefs";
import { formatDDMMYYYY } from "../utils/dateFormat";
import { DASHA_CATEGORIES, computeMultiDashaOnDemand, formatDashaDateRange, getActiveDashaStackList, getDashaCatalogEntry, getDashaCategoryLabel, getDashaIdentifierLabel, getDashaLevelLabel, getDashaSystemLabel, getDashaSystemsByCategory, isMultiDashaSystemId } from "../utils/dashaSystems";
import { AiInsightCard } from "./ai/AiInsightCard";
import { GocharaDashaTimeline, type GocharaDashaTimelineProps } from "./GocharaDashaTimeline";
import { NorthIndianChart } from "./NorthIndianChart";
import { SouthIndianChart, type FamilyChartMarker } from "./SouthIndianChart";
import { GRAHA_MEANING, HOUSE_INFO, LORDS, describePlanetInHouse, getDrishtiHouses, getPlanetBadges, houseSignIndex, normDeg, resolveKpSubLord } from "./inspector/HouseTabContent";
import type { ChartOutput, DecadeTimelineSpan, GrahaId, Language, MultiDashaResult, MultiDashaSystemId } from "../types/contracts";
import type { ByokRequestState } from "../types/state";

export type ChartLayoutStyle = "south" | "north";
export interface SingleChartViewProps {
  readonly chart: ChartOutput; readonly language: Language; readonly layout: ChartLayoutStyle; readonly selectedHouseNumber: number | null; readonly selectedGraha?: GrahaId | null;
  readonly chartMode?: ChartDisplayMode; readonly transitDateIso?: string; readonly detailsExpanded?: boolean; readonly familyMarkers?: readonly FamilyChartMarker[];
  readonly chalitSignByGraha?: Readonly<Partial<Record<GrahaId, number>>>; readonly timeline?: GocharaDashaTimelineProps; readonly decadeTimeline?: DecadeTimelineSpan;
  readonly timelineShiftHouses?: readonly number[]; readonly clientName?: string; readonly motionReduced?: boolean;
  readonly viewportMode?: "desktop" | "mobile"; readonly onRequestMobileFocus?: (houseNumber: number) => void;
  readonly activeDashaSystem?: MultiDashaSystemId; readonly onDashaSystemChange?: (next: MultiDashaSystemId) => void;
  readonly aiSummaryOpen?: boolean; readonly aiConfigured?: boolean; readonly aiProviderLabel?: string; readonly aiModelId?: string; readonly aiState?: ByokRequestState; readonly aiCachedEntry?: AiSummaryCacheEntry | null;
  readonly onToggleAiSummary?: (open: boolean) => void; readonly onGenerateAi?: () => void; readonly onRefreshAi?: () => void; readonly onOpenAiSettings?: () => void;
  readonly onLayoutChange: (next: ChartLayoutStyle) => void; readonly onChartModeChange?: (next: ChartDisplayMode) => void; readonly onSelectHouse: (houseNumber: number) => void; readonly onSelectGraha?: (graha: GrahaId) => void; readonly onToggleDetails?: (expanded: boolean) => void;
}
const VIEW_CSS = `.ty-scv{box-sizing:border-box;width:100%;min-width:0;background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-4);box-shadow:var(--shadow-elevation-2);align-items:stretch;justify-items:stretch}
.ty-scv-bar,.ty-scv-dbar{width:100%;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}
.ty-scv-dbar{box-sizing:border-box;padding:var(--space-2) var(--space-3);background:var(--color-surface-base);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md)}
.ty-scv-seg{display:inline-flex;flex-wrap:wrap;padding:var(--space-1);border-radius:var(--radius-md);border:1px solid var(--color-border-subtle);background:var(--color-surface-muted);gap:var(--space-1)}
.ty-scv-opt,.ty-scv-btn{padding:0 var(--space-4);border:1px solid transparent;border-radius:var(--radius-sm);background:transparent;color:var(--color-text-muted);font-size:var(--text-label);font-weight:600;cursor:pointer}
.ty-scv-opt:hover,.ty-scv-btn:hover{border-color:var(--color-border-accent)}.ty-scv-opt[aria-pressed="true"]{background:var(--color-surface-elevated);border-color:var(--color-border-accent);color:var(--color-text-accent)}
.ty-scv-btn{border-color:var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary)}.ty-scv-btn[aria-expanded="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent);background:var(--color-surface-muted)}
.ty-scv-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-accent);background:var(--color-surface-base);color:var(--color-text-accent);font-size:var(--text-caption);font-weight:600}
.ty-scv-ai-pill{display:inline-flex;align-items:center;gap:var(--space-1);padding:0 var(--space-3);border-radius:var(--radius-xl);border:1px solid var(--color-border-accent);background:var(--color-surface-elevated);color:var(--color-text-accent);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-scv-ai-pill[aria-expanded="true"]{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}
.ty-scv-canvas,.ty-scv-summary{box-sizing:border-box;width:100%;background:var(--color-surface-base);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3)}
.ty-scv-canvas{display:grid;justify-items:center;align-items:center}.ty-scv-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:var(--space-2)}
.ty-scv-stat{display:grid;gap:var(--space-1);min-width:0}.ty-scv-k{font-size:var(--text-caption);color:var(--color-text-muted);font-weight:600}.ty-scv-v{font-size:var(--text-body-sm);color:var(--color-text-primary);font-weight:600}
.ty-scv-wrap{box-sizing:border-box;width:100%;overflow-x:auto}.ty-scv-table{width:100%;border-collapse:collapse;font-size:var(--text-caption)}
.ty-scv-table th,.ty-scv-table td{padding:var(--space-2);border-bottom:1px solid var(--color-border-subtle);text-align:left;vertical-align:top;line-height:var(--leading-snug)}
.ty-scv-table tr[data-selected="true"]{background:var(--color-surface-muted)}.ty-scv-sub{display:block;color:var(--color-text-muted);margin-top:2px}.ty-scv-tl{width:100%;min-width:0}`;
function deriveTimelineShiftHouses(props: SingleChartViewProps, chart: ChartOutput): readonly number[] {
  if (props.timelineShiftHouses && props.timelineShiftHouses.length > 0) return props.timelineShiftHouses;
  const cursor = props.timeline?.cursorDateIso; if (!cursor || !props.decadeTimeline) return [];
  const active = props.decadeTimeline.events.filter((e) => e.isoDate === cursor); if (active.length === 0) return [];
  const houses = new Set<number>(); for (const ev of active) for (const g of chart.grahas) if (ev.label.toLowerCase().includes(g.graha.toLowerCase())) houses.add(g.houseNumber); return [...houses];
}
function ChartSummaryStrip(p: { readonly chart: ChartOutput; readonly lang: Language; readonly mode: ChartDisplayMode; readonly transitDateIso: string; readonly selectedHouse: number | null; readonly clientName?: string | undefined }) {
  const ascIdx = Math.floor(normDeg(p.chart.ascendantDeg) / 30); const lagnaDeg = normDeg(p.chart.ascendantDeg % 30).toFixed(1);
  const moon = p.chart.grahas.find((g) => g.graha === "Moon"); const house = p.selectedHouse ?? 1;
  const hLord = LORDS[houseSignIndex(p.chart, house)] ?? "Sun"; const lPos = p.chart.grahas.find((g) => g.graha === hLord);
  const nakText = moon ? `${getNakshatraName(moon.nakshatraIndex, p.lang)} P${moon.pada}` : translate("chartView.pending", p.lang);
  const chartLabel = p.mode === "gochara" ? translate("chartView.gocharaChart", p.lang) : (p.clientName?.trim() || translate("chartView.natalChart", p.lang));
  return (
    <div className="ty-scv-summary ty-numeric" aria-label={translate("chartView.summaryAria", p.lang)}>
      <div className="ty-scv-stat"><span className="ty-scv-k">{translate("chartView.chart", p.lang)}</span><span className="ty-scv-v">{chartLabel}</span></div>
      {p.mode === "gochara" ? <div className="ty-scv-stat"><span className="ty-scv-k">{translate("chartView.transitDate", p.lang)}</span><span className="ty-scv-v">{formatDDMMYYYY(p.transitDateIso)}</span></div> : null}
      <div className="ty-scv-stat"><span className="ty-scv-k">{translate("chartView.lagna", p.lang)}</span><span className="ty-scv-v">{`${getRashiName(ascIdx, p.lang)} ${lagnaDeg}°`}</span></div>
      <div className="ty-scv-stat"><span className="ty-scv-k">{translate("chartView.moonSign", p.lang)}</span><span className="ty-scv-v">{moon ? getRashiName(moon.signIndex, p.lang) : translate("chartView.pending", p.lang)}</span></div>
      <div className="ty-scv-stat"><span className="ty-scv-k">{translate("chartView.nakshatra", p.lang)}</span><span className="ty-scv-v">{nakText}</span></div>
      <div className="ty-scv-stat"><span className="ty-scv-k">{translate("chartView.houseLord", p.lang, { house })}</span><span className="ty-scv-v">{`${getGrahaName(hLord, p.lang)}${lPos ? ` ${translate("chartView.inHouse", p.lang, { house: lPos.houseNumber })}` : ""}`}</span></div>
    </div>
  );
}
function DashaControlBar(p: { readonly chart: ChartOutput; readonly lang: Language; readonly system: MultiDashaSystemId; readonly activeDate: string; readonly onChange: (s: MultiDashaSystemId) => void }) {
  const [result, setResult] = useState<MultiDashaResult | null>(null);
  useEffect(() => { if (p.system === "Vimshottari") { setResult(null); return; } const out = computeMultiDashaOnDemand(p.system, p.chart, p.activeDate, 2); setResult(out.ok ? out.result : null); }, [p.system, p.chart, p.activeDate]);
  const meta = getDashaCatalogEntry(p.system); const stack = getActiveDashaStackList(result);
  const activeText = stack.length > 0 ? stack.map((it) => `${getDashaLevelLabel(it.level, p.lang)}: ${getDashaIdentifierLabel(it, p.lang)} (${formatDashaDateRange(it)})`).join(" · ") : `${getDashaCategoryLabel(meta.category, p.lang)} · ${translate("dasha.cycleYears", p.lang, { years: meta.cycleYears })} · ${formatDDMMYYYY(p.activeDate)}`;
  return (
    <div className="ty-scv-dbar no-print ty-numeric" data-dasha-bar="true"><label className="ty-scv-k" htmlFor="ty-scv-dasha-sel">{translate("dasha.selectorLabel", p.lang)}</label><select id="ty-scv-dasha-sel" data-dasha-selector="true" aria-label={translate("dasha.selectorAria", p.lang)} className="ty-touch-target ty-scv-btn ty-numeric" value={p.system} onChange={(e) => { if (isMultiDashaSystemId(e.target.value)) p.onChange(e.target.value); }}>{DASHA_CATEGORIES.map((cat) => <optgroup key={cat} label={getDashaCategoryLabel(cat, p.lang)}>{getDashaSystemsByCategory(cat).map((it) => <option key={it.id} value={it.id}>{getDashaSystemLabel(it.id, p.lang)}</option>)}</optgroup>)}</select><span className="ty-scv-pill ty-numeric">{`${getDashaSystemLabel(p.system, p.lang)} · ${activeText}`}</span></div>
  );
}
function DecadeSummaryStrip(p: { readonly span: DecadeTimelineSpan; readonly lang: Language }) {
  const { span, lang } = p; const localizedSteps = (["day", "week", "month", "year"] as const).map((u) => translate(`timeTravel.unit.${u}`, lang)).join(" / ");
  return <div className="ty-scv-summary ty-numeric" aria-label={translate("chartView.decadeSpan", lang)}><div className="ty-scv-stat"><span className="ty-scv-k">{translate("chartView.decadeSpan", lang)}</span><span className="ty-scv-v">{`${span.anchorDisplayDate} – ${span.endDisplayDate}`}</span></div><div className="ty-scv-stat"><span className="ty-scv-k">{translate("chartView.events", lang)}</span><span className="ty-scv-v">{`${span.events.length}${span.cappedAtMax ? ` ${translate("chartView.cappedAtMax", lang)}` : ""}`}</span></div><div className="ty-scv-stat"><span className="ty-scv-k">{translate("chartView.steps", lang)}</span><span className="ty-scv-v">{localizedSteps}</span></div></div>;
}
function HouseDetailsRow(p: { readonly house: number; readonly chart: ChartOutput; readonly lang: Language; readonly selected: boolean; readonly onSelectHouse: (n: number) => void }) {
  const sIdx = houseSignIndex(p.chart, p.house); const lord = LORDS[sIdx] ?? "Sun";
  const lPos = p.chart.grahas.find((g) => g.graha === lord); const info = HOUSE_INFO[p.house] ?? HOUSE_INFO[1]!;
  const occ = p.chart.grahas.filter((g) => g.houseNumber === p.house); const gName = (id: GrahaId): string => getGrahaName(id, p.lang);
  return (
    <tr data-selected={p.selected ? "true" : "false"} onClick={() => p.onSelectHouse(p.house)} style={{ cursor: "pointer" }}>
      <td><strong>{translate("chart.houseLabel", p.lang, { house: p.house })}</strong><span className="ty-scv-sub">{getRashiName(sIdx, p.lang)}</span>{p.lang === "en" ? <span className="ty-scv-sub">{info.theme}</span> : null}<span className="ty-scv-sub">{`${translate("chartView.lordLabel", p.lang)}: ${gName(lord)}${lPos ? ` (${lPos.houseNumber})` : ""} · ${translate("chartView.karakaLabel", p.lang)}: ${gName(info.karaka)}`}</span></td>
      <td>{occ.length > 0 ? occ.map((g) => <div key={g.graha}>{`${gName(g.graha)} ${g.degreeInSign.toFixed(1)}°`}</div>) : <span className="ty-scv-sub">{translate("chartView.empty", p.lang)}</span>}</td>
      <td>{occ.length > 0 ? occ.map((g) => <div key={g.graha}>{`${getNakshatraName(g.nakshatraIndex, p.lang)} P${g.pada} · ${gName(resolveKpSubLord(g.longitudeDeg))}`}<span className="ty-scv-sub">{getPlanetBadges(g, p.chart, p.lang).join(" · ") || translate("chartView.direct", p.lang)}</span></div>) : <span className="ty-scv-sub">{p.lang === "en" ? info.theme : "—"}</span>}</td>
      <td>{occ.length > 0 ? occ.map((g) => <div key={g.graha}><span>{`${translate("chartView.classicalLabel", p.lang)}: ${p.lang === "en" ? `${GRAHA_MEANING[g.graha]} · Drishti: H${getDrishtiHouses(g).join(", H")}` : `${gName(g.graha)} · ${getDrishtiHouses(g).join(", ")}`}`}</span><span className="ty-scv-sub">{`${translate("inspector.note", p.lang)}: ${p.lang === "en" ? describePlanetInHouse(g.graha, p.house, lord, lPos?.houseNumber) : `${gName(g.graha)} → ${translate("chart.houseLabel", p.lang, { house: p.house })}`}`}</span></div>) : <div><span>{`${translate("chartView.classicalLabel", p.lang)}: ${p.lang === "en" ? info.theme : gName(lord)}`}</span><span className="ty-scv-sub">{`${translate("inspector.note", p.lang)}: ${p.lang === "en" ? `${info.plain} Managed through ${lord}${lPos ? ` in H${lPos.houseNumber}` : ""}.` : `${gName(lord)}${lPos ? ` · ${translate("chart.houseLabel", p.lang, { house: lPos.houseNumber })}` : ""}`}`}</span></div>}</td>
    </tr>
  );
}
function HouseDetailsTable(p: { readonly chart: ChartOutput; readonly lang: Language; readonly selectedHouse: number | null; readonly onSelectHouse: (n: number) => void }) {
  return (
    <div data-chart-details="open" className="ty-scv-wrap">
      <table className="ty-scv-table ty-numeric" aria-label={translate("chartView.houseCol", p.lang)}>
        <thead><tr><th>{translate("chartView.houseCol", p.lang)}</th><th>{translate("chartView.planetsCol", p.lang)}</th><th>{translate("chartView.nakSubCol", p.lang)}</th><th>{translate("chartView.classicalCol", p.lang)}</th></tr></thead>
        <tbody>{Array.from({ length: 12 }, (_, idx) => <HouseDetailsRow key={idx + 1} house={idx + 1} chart={p.chart} lang={p.lang} selected={p.selectedHouse === idx + 1} onSelectHouse={p.onSelectHouse} />)}</tbody>
      </table>
    </div>
  );
}
function ChartAiSummaryPanel(p: { readonly props: SingleChartViewProps; readonly activeDate: string }) {
  const { props, activeDate } = p; const shared = getActiveByokConfig();
  const configured = props.aiConfigured ?? isByokConfigured(shared); const model = props.aiModelId ?? shared.discoveredModel ?? shared.modelId;
  const cached = props.aiCachedEntry !== undefined ? props.aiCachedEntry : readCachedAiSummary({ module: "kundali", primaryId: props.chart.chartId || "primary", chartSignature: buildChartBirthSignature(props.chart), scoreOrDate: activeDate, language: props.language, provider: shared.provider ?? "gemini", model: model ?? "" });
  return <div data-ai-summary-panel="open" className="no-print"><AiInsightCard title={translate("chartView.aiSummaryTitle", props.language)} language={props.language} configured={configured} chart={props.chart} birthDateIso={props.chart.input.birthDateIso} cursorDateIso={activeDate} state={props.aiState ?? { status: "IDLE" }} cachedEntry={cached} onOpenSettings={props.onOpenAiSettings ?? (() => undefined)} {...(props.aiProviderLabel ? { providerLabel: props.aiProviderLabel } : {})} {...(model ? { modelId: model } : {})} {...(props.onGenerateAi ? { onGenerate: props.onGenerateAi } : {})} {...(props.onRefreshAi ? { onRefresh: props.onRefreshAi } : {})} /></div>;
}
export function SingleChartView(props: SingleChartViewProps) {
  const [localMode, setLocalMode] = useState<ChartDisplayMode>("natal"); const [localAiOpen, setLocalAiOpen] = useState(false); const [localDasha, setLocalDasha] = useState<MultiDashaSystemId>("Vimshottari");
  const mode: ChartDisplayMode = props.chartMode ?? localMode; const aiOpen: boolean = props.aiSummaryOpen ?? localAiOpen; const dashaSys: MultiDashaSystemId = props.activeDashaSystem ?? localDasha;
  const setMode = (next: ChartDisplayMode): void => { if (props.chartMode === undefined) setLocalMode(next); props.onChartModeChange?.(next); };
  const setDasha = (next: MultiDashaSystemId): void => { if (props.activeDashaSystem === undefined) setLocalDasha(next); props.onDashaSystemChange?.(next); };
  const toggleAi = (): void => { const next = !aiOpen; if (props.aiSummaryOpen === undefined) setLocalAiOpen(next); props.onToggleAiSummary?.(next); };
  const activeDate = props.transitDateIso ?? props.timeline?.cursorDateIso ?? "2026-12-29";
  const displayChart = mode === "gochara" ? projectChartForMode(props.chart, "gochara", activeDate, props.chart.input.birthTimeApproximate) : props.chart;
  const shiftHouses = deriveTimelineShiftHouses(props, displayChart);
  const handleHouse = (n: number): void => { props.onSelectHouse(n); if (props.viewportMode === "mobile") props.onRequestMobileFocus?.(n); };
  const shared = { chart: displayChart, language: props.language, selectedHouseNumber: props.selectedHouseNumber, onSelectHouse: handleHouse, ...(shiftHouses.length > 0 ? { timelineShiftHouses: shiftHouses } : {}), ...(props.selectedGraha !== undefined ? { selectedGraha: props.selectedGraha } : {}), ...(props.familyMarkers !== undefined ? { familyMarkers: props.familyMarkers } : {}), ...(props.chalitSignByGraha !== undefined ? { chalitSignByGraha: props.chalitSignByGraha } : {}), ...(props.motionReduced !== undefined ? { motionReduced: props.motionReduced } : {}), ...(props.clientName !== undefined ? { clientName: props.clientName } : {}), ...(props.onSelectGraha !== undefined ? { onSelectGraha: props.onSelectGraha } : {}) };
  return (
    <><style>{VIEW_CSS}</style>
      <div className="ty-scv" data-active-layout={props.layout} data-chart-mode={mode} data-mobile-focus-ready={props.viewportMode === "mobile" ? "true" : undefined}>
        <div className="ty-scv-bar no-print">
          <div role="group" aria-label={translate("chartView.layoutAria", props.language)} className="ty-scv-seg"><button type="button" className="ty-touch-target ty-scv-opt ty-seg-opt" aria-pressed={props.layout === "north"} onClick={() => props.onLayoutChange("north")}>{translate("chart.northIndian", props.language)}</button><button type="button" className="ty-touch-target ty-scv-opt ty-seg-opt" aria-pressed={props.layout === "south"} onClick={() => props.onLayoutChange("south")}>{translate("chart.southIndian", props.language)}</button></div>
          <div role="group" aria-label={translate("chartView.modeAria", props.language)} className="ty-scv-seg"><button type="button" data-mode-btn="natal" className="ty-touch-target ty-scv-opt ty-seg-opt" aria-pressed={mode === "natal"} title={translate("chartView.modeNatalTooltip", props.language)} onClick={() => setMode("natal")}>{translate("chartView.modeNatal", props.language)}</button><button type="button" data-mode-btn="gochara" className="ty-touch-target ty-scv-opt ty-seg-opt" aria-pressed={mode === "gochara"} title={translate("chartView.modeGocharaTooltip", props.language)} onClick={() => setMode("gochara")}>{translate("chartView.modeGochara", props.language)}</button></div>
          <button type="button" data-pill="ai-summary" className="ty-touch-target ty-scv-ai-pill" aria-expanded={aiOpen} aria-label={translate(aiOpen ? "chartView.aiSummaryHideAria" : "chartView.aiSummaryShowAria", props.language)} onClick={toggleAi}>{translate("chartView.aiSummaryPill", props.language)}</button>
          {mode === "gochara" ? <span className="ty-scv-pill ty-numeric">{`${translate("chartView.transitDate", props.language)}: ${formatDDMMYYYY(activeDate)}`}</span> : null}
        </div>
        {aiOpen ? <ChartAiSummaryPanel props={props} activeDate={activeDate} /> : null}
        <div key={props.layout} className="ty-scv-canvas">{props.layout === "north" ? <NorthIndianChart {...shared} /> : <SouthIndianChart {...shared} />}</div>
        <ChartSummaryStrip chart={displayChart} lang={props.language} mode={mode} transitDateIso={activeDate} selectedHouse={props.selectedHouseNumber} clientName={props.clientName} />
        <DashaControlBar chart={displayChart} lang={props.language} system={dashaSys} activeDate={activeDate} onChange={setDasha} />
        {props.decadeTimeline ? <DecadeSummaryStrip span={props.decadeTimeline} lang={props.language} /> : null}
        {props.detailsExpanded ? <HouseDetailsTable chart={displayChart} lang={props.language} selectedHouse={props.selectedHouseNumber} onSelectHouse={handleHouse} /> : null}
        {props.timeline ? <div className="ty-scv-tl"><GocharaDashaTimeline {...props.timeline} language={props.timeline.language ?? props.language} /></div> : null}
      </div>
    </>
  );
}
