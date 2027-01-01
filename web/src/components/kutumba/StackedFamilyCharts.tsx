import { useState, useSyncExternalStore } from "react";
import { getGrahaName, getNakshatraName, getRashiName, translate } from "../../i18n/i18n";
import { getChartPreferencesRevision, loadChartPreferences, subscribeChartPreferences, type ChartOrientation } from "../../state/chartPreferences";
import { projectChartForMode, type ChartDisplayMode } from "../../state/consultationStore";
import type { ChartOutput, GrahaId, Language } from "../../types/contracts";
import { normalizeDeg360 } from "../../utils/clientNormalize";
import { formatDDMMYYYY, getLocalTodayIso } from "../../utils/dateFormat";
import { NorthIndianChart } from "../NorthIndianChart";
import { SouthIndianChart } from "../SouthIndianChart";

export interface StackedFamilyChartEntry {
  readonly id: string; readonly name: string; readonly roleLabel: string; readonly birthDateIso: string;
  readonly tobUnknown: boolean; readonly moonSignIndex: number; readonly moonNakshatra: string;
  readonly moonPada: number; readonly lagnaSignIndex: number | null;
  readonly activeMd: GrahaId | null; readonly activeAd: GrahaId | null; readonly chart?: ChartOutput | undefined;
}
export interface StackedFamilyChartsProps {
  readonly entries: readonly StackedFamilyChartEntry[]; readonly cursorDateIso?: string | undefined;
  readonly language: Language; readonly chartMode?: ChartDisplayMode | undefined;
  readonly chartLayout?: ChartOrientation | undefined; readonly defaultExpandedIds?: readonly string[] | undefined;
}
export type StackedExpandAction =
  | { readonly type: "expand_all"; readonly ids: readonly string[] }
  | { readonly type: "collapse_all" }
  | { readonly type: "toggle"; readonly id: string };

/** Pure reducer for Expand All / Collapse All / per-chart expand-collapse toggles. */
export function reduceExpandedIds(prev: readonly string[], action: StackedExpandAction): readonly string[] {
  if (action.type === "expand_all") return [...action.ids];
  if (action.type === "collapse_all") return [];
  return prev.includes(action.id) ? prev.filter((x) => x !== action.id) : [...prev, action.id];
}

const SFC_CSS = `.ty-sfc{box-sizing:border-box;max-width:100%;overflow-x:hidden;min-width:0;display:grid;gap:var(--space-4);background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-5);box-shadow:var(--shadow-elevation-2);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-sfc-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-3)}.ty-sfc-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-sfc-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal)}.ty-sfc-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);min-width:0}.ty-sfc-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-caption);font-weight:600;cursor:pointer}.ty-sfc-btn:hover:not(:disabled){border-color:var(--color-border-accent)}.ty-sfc-btn:disabled{opacity:0.5;cursor:not-allowed}.ty-sfc-btn[aria-expanded="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-sfc-list{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-3)}.ty-sfc-item{border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted);min-width:0;overflow:hidden}.ty-sfc-item[data-expanded="true"]{border-color:var(--color-border-accent)}.ty-sfc-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2);padding:var(--space-3) var(--space-4)}.ty-sfc-body{display:grid;gap:var(--space-3);padding:var(--space-4);border-top:1px solid var(--color-border-subtle);background:var(--color-surface-base)}.ty-sfc-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:var(--space-4);align-items:start}.ty-sfc-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-sfc-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-sfc-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-sfc-acc{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-sfc-scroll{width:100%;overflow-x:auto}.ty-sfc-tbl{width:100%;min-width:340px;border-collapse:collapse;font-size:var(--text-caption)}.ty-sfc-tbl th,.ty-sfc-tbl td{padding:var(--space-2);border-bottom:1px solid var(--color-border-subtle);text-align:left;white-space:nowrap}.ty-sfc-tbl th{color:var(--color-text-muted);font-weight:600}`;
const lonStats = (lon: number) => {
  const n = normalizeDeg360(lon);
  return { sign: Math.floor(n / 30) % 12, deg: n % 30, nak: Math.floor(n / (360 / 27)) % 27, pada: (Math.floor(n / (360 / 108)) % 4) + 1 };
};
const fmtDasha = (md: GrahaId | null, ad: GrahaId | null, lang: Language): string =>
  md && ad ? `${getGrahaName(md, lang)} / ${getGrahaName(ad, lang)}` : md ? getGrahaName(md, lang) : "—";

