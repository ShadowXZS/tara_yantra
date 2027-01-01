import { useMemo, useState, useSyncExternalStore } from "react";
import { getGrahaName, getNakshatraName, getRashiName, translate } from "../../i18n/i18n";
import type { MilanCandidate } from "../../pages/MilanPage";
import { getChartPreferencesRevision, loadChartPreferences, setChartLayoutPreference, setChartModePreference, subscribeChartPreferences } from "../../state/chartPreferences";
import { computeGocharaPositions, projectChartForMode, resolveCalculationMetadata, type ChartDisplayMode } from "../../state/consultationStore";
import { computeActiveDashaInfo } from "../../state/timeTravel";
import type { ChartOutput, GrahaId, GrahaPosition, Language } from "../../types/contracts";
import { normalizeDeg360, relativeHouseOverlay } from "../../utils/clientNormalize";
import { formatDDMMYYYY, getLocalTodayIso } from "../../utils/dateFormat";
import { compute_chart } from "../../wasm/pkg/jyotish_core";
import { CandidateDetailsExpanded } from "../matching/CandidateDetailsExpanded";
import { NorthIndianChart } from "../NorthIndianChart";
import { ChartToggleSwitch } from "../shared/ChartToggleSwitch";
import { SouthIndianChart } from "../SouthIndianChart";
import type { ChartLayoutStyle } from "../SingleChartView";

export interface CandidateKundaliPaneProps {
  readonly candidate: MilanCandidate;
  readonly language?: Language;
  readonly activeDateIso?: string;
  readonly defaultLayout?: ChartLayoutStyle;
  readonly defaultMode?: ChartDisplayMode;
  readonly tobUnknown?: boolean;
  readonly onSelectHouse?: (houseNumber: number) => void;
}

const CKP_CSS = `.ty-ckp{box-sizing:border-box;max-width:100%;overflow-x:hidden;background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2);min-width:0}
.ty-ckp-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2);border-bottom:1px solid var(--color-border-subtle);padding-bottom:var(--space-2)}
.ty-ckp-eyebrow{margin:0;font-size:var(--text-caption);font-weight:600;text-transform:uppercase;letter-spacing:var(--tracking-label);color:var(--color-text-accent)}
.ty-ckp-title{margin:0;font-size:var(--text-h3);font-weight:700;letter-spacing:var(--tracking-tight)}
.ty-ckp-sub{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}
.ty-ckp-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}
.ty-ckp-seg{display:inline-flex;flex-wrap:wrap;padding:var(--space-1);border-radius:var(--radius-md);border:1px solid var(--color-border-subtle);background:var(--color-surface-muted);gap:var(--space-1)}
.ty-ckp-opt{padding:0 var(--space-3);border:1px solid transparent;border-radius:var(--radius-sm);background:transparent;color:var(--color-text-muted);font-size:var(--text-label);font-weight:600;cursor:pointer}
.ty-ckp-opt:hover{border-color:var(--color-border-accent)}.ty-ckp-opt[aria-pressed="true"]{background:var(--color-surface-elevated);border-color:var(--color-border-accent);color:var(--color-text-accent)}
.ty-ckp-canvas{display:grid;justify-items:center;align-items:center;background:var(--color-surface-base);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3)}
.ty-ckp-badges{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:var(--space-2)}
.ty-ckp-badge{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-2);display:grid;gap:2px;min-width:0}
.ty-ckp-k{font-size:var(--text-caption);color:var(--color-text-muted);font-weight:600}
.ty-ckp-v{font-size:var(--text-body-sm);color:var(--color-text-primary);font-weight:600}`;

const GRAHAS: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const isChartOutput = (v: unknown): v is ChartOutput => typeof v === "object" && v !== null && "chartId" in v && "grahas" in v && Array.isArray((v as ChartOutput).grahas);
const toGrahaId = (v: string | undefined): GrahaId | null => (v && GRAHAS.includes(v as GrahaId) ? (v as GrahaId) : null);

