import { useState } from "react";
import { NorthIndianChart } from "../NorthIndianChart";
import { SouthIndianChart } from "../SouthIndianChart";
import { getGrahaName, getNakshatraName, getRashiName, getRelationLabel, translate } from "../../i18n/i18n";
import { evaluateSaturnPhase, projectChartForMode, resolveCalculationMetadata, type ChartDisplayMode, type MemberKundaliRecord, type SaturnPhaseName } from "../../state/consultationStore";
import { computeActiveDashaInfo, getTransitStateAt } from "../../state/timeTravel";
import type { ChartOutput, GrahaId, Language } from "../../types/contracts";
import { NAKSHATRA_NAMES_EN, normalizeDeg360 as norm360 } from "../../utils/clientNormalize";
import { formatDDMMYYYY, getLocalTodayIso } from "../../utils/dateFormat";

export interface HouseholdKundaliStripProps {
  readonly clientName: string; readonly clientBirthDateIso: string;
  readonly clientChart?: ChartOutput | undefined; readonly clientTobUnknown?: boolean | undefined;
  readonly memberKundalis: readonly MemberKundaliRecord[];
  readonly chartsById?: Readonly<Record<string, ChartOutput>> | undefined;
  readonly defaultExpandedId?: string | null | undefined;
  readonly chartMode?: ChartDisplayMode | undefined; readonly cursorDateIso?: string | undefined;
  readonly onChartModeChange?: ((next: ChartDisplayMode) => void) | undefined;
  readonly language: Language;
}

const HKS_CSS = `.ty-hks{box-sizing:border-box;max-width:100%;overflow-x:hidden;min-width:0;display:grid;gap:var(--space-4);background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-5);box-shadow:var(--shadow-elevation-2);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-hks-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-hks-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal)}.ty-hks-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(236px,1fr));gap:var(--space-4)}.ty-hks-card{display:grid;gap:var(--space-2);padding:var(--space-4);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted);min-width:0}.ty-hks-card[data-expanded="true"]{border-color:var(--color-border-accent)}.ty-hks-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-hks-seg{display:inline-flex;flex-wrap:wrap;padding:2px;border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted);gap:2px}.ty-hks-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-hks-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-hks-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-hks-acc{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-hks-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-caption);font-weight:600;cursor:pointer}.ty-hks-btn:hover{border-color:var(--color-border-accent)}.ty-hks-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-hks-exp{display:grid;gap:var(--space-3);padding:var(--space-4);border:1px solid var(--color-border-accent);border-radius:var(--radius-md);background:var(--color-surface-base)}.ty-hks-split{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:var(--space-4);align-items:start}.ty-hks-tbl{width:100%;border-collapse:collapse;font-size:var(--text-caption)}.ty-hks-tbl th,.ty-hks-tbl td{padding:var(--space-2);border-bottom:1px solid var(--color-border-subtle);text-align:left}.ty-hks-tbl th{color:var(--color-text-muted);font-weight:600}`;
const NAK_LIST = NAKSHATRA_NAMES_EN.map((n) => n.toLowerCase());
const GRAHAS: readonly GrahaId[] = ["Sun","Moon","Mars","Mercury","Jupiter","Venus","Saturn","Rahu","Ketu"];
const PHASE_KEY: Record<SaturnPhaseName, string> = { SadeSatiRising: "ui.phaseRising", SadeSatiPeak: "ui.phasePeak", SadeSatiSetting: "ui.phaseSetting", AshtamaShani: "ui.phaseAshtama", None: "ui.phaseClear" };
const deriveLonStats = (lon: number) => { const n = norm360(lon); return { signIndex: Math.floor(n / 30) % 12, degInSign: n % 30, nakIndex: Math.floor(n / (360 / 27)) % 27, pada: (Math.floor(n / (360 / 108)) % 4) + 1 }; };
const toGraha = (raw: string | undefined): GrahaId | null => (raw && GRAHAS.includes(raw as GrahaId) ? (raw as GrahaId) : null);
const nakNameOf = (raw: string, lang: Language): string => { const idx = NAK_LIST.indexOf(raw.trim().toLowerCase()); return idx >= 0 ? getNakshatraName(idx, lang) : raw; };
const fmtDasha = (md: GrahaId | null, ad: GrahaId | null, lang: Language): string => md && ad ? `${getGrahaName(md, lang)} / ${getGrahaName(ad, lang)}` : md ? getGrahaName(md, lang) : "—";
interface StripItem { readonly id: string; readonly name: string; readonly badge: string; readonly dobIso: string; readonly tobUnknown: boolean; readonly lagnaSignIndex: number | null; readonly moonSignIndex: number; readonly natalMoonSignIndex: number; readonly sunSignIndex: number; readonly nakLabel: string; readonly moonPada: number; readonly activeMd: GrahaId | null; readonly activeAd: GrahaId | null; readonly saturnPhase: SaturnPhaseName; readonly chart?: ChartOutput | undefined; }
function ModeToggle(p: { readonly mode: ChartDisplayMode; readonly lang: Language; readonly onMode: (m: ChartDisplayMode) => void }) {
  return (
    <div role="group" aria-label={translate("chartView.modeAria", p.lang)} className="ty-hks-seg no-print">
      <button type="button" data-mode-btn="natal" className="ty-touch-target ty-hks-btn" aria-pressed={p.mode === "natal"} title={translate("chartView.modeNatalTooltip", p.lang)} onClick={() => p.onMode("natal")}>{translate("chartView.modeNatal", p.lang)}</button>
      <button type="button" data-mode-btn="gochara" className="ty-touch-target ty-hks-btn" aria-pressed={p.mode === "gochara"} title={translate("chartView.modeGocharaTooltip", p.lang)} onClick={() => p.onMode("gochara")}>{translate("chartView.modeGochara", p.lang)}</button>
    </div>
  );
}
function PlanetTable(p: { readonly chart: ChartOutput; readonly tobUnknown: boolean; readonly lang: Language }) {
  return (
    <table className="ty-hks-tbl ty-numeric">
      <thead><tr><th>{translate("mesh.colGraha", p.lang)}</th><th>{translate("mesh.colSign", p.lang)}</th><th>{translate("mesh.colDeg", p.lang)}</th>{!p.tobUnknown ? <th>{translate("mesh.colHouse", p.lang)}</th> : null}<th>{translate("mesh.colNak", p.lang)}</th><th>{translate("mesh.colStatus", p.lang)}</th></tr></thead>
      <tbody>{p.chart.grahas.map((g) => { const st = deriveLonStats(g.longitudeDeg); return (
        <tr key={g.graha}><td>{getGrahaName(g.graha, p.lang)}</td><td>{getRashiName(st.signIndex, p.lang)}</td><td>{`${st.degInSign.toFixed(1)}°`}</td>{!p.tobUnknown ? <td>{g.houseNumber}</td> : null}<td>{`${getNakshatraName(st.nakIndex, p.lang)} (${st.pada})`}</td><td>{g.isRetrograde ? translate("mesh.retrograde", p.lang) : g.isCombust ? translate("mesh.combust", p.lang) : translate("mesh.direct", p.lang)}</td></tr>
      ); })}</tbody>
    </table>
  );
}

