import { useState } from "react";
import { getGrahaName, getRashiShort, translate } from "../../i18n/i18n";
import type { ChartOutput, GrahaId, Language } from "../../types/contracts";
import { normalizeDeg360 } from "../../utils/clientNormalize";
import { compute_ashtakavarga } from "../../wasm/pkg/jyotish_core";

export interface KutumbaAvEntry {
  readonly id: string;
  readonly name: string;
  readonly roleLabel: string;
  readonly tobUnknown: boolean;
  readonly chart?: ChartOutput | undefined;
}
export interface KutumbaAshtakavargaProps {
  readonly entries: readonly KutumbaAvEntry[];
  readonly language: Language;
}
interface BavRow { readonly graha: GrahaId; readonly signBindus: readonly number[]; readonly total: number; }
type KutumbaAvState =
  | { readonly status: "IDLE" | "INITIALIZING" | "PROCESSING" }
  | { readonly status: "SUCCESS"; readonly bav: readonly BavRow[]; readonly sav: readonly number[]; readonly grandTotal: number }
  | { readonly status: "FAILURE"; readonly message: string };

const KAV_CSS = `.ty-kav{box-sizing:border-box;max-width:100%;overflow-x:hidden;min-width:0;display:grid;gap:var(--space-3);background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-5);box-shadow:var(--shadow-elevation-2);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-kav-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-kav-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-kav-sub{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal)}.ty-kav-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-kav-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);font-size:var(--text-caption);font-weight:600;cursor:pointer}.ty-kav-btn:hover{border-color:var(--color-border-accent)}.ty-kav-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent);background:var(--color-surface-muted)}.ty-kav-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:600}.ty-kav-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-kav-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-kav-err{border-color:var(--color-error-text);color:var(--color-error-text);margin:0}.ty-kav-scroll{width:100%;min-width:0;overflow-x:auto}.ty-kav-tbl{width:100%;min-width:520px;border-collapse:collapse;font-size:var(--text-caption);font-variant-numeric:tabular-nums lining-nums}.ty-kav-tbl th,.ty-kav-tbl td{padding:var(--space-2) var(--space-1);border-bottom:1px solid var(--color-border-subtle);text-align:center;white-space:nowrap}.ty-kav-tbl th:first-child,.ty-kav-tbl td:first-child{text-align:start;padding-inline-start:var(--space-2);font-weight:600}.ty-kav-strong{color:var(--color-success-text);font-weight:700;background:var(--color-surface-muted)}.ty-kav-lean{color:var(--color-warning-text);font-weight:700}`;
const CLASSICAL: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];

function resolveKutumbaAvState(chart: ChartOutput | undefined): KutumbaAvState {
  if (!chart || CLASSICAL.some((g) => !chart.grahas.some((p) => p.graha === g))) return { status: "IDLE" };
  try {
    const raw: unknown = compute_ashtakavarga(chart);
    if (typeof raw !== "object" || raw === null || !("bav" in raw) || !("sav" in raw)) {
      return { status: "FAILURE", message: "Unexpected Ashtakavarga payload." };
    }
    const data = raw as { readonly bav: readonly BavRow[]; readonly sav: readonly number[]; readonly grandTotal: number };
    return { status: "SUCCESS", bav: data.bav, sav: data.sav, grandTotal: data.grandTotal };
  } catch (err) {
    const message = typeof err === "object" && err !== null && "message" in err ? String((err as { message: unknown }).message) : "Ashtakavarga unavailable.";
    return { status: "FAILURE", message };
  }
}

