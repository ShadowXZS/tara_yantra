import { useEffect, useRef, useState } from "react";
import { translate } from "../i18n/i18n";
import { getActiveExportFallback, loadActiveProfileId, loadPersistedCustomRemedy } from "../state/consultationStore";
import { buildMagicSetupUrl, type ClinicLetterheadPrefs, type MagicSetupParams, type StorageLike } from "../storage/localPrefs";
import type { ChartOutput, Language } from "../types/contracts";
import {
  buildChartSvgMarkup, chartToPdfLines, downloadReportPdf, resolveExportTargetDate, stripRawEngineMetadata, waitForPrintReadiness, withExportingFlag,
  type ChartLayout, type PdfPresetKey, type PdfReportPayload,
} from "./pdfExport";
import {
  resolveMatchSummaryRows, resolveMilanAiSummary, resolveMuhurtaSlots,
  type MatchSummaryRow, type MuhurtaSlot,
} from "./presetPdfLayout";

export interface WhatsAppShareOptions {
  readonly phone?: string; readonly title: string; readonly presetLabel: string;
  readonly summary: string; readonly shareUrl?: string;
}
export interface ShareActionsProps {
  readonly language: Language; readonly title: string; readonly presetLabel: string;
  readonly summary: string; readonly baseUrl: string; readonly letterhead: ClinicLetterheadPrefs;
  readonly preset?: PdfPresetKey; readonly showLetterhead?: boolean; readonly verificationUrl?: string;
  readonly primaryProfileId?: string; readonly storage?: StorageLike | null; readonly targetDateIso?: string;
  readonly matchRows?: readonly MatchSummaryRow[]; readonly muhurtaSlots?: readonly MuhurtaSlot[];
  readonly aiConfigured?: boolean; readonly aiSummary?: string | null; readonly customRemedyNote?: string | null;
  readonly chart?: ChartOutput; readonly chartLayout?: ChartLayout; readonly recipientPhone?: string;
  readonly onCopyMagicLink?: (url: string) => void | Promise<void>;
  readonly onDownloadPdf?: () => void; readonly onPrint?: () => void;
}
export type ShareActionState =
  | { readonly status: "IDLE" }
  | { readonly status: "INITIALIZING" }
  | { readonly status: "PROCESSING" }
  | { readonly status: "SUCCESS"; readonly messageKey: "print.linkCopied" | "print.pdfDownloaded" }
  | { readonly status: "FAILURE"; readonly messageKey: "print.actionFailed" };

const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/g;
const sanitizeLine = (value: string, maxLen = 200): string =>
  value.replace(CONTROL_CHAR_RE, "").trim().slice(0, maxLen);

export function buildWhatsAppShareUrl(options: WhatsAppShareOptions): string {
  const digits = (options.phone ?? "").replace(/\D+/g, "").slice(0, 15);
  const lines = [
    `${sanitizeLine(options.presetLabel, 64)} — ${sanitizeLine(options.title, 80)}`,
    sanitizeLine(options.summary, 240),
    ...(options.shareUrl ? [sanitizeLine(options.shareUrl, 240)] : []),
  ].filter((line) => line.length > 0);
  const text = encodeURIComponent(lines.join("\n"));
  return digits.length > 0 ? `https://wa.me/${digits}?text=${text}` : `https://wa.me/?text=${text}`;
}

export const buildShareMagicLink = (baseUrl: string, params: MagicSetupParams): string =>
  buildMagicSetupUrl(baseUrl, params);

function toMagicParams(lh: ClinicLetterheadPrefs, language: Language): MagicSetupParams {
  return {
    ...(lh.clinicName ? { clinic: lh.clinicName } : {}),
    ...(lh.titleQualifications ? { title: lh.titleQualifications } : {}),
    ...(lh.phoneWhatsapp ? { phone: lh.phoneWhatsapp } : {}),
    ...(lh.addressCity ? { city: lh.addressCity } : {}),
    lang: language,
    emblem: lh.emblem,
  };
}

async function writeClipboard(url: string, handler?: (url: string) => void | Promise<void>): Promise<boolean> {
  try {
    if (handler) { await handler(url); return true; }
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); return true; }
  } catch { return false; }
  return false;
}

