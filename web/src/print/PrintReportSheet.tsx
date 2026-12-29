import { useEffect, useRef, useState, type ReactNode } from "react";
import { NorthIndianChart } from "../components/NorthIndianChart";
import { SouthIndianChart } from "../components/SouthIndianChart";
import { ShastricTermHint, type ShastricTermKey } from "../components/common/ShastricTermHint";
import { getAscendantGlyph, getRelationLabel, translate } from "../i18n/i18n";
import { loadActiveProfileId, loadPersistedCustomRemedy, loadPersistedKutumbaMembers, loadPersistedMilanState, resolveCalculationMetadata } from "../state/consultationStore";
import { resolveEmblemSrc, type ClinicLetterheadPrefs, type StorageLike } from "../storage/localPrefs";
import type { Ayanamsha, ChartOutput, ImmediateRelation, Language } from "../types/contracts";
import { formatDDMMYYYY, formatIsoDatesInText } from "../utils/dateFormat";
import { A4_LAYOUT_SPEC, buildUnifiedA4Document, loadSelectedMuhurtaSlip, syncActiveClinicSnapshot, type DossierSections, type UnifiedA4Document } from "./pdfExport";

export type PrintPresetId = "single_kundali" | "vivaha_milan" | "kutumba_summary" | "muhurta_slip";
export interface PrintPresetMeta { readonly id: PrintPresetId; readonly label: string; readonly heading: string; }
export const PRINT_PRESETS: readonly PrintPresetMeta[] = [
  { id: "single_kundali", label: "Clinic Kundali", heading: "Single Kundali" }, { id: "vivaha_milan", label: "Match Sheet", heading: "Vivaha Milan" },
  { id: "kutumba_summary", label: "Kutumba 2-Page", heading: "Kutumba 2-Page Summary" }, { id: "muhurta_slip", label: "Muhurta Slip", heading: "Muhurta Slip" },
] as const;
export interface MatchSummaryRow { readonly factor: string; readonly score: string; readonly status: string; }
export interface KutumbaMemberCard { readonly relation: ImmediateRelation; readonly name: string; readonly ascLabel: string; readonly keyGraha: string; readonly birthDateIso?: string; }
export interface KutumbaDashaSpan { readonly memberName: string; readonly periodLabel: string; readonly startYear: number; readonly endYear: number; }
export interface MuhurtaSlot { readonly dateIso: string; readonly window: string; readonly taraLabel: string; readonly quality: string; }
export interface PrintReportSheetProps {
  readonly preset: PrintPresetId; readonly language: Language; readonly title: string;
  readonly letterhead: ClinicLetterheadPrefs; readonly showLetterhead: boolean;
  readonly primaryProfileId?: string; readonly storage?: StorageLike | null;
  readonly fitToContainer?: boolean; readonly previewScale?: number;
  readonly onToggleLetterhead?: (next: boolean) => void; readonly onNavigateSection?: (target: "milan" | "kutumba" | "panchang") => void;
  readonly verificationUrl: string; readonly ayanamsha?: Ayanamsha; readonly chart?: ChartOutput;
  readonly chartLayout?: "south" | "north"; readonly matchRows?: readonly MatchSummaryRow[];
  readonly kutumbaMembers?: readonly KutumbaMemberCard[]; readonly dashaRows?: readonly KutumbaDashaSpan[];
  readonly sharedRemedies?: readonly string[]; readonly muhurtaSlots?: readonly MuhurtaSlot[]; readonly ganttStartYear?: number;
  readonly aiSummary?: string | null; readonly aiConfigured?: boolean; readonly aiProviderLabel?: string; readonly aiModelId?: string;
  readonly customRemedyNote?: string | null;
}

