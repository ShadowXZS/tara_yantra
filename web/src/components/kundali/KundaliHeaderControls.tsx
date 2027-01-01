import { getDrikBadge, getGrahaName, translate } from "../../i18n/i18n";
import {
  evaluateSandhiAlerts,
  getDirectStationaryNodes,
  type ChartModePref,
  type ChartOrientation,
} from "../../state/chartPreferences";
import type { Ayanamsha, ChartOutput, HouseSystem, Language, NodeMode } from "../../types/contracts";
import { formatDDMMYYYY } from "../../utils/dateFormat";
import { ChartToggleSwitch } from "../shared/ChartToggleSwitch";

export interface KundaliHeaderControlsProps {
  readonly chart: ChartOutput;
  readonly language: Language;
  readonly layout: ChartOrientation;
  readonly mode: ChartModePref;
  readonly ayanamsha: Ayanamsha;
  readonly nodeMode: NodeMode;
  readonly houseSystem: HouseSystem;
  readonly transitDateIso: string;
  readonly onLayoutChange: (next: ChartOrientation) => void;
  readonly onModeChange: (next: ChartModePref) => void;
  readonly onAyanamshaChange: (next: Ayanamsha) => void;
  readonly onNodeModeChange: (next: NodeMode) => void;
  readonly onHouseSystemChange: (next: HouseSystem) => void;
}

const HDR_CSS = `.ty-khc{display:grid;gap:var(--space-2);width:100%;min-width:0}.ty-khc-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2);min-width:0}.ty-khc-group{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);min-width:0}.ty-khc-strip{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);padding:var(--space-2);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-base);min-width:0}.ty-khc-fld{display:inline-flex;align-items:center;gap:var(--space-1);min-width:0}.ty-khc-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);white-space:nowrap}.ty-khc-sel{min-height:var(--size-touch-min);border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-elevated);color:var(--color-text-primary);padding:0 var(--space-2);font-size:var(--text-caption);font-weight:600;cursor:pointer}.ty-khc-sel:hover{border-color:var(--color-border-accent)}.ty-khc-sel:focus-visible{outline:var(--focus-ring-width) solid var(--color-border-accent);outline-offset:var(--focus-ring-offset)}.ty-khc-badge{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-accent);background:var(--color-surface-base);color:var(--color-text-accent);font-size:var(--text-caption);font-weight:600;min-width:0;overflow-wrap:anywhere}.ty-khc-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}`;
const AYA_KEY: Record<Ayanamsha, string> = { Lahiri: "chartView.ayanamshaLahiri", Kp: "chartView.ayanamshaKp", Raman: "chartView.ayanamshaRaman" };
const fmtDegMin = (d: number): string => { const w = Math.floor(d); const m = Math.round((d - w) * 60); return `${m === 60 ? w + 1 : w}°${String(m === 60 ? 0 : m).padStart(2, "0")}'`; };
const isAyanamsha = (v: string): v is Ayanamsha => v === "Lahiri" || v === "Kp" || v === "Raman";
const isNodeMode = (v: string): v is NodeMode => v === "MeanNode" || v === "TrueNode";
const isHouseSys = (v: string): v is HouseSystem => v === "WholeSign" || v === "Sripati" || v === "Placidus";

function CalcBadgeRow(p: { readonly chart: ChartOutput; readonly ayanamsha: Ayanamsha; readonly lang: Language }) {
  const tobUnknown = p.chart.input.birthTimeApproximate || p.chart.badge.birthTimeApproximate;
  const ayaLabel = translate(AYA_KEY[p.ayanamsha], p.lang);
  const badgeText = getDrikBadge(ayaLabel as Ayanamsha, p.lang);
  const sandhiItems = tobUnknown ? [] : evaluateSandhiAlerts(p.chart);
  const sandhiText = sandhiItems.map((it) => {
    const subj = it.subject === "Lagna" ? translate("chartView.lagna", p.lang) : getGrahaName(it.subject, p.lang);
    return `${subj} ${fmtDegMin(it.degreeInSign)}`;
  }).join(" · ");
  const nodeFlags = getDirectStationaryNodes(p.chart);
  return (
    <div className="ty-khc-group ty-numeric">
      <span className="ty-khc-badge" data-drik-badge="true">{badgeText}</span>
      {tobUnknown ? (
        <span className="ty-khc-badge ty-khc-warn" data-tob-unknown-badge="true" role="status">
          {translate("chartView.tobUnknownBadge", p.lang)}
        </span>
      ) : sandhiItems.length > 0 ? (
        <span className="ty-khc-badge ty-khc-warn" data-sandhi-alert="true" role="status">
          {`${translate("chartView.sandhiAlert", p.lang)}: ${sandhiText}`}
        </span>
      ) : null}
      {nodeFlags.map((nf) => (
        <span key={nf.graha} className="ty-khc-badge ty-khc-warn" data-node-motion-flag={nf.graha}>
          {`${getGrahaName(nf.graha, p.lang)}: ${translate(nf.status === "Direct" ? "chartView.nodeDirectFlag" : "chartView.nodeStationaryFlag", p.lang)}`}
        </span>
      ))}
    </div>
  );
}