function buildFallbackChart(c: MilanCandidate, lang: Language): ChartOutput {
  const ascSign = ((c.moonSignIndex - c.marsHouse + 13) % 12 + 12) % 12;
  const ascendantDeg = ascSign * 30 + 12.5;
  const moonLon = normalizeDeg360(c.moonNakshatraIndex * (360 / 27) + ((c.moonPada - 1) + 0.5) * (360 / 108));
  const moonSign = Math.floor(moonLon / 30) % 12;
  const effectiveMoonSign = ((c.moonSignIndex % 12) + 12) % 12;
  const finalMoonLon = moonSign === effectiveMoonSign ? moonLon : effectiveMoonSign * 30 + 15;
  const basePos = computeGocharaPositions(c.birthDateIso, ascSign);
  const grahas: GrahaPosition[] = basePos.map((g) => {
    if (g.graha === "Moon") {
      return { ...g, longitudeDeg: finalMoonLon, signIndex: effectiveMoonSign, degreeInSign: finalMoonLon % 30, nakshatraIndex: c.moonNakshatraIndex % 27, pada: c.moonPada, houseNumber: relativeHouseOverlay(effectiveMoonSign, ascSign) };
    }
    if (g.graha === "Mars") {
      const mSign = (ascSign + ((c.marsHouse - 1) % 12) + 12) % 12;
      return { ...g, longitudeDeg: mSign * 30 + 10, signIndex: mSign, degreeInSign: 10, houseNumber: relativeHouseOverlay(mSign, ascSign) };
    }
    return g;
  });
  const tob = c.birthTimeLocal.length === 5 ? `${c.birthTimeLocal}:00` : (c.birthTimeLocal || "09:00:00");
  const isApprox = Boolean(c.birthTimeApproximate || !c.birthTimeLocal.trim());
  return {
    chartId: `milan-${c.id}`,
    input: { clientId: c.id, birthDateIso: c.birthDateIso, birthTimeLocal: tob, timezoneOffsetMinutes: c.timezoneOffsetMinutes, latitudeDeg: c.latitudeDeg, longitudeDeg: c.longitudeDeg, placeLabel: c.placeLabel, birthTimeApproximate: isApprox, ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "WholeSign", backend: "Moshier", language: lang },
    badge: { ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "WholeSign", backend: "Moshier", ephemerisVersion: "local-fallback", computedAtIso: `${c.birthDateIso}T00:00:00Z`, birthTimeApproximate: isApprox },
    julianDayUt: 2451545.0, ayanamshaDeg: 23.85, ascendantDeg, grahas,
    houses: Array.from({ length: 12 }, (_, idx) => ({ houseNumber: idx + 1, longitudeDeg: ((ascSign + idx) % 12) * 30, signIndex: (ascSign + idx) % 12 })),
    vargas: [], sandhiAlerts: [], nodeMotionFlags: [], remedyGuardrails: [],
  };
}

export function buildCandidateChart(candidate: MilanCandidate, language: Language): ChartOutput {
  const dob = candidate.birthDateIso.trim();
  const rawTob = candidate.birthTimeLocal.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(dob) && /^\d{2}:\d{2}(?::\d{2})?$/.test(rawTob)) {
    try {
      const tob = rawTob.length === 5 ? `${rawTob}:00` : rawTob;
      const out: unknown = compute_chart({ clientId: candidate.id, birthDateIso: dob, birthTimeLocal: tob, timezoneOffsetMinutes: candidate.timezoneOffsetMinutes, latitudeDeg: candidate.latitudeDeg, longitudeDeg: candidate.longitudeDeg, placeLabel: candidate.placeLabel || "Bengaluru", birthTimeApproximate: false, ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "WholeSign", backend: "Moshier", language });
      if (isChartOutput(out)) return out;
    } catch { /* WASM unavailable in SSR/unit test — fall back deterministically. */ }
  }
  return buildFallbackChart(candidate, language);
}

function CandidateBadges(p: { readonly candidate: MilanCandidate; readonly chart: ChartOutput; readonly lang: Language; readonly activeDateIso: string; readonly mode: ChartDisplayMode }) {
  const ascSign = Math.floor(normalizeDeg360(p.chart.ascendantDeg) / 30);
  const lagnaDeg = normalizeDeg360(p.chart.ascendantDeg % 30).toFixed(1);
  const moonLon = p.chart.grahas.find((g) => g.graha === "Moon")?.longitudeDeg ?? (p.candidate.moonSignIndex * 30 + 15);
  const dasha = computeActiveDashaInfo(p.candidate.birthDateIso, moonLon, p.activeDateIso);
  const mdId = toGrahaId(dasha?.md); const adId = toGrahaId(dasha?.ad);
  const dashaText = mdId ? `${getGrahaName(mdId, p.lang)}${adId ? ` / ${getGrahaName(adId, p.lang)}` : ""}` : "—";
  const nakText = `${getNakshatraName(p.candidate.moonNakshatraIndex, p.lang)} · ${translate("chartView.padaLabel", p.lang, { pada: p.candidate.moonPada })}`;
  return (
    <div className="ty-ckp-badges ty-numeric" data-candidate-badges="true">
      <div className="ty-ckp-badge"><span className="ty-ckp-k">{translate("chartView.lagna", p.lang)}</span><span className="ty-ckp-v">{`${getRashiName(ascSign, p.lang)} ${lagnaDeg}°`}</span></div>
      <div className="ty-ckp-badge"><span className="ty-ckp-k">{translate("chartView.moonSign", p.lang)}</span><span className="ty-ckp-v">{getRashiName(p.candidate.moonSignIndex, p.lang)}</span></div>
      <div className="ty-ckp-badge"><span className="ty-ckp-k">{translate("chartView.nakshatra", p.lang)}</span><span className="ty-ckp-v">{nakText}</span></div>
      <div className="ty-ckp-badge"><span className="ty-ckp-k">{translate("ui.activeDasha", p.lang)}</span><span className="ty-ckp-v">{dashaText}</span></div>
      {p.mode === "gochara" ? <div className="ty-ckp-badge"><span className="ty-ckp-k">{translate("chartView.transitDate", p.lang)}</span><span className="ty-ckp-v">{formatDDMMYYYY(p.activeDateIso)}</span></div> : null}
    </div>
  );
}