const noop = (): void => undefined;
const PRESET_TERMS: Record<PrintPresetId, readonly ShastricTermKey[]> = { single_kundali: ["lagna", "nakshatra", "mahadashaAntardasha"], vivaha_milan: ["rajju", "kujaDosha"], kutumba_summary: ["sadeSati", "mahadashaAntardasha"], muhurta_slip: ["nakshatra", "gochara"] };
const BOX_STYLE = { display: "grid", gap: "var(--space-1)", padding: "var(--space-2) var(--space-3)", border: "1px solid var(--palette-light-border-standard)", borderRadius: "var(--radius-sm)", background: "var(--palette-light-base)", color: "var(--palette-light-ink)", fontSize: "var(--text-body-sm)" } as const;
/** Clamps fixed-width A4 preview canvas proportionally to fit any container width. */
export const computeA4PreviewScale = (containerWidthPx: number, pageWidthPx: number = A4_LAYOUT_SPEC.pageWidthPx): number => Math.min(1, Math.max(0.25, Number.isFinite(containerWidthPx) && containerWidthPx > 0 ? containerWidthPx / pageWidthPx : 1));
const isFinder = (r: number, c: number, size: number): boolean | null => { for (const [or, oc] of [[0, 0], [0, size - 7], [size - 7, 0]] as const) { const lr = r - or; const lc = c - oc; if (lr >= 0 && lr < 7 && lc >= 0 && lc < 7) return lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4); } return null; };
export function buildQrMatrix(payload: string, size = 21): readonly (readonly boolean[])[] {
  let seed = 2166136261; for (let i = 0; i < payload.length; i += 1) seed = Math.imul(seed ^ payload.charCodeAt(i), 16777619) >>> 0;
  return Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => { const f = isFinder(r, c, size); if (f !== null) return f; if (r === 6 || c === 6) return (r + c) % 2 === 0; seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return ((seed >>> 24) & 1) === 1; }));
}
const QrCodeSvg = (p: { readonly payload: string }) => { const matrix = buildQrMatrix(p.payload, 21); return <svg viewBox="0 0 21 21" className="ty-print-qr ty-print-avoid-break" role="img" aria-label={`Verification QR code for ${p.payload}`} data-qr-matrix="deterministic" data-qr-payload={p.payload}><rect x={0} y={0} width={21} height={21} fill="var(--palette-light-elevated)" />{matrix.map((row, r) => row.map((on, c) => (on ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="var(--palette-light-ink)" /> : null)))}</svg>; };
const LetterheadBlock = (p: { readonly letterhead: ClinicLetterheadPrefs; readonly qrPayload: string }) => { const lh = p.letterhead; return <header className="ty-print-letterhead ty-print-avoid-break" aria-label="Clinic letterhead"><div className="ty-print-brand"><img src={resolveEmblemSrc(lh)} alt="Tara Yantra" width={36} height={36} className="ty-print-logo" /><div><p className="ty-print-clinic">{lh.clinicName || "Tara Yantra"}</p>{lh.titleQualifications ? <p className="ty-print-meta">{lh.titleQualifications}</p> : null}<p className="ty-print-meta ty-numeric">{[lh.phoneWhatsapp, lh.addressCity].filter(Boolean).join(" · ")}</p></div></div><QrCodeSvg payload={p.qrPayload} /></header>; };
const EmptyCta = (p: { readonly lang: Language; readonly msgKey: string; readonly ctaKey: string; readonly target: "milan" | "kutumba" | "panchang"; readonly onNavigate?: (t: "milan" | "kutumba" | "panchang") => void }) => <div className="ty-print-cta ty-print-avoid-break" role="status"><p className="ty-print-meta">{translate(p.msgKey, p.lang)}</p><button type="button" className="no-print ty-touch-target ty-print-toggle" onClick={() => p.onNavigate?.(p.target)}>{translate(p.ctaKey, p.lang)}</button></div>;
const AiAndGuideSections = (p: { readonly doc: UnifiedA4Document; readonly providerLabel?: string; readonly modelId?: string }) => {
  const { doc } = p; const badge = [p.providerLabel, p.modelId].filter(Boolean).join(" · ") || translate("print.aiSummaryHeading", doc.language);
  return (<>{doc.customRemedyNote ? <section className="ty-print-section ty-print-avoid-break" data-section="pdf-custom-remedy"><h3 className="ty-print-section-title">{translate("print.customRemedyHeading", doc.language)}</h3><div style={BOX_STYLE}>{doc.customRemedyNote}</div></section> : null}{doc.aiSummary ? <section className="ty-print-section ty-print-avoid-break" data-section="pdf-ai-summary"><div className="ty-print-badge-row" style={{ justifyContent: "space-between" }}><h3 className="ty-print-section-title" style={{ border: 0, padding: 0 }}>{translate("print.aiSummaryHeading", doc.language)}</h3><span className="ty-print-badge">{badge}</span></div><div style={BOX_STYLE}>{doc.aiSummary}</div></section> : null}<section className="ty-print-section ty-print-avoid-break" data-section="pdf-section-guide"><h3 className="ty-print-section-title">{translate("ai.whatEachSectionMeans", doc.language)}</h3><div style={BOX_STYLE}>{doc.sectionGuide.map((line) => <p key={line} className="ty-print-meta">{formatIsoDatesInText(line)}</p>)}{PRESET_TERMS[doc.preset].map((term) => <ShastricTermHint key={term} term={term} language={doc.language} mode="inline" />)}</div></section></>);
};
const DashaGanttRows = (props: { readonly rows: readonly KutumbaDashaSpan[]; readonly startYear: number; readonly heading: string }) => (
  <div className="ty-print-section" data-section="kutumba-dasha-gantt"><h3 className="ty-print-section-title">{props.heading} ({props.startYear}–{props.startYear + 10})</h3>{props.rows.map((row) => {
    const leftPct = Math.max(0, Math.min(100, ((row.startYear - props.startYear) / 10) * 100)); const widthPct = Math.max(6, Math.min(100 - leftPct, ((row.endYear - row.startYear) / 10) * 100));
    return <div key={`${row.memberName}-${row.periodLabel}`} className="ty-print-dasha-row ty-print-avoid-break"><strong>{row.memberName}</strong><span className="ty-numeric">{row.periodLabel} ({row.startYear}–{row.endYear})</span><div className="ty-gantt-track" aria-hidden="true"><div className="ty-gantt-bar" style={{ insetInlineStart: `${leftPct}%`, width: `${widthPct}%` }} /></div></div>;
  })}</div>
);
function KundaliDossier(p: { readonly d: DossierSections; readonly lang: Language }) {
  const { d, lang } = p;
  return (<>
    <section className="ty-print-section ty-print-avoid-break"><h3 className="ty-print-section-title">{translate("print.planetaryTable", lang)}</h3><table className="ty-print-table ty-numeric"><thead><tr><th>{translate("ui.pdfTableGraha", lang)}</th><th>{translate("ui.pdfTableSign", lang)}</th><th>{translate("ui.pdfTableHouse", lang)}</th><th>{translate("ui.pdfTableNak", lang)}</th><th>{translate("ui.pdfTableStatus", lang)}</th></tr></thead><tbody>{d.planetaryRows.map((r) => <tr key={r.graha}><td>{r.graha}</td><td>{r.signDeg}</td><td>{r.house}</td><td>{r.nakPada}</td><td>{r.status}</td></tr>)}</tbody></table></section>
    <section className="ty-print-section ty-print-avoid-break"><h3 className="ty-print-section-title">{translate("print.housesBhavadhipati", lang)}</h3><div className="ty-print-sav ty-numeric">{d.houseRows.map((h) => <div key={h.house} className="ty-print-badge">{`${h.house} ${h.rashi} · ${h.lord} (${h.lordHouse})`}</div>)}</div></section>
    <div className="ty-print-grid2"><div className="ty-print-chart-box ty-print-avoid-break"><strong>{translate("print.activeDasha", lang)}</strong><span className="ty-numeric">{formatIsoDatesInText(d.dashaActive)}</span><span className="ty-print-meta ty-numeric">{`${translate("print.birthBalance", lang)}: ${d.dashaBalance}`}</span></div><div className="ty-print-chart-box ty-print-avoid-break"><strong>{translate("print.numerologySummary", lang)}</strong><span className="ty-numeric">{d.numerology}</span></div></div>
    <section className="ty-print-section ty-print-avoid-break"><h3 className="ty-print-section-title">{translate("print.savBindus", lang)}</h3><div className="ty-print-sav ty-numeric">{d.savBindus.map((b, i) => <span key={i} className="ty-print-badge">{`${i + 1}: ${b}`}</span>)}</div></section>
    <section className="ty-print-section ty-print-avoid-break"><h3 className="ty-print-section-title">{translate("print.yogasDoshas", lang)}</h3>{d.yogas.map((y) => <div key={y} className="ty-print-remedy-card">{y}</div>)}</section>
    <section className="ty-print-section ty-print-avoid-break"><h3 className="ty-print-section-title">{translate("print.plainNotes", lang)}</h3>{d.plainNotes.map((n) => <p key={n} className="ty-print-meta">{formatIsoDatesInText(n)}</p>)}</section>
    <section className="ty-print-section ty-print-avoid-break"><h3 className="ty-print-section-title">{translate("print.remedyGuardrail", lang)}</h3><div className="ty-print-remedy-card">{d.remedyNote}</div></section>
  </>);
}
function SingleKundaliBody(props: { readonly doc: UnifiedA4Document; readonly dashaRows: readonly KutumbaDashaSpan[]; readonly startYear: number; readonly ganttHeading: string }) {
  const { doc } = props; const asc = doc.chart ? `${getAscendantGlyph(doc.language)} ${(doc.chart.ascendantDeg % 30).toFixed(1)}°` : "—";
  const layoutLabel = doc.chartLayout === "north" ? translate("chart.northIndian", doc.language) : translate("chart.southIndian", doc.language);
  const meta = doc.chart ? resolveCalculationMetadata(doc.chart) : null;
  const metaLine = meta ? `${doc.language === "en" ? meta.ayanamshaMode : translate("meta.ayanamsha", doc.language)} ${meta.ayanamshaDeg.toFixed(2)}° · ${translate(meta.nodeMode === "TrueNode" ? "meta.trueNode" : "meta.meanNode", doc.language)} · ${meta.houseSystem} · ${translate(meta.usesSe1Data ? "meta.se1Active" : "meta.moshier", doc.language)} · ${meta.localDisplayDate} · ${meta.timezoneLabel}` : null;
  return (<>
    {metaLine ? <section className="ty-print-section ty-print-avoid-break" data-section="pdf-calc-meta"><span className="ty-print-meta ty-numeric">{`${translate("meta.pillTitle", doc.language)}: ${metaLine}`}</span></section> : null}
    <section className="ty-print-section" aria-label={translate("chartView.natalChart", doc.language)}><div className="ty-print-chart-box ty-print-avoid-break" style={{ justifyItems: "center", gap: "var(--space-2)" }}><div className="ty-print-badge-row" style={{ width: "100%", justifyContent: "space-between" }}><strong>{layoutLabel} · {doc.chart?.badge.houseSystem ?? "Sripati"}</strong><span className="ty-numeric">{asc}{doc.chart?.input.placeLabel ? ` · ${doc.chart.input.placeLabel}` : ""}</span></div>{doc.chart ? (doc.chartLayout === "north" ? <NorthIndianChart chart={doc.chart} language={doc.language} selectedHouseNumber={null} onSelectHouse={noop} motionReduced /> : <SouthIndianChart chart={doc.chart} language={doc.language} selectedHouseNumber={null} onSelectHouse={noop} motionReduced />) : <span className="ty-print-meta">{translate("ui.calculatePreview", doc.language)}</span>}</div></section>
    {doc.dossier ? <KundaliDossier d={doc.dossier} lang={doc.language} /> : null}
    {props.dashaRows.length > 0 ? <DashaGanttRows rows={props.dashaRows} startYear={props.startYear} heading={props.ganttHeading} /> : null}
  </>);
}
const resolveMilanAi = (props: PrintReportSheetProps, profileId: string): string | null => {
  if (props.aiSummary && props.aiSummary.trim().length > 0) return props.aiSummary;
  if (props.preset !== "vivaha_milan") return props.aiSummary ?? null;
  const saved = loadPersistedMilanState(props.storage, profileId).rankedMatches.filter((m) => m.aiSummary && m.aiSummary.trim().length > 0);
  return saved.length > 0 ? saved.map((m) => `${m.candidateName}: ${m.aiSummary}`).join(" | ") : (props.aiSummary ?? null);
};
function PresetContent(props: PrintReportSheetProps & { readonly doc: UnifiedA4Document; readonly profileId: string }) {
  const startYear = props.ganttStartYear ?? 2026; const lang = props.language;
  if (props.preset === "vivaha_milan") {
    const persisted = props.matchRows === undefined ? loadPersistedMilanState(props.storage, props.profileId).rankedMatches : [];
    const rows: readonly MatchSummaryRow[] = props.matchRows ?? persisted.map((m) => ({ factor: `#${m.rank} ${m.candidateName}${m.placeLabel ? ` (${m.placeLabel})` : ""}`, score: `${m.ashtakootaScore} / ${m.maxScore} · ${m.dashakootaPassed}/10`, status: `${translate("glossary.rajju.label", lang)}: ${m.rajjuSeverity} · ${translate("ui.kujaDosha", lang)}: ${translate(m.kujaCompatible ? "ui.balanced" : "ui.mismatch", lang)} · ${translate("ui.papaSamya", lang)}: ${translate(m.papaBalanced ? "ui.balanced" : "ui.review", lang)} · ${translate("ui.dashaSandhi", lang)}: ${translate(m.dashaSandhiOverlap ? "ui.overlap" : "ui.clear", lang)}` }));
    if (rows.length === 0) return <EmptyCta lang={lang} msgKey="print.emptyMilan" ctaKey="print.goToMilan" target="milan" {...(props.onNavigateSection ? { onNavigate: props.onNavigateSection } : {})} />;
    return <section className="ty-print-section" aria-label="Match summary">{rows.map((r) => <div key={r.factor} className="ty-print-match-row ty-print-avoid-break"><strong>{r.factor}</strong><span className="ty-numeric">{r.score}</span><span>{formatIsoDatesInText(r.status)}</span></div>)}</section>;
  }
  if (props.preset === "muhurta_slip") {
    const persisted = props.muhurtaSlots === undefined ? loadSelectedMuhurtaSlip() : null; const slots = props.muhurtaSlots ?? (persisted ? [persisted] : []);
    if (slots.length === 0) return <EmptyCta lang={lang} msgKey="print.emptyMuhurta" ctaKey="print.goToMuhurta" target="panchang" {...(props.onNavigateSection ? { onNavigate: props.onNavigateSection } : {})} />;
    return <section className="ty-print-section" aria-label="Muhurta slots">{slots.map((s) => <div key={`${s.dateIso}-${s.window}`} className="ty-print-slot-row ty-print-avoid-break"><strong className="ty-numeric">{formatDDMMYYYY(s.dateIso)} · {s.window}</strong><span>{s.taraLabel}</span><span>{s.quality}</span></div>)}</section>;
  }
  if (props.preset === "kutumba_summary") {
    const live = props.kutumbaMembers === undefined ? loadPersistedKutumbaMembers(props.storage, props.profileId) : [];
    const members: readonly KutumbaMemberCard[] = props.kutumbaMembers ?? live.map((m) => ({ relation: m.role, name: m.name, ascLabel: m.fallbackRashi, keyGraha: m.fallbackNakshatra, birthDateIso: m.birthDateIso }));
    const dashas = props.dashaRows ?? live.map((m) => ({ memberName: m.name, periodLabel: m.role, startYear, endYear: startYear + 4 }));
    const remedies = props.sharedRemedies ?? (members.length > 0 ? [translate("ui.pdfDefaultRemedy", lang)] : []);
    if (members.length === 0) return <EmptyCta lang={lang} msgKey="print.emptyKutumba" ctaKey="print.goToKutumba" target="kutumba" {...(props.onNavigateSection ? { onNavigate: props.onNavigateSection } : {})} />;
    return (<><section className="ty-print-section" data-section="kutumba-mini-charts" aria-label={translate("print.familyMiniCharts", lang)}><h3 className="ty-print-section-title">{translate("print.familyMiniCharts", lang)}</h3><div className="ty-kutumba-grid">{members.slice(0, 7).map((m) => <div key={`${m.relation}-${m.name}`} className="ty-print-chart-box ty-print-avoid-break"><strong>{getRelationLabel(m.relation, lang)}: {m.name}</strong><span className="ty-numeric">{getAscendantGlyph(lang)} {m.ascLabel} · {m.keyGraha}{m.birthDateIso ? ` · ${formatDDMMYYYY(m.birthDateIso)}` : ""}</span></div>)}</div></section><DashaGanttRows rows={dashas} startYear={startYear} heading={translate("print.dashaGantt", lang)} /><div className="ty-print-page ty-print-page-break" data-section="kutumba-shared-remedies"><h3 className="ty-print-section-title">{translate("print.sharedRemedies", lang)}</h3>{remedies.map((note) => <div key={note} className="ty-print-remedy-card ty-print-avoid-break">{formatIsoDatesInText(note)}</div>)}</div></>);
  }
  return <SingleKundaliBody doc={props.doc} dashaRows={props.dashaRows ?? []} startYear={startYear} ganttHeading={translate("print.dashaGantt", lang)} />;
}
function ScaledA4Frame(p: { readonly fit: boolean; readonly explicitScale?: number; readonly children: ReactNode }) {
  const hostRef = useRef<HTMLDivElement | null>(null); const [autoScale, setAutoScale] = useState(p.explicitScale ?? 1);
  useEffect(() => {
    if (!p.fit || p.explicitScale !== undefined || typeof ResizeObserver === "undefined" || !hostRef.current) return;
    const update = (): void => setAutoScale(computeA4PreviewScale(hostRef.current?.clientWidth ?? A4_LAYOUT_SPEC.pageWidthPx));
    update(); const ro = new ResizeObserver(update); ro.observe(hostRef.current); return () => ro.disconnect();
  }, [p.fit, p.explicitScale]);
  if (!p.fit) return <>{p.children}</>;
  const scale = computeA4PreviewScale(p.explicitScale !== undefined ? p.explicitScale * A4_LAYOUT_SPEC.pageWidthPx : autoScale * A4_LAYOUT_SPEC.pageWidthPx);
  return <div ref={hostRef} data-a4-scale-host="true" style={{ width: "100%", overflow: "hidden", height: `${Math.ceil(A4_LAYOUT_SPEC.pageHeightPx * scale)}px` }}><div data-a4-scale-layer="true" style={{ width: `${A4_LAYOUT_SPEC.pageWidthPx}px`, transform: `scale(${scale})`, transformOrigin: "top left" }}>{p.children}</div></div>;
}
export function PrintReportSheet(props: PrintReportSheetProps) {
  const lang = props.language; const profileId = props.primaryProfileId ?? loadActiveProfileId(props.storage);
  const customRemedy = props.customRemedyNote !== undefined ? props.customRemedyNote : loadPersistedCustomRemedy(props.storage, profileId);
  const presetLbl = translate(props.preset === "single_kundali" ? "ui.pdfPresetClinic" : props.preset === "vivaha_milan" ? "ui.pdfPresetMatch" : props.preset === "kutumba_summary" ? "ui.pdfPresetKutumba" : "ui.pdfPresetMuhurta", lang);
  const safeAiConf = props.aiConfigured ?? false;
  syncActiveClinicSnapshot({ title: props.title, preset: props.preset, language: lang, letterhead: props.letterhead, showLetterhead: props.showLetterhead, verificationUrl: props.verificationUrl, chartLayout: props.chartLayout ?? "south", ...(props.chart?.chartId ? { chartId: props.chart.chartId } : {}), aiConfigured: safeAiConf, aiSummary: safeAiConf ? (props.aiSummary ?? null) : null, customRemedyNote: customRemedy || null });
  const doc = buildUnifiedA4Document({ title: props.title, subtitle: presetLbl, language: lang, preset: props.preset, clinicLine: props.letterhead.clinicName || translate("app.name", lang), letterhead: props.letterhead, showLetterhead: props.showLetterhead, verificationUrl: props.verificationUrl, chartLayout: props.chartLayout ?? "south", aiSummary: resolveMilanAi(props, profileId), aiConfigured: safeAiConf, customRemedyNote: customRemedy, lines: [], ...(props.chart ? { chart: props.chart } : {}) });
  const sheetStyle = props.fitToContainer ? { width: `${A4_LAYOUT_SPEC.pageWidthPx}px`, maxWidth: "none", minHeight: `${A4_LAYOUT_SPEC.pageHeightPx}px`, padding: `${A4_LAYOUT_SPEC.marginPx}px`, fontSize: `${A4_LAYOUT_SPEC.bodySizePx}px` } : undefined;
  return (
    <ScaledA4Frame fit={Boolean(props.fitToContainer)} {...(props.previewScale !== undefined ? { explicitScale: props.previewScale } : {})}>
      <article className="ty-print-sheet" data-theme="light" data-a4-canvas="true" data-a4-source="unified" lang={lang} data-preset={props.preset} style={sheetStyle}>
        {props.onToggleLetterhead ? <button type="button" className="no-print ty-touch-target ty-print-toggle" aria-pressed={props.showLetterhead} onClick={() => props.onToggleLetterhead?.(!props.showLetterhead)}>{props.showLetterhead ? translate("print.hideLetterhead", lang) : translate("print.showLetterhead", lang)}</button> : null}
        {props.showLetterhead ? <LetterheadBlock letterhead={props.letterhead} qrPayload={props.verificationUrl} /> : null}
        <div className="ty-print-header"><div><h2 className="ty-print-title">{doc.title}</h2><p className="ty-print-meta">{doc.subtitle}</p></div></div>
        <PresetContent {...props} doc={doc} profileId={profileId} />
        <AiAndGuideSections doc={doc} {...(props.aiProviderLabel ? { providerLabel: props.aiProviderLabel } : {})} {...(props.aiModelId ? { modelId: props.aiModelId } : {})} />
        {!props.showLetterhead ? <div className="ty-print-footer ty-print-avoid-break" style={{ justifyContent: "flex-end" }}><QrCodeSvg payload={props.verificationUrl} /></div> : null}
      </article>
    </ScaledA4Frame>
  );
}
