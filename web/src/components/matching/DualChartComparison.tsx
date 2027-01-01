import { useMemo, useState, useSyncExternalStore, type MouseEvent } from "react";
import { getGrahaName, getNakshatraName, getRashiName, getRashiShort, translate } from "../../i18n/i18n";
import { getChartPreferencesRevision, loadChartPreferences, setChartLayoutPreference, setChartModePreference, subscribeChartPreferences } from "../../state/chartPreferences";
import { projectChartForMode, type ChartDisplayMode } from "../../state/consultationStore";
import type { ChartOutput, GrahaId, Language } from "../../types/contracts";
import { formatDDMMYYYY, getLocalTodayIso } from "../../utils/dateFormat";
import { NorthIndianChart } from "../NorthIndianChart";
import { ChartToggleSwitch } from "../shared/ChartToggleSwitch";
import { SouthIndianChart } from "../SouthIndianChart";
import type { ChartLayoutStyle } from "../SingleChartView";

export interface DualChartComparisonProps {
  readonly primaryChart: ChartOutput;
  readonly matchChart: ChartOutput;
  readonly primaryName: string;
  readonly matchName: string;
  readonly language?: Language;
  readonly primaryTobUnknown?: boolean;
  readonly matchTobUnknown?: boolean;
  readonly activeDateIso?: string;
  readonly defaultLayout?: ChartLayoutStyle;
  readonly defaultMode?: ChartDisplayMode;
  readonly initialHighlightedKey?: string | null;
}

const GRAHA_IDS: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const DCC_CSS = `.ty-dcc{box-sizing:border-box;min-width:0;max-width:100%;background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-dcc-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2);border-bottom:1px solid var(--color-border-subtle);padding-bottom:var(--space-2)}.ty-dcc-h3{margin:0;font-size:var(--text-h3);font-weight:700;letter-spacing:var(--tracking-tight)}.ty-dcc-sub{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-snug)}.ty-dcc-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-dcc-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-3);align-items:start}@media (min-width:768px){.ty-dcc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}.ty-dcc-pane{min-width:0;background:var(--color-surface-base);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);display:grid;gap:var(--space-2);justify-items:center}.ty-dcc-pane-head{width:100%;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-1)}.ty-dcc-name{margin:0;font-size:var(--text-body-sm);font-weight:700;color:var(--color-text-primary);overflow-wrap:anywhere}.ty-dcc-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-dcc-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-dcc-ok{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-dcc-chart-wrap{width:100%;display:flex;justify-content:center;min-width:0}.ty-dcc-planets{width:100%;display:flex;flex-wrap:wrap;gap:var(--space-1);justify-content:center}.ty-dcc-chip{padding:0 var(--space-2);border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-caption);font-weight:600;cursor:pointer}.ty-dcc-chip:hover{border-color:var(--color-border-accent)}.ty-dcc-chip[aria-pressed="true"]{border-color:var(--color-border-accent);background:var(--color-surface-muted);color:var(--color-text-accent)}.ty-dcc-chip[data-in-house="true"]{border-color:var(--color-text-accent)}.ty-dcc-clear{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-caption);font-weight:600;cursor:pointer}.ty-dcc-clear:hover{border-color:var(--color-border-accent)}.ty-dcc-fallback{width:100%;padding:var(--space-4);border:1px dashed var(--color-warning-text);border-radius:var(--radius-md);background:var(--color-surface-elevated);display:grid;gap:var(--space-2);text-align:center}`;

