import { getGrahaName, getRashiShort, translate } from "../../i18n/i18n";
import type { ChartOutput, GrahaId, Language } from "../../types/contracts";
import { normalizeDeg360 } from "../../utils/clientNormalize";
import { clampTimelineIsoDate, formatDDMMYYYY } from "../../utils/dateFormat";
import { compute_ashtakavarga, compute_chart, query_transit_bindu } from "../../wasm/pkg/jyotish_core";

export interface AshtakavargaPanelProps {
  readonly chart: ChartOutput;
  readonly language: Language;
  readonly targetDateIso: string;
}
interface BavRow { readonly graha: GrahaId; readonly signBindus: readonly number[]; readonly total: number; }
interface AshtakavargaData { readonly bav: readonly BavRow[]; readonly sav: readonly number[]; readonly grandTotal: number; }
interface KakshyaItem {
  readonly graha: GrahaId; readonly signIndex: number; readonly degInSign: number; readonly kakshyaIndex: number;
  readonly kakshyaLord: string; readonly signSavBindus: number; readonly kakshyaHasBindu: boolean;
}
type AvLifecycle =
  | { readonly status: "IDLE" | "INITIALIZING" | "PROCESSING" }
  | { readonly status: "SUCCESS"; readonly table: AshtakavargaData; readonly kakshyas: readonly KakshyaItem[] }
  | { readonly status: "FAILURE"; readonly message: string };

const ENG_SHORT: Readonly<Partial<Record<GrahaId, string>>> = { Sun: "Su", Moon: "Mo", Mars: "Ma", Mercury: "Me", Jupiter: "Ju", Venus: "Ve", Saturn: "Sa" };
const KAKSHYA_PLANETS: readonly GrahaId[] = ["Saturn", "Jupiter", "Mars", "Sun", "Moon"];
const TRANSIT_CACHE = new Map<string, ChartOutput>();

function getTransitChart(dateIso: string, chart: ChartOutput): ChartOutput | null {
  const key = `${dateIso}|${chart.badge.ayanamsha}|${chart.badge.nodeMode}`;
  const hit = TRANSIT_CACHE.get(key);
  if (hit) return hit;
  try {
    const raw: unknown = compute_chart({ ...chart.input, clientId: "transit", birthDateIso: dateIso, birthTimeLocal: "12:00:00", timezoneOffsetMinutes: 0, birthTimeApproximate: false });
    if (typeof raw !== "object" || raw === null || !("grahas" in raw)) return null;
    if (TRANSIT_CACHE.size >= 24) { const oldest = TRANSIT_CACHE.keys().next().value; if (oldest !== undefined) TRANSIT_CACHE.delete(oldest); }
    TRANSIT_CACHE.set(key, raw as ChartOutput);
    return raw as ChartOutput;
  } catch { return null; }
}

function resolveAvLifecycle(chart: ChartOutput, dateIso: string): AvLifecycle {
  if (chart.grahas.length === 0) return { status: "IDLE" };
  try {
    const raw: unknown = compute_ashtakavarga(chart);
    if (typeof raw !== "object" || raw === null || !("bav" in raw) || !("sav" in raw)) return { status: "FAILURE", message: "Unexpected Ashtakavarga payload." };
    const table = raw as AshtakavargaData;
    const transit = getTransitChart(dateIso, chart);
    const kakshyas = KAKSHYA_PLANETS.flatMap((graha): KakshyaItem[] => {
      const pos = transit?.grahas.find((g) => g.graha === graha) ?? chart.grahas.find((g) => g.graha === graha);
      if (!pos) return [];
      const res = query_transit_bindu(chart, graha, pos.longitudeDeg) as { readonly signIndex: number; readonly kakshyaIndex: number; readonly kakshyaLord: string; readonly signSavBindus: number; readonly kakshyaHasBindu: boolean };
      return [{ graha, signIndex: res.signIndex, degInSign: pos.degreeInSign, kakshyaIndex: res.kakshyaIndex, kakshyaLord: res.kakshyaLord, signSavBindus: res.signSavBindus, kakshyaHasBindu: res.kakshyaHasBindu }];
    });
    return { status: "SUCCESS", table, kakshyas };
  } catch (err) {
    const message = typeof err === "object" && err !== null && "message" in err ? String((err as { message: unknown }).message) : "Ashtakavarga unavailable.";
    return { status: "FAILURE", message };
  }
}

const fmtLord = (lord: string, lang: Language): string =>
  lord === "Lagna" ? translate("chartView.lagna", lang) : getGrahaName(lord as GrahaId, lang);

