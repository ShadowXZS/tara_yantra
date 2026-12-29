import { NorthIndianChart } from "../components/NorthIndianChart";
import { SouthIndianChart } from "../components/SouthIndianChart";
import { getAscendantGlyph, translate } from "../i18n/i18n";
import { resolveEmblemSrc, type ClinicLetterheadPrefs } from "../storage/localPrefs";
import type { Ayanamsha, ChartOutput, ImmediateRelation, Language } from "../types/contracts";

export type PrintPresetId = "single_kundali" | "vivaha_milan" | "kutumba_summary" | "muhurta_slip";
export interface PrintPresetMeta { readonly id: PrintPresetId; readonly label: string; readonly heading: string; }
export const PRINT_PRESETS: readonly PrintPresetMeta[] = [
  { id: "single_kundali", label: "Clinic Kundali", heading: "Single Kundali" },
  { id: "vivaha_milan", label: "Match Sheet", heading: "Vivaha Milan" },
  { id: "kutumba_summary", label: "Kutumba 2-Page", heading: "Kutumba 2-Page Summary" },
  { id: "muhurta_slip", label: "Muhurta Slip", heading: "Muhurta Slip" },
] as const;

export interface MatchSummaryRow { readonly factor: string; readonly score: string; readonly status: string; }
export interface KutumbaMemberCard { readonly relation: ImmediateRelation; readonly name: string; readonly ascLabel: string; readonly keyGraha: string; }
export interface KutumbaDashaSpan { readonly memberName: string; readonly periodLabel: string; readonly startYear: number; readonly endYear: number; }
export interface MuhurtaSlot { readonly dateIso: string; readonly window: string; readonly taraLabel: string; readonly quality: string; }
export interface PrintReportSheetProps {
  readonly preset: PrintPresetId; readonly language: Language; readonly title: string;
  readonly letterhead: ClinicLetterheadPrefs; readonly showLetterhead: boolean;
  readonly onToggleLetterhead?: (next: boolean) => void; readonly verificationUrl: string;
  readonly ayanamsha?: Ayanamsha; readonly chart?: ChartOutput; readonly chartLayout?: "south" | "north";
  readonly matchRows?: readonly MatchSummaryRow[]; readonly kutumbaMembers?: readonly KutumbaMemberCard[];
  readonly dashaRows?: readonly KutumbaDashaSpan[]; readonly sharedRemedies?: readonly string[];
  readonly muhurtaSlots?: readonly MuhurtaSlot[]; readonly ganttStartYear?: number;
}

