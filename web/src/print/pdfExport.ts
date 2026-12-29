/** Single light-mode A4 layout source, PDF 1.4 exporter & Web Share PDF file helper. */
import { getAscendantGlyph, getGrahaName, getNakshatraName, getRashiName, getRashiShort, getRetrogradeGlyph, translate } from "../i18n/i18n";
import type { ClinicLetterheadPrefs } from "../storage/localPrefs";
import type { ChartOutput, GrahaId, GrahaPosition, Language, RemedyGuardrailClass, RemedyGuardrailEntry } from "../types/contracts";
import { formatDDMMYYYY, formatIsoDatesInText } from "../utils/dateFormat";
import { sharePdfFileWithFallback, triggerBlobDownload, type CapacitorBridge, type PdfShareOutcome, type WebShareNavigator } from "./nativeShare";

export type ChartLayout = "south" | "north";
export type PdfPresetKey = "single_kundali" | "vivaha_milan" | "kutumba_summary" | "muhurta_slip";
export interface StoredMuhurtaSlip { readonly dateIso: string; readonly window: string; readonly taraLabel: string; readonly quality: string; }
export interface PdfReportPayload {
  readonly title: string; readonly subtitle: string; readonly language: Language;
  readonly preset?: PdfPresetKey; readonly aiSummary?: string | null; readonly aiConfigured?: boolean;
  readonly customRemedyNote?: string | null; readonly clinicLine?: string; readonly letterhead?: ClinicLetterheadPrefs;
  readonly showLetterhead?: boolean; readonly verificationUrl?: string; readonly lines: readonly string[];
  readonly footer?: string; readonly chart?: ChartOutput; readonly chartLayout?: ChartLayout; readonly chartSvg?: string;
}
export interface DossierSections {
  readonly planetaryRows: ReadonlyArray<{ readonly graha: string; readonly signDeg: string; readonly house: number; readonly nakPada: string; readonly status: string }>;
  readonly houseRows: ReadonlyArray<{ readonly house: number; readonly rashi: string; readonly lord: string; readonly lordHouse: string }>;
  readonly dashaBalance: string; readonly dashaActive: string;
  readonly savBindus: readonly number[]; readonly yogas: readonly string[];
  readonly numerology: string; readonly plainNotes: readonly string[]; readonly remedyNote: string;
}
export const A4_LAYOUT_SPEC = {
  pageWidthPx: 794, pageHeightPx: 1123, pageWidthPt: 595.28, pageHeightPt: 841.89,
  marginPx: 36, marginPt: 27, canvasWidth: 1240, canvasHeight: 1754,
  chartSizePx: 280, aspectRatio: 794 / 1123, theme: "light", titleSizePx: 20, bodySizePx: 12,
} as const;
export interface UnifiedA4Document {
  readonly spec: typeof A4_LAYOUT_SPEC; readonly theme: "light"; readonly clinicLine: string; readonly title: string;
  readonly subtitle: string; readonly language: Language; readonly preset: PdfPresetKey; readonly chartLayout: ChartLayout;
  readonly letterhead?: ClinicLetterheadPrefs; readonly showLetterhead: boolean; readonly verificationUrl: string;
  readonly chart?: ChartOutput; readonly chartSvg?: string; readonly dossier: DossierSections | null;
  readonly customRemedyNote: string | null; readonly aiSummary: string | null;
  readonly sectionGuide: readonly string[]; readonly footer: string; readonly lines: readonly string[];
}
export interface ActiveClinicPrintSnapshot { readonly title: string; readonly preset: PdfPresetKey; readonly language: Language; readonly letterhead: ClinicLetterheadPrefs; readonly showLetterhead: boolean; readonly verificationUrl: string; readonly chartLayout: ChartLayout; readonly chartId?: string; readonly aiConfigured: boolean; readonly aiSummary: string | null; readonly customRemedyNote: string | null; }
let activeClinicSnapshot: ActiveClinicPrintSnapshot | null = null;
export const syncActiveClinicSnapshot = (snap: ActiveClinicPrintSnapshot): void => { activeClinicSnapshot = snap; };
export const resetActiveClinicSnapshot = (): void => { activeClinicSnapshot = null; };
export type PdfShareResult = PdfShareOutcome;
export const MUHURTA_SLIP_STORAGE_KEY = "taraYantra.v1.selectedMuhurtaSlip" as const;
const { pageWidthPt: A4_W, pageHeightPt: A4_H, marginPt: M_PT, canvasWidth: CW, canvasHeight: CH } = A4_LAYOUT_SPEC;
const LORDS: readonly GrahaId[] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const SEVEN: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
const VIM_ORDER: readonly GrahaId[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"]; const VIM_YRS: readonly number[] = [7, 20, 6, 10, 7, 18, 16, 19, 17];
const BAV_MASKS: ReadonlyArray<readonly number[]> = [[1995,1572,1995,3892,1328,2144,1995,3628],[1764,1637,1846,1757,3785,1884,1076,1572],[1588,1060,1739,1076,3616,3232,1993,1573],[3376,1706,1995,3893,3232,1439,1995,1707],[1999,1362,1739,1851,1743,1842,2100,1915],[3200,3487,3380,1332,1936,1951,1948,1439],[1739,1060,3636,4000,3120,3104,1076,1581]];
const SOUTH_SLOTS: ReadonlyArray<readonly [number, number, number]> = [[11,0,0],[0,0,1],[1,0,2],[2,0,3],[10,1,0],[3,1,3],[9,2,0],[4,2,3],[8,3,0],[7,3,1],[6,3,2],[5,3,3]];
const NORTH_SLOTS: ReadonlyArray<{ readonly h: number; readonly pts: ReadonlyArray<readonly [number, number]>; readonly cx: number; readonly cy: number; readonly sx: number; readonly sy: number }> = [
  { h: 1, pts: [[200,0],[300,100],[200,200],[100,100]], cx: 200, cy: 96, sx: 200, sy: 174 }, { h: 2, pts: [[0,0],[200,0],[100,100]], cx: 100, cy: 40, sx: 100, sy: 84 },
  { h: 3, pts: [[0,0],[100,100],[0,200]], cx: 38, cy: 100, sx: 78, sy: 104 }, { h: 4, pts: [[0,200],[100,100],[200,200],[100,300]], cx: 100, cy: 200, sx: 172, sy: 204 },
  { h: 5, pts: [[0,200],[100,300],[0,400]], cx: 38, cy: 300, sx: 78, sy: 304 }, { h: 6, pts: [[0,400],[100,300],[200,400]], cx: 100, cy: 362, sx: 100, sy: 324 },
  { h: 7, pts: [[100,300],[200,200],[300,300],[200,400]], cx: 200, cy: 304, sx: 200, sy: 234 }, { h: 8, pts: [[200,400],[300,300],[400,400]], cx: 300, cy: 362, sx: 300, sy: 324 },
  { h: 9, pts: [[400,400],[300,300],[400,200]], cx: 362, cy: 300, sx: 322, sy: 304 }, { h: 10, pts: [[200,200],[300,100],[400,200],[300,300]], cx: 300, cy: 200, sx: 228, sy: 204 },
  { h: 11, pts: [[400,0],[400,200],[300,100]], cx: 362, cy: 100, sx: 322, sy: 104 }, { h: 12, pts: [[200,0],[400,0],[300,100]], cx: 300, cy: 40, sx: 300, sy: 84 },
];
const GUIDE_KEYS: Record<PdfPresetKey, readonly string[]> = { single_kundali: ["pdfGuideSingle1", "pdfGuideSingle2", "pdfGuideSingle3", "pdfGuideSingle4"], vivaha_milan: ["pdfGuideMilan1", "pdfGuideMilan2", "pdfGuideMilan3", "pdfGuideMilan4"], kutumba_summary: ["pdfGuideKutumba1", "pdfGuideKutumba2", "pdfGuideKutumba3", "pdfGuideKutumba4"], muhurta_slip: ["pdfGuideMuhurta1", "pdfGuideMuhurta2", "pdfGuideMuhurta3"] };
const CLASS_LABELS: Record<Language, Record<RemedyGuardrailClass, string>> = { en: { Yogakaraka: "Yogakaraka", FunctionalBenefic: "Functional Benefic", FunctionalMalefic: "Functional Malefic", Maraka: "Maraka", Badhaka: "Badhaka" }, kn: { Yogakaraka: "ಯೋಗಕಾರಕ", FunctionalBenefic: "ಶುಭ ಕಾರಕ", FunctionalMalefic: "ಪಾಪ ಕಾರಕ", Maraka: "ಮಾರಕ", Badhaka: "ಬಾಧಕ" }, hi: { Yogakaraka: "योगकारक", FunctionalBenefic: "शुभ कारक", FunctionalMalefic: "पाप कारक", Maraka: "मारक", Badhaka: "बाधक" } };
const escXml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const escPdf = (s: string): string => s.replace(/[^\x20-\x7E]/g, " ").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)").slice(0, 108);
const ascii = (s: string): Uint8Array => Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 0xff);
const norm = (d: number): number => ((d % 360) + 360) % 360;
const ascSignOf = (c: ChartOutput): number => Math.floor(norm(c.ascendantDeg) / 30);
const token = (g: GrahaPosition, lang: Language): string => `${translate(`chart.grahaShort.${g.graha}`, lang)}${g.isRetrograde ? ` ${getRetrogradeGlyph(lang)}` : ""}`;
const dSum = (s: string): number => s.replace(/\D/g, "").split("").reduce((a, c) => a + Number(c), 0);
const root = (n: number): number => { let v = Math.abs(Math.trunc(n)); while (v > 9) v = dSum(String(v)); return v; };
const fontStack = (lang: Language): string => lang === "kn" ? "'Noto Sans Kannada', 'Inter', system-ui, sans-serif" : lang === "hi" ? "'Noto Sans Devanagari', 'Inter', system-ui, sans-serif" : "'Inter', 'Noto Sans Kannada', 'Noto Sans Devanagari', system-ui, sans-serif";
const base64ToBytes = (b64: string): Uint8Array => { const bin = atob(b64); return Uint8Array.from(bin, (_, i) => bin.charCodeAt(i)); };
const toTitleCaseLabel = (raw: string): string => raw.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\b([a-z])/g, (_, ch: string) => ch.toUpperCase());
const polishNoteText = (raw: string): string => { const c = raw.replace(/\s+/g, " ").replace(/\bdusthana\b/gi, "Dusthana").replace(/\(6th\/8th\/12th\)/gi, "(6th, 8th, or 12th)").replace(/\bNeutral\/malefic\b/gi, "Neutral or malefic").replace(/:\s+([a-z])/g, (_, ch: string) => `: ${ch.toUpperCase()}`).trim(); if (!c) return ""; const cap = c[0]!.toUpperCase() + c.slice(1); return /[.!?।]$/.test(cap) ? cap : `${cap}.`; };
const formatRemedyGuardrailNote = (entries: readonly RemedyGuardrailEntry[], lang: Language): string => {
  const head = translate("print.remedyGuardrail", lang);
  if (entries.length === 0) return `${head}: ${translate("ui.pdfRemedyDefault", lang)}`;
  const body = entries.map((r) => { const cls = lang === "en" ? toTitleCaseLabel(CLASS_LABELS.en[r.classification]) : CLASS_LABELS[lang][r.classification]; const b = `${getGrahaName(r.graha, lang)}: ${cls}`; const n = lang === "en" && r.notes ? polishNoteText(r.notes) : ""; return n ? `${b} — ${n}` : (lang === "hi" ? `${b}।` : `${b}.`); }).join(" ");
  return `${head}: ${body}`;
};
export const getSectionMeaningGuide = (preset: PdfPresetKey | string = "single_kundali", lang: Language = "en"): readonly string[] => GUIDE_KEYS[preset === "vivaha_milan" || preset === "kutumba_summary" || preset === "muhurta_slip" ? preset : "single_kundali"].map((k) => translate(`ui.${k}`, lang));
export const hasConfiguredAiSummary = (aiSummary?: string | null, aiConfigured?: boolean): boolean => Boolean(aiConfigured && (aiSummary ?? "").trim().length > 0 && !/api key not configured/i.test(aiSummary ?? ""));
export const resolvePdfAiSummaryText = (aiSummary?: string | null, aiConfigured?: boolean): string => (hasConfiguredAiSummary(aiSummary, aiConfigured) ? aiSummary!.trim() : "");
export function wrapTextLines(text: string, maxChars = 92): readonly string[] {
  const words = text.trim().split(/\s+/).filter(Boolean); const out: string[] = []; let cur = "";
  for (const w of words) { if (!cur) cur = w; else if (cur.length + 1 + w.length <= maxChars) cur = `${cur} ${w}`; else { out.push(cur); cur = w; } }
  return cur ? [...out, cur] : out;
}
export const saveSelectedMuhurtaSlip = (slip: StoredMuhurtaSlip): void => { try { if (typeof localStorage !== "undefined") localStorage.setItem(MUHURTA_SLIP_STORAGE_KEY, JSON.stringify(slip)); } catch { /* Ignore quota errors. */ } };
export function loadSelectedMuhurtaSlip(): StoredMuhurtaSlip | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw: unknown = JSON.parse(localStorage.getItem(MUHURTA_SLIP_STORAGE_KEY) ?? "null");
    if (typeof raw !== "object" || raw === null) return null;
    const r = raw as Record<string, unknown>;
    return typeof r["dateIso"] === "string" && typeof r["window"] === "string" ? { dateIso: r["dateIso"], window: r["window"], taraLabel: String(r["taraLabel"] ?? "—"), quality: String(r["quality"] ?? "—") } : null;
  } catch { return null; }
}
export const sanitizePdfFilename = (rawTitle: string): string => `${rawTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "tara-yantra-report"}.pdf`;
function computeSavArray(chart: ChartOutput): number[] {
  const asc = ascSignOf(chart); const refs = [...SEVEN.map((g) => chart.grahas.find((p) => p.graha === g)?.signIndex ?? -1), asc];
  return Array.from({ length: 12 }, (_, h) => { const sIdx = (asc + h) % 12; let total = 0; for (let t = 0; t < 7; t += 1) { const row = BAV_MASKS[t] ?? []; for (let c = 0; c < 8; c += 1) { const r = refs[c]; if (r !== undefined && r >= 0 && ((row[c] ?? 0) & (1 << ((sIdx - r + 12) % 12))) !== 0) total += 1; } } return total; });
}
function computeDashaSummary(chart: ChartOutput, lang: Language): { readonly balance: string; readonly active: string } {
  const moon = chart.grahas.find((g) => g.graha === "Moon"); const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(chart.input.birthDateIso);
  if (!moon || !m) return { balance: "—", active: "—" };
  const span = 360 / 27; const lon = norm(moon.longitudeDeg); const nak = Math.floor(lon / span); const sIdx = nak % 9;
  const el = (lon - nak * span) / span; const balY = (VIM_YRS[sIdx] ?? 7) * (1 - el);
  const bMs = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])); const cm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(chart.badge.computedAtIso?.slice(0, 10) ?? "");
  const tMs = Math.max(bMs, cm ? Date.UTC(Number(cm[1]), Number(cm[2]) - 1, Number(cm[3])) : bMs);
  let cur = bMs - el * (VIM_YRS[sIdx] ?? 7) * 365.25 * 86_400_000; const balance = `${getGrahaName(VIM_ORDER[sIdx] ?? "Ketu", lang)} · ${Math.floor(balY)}/${Math.floor((balY % 1) * 12)}`;
  for (let i = 0; i < 18; i += 1) { const mi = (sIdx + i) % 9; const dur = (VIM_YRS[mi] ?? 7) * 365.25 * 86_400_000; if (tMs < cur + dur) { let aCur = cur; for (let j = 0; j < 9; j += 1) { const ai = (mi + j) % 9; const aDur = (dur * (VIM_YRS[ai] ?? 7)) / 120; if (tMs < aCur + aDur) return { balance, active: `${getGrahaName(VIM_ORDER[mi] ?? "Ketu", lang)} / ${getGrahaName(VIM_ORDER[ai] ?? "Ketu", lang)} (${formatDDMMYYYY(new Date(Math.max(bMs, aCur)))} – ${formatDDMMYYYY(new Date(aCur + aDur))})` }; aCur += aDur; } } cur += dur; }
  return { balance, active: "—" };
}
function deriveYogas(chart: ChartOutput, lang: Language): readonly string[] {
  const by = (id: GrahaId): GrahaPosition | undefined => chart.grahas.find((g) => g.graha === id);
  const sun = by("Sun"); const moon = by("Moon"); const mars = by("Mars"); const merc = by("Mercury"); const jup = by("Jupiter"); const out: string[] = [];
  if (moon && jup && [1, 4, 7, 10].includes(((jup.signIndex - moon.signIndex + 12) % 12) + 1)) out.push(translate("ui.pdfGajaKesari", lang));
  if (sun && merc && sun.signIndex === merc.signIndex) out.push(translate("ui.pdfBudhaditya", lang, { rashi: getRashiName(sun.signIndex, lang) }));
  if (mars) { const bh = jup && [1, 4, 7, 10].includes(((jup.signIndex - mars.signIndex + 12) % 12) + 1); out.push([1, 2, 4, 7, 8, 12].includes(mars.houseNumber) ? translate("ui.pdfKujaActive", lang, { house: mars.houseNumber, status: translate(bh ? "ui.pdfKujaCancel" : "ui.pdfKujaCheck", lang) }) : translate("ui.pdfKujaClear", lang, { house: mars.houseNumber })); }
  return out.length > 0 ? out : [translate("ui.pdfNoAcute", lang)];
}
export function buildDossierSections(chart: ChartOutput, lang: Language): DossierSections {
  const asc = ascSignOf(chart); const sav = computeSavArray(chart); const dasha = computeDashaSummary(chart, lang);
  const planetaryRows = chart.grahas.map((g) => ({ graha: getGrahaName(g.graha, lang), signDeg: `${getRashiName(g.signIndex, lang)} ${g.degreeInSign.toFixed(1)}°`, house: g.houseNumber, nakPada: `${getNakshatraName(g.nakshatraIndex, lang)} P${g.pada}`, status: [g.isRetrograde ? translate("chart.retrogradeGlyph", lang) : "", g.isCombust ? translate("chart.combustLabel", lang) : ""].filter(Boolean).join("/") || translate("chartView.direct", lang) }));
  const houseRows = Array.from({ length: 12 }, (_, i) => { const sIdx = (asc + i) % 12; const lord = LORDS[sIdx] ?? "Sun"; const lp = chart.grahas.find((g) => g.graha === lord); return { house: i + 1, rashi: getRashiName(sIdx, lang), lord: getGrahaName(lord, lang), lordHouse: lp ? `${lp.houseNumber}` : "—" }; });
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(chart.input.birthDateIso);
  const numerology = dm ? translate("ui.pdfMulankBhagyank", lang, { m: root(Number(dm[3])), b: root(dSum(`${dm[1]}${dm[2]}${dm[3]}`)) }) : "—";
  const maxIdx = sav.indexOf(Math.max(...sav)); const minIdx = sav.indexOf(Math.min(...sav));
  return { planetaryRows, houseRows, dashaBalance: dasha.balance, dashaActive: dasha.active, savBindus: sav, yogas: deriveYogas(chart, lang), numerology, plainNotes: [translate("ui.pdfSavNoteStrong", lang, { maxH: maxIdx + 1, maxB: sav[maxIdx] ?? 0, minH: minIdx + 1, minB: sav[minIdx] ?? 0 }), translate("ui.pdfTimingNote", lang, { dasha: dasha.active })], remedyNote: formatRemedyGuardrailNote(chart.remedyGuardrails, lang) };
}
export function buildChartSvgMarkup(chart: ChartOutput, language: Language, layout: ChartLayout = "south"): string {
  const ascSign = ascSignOf(chart); const asc = escXml(getAscendantGlyph(language)); const ff = escXml(fontStack(language));
  const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400" font-family="${ff}" role="img" aria-label="${layout === "north" ? "North Indian" : "South Indian"} chart"><rect x="0" y="0" width="400" height="400" fill="rgb(255,255,255)" stroke="rgb(148,163,184)" stroke-width="2"/>`;
  if (layout === "north") return `${head}${NORTH_SLOTS.map((sl) => { const sIdx = (ascSign + sl.h - 1) % 12; const gs = chart.grahas.filter((g) => g.signIndex === sIdx); const txt = gs.slice(0, 4).map((g, i) => `<text x="${sl.cx}" y="${sl.cy - 8 + i * 13}" text-anchor="middle" font-size="11" fill="rgb(15,23,42)">${escXml(token(g, language))}</text>`).join(""); const aEl = sl.h === 1 ? `<text x="${sl.cx}" y="${sl.cy - 26}" text-anchor="middle" font-size="12" font-weight="700" fill="rgb(29,78,216)">${asc}</text>` : ""; return `<polygon points="${sl.pts.map(([x, y]) => `${x},${y}`).join(" ")}" fill="rgb(255,255,255)" stroke="rgb(100,116,139)" stroke-width="1.2"/><text x="${sl.sx}" y="${sl.sy}" text-anchor="middle" font-size="10" fill="rgb(71,85,105)">${sIdx + 1}</text>${aEl}${txt}`; }).join("")}</svg>`;
  return `${head}${SOUTH_SLOTS.map(([sign, r, c]) => { const x = c * 100; const y = r * 100; const h = ((sign - ascSign + 12) % 12) + 1; const gs = chart.grahas.filter((g) => g.signIndex === sign); const aEl = sign === ascSign ? `<text x="${x + 92}" y="${y + 16}" text-anchor="end" font-size="11" font-weight="700" fill="rgb(29,78,216)">${asc}</text>` : ""; const txt = gs.slice(0, 6).map((g, i) => `<text x="${x + (i < 4 ? 8 : 54)}" y="${y + 34 + (i % 4) * 14}" font-size="10.5" fill="rgb(15,23,42)">${escXml(token(g, language))}</text>`).join(""); return `<rect x="${x}" y="${y}" width="100" height="100" fill="rgb(255,255,255)" stroke="rgb(100,116,139)" stroke-width="1.2"/><text x="${x + 7}" y="${y + 16}" font-size="10" fill="rgb(71,85,105)">${escXml(`${h} ${getRashiShort(sign, language)}`)}</text>${aEl}${txt}`; }).join("")}<rect x="100" y="100" width="200" height="200" fill="rgb(248,250,252)" stroke="rgb(203,213,225)" stroke-width="1"/></svg>`;
}
export function chartToPdfLines(chart: ChartOutput | undefined, summary: string, lang: Language = "en", aiSummary?: string | null, preset: PdfPresetKey = "single_kundali", aiConfigured?: boolean, customRemedyNote?: string | null): readonly string[] {
  const lines: string[] = summary ? [formatIsoDatesInText(summary)] : [];
  if (chart) {
    const d = buildDossierSections(chart, lang);
    lines.push(`${translate("ui.pdfLineDob", lang)}: ${formatDDMMYYYY(chart.input.birthDateIso)} ${chart.input.birthTimeLocal} | ${chart.input.placeLabel}`, `${translate("ui.pdfLineBalance", lang)}: ${d.dashaBalance} | ${translate("ui.pdfLineActive", lang)}: ${formatIsoDatesInText(d.dashaActive)}`, `${translate("ui.pdfLineNumerology", lang)}: ${d.numerology} | SAV: ${d.savBindus.map((b, i) => `${i + 1}:${b}`).join(" ")}`, ...d.planetaryRows.map((r) => `${r.graha}: ${r.signDeg} | ${r.house} | ${r.nakPada} (${r.status})`), ...d.yogas.slice(0, 2).map((y) => `${translate("ui.pdfLineYoga", lang)}: ${y}`), d.remedyNote);
  }
  const remedy = (customRemedyNote ?? "").trim(); if (remedy) lines.push(`${translate("print.customRemedyHeading", lang)}: ${formatIsoDatesInText(remedy)}`);
  const isConf = aiConfigured ?? Boolean(aiSummary && aiSummary.trim().length > 0);
  if (hasConfiguredAiSummary(aiSummary, isConf)) lines.push(`${translate("print.aiSummaryHeading", lang)}: ${formatIsoDatesInText(resolvePdfAiSummaryText(aiSummary, isConf))}`);
  return [...lines, `${translate("ai.whatEachSectionMeans", lang)}:`, ...getSectionMeaningGuide(preset, lang).map((g) => `- ${g}`)];
}
export function buildUnifiedA4Document(payload: PdfReportPayload): UnifiedA4Document {
  const snap = activeClinicSnapshot; const okSnap = Boolean(snap && (!payload.chart || !snap.chartId || snap.chartId === payload.chart.chartId) && snap.language === payload.language);
  const lang = payload.language; const preset: PdfPresetKey = payload.preset ?? (okSnap ? snap!.preset : "single_kundali"); const chartLayout: ChartLayout = payload.chartLayout ?? (okSnap ? snap!.chartLayout : "south");
  const letterhead = payload.letterhead ?? (okSnap ? snap!.letterhead : undefined); const showLetterhead = payload.showLetterhead ?? (okSnap ? snap!.showLetterhead : Boolean(letterhead));
  const verificationUrl = payload.verificationUrl ?? (okSnap ? snap!.verificationUrl : ""); const dossier = payload.chart ? buildDossierSections(payload.chart, lang) : null;
  const rawRem = ((payload.customRemedyNote !== undefined ? payload.customRemedyNote : (okSnap ? snap!.customRemedyNote : null)) ?? "").trim(); const customRemedyNote = rawRem ? formatIsoDatesInText(rawRem) : null;
  const effAiConf = payload.aiConfigured !== undefined ? payload.aiConfigured : (okSnap ? snap!.aiConfigured : false);
  const rawAi = effAiConf ? (payload.aiSummary !== undefined ? payload.aiSummary : (okSnap ? snap!.aiSummary : null)) : null;
  const aiSummary = hasConfiguredAiSummary(rawAi, effAiConf) ? formatIsoDatesInText(resolvePdfAiSummaryText(rawAi, effAiConf)) : null;
  const sectionGuide = getSectionMeaningGuide(preset, lang); const clinicLine = (showLetterhead && letterhead?.clinicName) ? letterhead.clinicName : (payload.clinicLine || translate("app.name", lang));
  const baseLines = payload.lines.length > 0 ? payload.lines.map((l) => formatIsoDatesInText(l)) : [...chartToPdfLines(payload.chart, "", lang, aiSummary, preset, Boolean(aiSummary), customRemedyNote)];
  const remH = translate("print.customRemedyHeading", lang); const aiH = translate("print.aiSummaryHeading", lang); const gH = translate("ai.whatEachSectionMeans", lang);
  if (customRemedyNote && !baseLines.some((l) => l.includes(`${remH}:`))) baseLines.push(`${remH}: ${customRemedyNote}`);
  if (aiSummary && !baseLines.some((l) => l.includes(`${aiH}:`))) baseLines.push(`${aiH}: ${aiSummary}`);
  if (!baseLines.some((l) => l.includes(gH) || l.includes("What Each Section Means"))) baseLines.push(`${gH}:`, ...sectionGuide.map((g) => `- ${g}`));
  return { spec: A4_LAYOUT_SPEC, theme: "light", clinicLine, title: payload.title, subtitle: payload.subtitle, language: lang, preset, chartLayout, ...(letterhead ? { letterhead } : {}), showLetterhead, verificationUrl, ...(payload.chart ? { chart: payload.chart, chartSvg: payload.chartSvg ?? buildChartSvgMarkup(payload.chart, lang, chartLayout) } : {}), dossier, customRemedyNote, aiSummary, sectionGuide, footer: payload.footer ?? "", lines: baseLines.flatMap((l) => wrapTextLines(l, 92)) };
}
function concatBytes(chunks: readonly Uint8Array[]): Uint8Array { const out = new Uint8Array(chunks.reduce((sum, c) => sum + c.byteLength, 0)); let off = 0; for (const chunk of chunks) { out.set(chunk, off); off += chunk.byteLength; } return out; }
function pdfVectorChartOps(chart: ChartOutput, layout: ChartLayout): string[] {
  const ox = (A4_W - 248) / 2; const oy = 504; const scale = 0.62; const ascSign = ascSignOf(chart);
  const ops: string[] = ["q", "1 1 1 rg", `${ox.toFixed(1)} ${oy} 248 248 re f`, "0.75 w", "0.39 0.45 0.55 RG"];
  if (layout === "north") { for (const sl of NORTH_SLOTS) { const p0 = sl.pts[0] ?? [0, 0]; ops.push(`${(ox + p0[0] * scale).toFixed(1)} ${(oy + (400 - p0[1]) * scale).toFixed(1)} m`, ...sl.pts.slice(1).map((pt) => `${(ox + pt[0] * scale).toFixed(1)} ${(oy + (400 - pt[1]) * scale).toFixed(1)} l`), "h S"); } }
  else { for (const [sign, r, c] of SOUTH_SLOTS) { const x = ox + c * 100 * scale; const y = oy + (3 - r) * 100 * scale; const sz = 100 * scale; const gList = chart.grahas.filter((g) => g.signIndex === sign).map((g) => g.graha.slice(0, 2)).join(" "); ops.push(`${x.toFixed(1)} ${y.toFixed(1)} ${sz.toFixed(1)} ${sz.toFixed(1)} re S`, `0.06 0.09 0.16 rg BT /F1 7 Tf ${(x + 4).toFixed(1)} ${(y + sz - 11).toFixed(1)} Td (H${((sign - ascSign + 12) % 12) + 1} ${getRashiShort(sign, "en")}${sign === ascSign ? " Asc" : ""}) Tj ET`); if (gList) ops.push(`BT /F1 7.5 Tf ${(x + 4).toFixed(1)} ${(y + sz - 24).toFixed(1)} Td (${escPdf(gList)}) Tj ET`); } }
  return [...ops, "Q"];
}
function assemblePdf(objects: readonly Uint8Array[]): Uint8Array {
  const chunks: Uint8Array[] = [ascii("%PDF-1.4\n")]; const offsets: number[] = [0]; let cursor = chunks[0]?.byteLength ?? 0;
  for (let i = 0; i < objects.length; i += 1) { offsets.push(cursor); const head = ascii(`${i + 1} 0 obj\n`); const body = objects[i] ?? new Uint8Array(0); const tail = ascii("\nendobj\n"); chunks.push(head, body, tail); cursor += head.byteLength + body.byteLength + tail.byteLength; }
  const xref = [`xref\n0 ${objects.length + 1}\n`, "0000000000 65535 f \n", ...offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`), `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF\n`];
  return concatBytes([...chunks, ascii(xref.join(""))]);
}
function buildTextPdf(doc: UnifiedA4Document): Uint8Array {
  const lhMeta = doc.showLetterhead && doc.letterhead ? [doc.letterhead.titleQualifications, [doc.letterhead.phoneWhatsapp, doc.letterhead.addressCity].filter(Boolean).join(" | ")].filter(Boolean) : [];
  const dLines: string[] = doc.dossier && doc.language === "en" ? [translate("print.planetaryTable", doc.language), ...doc.dossier.planetaryRows.map((r) => `${r.graha} | ${r.signDeg} | H${r.house} | ${r.nakPada} | ${r.status}`), translate("print.housesBhavadhipati", doc.language), doc.dossier.houseRows.map((h) => `H${h.house} ${h.rashi}:${h.lord}(${h.lordHouse})`).join("  "), `${translate("print.activeDasha", doc.language)}: ${doc.dossier.dashaActive}`, `${translate("print.birthBalance", doc.language)}: ${doc.dossier.dashaBalance}`, `${translate("print.numerologySummary", doc.language)}: ${doc.dossier.numerology}`, `${translate("print.savBindus", doc.language)}: ${doc.dossier.savBindus.map((b, i) => `${i + 1}:${b}`).join(" ")}`, ...doc.dossier.yogas, doc.dossier.remedyNote] : [];
  const baseBody = dLines.length > 0 ? [...dLines, ...(doc.customRemedyNote ? [`${translate("print.customRemedyHeading", doc.language)}: ${doc.customRemedyNote}`] : []), ...(doc.aiSummary ? [`${translate("print.aiSummaryHeading", doc.language)}: ${doc.aiSummary}`] : []), `${translate("ai.whatEachSectionMeans", doc.language)}:`, ...doc.sectionGuide.map((g) => `- ${g}`)] : doc.lines;
  const bodyLines = baseBody.flatMap((l) => wrapTextLines(l, 96));
  const cmds: string[] = ["1 1 1 rg", `0 0 ${A4_W} ${A4_H} re f`, "0.11 0.31 0.85 rg", `0 ${A4_H - 8} ${A4_W} 8 re f`];
  if (doc.showLetterhead) cmds.push("0.97 0.98 0.99 rg", `${M_PT} ${A4_H - M_PT - 52} ${A4_W - M_PT * 2} 50 re f`, "0.79 0.84 0.89 RG 0.6 w", `${M_PT} ${A4_H - M_PT - 52} ${A4_W - M_PT * 2} 50 re S`);
  cmds.push("0.06 0.09 0.16 rg BT /F1 13 Tf", `${M_PT + 6} ${A4_H - M_PT - 18} Td (${escPdf(doc.clinicLine)}) Tj`, "/F1 8.5 Tf", ...lhMeta.map((x) => `0 -11 Td (${escPdf(x)}) Tj`), "0 -15 Td /F1 10.5 Tf", `(${escPdf(doc.title)} - ${escPdf(doc.subtitle)}) Tj ET`);
  if (doc.chart) cmds.push(...pdfVectorChartOps(doc.chart, doc.chartLayout));
  cmds.push("0.06 0.09 0.16 rg BT /F1 8 Tf", `${M_PT} ${doc.chart ? 488 : A4_H - M_PT - 78} Td`, ...bodyLines.slice(0, 42).map((l, i) => (i === 0 ? `(${escPdf(l)}) Tj` : `0 -10.5 Td (${escPdf(l)}) Tj`)));
  if (doc.footer.trim()) cmds.push(`0 -14 Td (${escPdf(doc.footer)}) Tj`);
  const stream = ascii([...cmds, "ET"].join("\n"));
  return assemblePdf([ascii("<< /Type /Catalog /Pages 2 0 R >>"), ascii("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"), ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`), ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"), concatBytes([ascii(`<< /Length ${stream.byteLength} >>\nstream\n`), stream, ascii("\nendstream")])]);
}
function drawCanvasChart(ctx: CanvasRenderingContext2D, chart: ChartOutput, lang: Language, layout: ChartLayout, ox: number, oy: number, size: number): void {
  const s = size / 400; const ascSign = ascSignOf(chart); const asc = getAscendantGlyph(lang); const ff = fontStack(lang);
  ctx.save(); ctx.translate(ox, oy); ctx.strokeStyle = "rgb(100,116,139)"; ctx.lineWidth = 2;
  if (layout === "north") { for (const sl of NORTH_SLOTS) { const p0 = sl.pts[0] ?? [0, 0]; ctx.beginPath(); ctx.moveTo(p0[0] * s, p0[1] * s); for (const pt of sl.pts.slice(1)) ctx.lineTo(pt[0] * s, pt[1] * s); ctx.closePath(); ctx.fillStyle = "rgb(255,255,255)"; ctx.fill(); ctx.stroke(); const sIdx = (ascSign + sl.h - 1) % 12; ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `600 15px ${ff}`; ctx.fillText(String(sIdx + 1), sl.sx * s - 6, sl.sy * s); if (sl.h === 1) { ctx.fillStyle = "rgb(29,78,216)"; ctx.font = `700 17px ${ff}`; ctx.fillText(asc, sl.cx * s - 12, sl.cy * s - 28 * s); } ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `500 15px ${ff}`; chart.grahas.filter((g) => g.signIndex === sIdx).slice(0, 4).forEach((g, i) => ctx.fillText(token(g, lang), sl.cx * s - 16, sl.cy * s - 4 + i * 20)); } }
  else { for (const [sign, r, c] of SOUTH_SLOTS) { const x = c * 100 * s; const y = r * 100 * s; const sz = 100 * s; ctx.fillStyle = "rgb(255,255,255)"; ctx.fillRect(x, y, sz, sz); ctx.strokeRect(x, y, sz, sz); ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `500 15px ${ff}`; ctx.fillText(`${((sign - ascSign + 12) % 12) + 1} ${getRashiShort(sign, lang)}`, x + 10, y + 24); if (sign === ascSign) { ctx.fillStyle = "rgb(29,78,216)"; ctx.font = `700 16px ${ff}`; ctx.fillText(asc, x + sz - 42, y + 24); } ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `500 16px ${ff}`; chart.grahas.filter((g) => g.signIndex === sign).slice(0, 6).forEach((g, i) => ctx.fillText(token(g, lang), x + (i < 4 ? 12 : sz / 2 + 4), y + 52 + (i % 4) * 22)); } }
  ctx.restore();
}
function drawQrCanvas(ctx: CanvasRenderingContext2D, payload: string, x: number, y: number, sz: number): void {
  const n = 21; const cell = sz / n; let s = 2166136261; for (let i = 0; i < payload.length; i += 1) s = Math.imul(s ^ payload.charCodeAt(i), 16777619) >>> 0;
  ctx.fillStyle = "rgb(255,255,255)"; ctx.fillRect(x, y, sz, sz); ctx.fillStyle = "rgb(15,23,42)";
  for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) { const f = [[0, 0], [0, n - 7], [n - 7, 0]].find(([or, oc]) => r >= or! && r < or! + 7 && c >= oc! && c < oc! + 7); const on = f ? (r - f[0]! === 0 || r - f[0]! === 6 || c - f[1]! === 0 || c - f[1]! === 6 || (r - f[0]! >= 2 && r - f[0]! <= 4 && c - f[1]! >= 2 && c - f[1]! <= 4)) : (r === 6 || c === 6 ? (r + c) % 2 === 0 : (((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 24) & 1) === 1); if (on) ctx.fillRect(x + c * cell, y + r * cell, cell, cell); }
}
function drawDossierBlocks(ctx: CanvasRenderingContext2D, doc: UnifiedA4Document, m: number, w: number, y0: number, ff: string): number {
  const d = doc.dossier; if (!d) return y0; let y = y0; const cols = [0, 0.16, 0.42, 0.52, 0.84];
  ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `700 18px ${ff}`; ctx.fillText(translate("print.planetaryTable", doc.language), m, y); y += 10;
  ctx.fillStyle = "rgb(241,245,249)"; ctx.fillRect(m, y, w, 26); ctx.strokeStyle = "rgb(203,213,225)"; ctx.strokeRect(m, y, w, 26);
  ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `700 14px ${ff}`; ["ui.pdfTableGraha", "ui.pdfTableSign", "ui.pdfTableHouse", "ui.pdfTableNak", "ui.pdfTableStatus"].forEach((k, i) => ctx.fillText(translate(k, doc.language), m + (cols[i] ?? 0) * w + 8, y + 18)); y += 26;
  ctx.font = `400 14px ${ff}`; for (const r of d.planetaryRows) { ctx.strokeRect(m, y, w, 25); [r.graha, r.signDeg, String(r.house), r.nakPada, r.status].forEach((v, i) => ctx.fillText(v, m + (cols[i] ?? 0) * w + 8, y + 17)); y += 25; }
  y += 22; ctx.font = `700 17px ${ff}`; ctx.fillText(translate("print.housesBhavadhipati", doc.language), m, y); y += 12; const cw = (w - 24) / 4; ctx.font = `400 13px ${ff}`;
  d.houseRows.forEach((h, i) => { const bx = m + (i % 4) * (cw + 8); const by = y + Math.floor(i / 4) * 32; ctx.fillStyle = "rgb(248,250,252)"; ctx.fillRect(bx, by, cw, 26); ctx.strokeRect(bx, by, cw, 26); ctx.fillStyle = "rgb(15,23,42)"; ctx.fillText(`${h.house} ${h.rashi} · ${h.lord} (${h.lordHouse})`, bx + 6, by + 17); }); y += 108;
  const hw = (w - 14) / 2; ctx.fillStyle = "rgb(248,250,252)"; ctx.fillRect(m, y, hw, 56); ctx.strokeRect(m, y, hw, 56); ctx.fillRect(m + hw + 14, y, hw, 56); ctx.strokeRect(m + hw + 14, y, hw, 56);
  ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `700 14px ${ff}`; ctx.fillText(translate("print.activeDasha", doc.language), m + 10, y + 20); ctx.fillText(translate("print.numerologySummary", doc.language), m + hw + 24, y + 20);
  ctx.font = `400 13px ${ff}`; ctx.fillText(d.dashaActive.slice(0, 56), m + 10, y + 42); ctx.fillText(d.numerology, m + hw + 24, y + 42); y += 76;
  ctx.font = `700 16px ${ff}`; ctx.fillText(translate("print.savBindus", doc.language), m, y); y += 10; const sw = (w - 11 * 6) / 12; ctx.font = `600 13px ${ff}`;
  d.savBindus.forEach((b, i) => { const bx = m + i * (sw + 6); ctx.fillStyle = "rgb(248,250,252)"; ctx.fillRect(bx, y, sw, 28); ctx.strokeRect(bx, y, sw, 28); ctx.fillStyle = "rgb(15,23,42)"; ctx.fillText(`${i + 1}:${b}`, bx + 8, y + 19); }); y += 48;
  const box = (title: string, txt: string): void => { const ls = wrapTextLines(txt, 108).slice(0, 4); const bh = 30 + ls.length * 19; ctx.fillStyle = "rgb(248,250,252)"; ctx.fillRect(m, y, w, bh); ctx.strokeRect(m, y, w, bh); ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `700 14px ${ff}`; ctx.fillText(title, m + 10, y + 20); ctx.font = `400 13px ${ff}`; ls.forEach((l, i) => ctx.fillText(l, m + 10, y + 40 + i * 19)); y += bh + 12; };
  box(translate("print.yogasDoshas", doc.language), d.yogas.join(" · ")); box(translate("print.remedyGuardrail", doc.language), d.remedyNote);
  return y;
}
function renderCanvasJpeg(doc: UnifiedA4Document): Uint8Array | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas"); canvas.width = CW; canvas.height = CH; const ctx = canvas.getContext("2d"); if (!ctx) return null;
  const k = CW / doc.spec.pageWidthPx; const m = Math.round(doc.spec.marginPx * k); const w = CW - m * 2; const ff = fontStack(doc.language);
  ctx.fillStyle = "rgb(255,255,255)"; ctx.fillRect(0, 0, CW, CH); ctx.fillStyle = "rgb(29,78,216)"; ctx.fillRect(0, 0, CW, 12);
  let y = m + 12; if (doc.showLetterhead) { ctx.fillStyle = "rgb(248,250,252)"; ctx.fillRect(m, y, w, 104); ctx.strokeStyle = "rgb(203,213,225)"; ctx.strokeRect(m, y, w, 104); ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `700 ${Math.round(doc.spec.titleSizePx * k * 0.9)}px ${ff}`; ctx.fillText(doc.clinicLine, m + 20, y + 36); ctx.font = `400 16px ${ff}`; ctx.fillStyle = "rgb(71,85,105)"; if (doc.letterhead?.titleQualifications) ctx.fillText(doc.letterhead.titleQualifications, m + 20, y + 60); ctx.fillText([doc.letterhead?.phoneWhatsapp, doc.letterhead?.addressCity].filter(Boolean).join(" · "), m + 20, y + 84); if (doc.verificationUrl) drawQrCanvas(ctx, doc.verificationUrl, m + w - 92, y + 12, 80); y += 124; }
  ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `700 ${Math.round(16 * k)}px ${ff}`; ctx.fillText(doc.title, m, y + 20); ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `500 17px ${ff}`; ctx.fillText(doc.subtitle, m, y + 46); y += 64;
  if (doc.chart) { const cs = Math.round(doc.spec.chartSizePx * k); drawCanvasChart(ctx, doc.chart, doc.language, doc.chartLayout, (CW - cs) / 2, y, cs); y += cs + 28; }
  if (doc.dossier) y = drawDossierBlocks(ctx, doc, m, w, y, ff);
  else { ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `400 16px ${ff}`; for (const l of doc.lines.slice(0, 42)) { ctx.fillText(l, m, y); y += 23; } }
  if (doc.customRemedyNote) { ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `700 14px ${ff}`; ctx.fillText(`${translate("print.customRemedyHeading", doc.language)}: ${doc.customRemedyNote.slice(0, 96)}`, m, y + 16); y += 28; }
  if (doc.aiSummary) { ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `700 14px ${ff}`; ctx.fillText(`${translate("print.aiSummaryHeading", doc.language)}:`, m, y + 16); y += 22; ctx.font = `400 13px ${ff}`; for (const l of wrapTextLines(doc.aiSummary, 108).slice(0, 6)) { ctx.fillText(l, m, y + 14); y += 19; } y += 14; }
  ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `400 13px ${ff}`; for (const g of doc.sectionGuide.slice(0, 4)) { ctx.fillText(`• ${g}`.slice(0, 118), m, Math.min(CH - m - 24, y + 14)); y += 18; }
  if (!doc.showLetterhead && doc.verificationUrl) drawQrCanvas(ctx, doc.verificationUrl, m + w - 76, CH - m - 76, 72);
  const url = canvas.toDataURL("image/jpeg", 0.92); const comma = url.indexOf(","); return comma < 0 ? null : base64ToBytes(url.slice(comma + 1));
}
export function buildPdfDocument(payload: PdfReportPayload): Uint8Array {
  const doc = buildUnifiedA4Document(payload); const jpeg = renderCanvasJpeg(doc); if (!jpeg) return buildTextPdf(doc);
  const drawCmd = ascii(`q ${A4_W} 0 0 ${A4_H} 0 0 cm /Im0 Do Q`);
  return assemblePdf([ascii("<< /Type /Catalog /Pages 2 0 R >>"), ascii("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"), ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`), concatBytes([ascii(`<< /Type /XObject /Subtype /Image /Width ${CW} /Height ${CH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.byteLength} >>\nstream\n`), jpeg, ascii("\nendstream")]), concatBytes([ascii(`<< /Length ${drawCmd.byteLength} >>\nstream\n`), drawCmd, ascii("\nendstream")])]);
}
export function buildReportPdfBlob(payload: PdfReportPayload): { readonly blob: Blob; readonly filename: string } { const bytes = buildPdfDocument(payload); const copy = new Uint8Array(bytes.byteLength); copy.set(bytes); return { blob: new Blob([copy], { type: "application/pdf" }), filename: sanitizePdfFilename(payload.title) }; }
export const buildReportPdfFile = (payload: PdfReportPayload): File => { const { blob, filename } = buildReportPdfBlob(payload); return new File([blob], filename, { type: "application/pdf" }); };
export function downloadReportPdf(payload: PdfReportPayload): boolean { const { blob, filename } = buildReportPdfBlob(payload); return triggerBlobDownload(blob, filename); }
export async function shareReportPdfOnWhatsApp(payload: PdfReportPayload, nav: WebShareNavigator | undefined = typeof navigator !== "undefined" ? navigator : undefined, capacitor?: CapacitorBridge | null): Promise<PdfShareResult> { const bytes = buildPdfDocument(payload); const copy = new Uint8Array(bytes.byteLength); copy.set(bytes); return sharePdfFileWithFallback({ file: new File([copy], sanitizePdfFilename(payload.title), { type: "application/pdf" }), bytes: copy, title: payload.title.trim() || "Tara Yantra Report", ...(nav !== undefined ? { nav } : {}), ...(capacitor !== undefined ? { capacitor } : {}), download: triggerBlobDownload }); }