function ExpandedPanel(p: { readonly item: StripItem; readonly lang: Language; readonly mode: ChartDisplayMode; readonly cursorIso: string; readonly layout: "south" | "north"; readonly onMode: (m: ChartDisplayMode) => void; readonly onLayout: (l: "south" | "north") => void; readonly onClose: () => void }) {
  const [house, setHouse] = useState(1);
  return (
    <div className="ty-hks-exp" role="region" aria-label={p.item.name} data-chart-mode={p.mode}>
      <div className="ty-hks-row">
        <div className="ty-hks-row">
          <strong>{`${p.item.name} · ${p.item.badge}`}</strong>
          {p.mode === "gochara" ? <span className="ty-hks-pill ty-hks-acc ty-numeric">{`${translate("chartView.modeGochara", p.lang)} · ${formatDDMMYYYY(p.cursorIso)}`}</span> : null}
        </div>
        <div className="ty-hks-row no-print">
          <ModeToggle mode={p.mode} lang={p.lang} onMode={p.onMode} />
          {!p.item.tobUnknown && p.item.chart ? <>
            <button type="button" className="ty-touch-target ty-hks-btn" aria-pressed={p.layout === "south"} onClick={() => p.onLayout("south")}>{translate("mesh.southBtn", p.lang)}</button>
            <button type="button" className="ty-touch-target ty-hks-btn" aria-pressed={p.layout === "north"} onClick={() => p.onLayout("north")}>{translate("mesh.northBtn", p.lang)}</button>
          </> : null}
          <button type="button" className="ty-touch-target ty-hks-btn" onClick={p.onClose}>{translate("mesh.hideKundali", p.lang)}</button>
        </div>
      </div>
      {p.item.tobUnknown ? <p className="ty-hks-pill ty-hks-warn" role="status">{translate("mesh.tobUnknownNote", p.lang)}</p> : null}
      <p className="ty-hks-muted ty-numeric">
        {`${translate("mesh.rashiLabel", p.lang)}: ${getRashiName(p.item.moonSignIndex, p.lang)} · ${translate("mesh.nakshatraLabel", p.lang)}: ${p.item.nakLabel} (${translate("mesh.padaShort", p.lang, { pada: p.item.moonPada })})`}
        {p.item.activeMd ? ` · ${translate("mesh.dashaLabel", p.lang)}: ${fmtDasha(p.item.activeMd, p.item.activeAd, p.lang)}` : ""}
        {` · ${translate(PHASE_KEY[p.item.saturnPhase], p.lang)}`}
      </p>
      {p.item.chart ? (
        <div className={!p.item.tobUnknown ? "ty-hks-split" : undefined}>
          {!p.item.tobUnknown ? (p.layout === "south"
            ? <SouthIndianChart chart={p.item.chart} language={p.lang} selectedHouseNumber={house} onSelectHouse={setHouse} clientName={p.item.name} />
            : <NorthIndianChart chart={p.item.chart} language={p.lang} selectedHouseNumber={house} onSelectHouse={setHouse} clientName={p.item.name} />) : null}
          <PlanetTable chart={p.item.chart} tobUnknown={p.item.tobUnknown} lang={p.lang} />
        </div>
      ) : <p className="ty-hks-muted">{translate("mesh.noChartFallback", p.lang)}</p>}
    </div>
  );
}