function BavSavTable(p: { readonly table: AshtakavargaData; readonly ascSign: number; readonly tobUnknown: boolean; readonly lang: Language }) {
  const cols = Array.from({ length: 12 }, (_, i) => ({ idx: i + 1, sign: p.tobUnknown ? i : (p.ascSign + i) % 12 }));
  return (
    <div className="ty-kd-scroll">
      <table className="ty-kd-table ty-numeric" aria-label={translate("kundaliDiag.avTitle", p.lang)}>
        <thead>
          <tr>
            <th>{translate("kundaliDiag.avPlanetCol", p.lang)}</th>
            {cols.map((c) => (
              <th key={c.idx} data-house-col={p.tobUnknown ? undefined : c.idx}>
                {translate(p.tobUnknown ? "kundaliDiag.avSignCol" : "kundaliDiag.avHouseCol", p.lang, { num: c.idx })}
                <span className="ty-kd-sub" style={{ display: "block" }}>{getRashiShort(c.sign, p.lang)}</span>
              </th>
            ))}
            <th>{translate("kundaliDiag.avTotalCol", p.lang)}</th>
          </tr>
        </thead>
        <tbody>
          {p.table.bav.map((row) => (
            <tr key={row.graha} data-bav-row={ENG_SHORT[row.graha] ?? row.graha}>
              <td>{translate(`chart.grahaShort.${row.graha}`, p.lang)}</td>
              {cols.map((c) => <td key={c.idx}>{row.signBindus[c.sign] ?? 0}</td>)}
              <td><strong>{row.total}</strong></td>
            </tr>
          ))}
          <tr data-sav-row="true">
            <td><strong>{translate("kundaliDiag.avSavRow", p.lang)}</strong></td>
            {cols.map((c) => {
              const v = p.table.sav[c.sign] ?? 0;
              return <td key={c.idx} className={v >= 28 ? "ty-kd-sav-strong" : v < 25 ? "ty-kd-sav-lean" : undefined} data-sav-strong={v >= 28 ? "true" : "false"}>{v}</td>;
            })}
            <td><strong>{p.table.grandTotal}</strong></td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Bhinnashtakavarga (BAV), Sarvashtakavarga (SAV 28+ benchmark) & 3°45' Kakshya panel. */
export function AshtakavargaPanel(props: AshtakavargaPanelProps) {
  const { chart, language: lang } = props;
  const dateIso = clampTimelineIsoDate(props.targetDateIso);
  const displayDate = formatDDMMYYYY(dateIso);
  const tobUnknown = chart.input.birthTimeApproximate || chart.badge.birthTimeApproximate;
  const ascSign = Math.floor(normalizeDeg360(chart.ascendantDeg) / 30);
  const lifecycle = resolveAvLifecycle(chart, dateIso);
  return (
    <section className="ty-kd-panel ty-numeric" data-ashtakavarga-panel="true" data-status={lifecycle.status} aria-label={translate("kundaliDiag.avTitle", lang)}>
      <div className="ty-kd-head">
        <div>
          <h3 className="ty-kd-title">{translate("kundaliDiag.avTitle", lang)}</h3>
          <p className="ty-kd-sub">{translate("kundaliDiag.avSubtitle", lang, { date: displayDate })}</p>
        </div>
        <div className="ty-kd-row">
          {tobUnknown ? <span className="ty-kd-pill ty-kd-pill-warn">{translate("chartView.tobUnknownBadge", lang)}</span> : null}
          {lifecycle.status === "SUCCESS" ? <span className="ty-kd-pill ty-kd-pill-ok">{translate("kundaliDiag.avSavBenchmark", lang, { total: lifecycle.table.grandTotal })}</span> : null}
        </div>
      </div>
      {lifecycle.status === "FAILURE" ? <p className="ty-kd-card ty-kd-pill-err" role="alert">{`${translate("kundaliDiag.avUnavailable", lang)} ${lifecycle.message}`}</p> : null}
      {lifecycle.status === "IDLE" ? <p className="ty-kd-sub" role="status">{translate("kundaliDiag.avUnavailable", lang)}</p> : null}
      {lifecycle.status === "SUCCESS" ? (
        <>
          <BavSavTable table={lifecycle.table} ascSign={ascSign} tobUnknown={tobUnknown} lang={lang} />
          <div data-kakshya-strip="true" className="ty-kd-grid" aria-label={translate("kundaliDiag.avKakshyaHeading", lang, { date: displayDate })}>
            {lifecycle.kakshyas.map((k) => (
              <article key={k.graha} className="ty-kd-card">
                <div className="ty-kd-row" style={{ justifyContent: "space-between" }}>
                  <strong>{`${getGrahaName(k.graha, lang)} · ${getRashiShort(k.signIndex, lang)} ${k.degInSign.toFixed(1)}°`}</strong>
                  <span className={k.kakshyaHasBindu ? "ty-kd-pill ty-kd-pill-ok" : "ty-kd-pill ty-kd-pill-warn"}>{translate(k.kakshyaHasBindu ? "kundaliDiag.avKakshyaHit" : "kundaliDiag.avKakshyaMiss", lang)}</span>
                </div>
                <span className="ty-kd-sub">{`${translate("kundaliDiag.avKakshyaLord", lang)}: ${fmtLord(k.kakshyaLord, lang)} (K${k.kakshyaIndex + 1}/8) · ${translate("kundaliDiag.avSavRow", lang)} ${k.signSavBindus}`}</span>
              </article>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
