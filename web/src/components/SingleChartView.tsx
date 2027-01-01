import { useState } from "react";
import type { AiSummaryCacheEntry } from "../ai/aiSummaryCache";
import { getGrahaName, getNakshatraName, getRashiName, translate } from "../i18n/i18n";
import { computeGocharaPositions, deriveDashaCallingCards, evaluateSaturnPhase, projectChartForMode, type ChartDisplayMode } from "../state/consultationStore";
import { computeActiveDashaInfo } from "../state/timeTravel";
import { MAX_TIMELINE_ISO_DATE, MIN_TIMELINE_ISO_DATE, clampTimelineIsoDate, formatDDMMYYYY, getLocalTodayIso } from "../utils/dateFormat";
import { DASHA_CATEGORIES, getDashaCatalogEntry, getDashaCategoryLabel, getDashaIdentifierLabel, getDashaSystemLabel, getDashaSystemsByCategory, isMultiDashaSystemId } from "../utils/dashaSystems";
import { GocharaDashaTimeline, type GocharaDashaTimelineProps } from "./GocharaDashaTimeline";
import { AshtakavargaPanel } from "./kundali/AshtakavargaPanel";
import { CollisionRadarStrip } from "./kundali/CollisionRadarStrip";
import { KundaliDiagnosticsSection } from "./kundali/KundaliDiagnosticsSection";
import { KundaliHeaderControls } from "./kundali/KundaliHeaderControls";
import { KundaliSummaryStrip } from "./kundali/KundaliSummaryStrip";
import { MultiDashaMatrix, type MatrixDashaSystem } from "./kundali/MultiDashaMatrix";
import { NorthIndianChart } from "./NorthIndianChart";
import { SouthIndianChart, type FamilyChartMarker } from "./SouthIndianChart";
import { GRAHA_MEANING, HOUSE_INFO, LORDS, describePlanetInHouse, getDrishtiHouses, getPlanetBadges, houseSignIndex, resolveKpSubLord } from "./inspector/HouseTabContent";
import type { Ayanamsha, ChartOutput, DecadeTimelineSpan, GrahaId, HouseSystem, Language, MultiDashaSystemId, NodeMode } from "../types/contracts";
import type { ByokRequestState } from "../types/state";