function projectItem(base: StripItem, mode: ChartDisplayMode, cursorIso: string, lang: Language): StripItem {
  if (!base.chart || mode === "natal") return base;
  const chart = projectChartForMode(base.chart, "gochara", cursorIso, base.tobUnknown);
  const mo = chart.grahas.find((g) => g.graha === "Moon"); const su = chart.grahas.find((g) => g.graha === "Sun");
  const mSt = mo ? deriveLonStats(mo.longitudeDeg) : null; const sSt = su ? deriveLonStats(su.longitudeDeg) : null;
  return { ...base, chart, moonSignIndex: mSt?.signIndex ?? base.moonSignIndex, sunSignIndex: sSt?.signIndex ?? base.sunSignIndex, nakLabel: mSt ? getNakshatraName(mSt.nakIndex, lang) : base.nakLabel, moonPada: mSt?.pada ?? base.moonPada };
}

function clientToItem(p: HouseholdKundaliStripProps, cursorIso: string, satIdx: number): StripItem {
  const c = p.clientChart; const tob = Boolean(p.clientTobUnknown || c?.input.birthTimeApproximate);
  const mo = c?.grahas.find((g) => g.graha === "Moon"); const su = c?.grahas.find((g) => g.graha === "Sun");
  const mSt = mo ? deriveLonStats(mo.longitudeDeg) : null; const sSt = su ? deriveLonStats(su.longitudeDeg) : null;
  const lagna = !tob && c ? Math.floor(norm360(c.ascendantDeg) / 30) : null;
  const moonSign = mSt?.signIndex ?? 0; const dasha = c && p.clientBirthDateIso && mo ? computeActiveDashaInfo(p.clientBirthDateIso, mo.longitudeDeg, cursorIso) : null;
  return { id: "__client__", name: p.clientName || translate("mesh.activeClient", p.language), badge: translate("mesh.activeClient", p.language), dobIso: p.clientBirthDateIso, tobUnknown: tob, lagnaSignIndex: lagna, moonSignIndex: moonSign, natalMoonSignIndex: moonSign, sunSignIndex: sSt?.signIndex ?? 0, nakLabel: mSt ? getNakshatraName(mSt.nakIndex, p.language) : "—", moonPada: mSt?.pada ?? 1, activeMd: toGraha(dasha?.md), activeAd: toGraha(dasha?.ad), saturnPhase: evaluateSaturnPhase(moonSign, satIdx), chart: c };
}

function memberToItem(k: MemberKundaliRecord, chart: ChartOutput | undefined, satIdx: number, lang: Language): StripItem {
  const mo = chart?.grahas.find((g) => g.graha === "Moon"); const su = chart?.grahas.find((g) => g.graha === "Sun");
  const mSt = mo ? deriveLonStats(mo.longitudeDeg) : null; const sSt = su ? deriveLonStats(su.longitudeDeg) : null;
  const moonSign = mSt?.signIndex ?? k.moonSignIndex;
  return { id: k.memberId, name: k.name, badge: getRelationLabel(k.role, lang), dobIso: k.birthDateIso, tobUnknown: k.tobUnknown, lagnaSignIndex: k.tobUnknown ? null : k.lagnaSignIndex, moonSignIndex: moonSign, natalMoonSignIndex: moonSign, sunSignIndex: sSt?.signIndex ?? k.sunSignIndex, nakLabel: mSt ? getNakshatraName(mSt.nakIndex, lang) : nakNameOf(k.moonNakshatra, lang), moonPada: mSt?.pada ?? k.moonPada, activeMd: k.activeMd, activeAd: k.activeAd, saturnPhase: k.saturnPhase ?? evaluateSaturnPhase(moonSign, satIdx), chart };
}