function StackedPlanetTable(p: { readonly chart: ChartOutput; readonly tobUnknown: boolean; readonly lang: Language }) {
  return (
    <div className="ty-sfc-scroll">
      <table className="ty-sfc-tbl ty-numeric">
        <thead><tr>
          <th>{translate("mesh.colGraha", p.lang)}</th><th>{translate("mesh.colSign", p.lang)}</th><th>{translate("mesh.colDeg", p.lang)}</th>
          {!p.tobUnknown ? <th>{translate("mesh.colHouse", p.lang)}</th> : null}
          <th>{translate("mesh.colNak", p.lang)}</th><th>{translate("mesh.colStatus", p.lang)}</th>
        </tr></thead>
        <tbody>{p.chart.grahas.map((g) => {
          const st = lonStats(g.longitudeDeg);
          return (
            <tr key={g.graha}>
              <td>{getGrahaName(g.graha, p.lang)}</td><td>{getRashiName(st.sign, p.lang)}</td><td>{`${st.deg.toFixed(1)}°`}</td>
              {!p.tobUnknown ? <td>{g.houseNumber}</td> : null}
              <td>{`${getNakshatraName(st.nak, p.lang)} (${st.pada})`}</td>
              <td>{g.isRetrograde ? translate("mesh.retrograde", p.lang) : g.isCombust ? translate("mesh.combust", p.lang) : translate("mesh.direct", p.lang)}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

function StackedChartCard(p: {
  readonly entry: StackedFamilyChartEntry; readonly isOpen: boolean; readonly layout: ChartOrientation;
  readonly mode: ChartDisplayMode; readonly cursorIso: string; readonly lang: Language; readonly onToggle: () => void;
}) {
  const [selectedHouse, setSelectedHouse] = useState(1);
  const { entry, lang } = p;
  const projected = entry.chart ? projectChartForMode(entry.chart, p.mode, p.cursorIso, entry.tobUnknown) : undefined;
  const panelId = `ty-sfc-panel-${entry.id}`;
  const chartNode = !entry.tobUnknown && projected
    ? (p.layout === "north"
      ? <NorthIndianChart chart={projected} language={lang} selectedHouseNumber={selectedHouse} onSelectHouse={setSelectedHouse} clientName={entry.name} />
      : <SouthIndianChart chart={projected} language={lang} selectedHouseNumber={selectedHouse} onSelectHouse={setSelectedHouse} clientName={entry.name} />)
    : null;
  return (
    <article className="ty-sfc-item" data-stacked-member={entry.id} data-role-label={entry.roleLabel} data-expanded={p.isOpen ? "true" : "false"}>
      <div className="ty-sfc-bar">
        <div className="ty-sfc-row" style={{ flex: "1 1 220px" }}>
          <strong>{entry.name}</strong><span className="ty-sfc-pill">{entry.roleLabel}</span>
          {entry.birthDateIso ? <span className="ty-sfc-muted ty-numeric">{formatDDMMYYYY(entry.birthDateIso)}</span> : null}
          {entry.tobUnknown ? <span className="ty-sfc-pill ty-sfc-warn">{translate("mesh.tobUnknownBadge", lang)}</span>
            : entry.lagnaSignIndex !== null ? <span className="ty-sfc-pill ty-sfc-ok">{`${translate("mesh.lagnaLabel", lang)}: ${getRashiName(entry.lagnaSignIndex, lang)}`}</span> : null}
          <span className="ty-sfc-muted ty-numeric">{`${getRashiName(entry.moonSignIndex, lang)} · ${entry.moonNakshatra} (${entry.moonPada})`}</span>
          {entry.activeMd ? <span className="ty-sfc-muted">{`${translate("mesh.dashaLabel", lang)}: ${fmtDasha(entry.activeMd, entry.activeAd, lang)}`}</span> : null}
        </div>
        <button type="button" className="ty-touch-target ty-sfc-btn no-print" aria-expanded={p.isOpen} aria-controls={panelId} data-chart-toggle={entry.id} onClick={p.onToggle}>
          {translate(p.isOpen ? "familyUi.collapseChart" : "familyUi.expandChart", lang)}
        </button>
      </div>
      {p.isOpen ? (
        <div id={panelId} className="ty-sfc-body" role="region" aria-label={`${entry.name} (${entry.roleLabel})`} data-chart-layout={p.layout} data-chart-mode={p.mode}>
          {entry.tobUnknown ? <p className="ty-sfc-pill ty-sfc-warn" role="status">{translate("mesh.tobUnknownNote", lang)}</p> : null}
          {projected ? <div className={chartNode ? "ty-sfc-split" : undefined}>{chartNode}<StackedPlanetTable chart={projected} tobUnknown={entry.tobUnknown} lang={lang} /></div>
            : <p className="ty-sfc-muted">{translate("mesh.noChartFallback", lang)}</p>}
        </div>
      ) : null}
    </article>
  );
}

/** Stacked multi-chart view below the Household Kundali Strip respecting global layout & mode toggles. */
export function StackedFamilyCharts(props: StackedFamilyChartsProps) {
  useSyncExternalStore(subscribeChartPreferences, getChartPreferencesRevision, getChartPreferencesRevision);
  const prefs = loadChartPreferences();
  const layout: ChartOrientation = props.chartLayout ?? prefs.layout;
  const mode: ChartDisplayMode = props.chartMode ?? prefs.mode;
  const cursorIso = props.cursorDateIso || getLocalTodayIso();
  const [expandedIds, setExpandedIds] = useState<readonly string[]>(props.defaultExpandedIds ?? []);
  const { entries, language: lang } = props;
  const allExpanded = entries.length > 0 && entries.every((e) => expandedIds.includes(e.id));
  const noneExpanded = expandedIds.length === 0 || !entries.some((e) => expandedIds.includes(e.id));
  const dispatch = (action: StackedExpandAction): void => setExpandedIds((prev) => reduceExpandedIds(prev, action));
  return (
    <><style>{SFC_CSS}</style>
      <section className="ty-sfc" lang={lang} data-stacked-family-charts="true" data-chart-layout={layout} data-chart-mode={mode} aria-label={translate("familyUi.stackedTitle", lang)}>
        <div className="ty-sfc-head">
          <div><h3 className="ty-sfc-h3">{translate("familyUi.stackedTitle", lang)}</h3><p className="ty-sfc-muted">{translate("familyUi.stackedDesc", lang)}</p></div>
          <div className="ty-sfc-row no-print">
            <span className="ty-sfc-pill">{translate(layout === "north" ? "chart.northIndian" : "chart.southIndian", lang)}</span>
            <span className={mode === "gochara" ? "ty-sfc-pill ty-sfc-acc ty-numeric" : "ty-sfc-pill"}>{mode === "gochara" ? `${translate("chartView.modeGochara", lang)} · ${formatDDMMYYYY(cursorIso)}` : translate("chartView.modeNatal", lang)}</span>
            <button type="button" className="ty-touch-target ty-sfc-btn" data-action="expand-all" disabled={entries.length === 0 || allExpanded} onClick={() => dispatch({ type: "expand_all", ids: entries.map((e) => e.id) })}>{translate("familyUi.expandAll", lang)}</button>
            <button type="button" className="ty-touch-target ty-sfc-btn" data-action="collapse-all" disabled={noneExpanded} onClick={() => dispatch({ type: "collapse_all" })}>{translate("familyUi.collapseAll", lang)}</button>
          </div>
        </div>
        <div className="ty-sfc-list">
          {entries.map((entry) => (
            <StackedChartCard key={entry.id} entry={entry} isOpen={expandedIds.includes(entry.id)} layout={layout} mode={mode} cursorIso={cursorIso} lang={lang} onToggle={() => dispatch({ type: "toggle", id: entry.id })} />
          ))}
        </div>
      </section>
    </>
  );
}
