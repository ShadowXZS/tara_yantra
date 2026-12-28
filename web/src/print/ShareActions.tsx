import { useState } from "react";
import { translate } from "../i18n/i18n";
import { buildMagicSetupUrl, type ClinicLetterheadPrefs, type MagicSetupParams } from "../storage/localPrefs";
import type { Language } from "../types/contracts";

export interface WhatsAppShareOptions {
  readonly phone?: string; readonly title: string; readonly presetLabel: string;
  readonly summary: string; readonly shareUrl?: string;
}
export interface ShareActionsProps {
  readonly language: Language; readonly title: string; readonly presetLabel: string;
  readonly summary: string; readonly baseUrl: string; readonly letterhead: ClinicLetterheadPrefs;
  readonly recipientPhone?: string; readonly onCopyMagicLink?: (url: string) => void | Promise<void>;
  readonly onPrint?: () => void;
}
type CopyStatus = "idle" | "copied" | "failed";
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/g;

const LABELS: Record<Language, { readonly wa: string; readonly copy: string; readonly copied: string; readonly failed: string; readonly group: string }> = {
  en: { wa: "Share on WhatsApp", copy: "Copy Magic Setup Link", copied: "Magic setup link copied.", failed: "Could not copy automatically. Select the link manually.", group: "Share and print actions" },
  kn: { wa: "WhatsApp ನಲ್ಲಿ ಹಂಚಿಕೊಳ್ಳಿ", copy: "ಮ್ಯಾಜಿಕ್ ಸೆಟಪ್ ಲಿಂಕ್ ನಕಲಿಸಿ", copied: "ಮ್ಯಾಜಿಕ್ ಸೆಟಪ್ ಲಿಂಕ್ ನಕಲಿಸಲಾಗಿದೆ.", failed: "ಸ್ವಯಂಚಾಲಿತವಾಗಿ ನಕಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಲಿಂಕ್ ಅನ್ನು ಕೈಯಾರೆ ಆಯ್ಕೆ ಮಾಡಿ.", group: "ಹಂಚಿಕೆ ಮತ್ತು ಮುದ್ರಣ ಆಯ್ಕೆಗಳು" },
  hi: { wa: "WhatsApp पर साझा करें", copy: "मैजिक सेटअप लिंक कॉपी करें", copied: "मैजिक सेटअप लिंक कॉपी हो गया।", failed: "स्वतः कॉपी नहीं हो सका। लिंक को मैन्युअल रूप से चुनें।", group: "साझा और प्रिंट विकल्प" },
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
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const copy = LABELS[props.language];
  const magicUrl = buildShareMagicLink(props.baseUrl, toMagicParams(props.letterhead, props.language));
  const waUrl = buildWhatsAppShareUrl({
    ...(props.recipientPhone ? { phone: props.recipientPhone } : {}),
    title: props.title, presetLabel: props.presetLabel, summary: props.summary, shareUrl: magicUrl,
  });
  const handleCopy = async (): Promise<void> => {
    setCopyStatus((await writeClipboard(magicUrl, props.onCopyMagicLink)) ? "copied" : "failed");
  };
  const handlePrint = (): void => {
    if (props.onPrint) { props.onPrint(); return; }
    if (typeof window !== "undefined" && typeof window.print === "function") window.print();
  };
  return (
    <div className="ty-share-bar no-print" role="group" aria-label={copy.group} lang={props.language}>
      <a className="ty-touch-target ty-share-btn" href={waUrl} target="_blank" rel="noopener noreferrer">{copy.wa}</a>
      <button type="button" className="ty-touch-target ty-share-btn" onClick={() => { void handleCopy(); }}>{copy.copy}</button>
      <button type="button" className="ty-touch-target ty-share-btn ty-share-btn-primary" onClick={handlePrint}>{translate("nav.print", props.language)}</button>
      {copyStatus !== "idle" ? <p className="ty-share-status" role="status" aria-live="polite">{copyStatus === "copied" ? copy.copied : copy.failed}</p> : null}
    </div>
  );
}