function BavSavMatrix(p: { readonly state: Extract<KutumbaAvState, { readonly status: "SUCCESS" }>; readonly ascSign: number; readonly tobUnknown: boolean; readonly lang: Language }) {
  const cols = Array.from({ length: 12 }, (_, i) => ({ idx: i + 1, sign: p.tobUnknown ? i : (p.ascSign + i) % 12 }));
  return (
    <div className="ty-kav-scroll">
      <table className="ty-kav-tbl ty-numeric" aria-label={translate("familyUi.bavSavTitle", p.lang)}>
        <thead>
          <tr>
            <th>{translate("kundaliDiag.avPlanetCol", p.lang)}</th>
            {cols.map((c) => (
              <th key={c.idx} data-house-col={p.tobUnknown ? undefined : c.idx}>
                {translate(p.tobUnknown ? "kundaliDiag.avSignCol" : "kundaliDiag.avHouseCol", p.lang, { num: c.idx })}
                <span className="ty-kav-sub" style={{ display: "block" }}>{getRashiShort(c.sign, p.lang)}</span>
              </th>
            ))}
            <th>{translate("kundaliDiag.avTotalCol", p.lang)}</th>
          </tr>
        </thead>
        <tbody>
          {p.state.bav.map((row) => (
            <tr key={row.graha} data-bav-row={row.graha}>
              <td>{getGrahaName(row.graha, p.lang)}</td>
              {cols.map((c) => <td key={c.idx}>{row.signBindus[c.sign] ?? 0}</td>)}
              <td><strong>{row.total}</strong></td>
            </tr>
          ))}
          <tr data-sav-row="true">
            <td><strong>{translate("kundaliDiag.avSavRow", p.lang)}</strong></td>
            {cols.map((c) => {
              const v = p.state.sav[c.sign] ?? 0;
              return <td key={c.idx} className={v >= 28 ? "ty-kav-strong" : v < 25 ? "ty-kav-lean" : undefined} data-sav-strong={v >= 28 ? "true" : "false"}>{v}</td>;
            })}
            <td><strong>{p.state.grandTotal}</strong></td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Bhinnashtakavarga (BAV) per-planet bindus alongside Sarvashtakavarga (SAV) with tabular-nums. */
export function KutumbaAshtakavarga(props: KutumbaAshtakavargaProps) {
  const { entries, language: lang } = props;
  const [selectedId, setSelectedId] = useState<string>(entries[0]?.id ?? "");
  const active = entries.find((e) => e.id === selectedId) ?? entries[0] ?? null;
  const avState = resolveKutumbaAvState(active?.chart);
  const ascSign = active?.chart ? Math.floor(normalizeDeg360(active.chart.ascendantDeg) / 30) : 0;
  return (
    <><style>{KAV_CSS}</style>
      <section className="ty-kav ty-numeric" lang={lang} data-kutumba-av="true" data-status={avState.status} aria-label={translate("familyUi.bavSavTitle", lang)}>
        <div className="ty-kav-head">
          <div>
            <h3 className="ty-kav-h3">{translate("familyUi.bavSavTitle", lang)}</h3>
            <p className="ty-kav-sub">{translate("familyUi.bavSavSubtitle", lang)}</p>
          </div>
          <div className="ty-kav-row">
            {active?.tobUnknown ? <span className="ty-kav-pill ty-kav-warn">{translate("mesh.tobUnknownBadge", lang)}</span> : null}
            {avState.status === "SUCCESS" ? <span className="ty-kav-pill ty-kav-ok">{translate("kundaliDiag.avSavBenchmark", lang, { total: avState.grandTotal })}</span> : null}
          </div>
        </div>
        {entries.length > 1 ? (
          <div className="ty-kav-row no-print" role="group" aria-label={translate("familyUi.bavSavSelectAria", lang)}>
            {entries.map((entry) => (
              <button key={entry.id} type="button" className="ty-touch-target ty-kav-btn" aria-pressed={active?.id === entry.id} onClick={() => setSelectedId(entry.id)}>
                {`${entry.name} (${entry.roleLabel})`}
              </button>
            ))}
          </div>
        ) : null}
        {avState.status === "IDLE" ? <p className="ty-kav-sub" role="status">{translate("familyUi.bavSavNoChart", lang)}</p> : null}
        {avState.status === "FAILURE" ? <p className="ty-kav-pill ty-kav-err" role="alert">{avState.message}</p> : null}
        {avState.status === "SUCCESS" && active ? <BavSavMatrix state={avState} ascSign={ascSign} tobUnknown={active.tobUnknown} lang={lang} /> : null}
      </section>
    </>
  );
}
