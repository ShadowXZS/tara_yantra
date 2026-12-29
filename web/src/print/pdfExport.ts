/**
 * Pure-browser light A4 PDF 1.4 exporter & shared dossier calculators.
 * Preserves `Inter`, `Noto Sans Kannada`, and `Noto Sans Devanagari` shaping on Canvas export,
 * and emits vector PDF chart geometry with AI Summary & plain-language guides in fallback mode.
 */
import { getAscendantGlyph, getRetrogradeGlyph, translate } from "../i18n/i18n";
import type { ChartOutput, GrahaId, GrahaPosition, Language } from "../types/contracts";
import { formatDDMMYYYY, formatIsoDatesInText } from "../utils/dateFormat";

export type ChartLayout = "south" | "north";
export type PdfPresetKey = "single_kundali" | "vivaha_milan" | "kutumba_summary" | "muhurta_slip";
export interface StoredMuhurtaSlip { readonly dateIso: string; readonly window: string; readonly taraLabel: string; readonly quality: string; }
export interface PdfReportPayload {
  readonly title: string; readonly subtitle: string; readonly language: Language;
  readonly preset?: PdfPresetKey; readonly aiSummary?: string | null; readonly aiConfigured?: boolean;
  readonly customRemedyNote?: string | null; readonly clinicLine?: string; readonly lines: readonly string[]; readonly footer?: string;
  readonly chart?: ChartOutput; readonly chartLayout?: ChartLayout; readonly chartSvg?: string;
}
export interface DossierSections {
  readonly planetaryRows: ReadonlyArray<{ readonly graha: string; readonly signDeg: string; readonly house: number; readonly nakPada: string; readonly status: string }>;
  readonly houseRows: ReadonlyArray<{ readonly house: number; readonly rashi: string; readonly lord: string; readonly lordHouse: string }>;
  readonly dashaBalance: string; readonly dashaActive: string;
  readonly savBindus: readonly number[]; readonly yogas: readonly string[];
  readonly numerology: string; readonly plainNotes: readonly string[]; readonly remedyNote: string;
}

