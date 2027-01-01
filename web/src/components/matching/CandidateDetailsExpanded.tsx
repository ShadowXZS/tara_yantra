import { getGrahaName, getNakshatraName, getRashiName, translate } from "../../i18n/i18n";
import type { ChartOutput, GrahaId, Language } from "../../types/contracts";

export interface CandidateDetailsExpandedProps {
  readonly chart: ChartOutput;
  readonly name: string;
  readonly language?: Language;
  readonly tobUnknown?: boolean;
  readonly highlightedGraha?: GrahaId | null;
  readonly onHighlightGraha?: (graha: GrahaId) => void;
}

const CDE_CSS = `.ty-cde{box-sizing:border-box;min-width:0;max-width:100%;display:grid;gap:var(--space-2);background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-cde-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-cde-title{margin:0;font-size:var(--text-label);font-weight:700;color:var(--color-text-primary)}.ty-cde-sub{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}.ty-cde-wrap{overflow-x:auto;min-width:0;border:1px solid var(--color-border-subtle);border-radius:var(--radius-sm);background:var(--color-surface-elevated)}.ty-cde-tbl{width:100%;min-width:440px;border-collapse:collapse;font-size:var(--text-caption)}.ty-cde-tbl th{padding:var(--space-2);border-bottom:1px solid var(--color-border-standard);text-align:left;font-weight:600;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:var(--tracking-label);white-space:nowrap}.ty-cde-tbl td{padding:var(--space-2);border-bottom:1px solid var(--color-border-subtle);vertical-align:middle;white-space:nowrap}.ty-cde-tbl tr:last-child td{border-bottom:0}.ty-cde-row-hi{background:var(--color-surface-muted)}.ty-cde-btn{background:transparent;border:0;padding:0 var(--space-1);color:var(--color-text-primary);font-weight:600;font-size:var(--text-caption);cursor:pointer;text-align:left;display:inline-flex;align-items:center}.ty-cde-btn:hover{color:var(--color-text-accent)}.ty-cde-btn:focus-visible{outline:var(--focus-ring-width) solid var(--color-border-accent);outline-offset:var(--focus-ring-offset);border-radius:var(--radius-sm)}.ty-cde-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:600;line-height:1.25}.ty-cde-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}`;

function statusLabel(chart: ChartOutput, gIdx: number, lang: Language): { readonly text: string; readonly warn: boolean } {
  const g = chart.grahas[gIdx];
  if (!g) return { text: translate("mesh.direct", lang), warn: false };
  const isSandhi = chart.sandhiAlerts.some((a) => a.graha === g.graha);
  const isDirectNode = chart.nodeMotionFlags.some((f) => f.graha === g.graha && f.isDirect);
  const parts: string[] = [];
  if (g.isRetrograde) parts.push(translate("mesh.retrograde", lang));
  if (g.isCombust) parts.push(translate("mesh.combust", lang));
  if (isSandhi) parts.push(translate("matchMesh.sandhiFlag", lang));
  if (parts.length === 0) parts.push(translate(isDirectNode ? "chartView.direct" : "mesh.direct", lang));
  return { text: parts.join(" · "), warn: g.isRetrograde || g.isCombust || isSandhi };
}

function PlanetRow(p: {
  readonly chart: ChartOutput;
  readonly index: number;
  readonly lang: Language;
  readonly tobUnknown: boolean;
  readonly active: boolean;
  readonly onHighlight?: ((g: GrahaId) => void) | undefined;
}) {
  const g = p.chart.grahas[p.index];
  if (!g) return null;
  const st = statusLabel(p.chart, p.index, p.lang);
  const nakText = `${getNakshatraName(g.nakshatraIndex, p.lang)} · ${translate("mesh.padaShort", p.lang, { pada: g.pada })}`;
  const houseText = p.tobUnknown ? "—" : translate("mesh.houseChip", p.lang, { house: g.houseNumber });
  return (
    <tr className={p.active ? "ty-cde-row-hi" : undefined} data-planet-row={g.graha} data-highlighted={p.active ? "true" : "false"}>
      <td>
        {p.onHighlight ? (
          <button type="button" className="ty-touch-target ty-cde-btn" aria-pressed={p.active} onClick={() => p.onHighlight?.(g.graha)}>
            {getGrahaName(g.graha, p.lang)}
          </button>
        ) : (
          <strong>{getGrahaName(g.graha, p.lang)}</strong>
        )}
      </td>
      <td>{getRashiName(g.signIndex, p.lang)}</td>
      <td className="ty-numeric">{`${g.degreeInSign.toFixed(1)}°`}</td>
      <td className="ty-numeric">{houseText}</td>
      <td className="ty-numeric">{nakText}</td>
      <td><span className={st.warn ? "ty-cde-pill ty-cde-warn" : "ty-cde-pill"}>{st.text}</span></td>
    </tr>
  );
}

/** Always-expanded planetary, sign, degree, house, and nakshatra/pada table (zero `<details>` wrapper). */
export function CandidateDetailsExpanded(props: CandidateDetailsExpandedProps) {
  const lang: Language = props.language ?? "en";
  const tobUnknown = Boolean(props.tobUnknown || props.chart.input.birthTimeApproximate || props.chart.badge.birthTimeApproximate);
  const displayName = props.name.trim() || translate("matchMesh.matchFallback", lang);
  return (
    <>
      <style>{CDE_CSS}</style>
      <section className="ty-cde" lang={lang} aria-label={translate("matchMesh.expandedTitle", lang, { name: displayName })} data-expanded-details="true" data-tob-unknown={tobUnknown ? "true" : "false"}>
        <header className="ty-cde-head">
          <h4 className="ty-cde-title">{translate("matchMesh.expandedTitle", lang, { name: displayName })}</h4>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", alignItems: "center" }}>
            <span className="ty-cde-sub ty-numeric">{translate("matchMesh.expandedSub", lang, { count: props.chart.grahas.length })}</span>
            {tobUnknown ? <span className="ty-cde-pill ty-cde-warn" data-tob-fallback="true">{translate("chartView.tobUnknownBadge", lang)}</span> : null}
          </div>
        </header>
        <div className="ty-cde-wrap">
          <table className="ty-cde-tbl">
            <thead>
              <tr>
                <th scope="col">{translate("mesh.colGraha", lang)}</th>
                <th scope="col">{translate("mesh.colSign", lang)}</th>
                <th scope="col">{translate("mesh.colDeg", lang)}</th>
                <th scope="col">{translate("mesh.colHouse", lang)}</th>
                <th scope="col">{translate("mesh.colNak", lang)}</th>
                <th scope="col">{translate("mesh.colStatus", lang)}</th>
              </tr>
            </thead>
            <tbody>
              {props.chart.grahas.map((g, i) => (
                <PlanetRow key={g.graha} chart={props.chart} index={i} lang={lang} tobUnknown={tobUnknown} active={props.highlightedGraha === g.graha} onHighlight={props.onHighlightGraha} />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