export function buildSharePdfPayload(props: ShareActionsProps, layout: ChartLayout): PdfReportPayload {
  const lang = props.language; const preset: PdfPresetKey = props.preset ?? "single_kundali";
  const profileId = props.primaryProfileId ?? loadActiveProfileId(props.storage);
  const storeDate = getActiveExportFallback()?.["activeDate"];
  const targetDateIso = resolveExportTargetDate(props.targetDateIso, undefined, typeof storeDate === "string" ? storeDate : undefined);
  const customRemedy = props.customRemedyNote !== undefined ? props.customRemedyNote : loadPersistedCustomRemedy(props.storage, profileId);
  const aiConfigured = props.aiConfigured ?? false;
  const resolvedAi = aiConfigured ? resolveMilanAiSummary(preset, props.aiSummary, props.storage, profileId) : null;
  const cleanSummary = stripRawEngineMetadata(props.summary);
  const base = {
    title: props.title, subtitle: props.presetLabel, language: lang, preset, targetDateIso,
    letterhead: props.letterhead, showLetterhead: props.showLetterhead ?? true,
    verificationUrl: props.verificationUrl ?? props.baseUrl,
    clinicLine: props.letterhead.clinicName || translate("app.name", lang),
    aiConfigured, aiSummary: resolvedAi, customRemedyNote: customRemedy || null, chartLayout: layout,
  };
  if (preset === "vivaha_milan") return { ...base, matchRows: resolveMatchSummaryRows(lang, props.matchRows, props.storage, profileId), lines: [] };
  if (preset === "muhurta_slip") return { ...base, muhurtaSlots: resolveMuhurtaSlots(props.muhurtaSlots), lines: [] };
  return {
    ...base,
    lines: chartToPdfLines(props.chart, cleanSummary, lang, resolvedAi, preset, aiConfigured, customRemedy, targetDateIso),
    ...(props.chart ? { chart: props.chart, chartSvg: buildChartSvgMarkup(props.chart, lang, layout) } : {}),
  };
}

async function runPdfExport(propsRef: { readonly current: ShareActionsProps }, layout: ChartLayout, onReady: () => void): Promise<boolean> {
  const sheet = typeof document !== "undefined" ? document.querySelector(".ty-print-sheet") : null;
  return withExportingFlag(sheet, async () => {
    await waitForPrintReadiness(sheet);
    onReady();
    const latest = propsRef.current;
    if (latest.onDownloadPdf) { latest.onDownloadPdf(); return true; }
    return downloadReportPdf(buildSharePdfPayload(latest, layout));
  });
}

export function ShareActions(props: ShareActionsProps) {
  const [action, setAction] = useState<ShareActionState>({ status: "IDLE" });
  const latestRef = useRef(props); useEffect(() => { latestRef.current = props; });
  const lang = props.language; const layout = props.chartLayout ?? "south";
  const magicUrl = buildShareMagicLink(props.baseUrl, toMagicParams(props.letterhead, lang));
  const waUrl = buildWhatsAppShareUrl({ ...(props.recipientPhone ? { phone: props.recipientPhone } : {}), title: props.title, presetLabel: props.presetLabel, summary: stripRawEngineMetadata(props.summary), shareUrl: magicUrl });
  const busy = action.status === "INITIALIZING" || action.status === "PROCESSING";
  const onPdfClick = (): void => {
    if (busy) return;
    setAction({ status: "INITIALIZING" });
    void runPdfExport(latestRef, layout, () => setAction({ status: "PROCESSING" })).then(
      (ok) => setAction(ok ? { status: "SUCCESS", messageKey: "print.pdfDownloaded" } : { status: "FAILURE", messageKey: "print.actionFailed" }),
      () => setAction({ status: "FAILURE", messageKey: "print.actionFailed" }),
    );
  };
  const onCopyClick = (): void => {
    void writeClipboard(magicUrl, props.onCopyMagicLink).then((ok) => setAction(ok ? { status: "SUCCESS", messageKey: "print.linkCopied" } : { status: "FAILURE", messageKey: "print.actionFailed" }));
  };
  return (
    <div className="ty-share-bar no-print" role="group" aria-label={translate("print.shareGroup", lang)} lang={lang} data-share-status={action.status}>
      <button type="button" className="ty-touch-target ty-share-btn ty-share-btn-primary" disabled={busy} onClick={onPdfClick}>{translate("print.downloadPdf", lang)}</button>
      <a className="ty-touch-target ty-share-btn" href={waUrl} target="_blank" rel="noopener noreferrer">{translate("print.shareWhatsapp", lang)}</a>
      <button type="button" className="ty-touch-target ty-share-btn" onClick={onCopyClick}>{translate("print.copyMagicLink", lang)}</button>
      {busy ? <p className="ty-share-status" role="status" aria-live="polite">{translate("print.preparingExport", lang)}</p> : null}
      {action.status === "SUCCESS" || action.status === "FAILURE" ? <p className="ty-share-status" role="status" aria-live="polite">{translate(action.messageKey, lang)}</p> : null}
    </div>
  );
}