function parseHighlight(key: string | null): { readonly house: number | null; readonly graha: GrahaId | null } {
  if (!key) return { house: null, graha: null };
  if (key.startsWith("house:")) {
    const n = Number(key.slice(6));
    return Number.isInteger(n) && n >= 1 && n <= 12 ? { house: n, graha: null } : { house: null, graha: null };
  }
  if (key.startsWith("planet:")) {
    const id = key.slice(7);
    return GRAHA_IDS.includes(id as GrahaId) ? { house: null, graha: id as GrahaId } : { house: null, graha: null };
  }
  return { house: null, graha: null };
}
function houseForChart(chart: ChartOutput, key: string | null, tobUnknown: boolean): number | null {
  if (tobUnknown) return null;
  const parsed = parseHighlight(key);
  if (parsed.house !== null) return parsed.house;
  return parsed.graha ? (chart.grahas.find((g) => g.graha === parsed.graha)?.houseNumber ?? null) : null;
}
function readHoveredHouse(e: MouseEvent<HTMLDivElement>): number | null {
  const el = e.target instanceof Element ? e.target.closest("[data-house]") : null;
  const num = el ? Number(el.getAttribute("data-house")) : Number.NaN;
  return Number.isInteger(num) && num >= 1 && num <= 12 ? num : null;
}
function highlightStatusText(key: string | null, pName: string, mName: string, pHouse: number | null, mHouse: number | null, lang: Language): string {
  const parsed = parseHighlight(key);
  if (parsed.house !== null) return translate("chart.houseLabel", lang, { house: parsed.house });
  if (parsed.graha) {
    const left = pHouse !== null ? `${pName} H${pHouse}` : pName;
    const right = mHouse !== null ? `${mName} H${mHouse}` : mName;
    return `${getGrahaName(parsed.graha, lang)} (${left} · ${right})`;
  }
  return translate("matchMesh.highlightNone", lang);
}
function PlanetChipBar(p: { readonly name: string; readonly chart: ChartOutput; readonly lang: Language; readonly tobUnknown: boolean; readonly highlightedKey: string | null; readonly activeHouse: number | null; readonly onHighlight: (next: string | null) => void }) {
  return (
    <div className="ty-dcc-planets" role="group" aria-label={translate("matchMesh.planetSyncAria", p.lang, { name: p.name })}>
      {p.chart.grahas.map((g) => {
        const pKey = `planet:${g.graha}`; const active = p.highlightedKey === pKey;
        const inHouse = !p.tobUnknown && p.activeHouse !== null && g.houseNumber === p.activeHouse;
        const loc = p.tobUnknown ? getRashiShort(g.signIndex, p.lang) : `H${g.houseNumber}`;
        return <button key={g.graha} type="button" className="ty-touch-target ty-dcc-chip ty-numeric" data-planet-chip={g.graha} data-in-house={inHouse ? "true" : "false"} aria-pressed={active} onMouseEnter={() => p.onHighlight(pKey)} onFocus={() => p.onHighlight(pKey)} onClick={() => p.onHighlight(active ? null : pKey)}>{`${translate(`chart.grahaShort.${g.graha}`, p.lang)} ${loc}`}</button>;
      })}
    </div>
  );
}
function ChartPaneBox(p: { readonly roleKey: "primary" | "match"; readonly name: string; readonly chart: ChartOutput; readonly layout: ChartLayoutStyle; readonly lang: Language; readonly tobUnknown: boolean; readonly highlightedKey: string | null; readonly syncedHouse: number | null; readonly onHighlight: (next: string | null) => void }) {
  const parsed = parseHighlight(p.highlightedKey); const moon = p.chart.grahas.find((g) => g.graha === "Moon");
  const chartProps = { chart: p.chart, language: p.lang, selectedHouseNumber: p.syncedHouse, selectedGraha: parsed.graha, onSelectHouse: (h: number) => p.onHighlight(`house:${h}`), clientName: p.name };
  const onHover = (e: MouseEvent<HTMLDivElement>): void => { const h = readHoveredHouse(e); if (h !== null && p.highlightedKey !== `house:${h}`) p.onHighlight(`house:${h}`); };
  return (
    <article className="ty-dcc-pane" data-dual-pane={p.roleKey} data-synced-house={p.syncedHouse ?? ""} data-tob-unknown={p.tobUnknown ? "true" : "false"}>
      <div className="ty-dcc-pane-head"><h4 className="ty-dcc-name">{p.name}</h4><span className={p.tobUnknown ? "ty-dcc-pill ty-dcc-warn" : "ty-dcc-pill ty-numeric"}>{p.tobUnknown ? translate("chartView.tobUnknownBadge", p.lang) : p.syncedHouse !== null ? translate("mesh.houseChip", p.lang, { house: p.syncedHouse }) : "—"}</span></div>
      {p.tobUnknown ? (
        <div className="ty-dcc-fallback" data-dual-tob-fallback={p.roleKey}><strong>{translate("chartView.tobUnknownBadge", p.lang)}</strong><p className="ty-dcc-sub ty-numeric">{moon ? `${getRashiName(moon.signIndex, p.lang)} · ${getNakshatraName(moon.nakshatraIndex, p.lang)} · ${translate("mesh.padaShort", p.lang, { pada: moon.pada })}` : "—"}</p></div>
      ) : (
        <div className="ty-dcc-chart-wrap" onMouseOver={onHover}>{p.layout === "north" ? <NorthIndianChart {...chartProps} /> : <SouthIndianChart {...chartProps} />}</div>
      )}
      <PlanetChipBar name={p.name} chart={p.chart} lang={p.lang} tobUnknown={p.tobUnknown} highlightedKey={p.highlightedKey} activeHouse={parsed.house} onHighlight={p.onHighlight} />
    </article>
  );
}

