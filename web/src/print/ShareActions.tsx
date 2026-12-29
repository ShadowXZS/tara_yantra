import { useState } from "react";
import { translate } from "../i18n/i18n";
import { buildMagicSetupUrl, type ClinicLetterheadPrefs, type MagicSetupParams } from "../storage/localPrefs";
import type { ChartOutput, Language } from "../types/contracts";
import { buildChartSvgMarkup, chartToPdfLines, downloadReportPdf, type ChartLayout } from "./pdfExport";

export interface WhatsAppShareOptions {
  readonly phone?: string; readonly title: string; readonly presetLabel: string;
  readonly summary: string; readonly shareUrl?: string;
}
export interface ShareActionsProps {
  readonly language: Language; readonly title: string; readonly presetLabel: string;
  readonly summary: string; readonly baseUrl: string; readonly letterhead: ClinicLetterheadPrefs;
  readonly chart?: ChartOutput; readonly chartLayout?: ChartLayout; readonly recipientPhone?: string;
  readonly onCopyMagicLink?: (url: string) => void | Promise<void>;
  readonly onDownloadPdf?: () => void; readonly onPrint?: () => void;
}
type ActionStatus = "idle" | "copied" | "pdf_done" | "failed";
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/g;

const LABELS: Record<Language, { readonly wa: string; readonly copy: string; readonly pdf: string; readonly copied: string; readonly pdfDone: string; readonly failed: string; readonly group: string }> = {
  en: { wa: "Share on WhatsApp", copy: "Copy Magic Setup Link", pdf: "Download PDF", copied: "Magic setup link copied.", pdfDone: "PDF report downloaded.", failed: "Could not complete action automatically.", group: "Share and PDF export actions" },
  kn: { wa: "WhatsApp ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಿ", copy: "ಮ್ಯಾಜಿಕ್ ಸೆಟಪ್ ಲಿಂಕ್ ನಕಲಿಸಿ", pdf: "PDF ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ", copied: "ಮ್ಯಾಜಿಕ್ ಸೆಟಪ್ ಲಿಂಕ್ ನಕಲಿಸಲಾಗಿದೆ.", pdfDone: "PDF ವರದಿ ಡೌನ್‌ಲೋಡ್ ಆಗಿದೆ.", failed: "ಕ್ರಿಯೆಯನ್ನು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಪೂರ್ಣಗೊಳಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.", group: "ಹಂಚಿಕೆ ಮತ್ತು PDF ಆಯ್ಕೆಗಳು" },
  hi: { wa: "WhatsApp पर साझा करें", copy: "मैजिक सेटअप लिंक कॉपी करें", pdf: "PDF डाउनलोड करें", copied: "मैजिक सेटअप लिंक कॉपी हो गया।", pdfDone: "PDF रिपोर्ट डाउनलोड हो गई।", failed: "क्रिया स्वतः पूर्ण नहीं हो सकी।", group: "साझा और PDF विकल्प" },
};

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

export function ShareActions(props: ShareActionsProps) {
  const [status, setStatus] = useState<ActionStatus>("idle");
  const copy = LABELS[props.language];
  const layout = props.chartLayout ?? "south";
  const magicUrl = buildShareMagicLink(props.baseUrl, toMagicParams(props.letterhead, props.language));
  const waUrl = buildWhatsAppShareUrl({
    ...(props.recipientPhone ? { phone: props.recipientPhone } : {}),
    title: props.title, presetLabel: props.presetLabel, summary: props.summary, shareUrl: magicUrl,
  });
  const handleCopy = async (): Promise<void> => {
    setStatus((await writeClipboard(magicUrl, props.onCopyMagicLink)) ? "copied" : "failed");
  };
  const handleDownloadPdf = (): void => {
    if (props.onDownloadPdf) { props.onDownloadPdf(); setStatus("pdf_done"); return; }
    const ok = downloadReportPdf({
      title: props.title, subtitle: props.presetLabel, language: props.language,
      clinicLine: props.letterhead.clinicName || "Tara Yantra",
      lines: chartToPdfLines(props.chart, props.summary),
      ...(props.chart ? { chart: props.chart, chartLayout: layout, chartSvg: buildChartSvgMarkup(props.chart, props.language, layout) } : {}),
    });
    setStatus(ok ? "pdf_done" : "failed");
  };
  const statusMsg = status === "copied" ? copy.copied : status === "pdf_done" ? copy.pdfDone : copy.failed;
  return (
    <div className="ty-share-bar no-print" role="group" aria-label={copy.group} lang={props.language}>
      <button type="button" className="ty-touch-target ty-share-btn ty-share-btn-primary" onClick={handleDownloadPdf}>{copy.pdf}</button>
      <a className="ty-touch-target ty-share-btn" href={waUrl} target="_blank" rel="noopener noreferrer">{copy.wa}</a>
      <button type="button" className="ty-touch-target ty-share-btn" onClick={() => { void handleCopy(); }}>{copy.copy}</button>
      {props.onPrint ? <button type="button" className="ty-touch-target ty-share-btn" onClick={props.onPrint}>{translate("nav.print", props.language)}</button> : null}
      {status !== "idle" ? <p className="ty-share-status" role="status" aria-live="polite">{statusMsg}</p> : null}
    </div>
  );
}