function CalcControlsStrip(p: { readonly props: KundaliHeaderControlsProps }) {
  const { props } = p;
  const lang = props.language;
  return (
    <div className="ty-khc-strip" data-calc-controls-strip="true">
      <label className="ty-khc-fld">
        <span className="ty-khc-lbl">{translate("chartView.ayanamshaLabel", lang)}</span>
        <select className="ty-touch-target ty-khc-sel" data-ayanamsha-select="true" aria-label={translate("chartView.ayanamshaSwitchAria", lang)} value={props.ayanamsha} onChange={(e) => { if (isAyanamsha(e.target.value)) props.onAyanamshaChange(e.target.value); }}>
          <option value="Lahiri">{translate("chartView.ayanamshaLahiri", lang)}</option>
          <option value="Kp">{translate("chartView.ayanamshaKp", lang)}</option>
          <option value="Raman">{translate("chartView.ayanamshaRaman", lang)}</option>
        </select>
      </label>
      <label className="ty-khc-fld">
        <span className="ty-khc-lbl">{translate("chartView.nodeLabel", lang)}</span>
        <select className="ty-touch-target ty-khc-sel" data-node-mode-select="true" aria-label={translate("chartView.nodeSwitchAria", lang)} value={props.nodeMode} onChange={(e) => { if (isNodeMode(e.target.value)) props.onNodeModeChange(e.target.value); }}>
          <option value="MeanNode" data-engine-value="MEAN_NODE">{translate("chartView.nodeMean", lang)}</option>
          <option value="TrueNode" data-engine-value="TRUE_NODE">{translate("chartView.nodeTrue", lang)}</option>
        </select>
      </label>
      <label className="ty-khc-fld">
        <span className="ty-khc-lbl">{translate("chartView.houseLabel", lang)}</span>
        <select className="ty-touch-target ty-khc-sel" data-house-system-select="true" aria-label={translate("chartView.houseSwitchAria", lang)} value={props.houseSystem} onChange={(e) => { if (isHouseSys(e.target.value)) props.onHouseSystemChange(e.target.value); }}>
          <option value="WholeSign">{translate("chartView.houseWholeSign", lang)}</option>
          <option value="Sripati">{translate("chartView.houseSripati", lang)}</option>
          <option value="Placidus">{translate("chartView.housePlacidus", lang)}</option>
        </select>
      </label>
    </div>
  );
}

/** Kundali header controls: tactile switches, Ayanamsha/Node/House strip, Drik Ganita + Sandhi badge (no inline AI button). */
export function KundaliHeaderControls(props: KundaliHeaderControlsProps) {
  const { language: lang } = props;
  return (
    <>
      <style>{HDR_CSS}</style>
      <div className="ty-khc no-print" data-kundali-header-controls="true">
        <div className="ty-khc-row">
          <div className="ty-khc-group">
            <ChartToggleSwitch checked={props.layout === "north"} offLabel={translate("chart.southIndian", lang)} onLabel={translate("chart.northIndian", lang)} ariaLabel={translate("chartView.orientationSwitchAria", lang)} testId="chart-layout" onChange={(checked) => props.onLayoutChange(checked ? "north" : "south")} />
            <ChartToggleSwitch checked={props.mode === "gochara"} offLabel={translate("chartView.modeNatal", lang)} onLabel={translate("chartView.modeGochara", lang)} ariaLabel={translate("chartView.modeSwitchAria", lang)} title={translate(props.mode === "gochara" ? "chartView.modeGocharaTooltip" : "chartView.modeNatalTooltip", lang)} testId="chart-mode" onChange={(checked) => props.onModeChange(checked ? "gochara" : "natal")} />
          </div>
          {props.mode === "gochara" ? (
            <span className="ty-khc-badge ty-numeric">{`${translate("chartView.transitDate", lang)}: ${formatDDMMYYYY(props.transitDateIso)}`}</span>
          ) : null}
        </div>
        <CalcControlsStrip props={props} />
        <CalcBadgeRow chart={props.chart} ayanamsha={props.ayanamsha} lang={lang} />
      </div>
    </>
  );
}