export const MUHURTA_SLIP_STORAGE_KEY = "taraYantra.v1.selectedMuhurtaSlip" as const;
export const PDF_API_KEY_NOT_CONFIGURED = "API key not configured" as const;
const A4_W = 595.28; const A4_H = 841.89; const CW = 1240; const CH = 1754;
const SIGN_SHORT = ["Ar", "Ta", "Ge", "Ca", "Le", "Vi", "Li", "Sc", "Sa", "Cp", "Aq", "Pi"] as const;
const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const NAKS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"] as const;
const LORDS: readonly GrahaId[] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"];
const SEVEN: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"];
const VIM_ORDER: readonly GrahaId[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const VIM_YRS: readonly number[] = [7, 20, 6, 10, 7, 18, 16, 19, 17];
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
const SECTION_MEANING_GUIDES: Record<PdfPresetKey, readonly string[]> = {
  single_kundali: ["Natal Chart & Lagna: Rising sign (life lens) and birth planet placements.", "Planetary Table & Houses 1-12: Exact sign, degree, Nakshatra, and house rulers.", "Active Dasha & SAV Bindus: Current chapter and house support (28+ = strong).", "Yogas, Numerology & Remedies: Key patterns, Bhanga, core numbers, safe practices."],
  vivaha_milan: ["Ashtakoota (36 pts): Emotional harmony, mental pace, family values, and health.", "Dashakoota (10 pts): Rajju (bond stability) and Vedha (mutual friction checks).", "Kuja Dosha & Papa Samya: Mars energy balance and overall chart intensity.", "Dasha Sandhi: Flags overlapping major life-chapter transitions between partners."],
  kutumba_summary: ["Family Mini-Charts: Side-by-side snapshot of rising sign and guiding Moon star.", "10-Year Dasha Gantt: Overlapping household chapters across the coming decade.", "House Cross-Checks: 9th house (Father/ancestors) and 4th house (Mother/home).", "Shared Remedies (Page 2): Simple joint routines for household steadiness."],
  muhurta_slip: ["Auspicious Window: Local date and time block favoring the chosen event.", "Tarabala & Chandrabala: Checks day star and Moon alignment with your birth Moon.", "Quality & Filters: Highlights Abhijit hours; excludes Rikta/Vishti/Panchaka/Sankranti."],
};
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

export const getSectionMeaningGuide = (preset: PdfPresetKey | string = "single_kundali"): readonly string[] =>
  SECTION_MEANING_GUIDES[preset === "vivaha_milan" || preset === "kutumba_summary" || preset === "muhurta_slip" ? preset : "single_kundali"];
export const hasConfiguredAiSummary = (aiSummary?: string | null, aiConfigured?: boolean): boolean => Boolean(aiConfigured && aiSummary && aiSummary.trim().length > 0);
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
  return Array.from({ length: 12 }, (_, h) => {
    const sIdx = (asc + h) % 12; let total = 0;
    for (let t = 0; t < 7; t += 1) { const row = BAV_MASKS[t] ?? []; for (let c = 0; c < 8; c += 1) { const r = refs[c]; if (r !== undefined && r >= 0 && ((row[c] ?? 0) & (1 << ((sIdx - r + 12) % 12))) !== 0) total += 1; } }
    return total;
  });
}
function computeDashaSummary(chart: ChartOutput): { readonly balance: string; readonly active: string } {
  const moon = chart.grahas.find((g) => g.graha === "Moon"); const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(chart.input.birthDateIso);
  if (!moon || !m) return { balance: "—", active: "—" };
  const span = 360 / 27; const lon = norm(moon.longitudeDeg); const nak = Math.floor(lon / span); const sIdx = nak % 9;
  const el = (lon - nak * span) / span; const balY = (VIM_YRS[sIdx] ?? 7) * (1 - el);
  const bMs = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const cm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(chart.badge.computedAtIso?.slice(0, 10) ?? "");
  const tMs = Math.max(bMs, cm ? Date.UTC(Number(cm[1]), Number(cm[2]) - 1, Number(cm[3])) : bMs);
  let cur = bMs - el * (VIM_YRS[sIdx] ?? 7) * 365.25 * 86_400_000;
  const balance = `${VIM_ORDER[sIdx]} · ${Math.floor(balY)}y ${Math.floor((balY % 1) * 12)}m`;
  for (let i = 0; i < 18; i += 1) {
    const mi = (sIdx + i) % 9; const dur = (VIM_YRS[mi] ?? 7) * 365.25 * 86_400_000;
    if (tMs < cur + dur) { let aCur = cur; for (let j = 0; j < 9; j += 1) { const ai = (mi + j) % 9; const aDur = (dur * (VIM_YRS[ai] ?? 7)) / 120; if (tMs < aCur + aDur) return { balance, active: `${VIM_ORDER[mi]} MD / ${VIM_ORDER[ai]} AD (${formatDDMMYYYY(new Date(Math.max(bMs, aCur)))} -> ${formatDDMMYYYY(new Date(aCur + aDur))})` }; aCur += aDur; } }
    cur += dur;
  }
  return { balance, active: "—" };
}
function deriveYogas(chart: ChartOutput): readonly string[] {
  const by = (id: GrahaId): GrahaPosition | undefined => chart.grahas.find((g) => g.graha === id);
  const sun = by("Sun"); const moon = by("Moon"); const mars = by("Mars"); const merc = by("Mercury"); const jup = by("Jupiter"); const out: string[] = [];
  if (moon && jup && [1, 4, 7, 10].includes(((jup.signIndex - moon.signIndex + 12) % 12) + 1)) out.push("Gaja Kesari Yoga — Moon & Jupiter in mutual Kendra support wisdom and resilience.");
  if (sun && merc && sun.signIndex === merc.signIndex) out.push(`Budhaditya Yoga — Sun & Mercury conjoined in ${RASHIS[sun.signIndex] ?? ""}.`);
  if (mars) { const bh = jup && [1, 4, 7, 10].includes(((jup.signIndex - mars.signIndex + 12) % 12) + 1); out.push([1, 2, 4, 7, 8, 12].includes(mars.houseNumber) ? `Kuja Dosha (H${mars.houseNumber}) — Bhanga: ${bh ? "Active Jupiter Kendra cancellation." : "Verify spouse chart balance."}` : `Kuja Dosha: Clear (Mars in H${mars.houseNumber}).`); }
  return out.length > 0 ? out : ["No acute Dosha flagged; review Bhavadhipati strength and Bhanga factors."];
}
export function buildDossierSections(chart: ChartOutput, lang: Language): DossierSections {
  const asc = ascSignOf(chart); const sav = computeSavArray(chart); const dasha = computeDashaSummary(chart);
  const planetaryRows = chart.grahas.map((g) => ({ graha: translate(`chart.graha.${g.graha}`, lang), signDeg: `${RASHIS[g.signIndex] ?? ""} ${g.degreeInSign.toFixed(1)}°`, house: g.houseNumber, nakPada: `${NAKS[g.nakshatraIndex] ?? ""} P${g.pada}`, status: [g.isRetrograde ? translate("chart.retrogradeGlyph", lang) : "", g.isCombust ? "C" : ""].filter(Boolean).join("/") || "D" }));
  const houseRows = Array.from({ length: 12 }, (_, i) => { const sIdx = (asc + i) % 12; const lord = LORDS[sIdx] ?? "Sun"; const lp = chart.grahas.find((g) => g.graha === lord); return { house: i + 1, rashi: RASHIS[sIdx] ?? "", lord: translate(`chart.graha.${lord}`, lang), lordHouse: lp ? `H${lp.houseNumber}` : "—" }; });
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(chart.input.birthDateIso);
  const numerology = dm ? `Mulank ${root(Number(dm[3]))} · Bhagyank ${root(dSum(`${dm[1]}${dm[2]}${dm[3]}`))}` : "—";
  const maxIdx = sav.indexOf(Math.max(...sav)); const minIdx = sav.indexOf(Math.min(...sav));
  const plainNotes = [`Strongest SAV support sits in House ${maxIdx + 1} (${sav[maxIdx] ?? 0} bindus); pace commitments in House ${minIdx + 1} (${sav[minIdx] ?? 0} bindus).`, `Active timing centers on ${dasha.active}; align major decisions with favorable Tarabala and Chandrabala.`];
  const remedyNote = chart.remedyGuardrails.length > 0 ? chart.remedyGuardrails.map((r) => `${r.graha}: ${r.classification}${r.notes ? ` — ${r.notes}` : ""}`).join(" | ") : "Prefer non-invasive Daana, Mantra, and discipline practices; avoid strengthening gemstones for Maraka/Badhaka/dusthana lords.";
  return { planetaryRows, houseRows, dashaBalance: dasha.balance, dashaActive: dasha.active, savBindus: sav, yogas: deriveYogas(chart), numerology, plainNotes, remedyNote };
}
function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((sum, c) => sum + c.byteLength, 0)); let off = 0;
  for (const chunk of chunks) { out.set(chunk, off); off += chunk.byteLength; }
  return out;
}
export function buildChartSvgMarkup(chart: ChartOutput, language: Language, layout: ChartLayout = "south"): string {
  const ascSign = ascSignOf(chart); const asc = escXml(getAscendantGlyph(language)); const ff = escXml(fontStack(language));
  const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400" font-family="${ff}" role="img" aria-label="${layout === "north" ? "North Indian" : "South Indian"} chart"><rect x="0" y="0" width="400" height="400" fill="rgb(255,255,255)" stroke="rgb(148,163,184)" stroke-width="2"/>`;
  if (layout === "north") return `${head}${NORTH_SLOTS.map((sl) => {
    const sIdx = (ascSign + sl.h - 1) % 12; const gs = chart.grahas.filter((g) => g.signIndex === sIdx);
    const txt = gs.slice(0, 4).map((g, i) => `<text x="${sl.cx}" y="${sl.cy - 8 + i * 13}" text-anchor="middle" font-size="11" fill="rgb(15,23,42)">${escXml(token(g, language))}</text>`).join("");
    const aEl = sl.h === 1 ? `<text x="${sl.cx}" y="${sl.cy - 26}" text-anchor="middle" font-size="12" font-weight="700" fill="rgb(29,78,216)">${asc}</text>` : "";
    return `<polygon points="${sl.pts.map(([x, y]) => `${x},${y}`).join(" ")}" fill="rgb(255,255,255)" stroke="rgb(100,116,139)" stroke-width="1.2"/><text x="${sl.sx}" y="${sl.sy}" text-anchor="middle" font-size="10" fill="rgb(71,85,105)">${sIdx + 1}</text>${aEl}${txt}`;
  }).join("")}</svg>`;
  return `${head}${SOUTH_SLOTS.map(([sign, r, c]) => {
    const x = c * 100; const y = r * 100; const h = ((sign - ascSign + 12) % 12) + 1;
    const gs = chart.grahas.filter((g) => g.signIndex === sign);
    const aEl = sign === ascSign ? `<text x="${x + 92}" y="${y + 16}" text-anchor="end" font-size="11" font-weight="700" fill="rgb(29,78,216)">${asc}</text>` : "";
    const txt = gs.slice(0, 6).map((g, i) => `<text x="${x + (i < 4 ? 8 : 54)}" y="${y + 34 + (i % 4) * 14}" font-size="10.5" fill="rgb(15,23,42)">${escXml(token(g, language))}</text>`).join("");
    return `<rect x="${x}" y="${y}" width="100" height="100" fill="rgb(255,255,255)" stroke="rgb(100,116,139)" stroke-width="1.2"/><text x="${x + 7}" y="${y + 16}" font-size="10" fill="rgb(71,85,105)">H${h} ${SIGN_SHORT[sign] ?? ""}</text>${aEl}${txt}`;
  }).join("")}<rect x="100" y="100" width="200" height="200" fill="rgb(248,250,252)" stroke="rgb(203,213,225)" stroke-width="1"/></svg>`;
}
function pdfVectorChartOps(chart: ChartOutput, layout: ChartLayout): string[] {
  const ox = 160; const oy = 490; const scale = 0.62; const ascSign = ascSignOf(chart);
  const ops: string[] = ["q", "1 1 1 rg", `${ox} ${oy} 248 248 re f`, "0.75 w", "0.39 0.45 0.55 RG"];
  if (layout === "north") {
    for (const sl of NORTH_SLOTS) { const p0 = sl.pts[0] ?? [0, 0]; ops.push(`${(ox + p0[0] * scale).toFixed(1)} ${(oy + (400 - p0[1]) * scale).toFixed(1)} m`, ...sl.pts.slice(1).map((pt) => `${(ox + pt[0] * scale).toFixed(1)} ${(oy + (400 - pt[1]) * scale).toFixed(1)} l`), "h S"); }
  } else {
    for (const [sign, r, c] of SOUTH_SLOTS) {
      const x = ox + c * 100 * scale; const y = oy + (3 - r) * 100 * scale; const sz = 100 * scale;
      const gList = chart.grahas.filter((g) => g.signIndex === sign).map((g) => g.graha.slice(0, 2)).join(" ");
      ops.push(`${x.toFixed(1)} ${y.toFixed(1)} ${sz.toFixed(1)} ${sz.toFixed(1)} re S`, `0.06 0.09 0.16 rg BT /F1 7 Tf ${(x + 4).toFixed(1)} ${(y + sz - 11).toFixed(1)} Td (H${((sign - ascSign + 12) % 12) + 1} ${SIGN_SHORT[sign] ?? ""}${sign === ascSign ? " Asc" : ""}) Tj ET`);
      if (gList) ops.push(`BT /F1 7.5 Tf ${(x + 4).toFixed(1)} ${(y + sz - 24).toFixed(1)} Td (${escPdf(gList)}) Tj ET`);
    }
  }
  return [...ops, "Q"];
}
function buildPdfLinesWithGuides(payload: PdfReportPayload): readonly string[] {
  const raw = payload.lines.map((l) => formatIsoDatesInText(l)); const lang = payload.language;
  const aiH = translate("print.aiSummaryHeading", lang); const remH = translate("print.customRemedyHeading", lang); const gH = translate("ai.whatEachSectionMeans", lang);
  const remedy = (payload.customRemedyNote ?? "").trim();
  if (remedy && !raw.some((l) => l.includes(`${remH}:`))) raw.push(`${remH}: ${formatIsoDatesInText(remedy)}`);
  if (hasConfiguredAiSummary(payload.aiSummary, payload.aiConfigured) && !raw.some((l) => l.includes(`${aiH}:`))) raw.push(`${aiH}: ${formatIsoDatesInText(resolvePdfAiSummaryText(payload.aiSummary, payload.aiConfigured))}`);
  if (!raw.some((l) => l.includes(gH) || l.includes("What Each Section Means"))) raw.push(`${gH}:`, ...getSectionMeaningGuide(payload.preset).map((g) => `- ${g}`));
  return raw.flatMap((line) => wrapTextLines(line, 92));
}
function assemblePdf(objects: readonly Uint8Array[]): Uint8Array {
  const chunks: Uint8Array[] = [ascii("%PDF-1.4\n")]; const offsets: number[] = [0]; let cursor = chunks[0]?.byteLength ?? 0;
  for (let i = 0; i < objects.length; i += 1) { offsets.push(cursor); const head = ascii(`${i + 1} 0 obj\n`); const body = objects[i] ?? new Uint8Array(0); const tail = ascii("\nendobj\n"); chunks.push(head, body, tail); cursor += head.byteLength + body.byteLength + tail.byteLength; }
  const xref = [`xref\n0 ${objects.length + 1}\n`, "0000000000 65535 f \n", ...offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n \n`), `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF\n`];
  return concatBytes([...chunks, ascii(xref.join(""))]);
}
function buildTextPdf(payload: PdfReportPayload): Uint8Array {
  const entries = [payload.clinicLine ?? "Tara Yantra", payload.title, payload.subtitle].filter((l) => l.trim().length > 0);
  const bodyLines = buildPdfLinesWithGuides(payload);
  const cmds: string[] = ["1 1 1 rg", `0 0 ${A4_W} ${A4_H} re f`, "0.06 0.09 0.16 rg", "BT", "/F1 15 Tf", "48 800 Td", `(${escPdf(entries[0] ?? "Tara Yantra")}) Tj`, "/F1 10.5 Tf", ...entries.slice(1).flatMap((e) => ["0 -15 Td", `(${escPdf(e)}) Tj`]), "ET"];
  if (payload.chart) cmds.push(...pdfVectorChartOps(payload.chart, payload.chartLayout ?? "south"));
  cmds.push("0.06 0.09 0.16 rg", "BT", "/F1 8.5 Tf", `48 ${payload.chart ? 468 : 736} Td`, ...bodyLines.slice(0, 38).map((l, i) => i === 0 ? `(${escPdf(l)}) Tj` : `0 -11 Td (${escPdf(l)}) Tj`));
  if (payload.footer?.trim()) cmds.push(`0 -16 Td (${escPdf(payload.footer)}) Tj`);
  const stream = ascii([...cmds, "ET"].join("\n"));
  return assemblePdf([ascii("<< /Type /Catalog /Pages 2 0 R >>"), ascii("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"), ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`), ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"), concatBytes([ascii(`<< /Length ${stream.byteLength} >>\nstream\n`), stream, ascii("\nendstream")])]);
}
function drawCanvasChart(ctx: CanvasRenderingContext2D, chart: ChartOutput, lang: Language, layout: ChartLayout, ox: number, oy: number, size: number): void {
  const s = size / 400; const ascSign = ascSignOf(chart); const asc = getAscendantGlyph(lang); const ff = fontStack(lang);
  ctx.save(); ctx.translate(ox, oy); ctx.strokeStyle = "rgb(100,116,139)"; ctx.lineWidth = 2;
  if (layout === "north") {
    for (const sl of NORTH_SLOTS) {
      const p0 = sl.pts[0] ?? [0, 0]; ctx.beginPath(); ctx.moveTo(p0[0] * s, p0[1] * s); for (const pt of sl.pts.slice(1)) ctx.lineTo(pt[0] * s, pt[1] * s);
      ctx.closePath(); ctx.fillStyle = "rgb(255,255,255)"; ctx.fill(); ctx.stroke();
      const sIdx = (ascSign + sl.h - 1) % 12; ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `600 15px ${ff}`; ctx.fillText(String(sIdx + 1), sl.sx * s - 6, sl.sy * s);
      if (sl.h === 1) { ctx.fillStyle = "rgb(29,78,216)"; ctx.font = `700 17px ${ff}`; ctx.fillText(asc, sl.cx * s - 12, sl.cy * s - 28 * s); }
      ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `500 15px ${ff}`; chart.grahas.filter((g) => g.signIndex === sIdx).slice(0, 4).forEach((g, i) => ctx.fillText(token(g, lang), sl.cx * s - 16, sl.cy * s - 4 + i * 20));
    }
  } else {
    for (const [sign, r, c] of SOUTH_SLOTS) {
      const x = c * 100 * s; const y = r * 100 * s; const sz = 100 * s;
      ctx.fillStyle = "rgb(255,255,255)"; ctx.fillRect(x, y, sz, sz); ctx.strokeRect(x, y, sz, sz);
      ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `500 15px ${ff}`; ctx.fillText(`H${((sign - ascSign + 12) % 12) + 1} ${SIGN_SHORT[sign] ?? ""}`, x + 10, y + 24);
      if (sign === ascSign) { ctx.fillStyle = "rgb(29,78,216)"; ctx.font = `700 16px ${ff}`; ctx.fillText(asc, x + sz - 42, y + 24); }
      ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `500 16px ${ff}`; chart.grahas.filter((g) => g.signIndex === sign).slice(0, 6).forEach((g, i) => ctx.fillText(token(g, lang), x + (i < 4 ? 12 : sz / 2 + 4), y + 52 + (i % 4) * 22));
    }
  }
  ctx.restore();
}
function renderCanvasJpeg(payload: PdfReportPayload): Uint8Array | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas"); canvas.width = CW; canvas.height = CH; const ctx = canvas.getContext("2d"); if (!ctx) return null;
  const ff = fontStack(payload.language); ctx.fillStyle = "rgb(255,255,255)"; ctx.fillRect(0, 0, CW, CH); ctx.fillStyle = "rgb(29,78,216)"; ctx.fillRect(0, 0, CW, 14);
  ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `700 38px ${ff}`; ctx.fillText(payload.clinicLine || "Tara Yantra", 68, 98); ctx.font = `700 28px ${ff}`; ctx.fillText(payload.title, 68, 148);
  ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `500 20px ${ff}`; ctx.fillText(payload.subtitle, 68, 184);
  let y = 236; if (payload.chart) { drawCanvasChart(ctx, payload.chart, payload.language, payload.chartLayout ?? "south", 340, 212, 540); y = 790; }
  ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `400 18px ${ff}`;
  for (const line of buildPdfLinesWithGuides(payload).slice(0, payload.chart ? 36 : 56)) { ctx.fillText(line, 68, y); y += 25; }
  if (payload.footer?.trim()) { ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `400 16px ${ff}`; ctx.fillText(payload.footer, 68, CH - 52); }
  const url = canvas.toDataURL("image/jpeg", 0.92); const comma = url.indexOf(","); return comma < 0 ? null : base64ToBytes(url.slice(comma + 1));
}
export function buildPdfDocument(payload: PdfReportPayload): Uint8Array {
  const jpeg = renderCanvasJpeg(payload); if (!jpeg) return buildTextPdf(payload);
  const drawCmd = ascii(`q ${A4_W} 0 0 ${A4_H} 0 0 cm /Im0 Do Q`);
  return assemblePdf([ascii("<< /Type /Catalog /Pages 2 0 R >>"), ascii("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"), ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`), concatBytes([ascii(`<< /Type /XObject /Subtype /Image /Width ${CW} /Height ${CH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.byteLength} >>\nstream\n`), jpeg, ascii("\nendstream")]), concatBytes([ascii(`<< /Length ${drawCmd.byteLength} >>\nstream\n`), drawCmd, ascii("\nendstream")])]);
}
export function chartToPdfLines(chart: ChartOutput | undefined, summary: string, lang: Language = "en", aiSummary?: string | null, preset: PdfPresetKey = "single_kundali", aiConfigured?: boolean, customRemedyNote?: string | null): readonly string[] {
  const lines: string[] = summary ? [formatIsoDatesInText(summary)] : [];
  if (chart) {
    const d = buildDossierSections(chart, lang);
    lines.push(`DOB: ${formatDDMMYYYY(chart.input.birthDateIso)} ${chart.input.birthTimeLocal} | ${chart.input.placeLabel}`, `Dasha Balance: ${d.dashaBalance} | Active: ${formatIsoDatesInText(d.dashaActive)}`, `Numerology: ${d.numerology} | SAV: ${d.savBindus.map((b, i) => `H${i + 1}:${b}`).join(" ")}`, ...d.planetaryRows.map((r) => `${r.graha}: ${r.signDeg} | H${r.house} | ${r.nakPada} (${r.status})`), ...d.yogas.slice(0, 2).map((y) => `Yoga/Dosha: ${y}`), `Remedy Guardrail: ${d.remedyNote}`);
  }
  const remedy = (customRemedyNote ?? "").trim();
  if (remedy) lines.push(`${translate("print.customRemedyHeading", lang)}: ${formatIsoDatesInText(remedy)}`);
  const isConf = aiConfigured ?? Boolean(aiSummary && aiSummary.trim().length > 0);
  if (hasConfiguredAiSummary(aiSummary, isConf)) lines.push(`${translate("print.aiSummaryHeading", lang)}: ${formatIsoDatesInText(resolvePdfAiSummaryText(aiSummary, isConf))}`);
  return [...lines, `${translate("ai.whatEachSectionMeans", lang)}:`, ...getSectionMeaningGuide(preset).map((g) => `- ${g}`)];
}
export function downloadReportPdf(payload: PdfReportPayload): boolean {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return false;
  const bytes = buildPdfDocument(payload); const copy = new Uint8Array(bytes.byteLength); copy.set(bytes);
  const objectUrl = URL.createObjectURL(new Blob([copy], { type: "application/pdf" }));
  const link = document.createElement("a"); link.href = objectUrl; link.download = sanitizePdfFilename(payload.title); link.rel = "noopener";
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000); return true;
}