export function HouseholdKundaliStrip(props: HouseholdKundaliStripProps) {
  const { language: lang } = props;
  const [expandedId, setExpandedId] = useState<string | null>(props.defaultExpandedId ?? null);
  const [layout, setLayout] = useState<"south" | "north">("south"); const [localMode, setLocalMode] = useState<ChartDisplayMode>("natal");
  const mode: ChartDisplayMode = props.chartMode ?? localMode; const cursorIso = props.cursorDateIso || getLocalTodayIso();
  const satIdx = getTransitStateAt("Saturn", cursorIso).signIndex;
  const setMode = (next: ChartDisplayMode): void => { if (props.chartMode === undefined) setLocalMode(next); props.onChartModeChange?.(next); };
  const items = [clientToItem(props, cursorIso, satIdx), ...props.memberKundalis.map((k) => memberToItem(k, k.chart ?? props.chartsById?.[k.memberId], satIdx, lang))].map((it) => projectItem(it, mode, cursorIso, lang));
  const expanded = items.find((it) => it.id === expandedId) ?? null; const cMeta = props.clientChart ? resolveCalculationMetadata(props.clientChart) : null;
  const metaText = cMeta ? `${lang === "en" ? cMeta.ayanamshaMode : translate("meta.ayanamsha", lang)} ${cMeta.ayanamshaDeg.toFixed(2)}° · ${translate(cMeta.usesSe1Data ? "meta.se1Active" : "meta.moshier", lang)} · ${cMeta.timezoneLabel}` : null;
  return (
    <><style>{HKS_CSS}</style><section className="ty-hks" lang={lang} data-chart-mode={mode} aria-label={translate("mesh.stripTitle", lang)}>
      <div className="ty-hks-row">
        <div><h3 className="ty-hks-h3">{translate("mesh.stripTitle", lang)}</h3><p className="ty-hks-muted">{translate("mesh.stripDesc", lang)}</p></div>
        <div className="ty-hks-row">{metaText ? <span className="ty-hks-pill ty-numeric" data-calc-meta-pill="true">{metaText}</span> : null}<ModeToggle mode={mode} lang={lang} onMode={setMode} />{mode === "gochara" ? <span className="ty-hks-pill ty-hks-acc ty-numeric">{`${translate("chartView.transitDate", lang)}: ${formatDDMMYYYY(cursorIso)}`}</span> : null}</div>
      </div>
      <div className="ty-hks-grid">{items.map((it) => (
        <article key={it.id} className="ty-hks-card" data-expanded={expandedId === it.id ? "true" : "false"} data-member-id={it.id}>
          <div className="ty-hks-row"><strong>{it.name}</strong><span className="ty-hks-pill">{it.badge}</span></div>
          {it.dobIso ? <p className="ty-hks-muted ty-numeric">{formatDDMMYYYY(it.dobIso)}</p> : null}
          <div className="ty-hks-row">
            {it.tobUnknown ? <span className="ty-hks-pill ty-hks-warn">{translate("mesh.tobUnknownBadge", lang)}</span> : it.lagnaSignIndex !== null ? <span className="ty-hks-pill ty-hks-ok">{`${translate("mesh.lagnaLabel", lang)}: ${getRashiName(it.lagnaSignIndex, lang)}`}</span> : null}
            <span className={it.saturnPhase === "None" ? "ty-hks-pill" : "ty-hks-pill ty-hks-warn"}>{translate(PHASE_KEY[it.saturnPhase], lang)}</span>
          </div>
          <p className="ty-hks-muted">{`${translate("mesh.rashiLabel", lang)}: ${getRashiName(it.moonSignIndex, lang)} · ${translate("mesh.sunLabel", lang)}: ${getRashiName(it.sunSignIndex, lang)}`}</p>
          <p className="ty-hks-muted ty-numeric">{`${translate("mesh.nakshatraLabel", lang)}: ${it.nakLabel} · ${translate("mesh.padaShort", lang, { pada: it.moonPada })}`}</p>
          {it.activeMd ? <p className="ty-hks-muted">{`${translate("mesh.dashaLabel", lang)}: ${fmtDasha(it.activeMd, it.activeAd, lang)}`}</p> : null}
          <button type="button" className="ty-touch-target ty-hks-btn" aria-pressed={expandedId === it.id} onClick={() => setExpandedId(expandedId === it.id ? null : it.id)}>{expandedId === it.id ? translate("mesh.hideKundali", lang) : translate("mesh.viewKundali", lang)}</button>
        </article>
      ))}</div>
      {expanded ? <ExpandedPanel item={expanded} lang={lang} mode={mode} cursorIso={cursorIso} layout={layout} onMode={setMode} onLayout={setLayout} onClose={() => setExpandedId(null)} /> : null}
    </section></>
  );
}