/** Side-by-side Primary vs Match comparison with single shared `highlightedKey` state (stacked `< 768px`). */
export function DualChartComparison(props: DualChartComparisonProps) {
  useSyncExternalStore(subscribeChartPreferences, getChartPreferencesRevision, getChartPreferencesRevision);
  const prefs = loadChartPreferences();
  const lang: Language = props.language ?? "en";
  const layout: ChartLayoutStyle = props.defaultLayout ?? prefs.layout;
  const mode: ChartDisplayMode = props.defaultMode ?? prefs.mode;
  const activeDateIso = props.activeDateIso ?? getLocalTodayIso();
  const [highlightedKey, setHighlightedKey] = useState<string | null>(props.initialHighlightedKey ?? "house:1");
  const pTob = Boolean(props.primaryTobUnknown || props.primaryChart.input.birthTimeApproximate || props.primaryChart.badge.birthTimeApproximate);
  const mTob = Boolean(props.matchTobUnknown || props.matchChart.input.birthTimeApproximate || props.matchChart.badge.birthTimeApproximate);
  const pName = props.primaryName.trim() || translate("matchMesh.primaryFallback", lang);
  const mName = props.matchName.trim() || translate("matchMesh.matchFallback", lang);
  const pDisplay = useMemo(() => projectChartForMode(props.primaryChart, mode, activeDateIso, pTob), [props.primaryChart, mode, activeDateIso, pTob]);
  const mDisplay = useMemo(() => projectChartForMode(props.matchChart, mode, activeDateIso, mTob), [props.matchChart, mode, activeDateIso, mTob]);
  const pHouse = houseForChart(pDisplay, highlightedKey, pTob);
  const mHouse = houseForChart(mDisplay, highlightedKey, mTob);
  const statusTxt = highlightStatusText(highlightedKey, pName, mName, pHouse, mHouse, lang);
  return (
    <><style>{DCC_CSS}</style>
      <section className="ty-dcc" lang={lang} role="region" aria-label={translate("matchMesh.dualTitle", lang)} data-dual-chart-comparison="true" data-dual-layout={layout} data-dual-mode={mode} data-highlighted-key={highlightedKey ?? ""}>
        <header className="ty-dcc-head">
          <div style={{ minWidth: 0 }}><h3 className="ty-dcc-h3">{translate("matchMesh.dualTitle", lang)}</h3><p className="ty-dcc-sub">{translate("matchMesh.dualSubtitle", lang)}</p></div>
          {mode === "gochara" ? <span className="ty-dcc-pill ty-numeric">{formatDDMMYYYY(activeDateIso)}</span> : null}
        </header>
        <div className="ty-dcc-bar no-print">
          <ChartToggleSwitch checked={layout === "north"} offLabel={translate("chart.southIndian", lang)} onLabel={translate("chart.northIndian", lang)} ariaLabel={translate("chartView.orientationSwitchAria", lang)} testId="dual-chart-layout" onChange={(c) => setChartLayoutPreference(c ? "north" : "south")} />
          <ChartToggleSwitch checked={mode === "gochara"} offLabel={translate("chartView.modeNatal", lang)} onLabel={translate("chartView.modeGochara", lang)} ariaLabel={translate("chartView.modeSwitchAria", lang)} testId="dual-chart-mode" onChange={(c) => setChartModePreference(c ? "gochara" : "natal")} />
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-2)" }}>
            <span className="ty-dcc-pill ty-dcc-ok ty-numeric" role="status" data-highlight-status="true">{`${translate("matchMesh.highlightLabel", lang)}: ${statusTxt}`}</span>
            {highlightedKey ? <button type="button" className="ty-touch-target ty-dcc-clear" onClick={() => setHighlightedKey(null)}>{translate("matchMesh.clearHighlight", lang)}</button> : null}
          </div>
        </div>
        <div className="ty-dcc-grid">
          <ChartPaneBox roleKey="primary" name={pName} chart={pDisplay} layout={layout} lang={lang} tobUnknown={pTob} highlightedKey={highlightedKey} syncedHouse={pHouse} onHighlight={setHighlightedKey} />
          <ChartPaneBox roleKey="match" name={mName} chart={mDisplay} layout={layout} lang={lang} tobUnknown={mTob} highlightedKey={highlightedKey} syncedHouse={mHouse} onHighlight={setHighlightedKey} />
        </div>
      </section>
    </>
  );
}