export type ChartLayoutStyle = "south" | "north";
export interface SingleChartViewProps {
  readonly chart: ChartOutput; readonly language: Language; readonly layout: ChartLayoutStyle; readonly selectedHouseNumber: number | null; readonly selectedGraha?: GrahaId | null;
  readonly chartMode?: ChartDisplayMode; readonly transitDateIso?: string; readonly detailsExpanded?: boolean; readonly familyMarkers?: readonly FamilyChartMarker[];
  readonly chalitSignByGraha?: Readonly<Partial<Record<GrahaId, number>>>; readonly timeline?: GocharaDashaTimelineProps; readonly decadeTimeline?: DecadeTimelineSpan;
  readonly timelineShiftHouses?: readonly number[]; readonly clientName?: string; readonly motionReduced?: boolean;
  readonly viewportMode?: "desktop" | "mobile"; readonly onRequestMobileFocus?: (houseNumber: number) => void;
  readonly activeDashaSystem?: MultiDashaSystemId; readonly onDashaSystemChange?: (next: MultiDashaSystemId) => void;
  readonly ayanamsha?: Ayanamsha; readonly nodeMode?: NodeMode; readonly houseSystem?: HouseSystem;
  readonly onAyanamshaChange?: (next: Ayanamsha) => void; readonly onNodeModeChange?: (next: NodeMode) => void; readonly onHouseSystemChange?: (next: HouseSystem) => void;
  readonly aiSummaryOpen?: boolean; readonly aiConfigured?: boolean; readonly aiProviderLabel?: string; readonly aiModelId?: string; readonly aiState?: ByokRequestState; readonly aiCachedEntry?: AiSummaryCacheEntry | null;
  readonly onToggleAiSummary?: (open: boolean) => void; readonly onGenerateAi?: () => void; readonly onRefreshAi?: () => void; readonly onOpenAiSettings?: () => void;
  readonly onLayoutChange: (next: ChartLayoutStyle) => void; readonly onChartModeChange?: (next: ChartDisplayMode) => void; readonly onSelectHouse: (houseNumber: number) => void; readonly onSelectGraha?: (graha: GrahaId) => void; readonly onToggleDetails?: (expanded: boolean) => void;
}
const VIEW_CSS = `.ty-scv{box-sizing:border-box;width:100%;max-width:100%;min-width:0;overflow-x:hidden;background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2);align-items:stretch;justify-items:stretch}.ty-scv-ut,.ty-scv-dc{box-sizing:border-box;width:100%;min-width:0;padding:var(--space-3);background:var(--color-surface-base);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);display:grid;gap:var(--space-2)}.ty-scv-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);min-width:0}.ty-scv-pill-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-scv-date{border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-elevated);color:var(--color-text-primary);padding:0 var(--space-2);font-size:var(--text-caption);max-width:168px}.ty-scv-dbar{width:100%;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-scv-btn{padding:0 var(--space-4);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-scv-btn:hover{border-color:var(--color-border-accent)}.ty-scv-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-accent);background:var(--color-surface-base);color:var(--color-text-accent);font-size:var(--text-caption);font-weight:600}.ty-scv-canvas,.ty-scv-summary{box-sizing:border-box;width:100%;background:var(--color-surface-base);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3)}.ty-scv-canvas{display:grid;justify-items:center;align-items:center}.ty-scv-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(132px,100%),1fr));gap:var(--space-2)}.ty-scv-dcards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr));gap:var(--space-3)}.ty-scv-dcard{box-sizing:border-box;min-width:0;overflow-wrap:break-word;display:grid;gap:var(--space-1);padding:var(--space-3) var(--space-4);border-radius:var(--radius-md);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated)}.ty-scv-dcard[data-active="true"]{border-width:2px;border-color:var(--color-border-accent);box-shadow:var(--shadow-elevation-2)}.ty-scv-dname{font-size:var(--text-h3);font-weight:700;color:var(--color-text-primary)}.ty-scv-ddur{font-size:var(--text-body-sm);font-weight:600;color:var(--color-text-accent)}.ty-scv-stat{display:grid;gap:var(--space-1);min-width:0}.ty-scv-k{font-size:var(--text-caption);color:var(--color-text-muted);font-weight:600}.ty-scv-v{font-size:var(--text-body-sm);color:var(--color-text-primary);font-weight:600}.ty-scv-wrap{box-sizing:border-box;width:100%;overflow-x:auto}.ty-scv-table{width:100%;border-collapse:collapse;font-size:var(--text-caption)}.ty-scv-table th,.ty-scv-table td{padding:var(--space-2);border-bottom:1px solid var(--color-border-subtle);text-align:left;vertical-align:top;line-height:var(--leading-snug)}.ty-scv-table tr[data-selected="true"]{background:var(--color-surface-muted)}.ty-scv-sub{display:block;color:var(--color-text-muted);margin-top:2px}.ty-scv-tl{width:100%;min-width:0}`;
function deriveTimelineShiftHouses(props: SingleChartViewProps, chart: ChartOutput): readonly number[] {
  if (props.timelineShiftHouses && props.timelineShiftHouses.length > 0) return props.timelineShiftHouses;
  const cursor = props.timeline?.cursorDateIso; if (!cursor || !props.decadeTimeline) return [];
  const active = props.decadeTimeline.events.filter((e) => e.isoDate === cursor); if (active.length === 0) return [];
  const houses = new Set<number>(); for (const ev of active) for (const g of chart.grahas) if (ev.label.toLowerCase().includes(g.graha.toLowerCase())) houses.add(g.houseNumber); return [...houses];
}
function DashaCallingCards(p: { readonly chart: ChartOutput; readonly lang: Language; readonly system: MultiDashaSystemId; readonly activeDate: string; readonly onChange: (s: MultiDashaSystemId) => void }) {
  const meta = getDashaCatalogEntry(p.system); const cards = deriveDashaCallingCards(p.chart, p.system, p.activeDate, p.lang);
  return (
    <section className="ty-scv-dc ty-numeric" data-dasha-calling-cards="true" aria-label={translate("dasha.cardsTitle", p.lang)}>
      <div className="ty-scv-dbar no-print">
        <div className="ty-scv-row"><h3 className="ty-scv-v" style={{ margin: 0 }}>{translate("dasha.cardsTitle", p.lang)}</h3><span className="ty-scv-pill">{`${getDashaCategoryLabel(meta.category, p.lang)} · ${translate("dasha.cycleYears", p.lang, { years: meta.cycleYears })}`}</span></div>
        <select id="ty-scv-dasha-sel" data-dasha-selector="true" aria-label={translate("dasha.selectorAria", p.lang)} className="ty-touch-target ty-scv-btn ty-numeric" value={p.system} onChange={(e) => { if (isMultiDashaSystemId(e.target.value)) p.onChange(e.target.value); }}>{DASHA_CATEGORIES.map((cat) => <optgroup key={cat} label={getDashaCategoryLabel(cat, p.lang)}>{getDashaSystemsByCategory(cat).map((it) => <option key={it.id} value={it.id}>{getDashaSystemLabel(it.id, p.lang)}</option>)}</optgroup>)}</select>
      </div>
      <div className="ty-scv-dcards">{cards.map((c) => <article key={c.id} className="ty-scv-dcard ty-card-lift" data-dasha-card="true" data-active={c.isActive ? "true" : "false"}><div className="ty-scv-row" style={{ justifyContent: "space-between" }}><strong className="ty-scv-dname">{getDashaIdentifierLabel(c, p.lang)}</strong>{c.isActive ? <span className="ty-scv-pill">{translate("dasha.activeBadge", p.lang)}</span> : null}</div><span className="ty-scv-ddur">{`${translate("dasha.durationLabel", p.lang)}: ${c.durationLabel}`}</span><span className="ty-scv-k">{c.dateRange}</span></article>)}</div>
    </section>
  );
}
function UnifiedTimingBar(p: { readonly chart: ChartOutput; readonly lang: Language; readonly activeDate: string; readonly onDateChange?: (iso: string) => void }) {
  const moon = p.chart.grahas.find((g) => g.graha === "Moon"); const moonSign = moon?.signIndex ?? 0;
  const dasha = moon ? computeActiveDashaInfo(p.chart.input.birthDateIso, moon.longitudeDeg, p.activeDate) : null;
  const go = computeGocharaPositions(p.activeDate, moonSign); const sat = go.find((g) => g.graha === "Saturn");
  const jup = go.find((g) => g.graha === "Jupiter"); const rah = go.find((g) => g.graha === "Rahu");
  const ph = sat ? evaluateSaturnPhase(moonSign, sat.signIndex) : "None";
  const phK = ph === "SadeSatiRising" ? "ui.phaseRising" : ph === "SadeSatiPeak" ? "ui.phasePeak" : ph === "SadeSatiSetting" ? "ui.phaseSetting" : ph === "AshtamaShani" ? "ui.phaseAshtama" : "ui.phaseClear";
  const gL = (id: GrahaId): string => getGrahaName(id, p.lang);
  const stackTxt = dasha ? `${p.lang === "en" ? "MD / AD / PD: " : ""}${dasha.md ? gL(dasha.md as GrahaId) : "—"} / ${dasha.ad ? gL(dasha.ad as GrahaId) : "—"} / ${dasha.pd ? gL(dasha.pd as GrahaId) : "—"}` : "—";
  const goTxt = [sat, jup, rah].filter(Boolean).map((g) => `${gL(g!.graha)}: ${getRashiName(g!.signIndex, p.lang)}`).join(" · ");
  return <div className="ty-scv-ut ty-numeric" data-unified-timing-bar="true"><div className="ty-scv-row" style={{ justifyContent: "space-between" }}><div className="ty-scv-row"><span className="ty-scv-k">{translate("meta.unifiedTiming", p.lang)}</span><span className="ty-scv-pill">{stackTxt}</span><span className={ph === "None" ? "ty-scv-pill" : "ty-scv-pill ty-scv-pill-warn"}>{translate(phK, p.lang)}</span></div><div className="ty-scv-row"><span className="ty-scv-k">{`${translate("meta.targetDate", p.lang)}: ${formatDDMMYYYY(p.activeDate)}`}</span>{p.onDateChange ? <input type="date" aria-label={translate("meta.targetDate", p.lang)} className="ty-touch-target ty-scv-date ty-numeric" min={MIN_TIMELINE_ISO_DATE} max={MAX_TIMELINE_ISO_DATE} value={p.activeDate} onChange={(e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) p.onDateChange?.(clampTimelineIsoDate(e.target.value)); }} /> : null}</div></div><div className="ty-scv-row"><span className="ty-scv-k">{translate("meta.gocharaTransits", p.lang)}:</span><span className="ty-scv-sub" style={{ margin: 0 }}>{goTxt}</span></div></div>;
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
  return <div data-chart-details="open" className="ty-scv-wrap"><table className="ty-scv-table ty-numeric" aria-label={translate("chartView.houseCol", p.lang)}><thead><tr><th>{translate("chartView.houseCol", p.lang)}</th><th>{translate("chartView.planetsCol", p.lang)}</th><th>{translate("chartView.nakSubCol", p.lang)}</th><th>{translate("chartView.classicalCol", p.lang)}</th></tr></thead><tbody>{Array.from({ length: 12 }, (_, idx) => <HouseDetailsRow key={idx + 1} house={idx + 1} chart={p.chart} lang={p.lang} selected={p.selectedHouse === idx + 1} onSelectHouse={p.onSelectHouse} />)}</tbody></table></div>;
}
export function SingleChartView(props: SingleChartViewProps) {
  const [localMode, setLocalMode] = useState<ChartDisplayMode>("natal"); const [localDasha, setLocalDasha] = useState<MultiDashaSystemId>("Vimshottari");
  const [localAya, setLocalAya] = useState<Ayanamsha>(props.chart.badge.ayanamsha); const [localNode, setLocalNode] = useState<NodeMode>(props.chart.badge.nodeMode); const [localHouse, setLocalHouse] = useState<HouseSystem>(props.chart.badge.houseSystem);
  const mode: ChartDisplayMode = props.chartMode ?? localMode; const dashaSys: MultiDashaSystemId = props.activeDashaSystem ?? localDasha;
  const ayanamsha = props.ayanamsha ?? localAya; const nodeMode = props.nodeMode ?? localNode; const houseSystem = props.houseSystem ?? localHouse;
  const setMode = (next: ChartDisplayMode): void => { if (props.chartMode === undefined) setLocalMode(next); props.onChartModeChange?.(next); };
  const setDasha = (next: MultiDashaSystemId): void => { if (props.activeDashaSystem === undefined) setLocalDasha(next); props.onDashaSystemChange?.(next); };
  const setAya = (next: Ayanamsha): void => { if (props.ayanamsha === undefined) setLocalAya(next); props.onAyanamshaChange?.(next); };
  const setNode = (next: NodeMode): void => { if (props.nodeMode === undefined) setLocalNode(next); props.onNodeModeChange?.(next); };
  const setHouse = (next: HouseSystem): void => { if (props.houseSystem === undefined) setLocalHouse(next); props.onHouseSystemChange?.(next); };
  const activeDate = clampTimelineIsoDate(props.transitDateIso ?? props.timeline?.cursorDateIso ?? getLocalTodayIso());
  const displayChart = mode === "gochara" ? projectChartForMode(props.chart, "gochara", activeDate, props.chart.input.birthTimeApproximate) : props.chart;
  const shiftHouses = deriveTimelineShiftHouses(props, displayChart);
  const handleHouse = (n: number): void => { props.onSelectHouse(n); if (props.viewportMode === "mobile") props.onRequestMobileFocus?.(n); };
  const shared = { chart: displayChart, language: props.language, selectedHouseNumber: props.selectedHouseNumber, onSelectHouse: handleHouse, ...(shiftHouses.length > 0 ? { timelineShiftHouses: shiftHouses } : {}), ...(props.selectedGraha !== undefined ? { selectedGraha: props.selectedGraha } : {}), ...(props.familyMarkers !== undefined ? { familyMarkers: props.familyMarkers } : {}), ...(props.chalitSignByGraha !== undefined ? { chalitSignByGraha: props.chalitSignByGraha } : {}), ...(props.motionReduced !== undefined ? { motionReduced: props.motionReduced } : {}), ...(props.clientName !== undefined ? { clientName: props.clientName } : {}), ...(props.onSelectGraha !== undefined ? { onSelectGraha: props.onSelectGraha } : {}) };
  return (
    <><style>{VIEW_CSS}</style>
      <div className="ty-scv" data-active-layout={props.layout} data-chart-mode={mode} data-mobile-focus-ready={props.viewportMode === "mobile" ? "true" : undefined}>
        <KundaliHeaderControls chart={displayChart} language={props.language} layout={props.layout} mode={mode} ayanamsha={ayanamsha} nodeMode={nodeMode} houseSystem={houseSystem} transitDateIso={activeDate} onLayoutChange={props.onLayoutChange} onModeChange={setMode} onAyanamshaChange={setAya} onNodeModeChange={setNode} onHouseSystemChange={setHouse} />
        <div key={props.layout} className="ty-scv-canvas">{props.layout === "north" ? <NorthIndianChart {...shared} /> : <SouthIndianChart {...shared} />}</div>
        <KundaliSummaryStrip chart={displayChart} natalChart={props.chart} language={props.language} mode={mode} transitDateIso={activeDate} selectedHouse={props.selectedHouseNumber} clientName={props.clientName} />
        <UnifiedTimingBar chart={props.chart} lang={props.language} activeDate={activeDate} {...(props.timeline?.onCursorChange ? { onDateChange: props.timeline.onCursorChange } : {})} />
        <CollisionRadarStrip chart={props.chart} language={props.language} targetDateIso={activeDate} onSelectDate={props.timeline?.onCursorChange} />
        {props.decadeTimeline ? <DecadeSummaryStrip span={props.decadeTimeline} lang={props.language} /> : null}
        {props.detailsExpanded ? <HouseDetailsTable chart={displayChart} lang={props.language} selectedHouse={props.selectedHouseNumber} onSelectHouse={handleHouse} /> : null}
        {props.timeline ? <div className="ty-scv-tl"><GocharaDashaTimeline {...props.timeline} language={props.timeline.language ?? props.language} /></div> : null}
        <DashaCallingCards chart={displayChart} lang={props.language} system={dashaSys} activeDate={activeDate} onChange={setDasha} />
        <MultiDashaMatrix chart={props.chart} language={props.language} targetDateIso={activeDate} activeSystem={dashaSys === "Vimshottari" || dashaSys === "Yogini" || dashaSys === "Chara" ? (dashaSys as MatrixDashaSystem) : undefined} onSystemChange={setDasha} />
        <AshtakavargaPanel chart={displayChart} language={props.language} targetDateIso={activeDate} />
        <KundaliDiagnosticsSection chart={props.chart} language={props.language} selectedHouseNumber={props.selectedHouseNumber ?? 1} />
      </div>
    </>
  );
}