function formatMetaLine(baseChart: ChartOutput, lang: Language): string {
  const meta = resolveCalculationMetadata(baseChart);
  const metaNode = translate(meta.nodeMode === "TrueNode" ? "meta.trueNode" : "meta.meanNode", lang);
  const metaBack = translate(meta.usesSe1Data ? "meta.se1Active" : "meta.moshier", lang);
  const metaAya = lang === "en" ? meta.ayanamshaMode : translate("meta.ayanamsha", lang);
  return `${metaAya} ${meta.ayanamshaDeg.toFixed(2)}° · ${metaNode} · ${metaBack} · ${meta.timezoneLabel}`;
}
export function CandidateKundaliPane(props: CandidateKundaliPaneProps) {
  useSyncExternalStore(subscribeChartPreferences, getChartPreferencesRevision, getChartPreferencesRevision);
  const prefs = loadChartPreferences(); const lang: Language = props.language ?? "en";
  const activeDateIso = props.activeDateIso ?? getLocalTodayIso();
  const [selectedHouse, setSelectedHouse] = useState<number>(1);
  const layout: ChartLayoutStyle = props.defaultLayout ?? prefs.layout;
  const mode: ChartDisplayMode = props.defaultMode ?? prefs.mode;
  const baseChart = useMemo(() => buildCandidateChart(props.candidate, lang), [props.candidate, lang]);
  const tobUnknown = Boolean(props.tobUnknown || props.candidate.birthTimeApproximate || !props.candidate.birthTimeLocal.trim() || baseChart.input.birthTimeApproximate);
  const displayChart = useMemo(() => projectChartForMode(baseChart, mode, activeDateIso, tobUnknown), [baseChart, mode, activeDateIso, tobUnknown]);
  const handleHouse = (house: number): void => { setSelectedHouse(house); props.onSelectHouse?.(house); };
  const chartProps = { chart: displayChart, language: lang, selectedHouseNumber: selectedHouse, onSelectHouse: handleHouse, clientName: props.candidate.name };
  return (
    <><style>{CKP_CSS}</style>
      <section className="ty-ckp" lang={lang} role="region" aria-label={translate("ui.candidateKundaliTitle", lang)} data-candidate-kundali-pane="true" data-candidate-layout={layout} data-candidate-mode={mode}>
        <header className="ty-ckp-head">
          <div style={{ minWidth: 0 }}>
            <p className="ty-ckp-eyebrow">{translate("ui.candidateKundaliTitle", lang)}</p>
            <h3 className="ty-ckp-title">{props.candidate.name}</h3>
            <p className="ty-ckp-sub ty-numeric">{`${props.candidate.placeLabel} · ${formatDDMMYYYY(props.candidate.birthDateIso)} · ${props.candidate.birthTimeLocal}`}</p>
            <p className="ty-ckp-sub ty-numeric" data-calc-meta-pill="true">{formatMetaLine(baseChart, lang)}</p>
          </div>
        </header>
        <div className="ty-ckp-bar no-print">
          <ChartToggleSwitch checked={layout === "north"} offLabel={translate("chart.southIndian", lang)} onLabel={translate("chart.northIndian", lang)} ariaLabel={translate("chartView.orientationSwitchAria", lang)} testId="candidate-chart-layout" onChange={(c) => setChartLayoutPreference(c ? "north" : "south")} />
          <ChartToggleSwitch checked={mode === "gochara"} offLabel={translate("chartView.modeNatal", lang)} onLabel={translate("chartView.modeGochara", lang)} ariaLabel={translate("chartView.modeSwitchAria", lang)} testId="candidate-chart-mode" onChange={(c) => setChartModePreference(c ? "gochara" : "natal")} />
        </div>
        <div className="ty-ckp-canvas">{tobUnknown ? <p className="ty-ckp-sub" role="status">{translate("chartView.tobUnknownBadge", lang)}</p> : layout === "north" ? <NorthIndianChart {...chartProps} /> : <SouthIndianChart {...chartProps} />}</div>
        <CandidateBadges candidate={props.candidate} chart={baseChart} lang={lang} activeDateIso={activeDateIso} mode={mode} />
        <CandidateDetailsExpanded chart={displayChart} name={props.candidate.name} language={lang} tobUnknown={tobUnknown} />
      </section>
    </>
  );
}