const SHEET_COPY: Record<Language, { readonly mini: string; readonly gantt: string; readonly remedies: string; readonly hideLh: string; readonly showLh: string }> = {
  en: { mini: "Family Mini-Charts (Top)", gantt: "10-year Dasha Gantt", remedies: "Shared Remedies (Page 2)", hideLh: "Hide Clinic Letterhead", showLh: "Show Clinic Letterhead" },
  kn: { mini: "ಕುಟುಂಬದ ಕಿರು-ಜಾತಕಗಳು (ಮೇಲ್ಭಾಗ)", gantt: "10 ವರ್ಷಗಳ ದಶಾ ಗ್ಯಾಂಟ್", remedies: "ಹಂಚಿದ ಪರಿಹಾರಗಳು (ಪುಟ 2)", hideLh: "ಕ್ಲಿನಿಕ್ ಶೀರ್ಷಿಕೆ ಮರೆಮಾಡಿ", showLh: "ಕ್ಲಿನಿಕ್ ಶೀರ್ಷಿಕೆ ತೋರಿಸಿ" },
  hi: { mini: "परिवार लघु-कुंडलियां (शीर्ष)", gantt: "10-वर्षीय दशा गैंट", remedies: "साझा उपाय (पृष्ठ 2)", hideLh: "क्लिनिक लेटरहेड छुपाएं", showLh: "क्लिनिक लेटरहेड दिखाएं" },
};
const noop = (): void => undefined;
const isFinder = (r: number, c: number, size: number): boolean | null => {
  for (const [or, oc] of [[0, 0], [0, size - 7], [size - 7, 0]] as const) {
    const lr = r - or; const lc = c - oc;
    if (lr >= 0 && lr < 7 && lc >= 0 && lc < 7) return lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
  }
  return null;
};
export function buildQrMatrix(payload: string, size = 21): readonly (readonly boolean[])[] {
  let seed = 2166136261;
  for (let i = 0; i < payload.length; i += 1) seed = Math.imul(seed ^ payload.charCodeAt(i), 16777619) >>> 0;
  return Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => {
    const finder = isFinder(r, c, size);
    if (finder !== null) return finder;
    if (r === 6 || c === 6) return (r + c) % 2 === 0;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return ((seed >>> 24) & 1) === 1;
  }));
}
function QrCodeSvg(props: { readonly payload: string }) {
  const matrix = buildQrMatrix(props.payload, 21);
  return <svg viewBox="0 0 21 21" className="ty-print-qr ty-print-avoid-break" role="img" aria-label={`Verification QR code for ${props.payload}`} data-qr-matrix="deterministic" data-qr-payload={props.payload}><rect x={0} y={0} width={21} height={21} fill="var(--palette-light-elevated)" />{matrix.map((row, r) => row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="var(--palette-light-ink)" /> : null)))}</svg>;
}
function LetterheadBlock(props: { readonly letterhead: ClinicLetterheadPrefs; readonly qrPayload: string }) {
  const lh = props.letterhead;
  return (
    <header className="ty-print-letterhead ty-print-avoid-break" aria-label="Clinic letterhead">
      <div className="ty-print-brand"><img src={resolveEmblemSrc(lh)} alt="Tara Yantra" width={36} height={36} className="ty-print-logo" /><div><p className="ty-print-clinic">{lh.clinicName || "Tara Yantra"}</p>{lh.titleQualifications ? <p className="ty-print-meta">{lh.titleQualifications}</p> : null}<p className="ty-print-meta ty-numeric">{[lh.phoneWhatsapp, lh.addressCity].filter(Boolean).join(" · ")}</p></div></div>
      <QrCodeSvg payload={props.qrPayload} />
    </header>
  );
}
function DashaGanttRows(props: { readonly rows: readonly KutumbaDashaSpan[]; readonly startYear: number; readonly heading: string }) {
  return (
    <div className="ty-print-section" data-section="kutumba-dasha-gantt">
      <h3 className="ty-print-section-title">{props.heading} ({props.startYear}–{props.startYear + 10})</h3>
      {props.rows.map((row) => {
        const leftPct = Math.max(0, Math.min(100, ((row.startYear - props.startYear) / 10) * 100));
        const widthPct = Math.max(6, Math.min(100 - leftPct, ((row.endYear - row.startYear) / 10) * 100));
        return <div key={`${row.memberName}-${row.periodLabel}`} className="ty-print-dasha-row ty-print-avoid-break"><strong>{row.memberName}</strong><span className="ty-numeric">{row.periodLabel} ({row.startYear}–{row.endYear})</span><div className="ty-gantt-track" aria-hidden="true"><div className="ty-gantt-bar" style={{ insetInlineStart: `${leftPct}%`, width: `${widthPct}%` }} /></div></div>;
      })}
    </div>
  );
}
function SingleKundaliBody(props: { readonly chart?: ChartOutput; readonly layout: "south" | "north"; readonly lang: Language; readonly dashaRows: readonly KutumbaDashaSpan[]; readonly startYear: number; readonly ganttHeading: string }) {
  const asc = props.chart ? `${getAscendantGlyph(props.lang)} ${(props.chart.ascendantDeg % 30).toFixed(1)}°` : "—";
  const layoutLabel = props.layout === "north" ? translate("chart.northIndian", props.lang) : translate("chart.southIndian", props.lang);
  return (
    <>
      <section className="ty-print-section" aria-label="Natal chart preview">
        <div className="ty-print-chart-box ty-print-avoid-break" style={{ justifyItems: "center", gap: "var(--space-2)" }}>
          <div className="ty-print-badge-row" style={{ width: "100%", justifyContent: "space-between" }}>
            <strong>{layoutLabel} · {props.chart?.badge.houseSystem ?? "Sripati"}</strong>
            <span className="ty-numeric">{asc}{props.chart?.input.placeLabel ? ` · ${props.chart.input.placeLabel}` : ""}</span>
          </div>
          {props.chart ? (props.layout === "north"
            ? <NorthIndianChart chart={props.chart} language={props.lang} selectedHouseNumber={null} onSelectHouse={noop} motionReduced />
            : <SouthIndianChart chart={props.chart} language={props.lang} selectedHouseNumber={null} onSelectHouse={noop} motionReduced />
          ) : <span className="ty-print-meta">Calculate a chart to preview its diagram.</span>}
          <div className="ty-print-badge-row">{(props.chart?.grahas ?? []).map((g) => <span key={g.graha} className="ty-print-badge ty-numeric">{`${translate(`chart.grahaShort.${g.graha}`, props.lang)} ${g.degreeInSign.toFixed(1)}°${g.isRetrograde ? ` ${translate("chart.retrogradeGlyph", props.lang)}` : ""}`}</span>)}</div>
        </div>
      </section>
      {props.dashaRows.length > 0 ? <DashaGanttRows rows={props.dashaRows} startYear={props.startYear} heading={props.ganttHeading} /> : null}
    </>
  );
}
function PresetContent(props: PrintReportSheetProps) {
  const startYear = props.ganttStartYear ?? 2026;
  const copy = SHEET_COPY[props.language];
  if (props.preset === "vivaha_milan") return <section className="ty-print-section" aria-label="Match summary">{(props.matchRows ?? []).map((r) => <div key={r.factor} className="ty-print-match-row ty-print-avoid-break"><strong>{r.factor}</strong><span className="ty-numeric">{r.score}</span><span>{r.status}</span></div>)}</section>;
  if (props.preset === "muhurta_slip") return <section className="ty-print-section" aria-label="Muhurta slots">{(props.muhurtaSlots ?? []).map((s) => <div key={`${s.dateIso}-${s.window}`} className="ty-print-slot-row ty-print-avoid-break"><strong className="ty-numeric">{s.dateIso} · {s.window}</strong><span>{s.taraLabel}</span><span>{s.quality}</span></div>)}</section>;
  if (props.preset === "kutumba_summary") {
    return (
      <>
        <section className="ty-print-section" data-section="kutumba-mini-charts" aria-label="Family mini-charts"><h3 className="ty-print-section-title">{copy.mini}</h3><div className="ty-kutumba-grid">{(props.kutumbaMembers ?? []).slice(0, 4).map((m) => <div key={`${m.relation}-${m.name}`} className="ty-print-chart-box ty-print-avoid-break"><strong>{m.relation}: {m.name}</strong><span className="ty-numeric">{getAscendantGlyph(props.language)} {m.ascLabel} · {m.keyGraha}</span></div>)}</div></section>
        <DashaGanttRows rows={props.dashaRows ?? []} startYear={startYear} heading={copy.gantt} />
        <div className="ty-print-page ty-print-page-break" data-section="kutumba-shared-remedies"><h3 className="ty-print-section-title">{copy.remedies}</h3>{(props.sharedRemedies ?? []).map((note) => <div key={note} className="ty-print-remedy-card ty-print-avoid-break">{note}</div>)}</div>
      </>
    );
  }
  return <SingleKundaliBody {...(props.chart ? { chart: props.chart } : {})} layout={props.chartLayout ?? "south"} lang={props.language} dashaRows={props.dashaRows ?? []} startYear={startYear} ganttHeading={copy.gantt} />;
}
export function PrintReportSheet(props: PrintReportSheetProps) {
  const copy = SHEET_COPY[props.language];
  const meta = PRINT_PRESETS.find((p) => p.id === props.preset) ?? { id: "single_kundali", label: "Clinic Kundali", heading: "Single Kundali" };
  return (
    <article className="ty-print-sheet" lang={props.language} data-preset={props.preset}>
      {props.onToggleLetterhead ? <button type="button" className="no-print ty-touch-target ty-print-toggle" aria-pressed={props.showLetterhead} onClick={() => props.onToggleLetterhead?.(!props.showLetterhead)}>{props.showLetterhead ? copy.hideLh : copy.showLh}</button> : null}
      {props.showLetterhead ? <LetterheadBlock letterhead={props.letterhead} qrPayload={props.verificationUrl} /> : null}
      <div className="ty-print-header"><div><h2 className="ty-print-title">{props.title}</h2><p className="ty-print-meta">{meta.heading} · {meta.label}</p></div></div>
      <PresetContent {...props} />
      {!props.showLetterhead ? <div className="ty-print-footer ty-print-avoid-break" style={{ justifyContent: "flex-end" }}><QrCodeSvg payload={props.verificationUrl} /></div> : null}
    </article>
  );
}
