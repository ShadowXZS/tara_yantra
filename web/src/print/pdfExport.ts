/**
 * Pure-browser, offline-first A4 PDF 1.4 exporter with embedded South/North Indian chart graphics.
 * Preserves `Inter`, `Noto Sans Kannada`, and `Noto Sans Devanagari` shaping on Canvas export,
 * and emits real vector PDF chart geometry in SSR/Node fallback mode.
 */
import { getAscendantGlyph, getRetrogradeGlyph, translate } from "../i18n/i18n";
import type { ChartOutput, GrahaPosition, Language } from "../types/contracts";

export type ChartLayout = "south" | "north";
export interface PdfReportPayload {
  readonly title: string; readonly subtitle: string; readonly language: Language;
  readonly clinicLine?: string; readonly lines: readonly string[]; readonly footer?: string;
  readonly chart?: ChartOutput; readonly chartLayout?: ChartLayout; readonly chartSvg?: string;
}

const A4_W = 595.28; const A4_H = 841.89; const CW = 1240; const CH = 1754;
const SIGN_SHORT = ["Ar", "Ta", "Ge", "Ca", "Le", "Vi", "Li", "Sc", "Sa", "Cp", "Aq", "Pi"] as const;
const SOUTH_SLOTS: ReadonlyArray<readonly [number, number, number]> = [
  [11, 0, 0], [0, 0, 1], [1, 0, 2], [2, 0, 3], [10, 1, 0], [3, 1, 3],
  [9, 2, 0], [4, 2, 3], [8, 3, 0], [7, 3, 1], [6, 3, 2], [5, 3, 3],
];
const NORTH_SLOTS: ReadonlyArray<{ readonly h: number; readonly pts: ReadonlyArray<readonly [number, number]>; readonly cx: number; readonly cy: number; readonly sx: number; readonly sy: number }> = [
  { h: 1, pts: [[200, 0], [300, 100], [200, 200], [100, 100]], cx: 200, cy: 96, sx: 200, sy: 174 },
  { h: 2, pts: [[0, 0], [200, 0], [100, 100]], cx: 100, cy: 40, sx: 100, sy: 84 },
  { h: 3, pts: [[0, 0], [100, 100], [0, 200]], cx: 38, cy: 100, sx: 78, sy: 104 },
  { h: 4, pts: [[0, 200], [100, 100], [200, 200], [100, 300]], cx: 100, cy: 200, sx: 172, sy: 204 },
  { h: 5, pts: [[0, 200], [100, 300], [0, 400]], cx: 38, cy: 300, sx: 78, sy: 304 },
  { h: 6, pts: [[0, 400], [100, 300], [200, 400]], cx: 100, cy: 362, sx: 100, sy: 324 },
  { h: 7, pts: [[100, 300], [200, 200], [300, 300], [200, 400]], cx: 200, cy: 304, sx: 200, sy: 234 },
  { h: 8, pts: [[200, 400], [300, 300], [400, 400]], cx: 300, cy: 362, sx: 300, sy: 324 },
  { h: 9, pts: [[400, 400], [300, 300], [400, 200]], cx: 362, cy: 300, sx: 322, sy: 304 },
  { h: 10, pts: [[200, 200], [300, 100], [400, 200], [300, 300]], cx: 300, cy: 200, sx: 228, sy: 204 },
  { h: 11, pts: [[400, 0], [400, 200], [300, 100]], cx: 362, cy: 100, sx: 322, sy: 104 },
  { h: 12, pts: [[200, 0], [400, 0], [300, 100]], cx: 300, cy: 40, sx: 300, sy: 84 },
];

const escXml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const escPdf = (s: string): string => s.replace(/[^\x20-\x7E]/g, " ").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)").slice(0, 110);
const ascii = (s: string): Uint8Array => Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 0xff);
const ascSignOf = (c: ChartOutput): number => Math.floor((((c.ascendantDeg % 360) + 360) % 360) / 30);
const token = (g: GrahaPosition, lang: Language): string => `${translate(`chart.grahaShort.${g.graha}`, lang)}${g.isRetrograde ? ` ${getRetrogradeGlyph(lang)}` : ""}`;

export function sanitizePdfFilename(rawTitle: string): string {
  const clean = rawTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
  return `${clean || "tara-yantra-report"}.pdf`;
}

function fontStack(language: Language): string {
  if (language === "kn") return "'Noto Sans Kannada', 'Inter', system-ui, sans-serif";
  if (language === "hi") return "'Noto Sans Devanagari', 'Inter', system-ui, sans-serif";
  return "'Inter', 'Noto Sans Kannada', 'Noto Sans Devanagari', system-ui, sans-serif";
}

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const chunk of chunks) { out.set(chunk, off); off += chunk.byteLength; }
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  return Uint8Array.from(bin, (_, i) => bin.charCodeAt(i));
}

export function buildChartSvgMarkup(chart: ChartOutput, language: Language, layout: ChartLayout = "south"): string {
  const ascSign = ascSignOf(chart); const asc = escXml(getAscendantGlyph(language));
  const ff = escXml(fontStack(language));
  const header = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400" font-family="${ff}" role="img" aria-label="${layout === "north" ? "North Indian" : "South Indian"} chart">`;
  const bg = `<rect x="0" y="0" width="400" height="400" fill="rgb(255,255,255)" stroke="rgb(148,163,184)" stroke-width="2"/>`;
  if (layout === "north") {
    const polys = NORTH_SLOTS.map((sl) => {
      const sIdx = (ascSign + sl.h - 1) % 12; const gs = chart.grahas.filter((g) => g.signIndex === sIdx);
      const pStr = sl.pts.map(([x, y]) => `${x},${y}`).join(" ");
      const txt = gs.slice(0, 4).map((g, i) => `<text x="${sl.cx}" y="${sl.cy - 8 + i * 13}" text-anchor="middle" font-size="11" fill="rgb(15,23,42)">${escXml(token(g, language))}</text>`).join("");
      const aEl = sl.h === 1 ? `<text x="${sl.cx}" y="${sl.cy - 26}" text-anchor="middle" font-size="12" font-weight="700" fill="rgb(29,78,216)">${asc}</text>` : "";
      return `<polygon points="${pStr}" fill="rgb(255,255,255)" stroke="rgb(100,116,139)" stroke-width="1.2"/><text x="${sl.sx}" y="${sl.sy}" text-anchor="middle" font-size="10" fill="rgb(71,85,105)">${sIdx + 1}</text>${aEl}${txt}`;
    }).join("");
    return `${header}${bg}${polys}</svg>`;
  }
  const cells = SOUTH_SLOTS.map(([sign, r, c]) => {
    const x = c * 100; const y = r * 100; const h = ((sign - ascSign + 12) % 12) + 1;
    const gs = chart.grahas.filter((g) => g.signIndex === sign);
    const aEl = sign === ascSign ? `<text x="${x + 92}" y="${y + 16}" text-anchor="end" font-size="11" font-weight="700" fill="rgb(29,78,216)">${asc}</text>` : "";
    const txt = gs.slice(0, 6).map((g, i) => `<text x="${x + (i < 4 ? 8 : 54)}" y="${y + 34 + (i % 4) * 14}" font-size="10.5" fill="rgb(15,23,42)">${escXml(token(g, language))}</text>`).join("");
    return `<rect x="${x}" y="${y}" width="100" height="100" fill="rgb(255,255,255)" stroke="rgb(100,116,139)" stroke-width="1.2"/><text x="${x + 7}" y="${y + 16}" font-size="10" fill="rgb(71,85,105)">H${h} ${SIGN_SHORT[sign] ?? ""}</text>${aEl}${txt}`;
  }).join("");
  return `${header}${bg}${cells}<rect x="100" y="100" width="200" height="200" fill="rgb(248,250,252)" stroke="rgb(203,213,225)" stroke-width="1"/></svg>`;
}

function pdfVectorChartOps(chart: ChartOutput, layout: ChartLayout): string[] {
  const ox = 160; const oy = 470; const scale = 0.65; const ascSign = ascSignOf(chart);
  const ops: string[] = ["q", "0.75 w", "0.39 0.45 0.55 RG"];
  if (layout === "north") {
    for (const sl of NORTH_SLOTS) {
      const p0 = sl.pts[0] ?? [0, 0];
      ops.push(`${(ox + p0[0] * scale).toFixed(1)} ${(oy + (400 - p0[1]) * scale).toFixed(1)} m`);
      for (const pt of sl.pts.slice(1)) ops.push(`${(ox + pt[0] * scale).toFixed(1)} ${(oy + (400 - pt[1]) * scale).toFixed(1)} l`);
      ops.push("h S");
    }
  } else {
    for (const [sign, r, c] of SOUTH_SLOTS) {
      const x = ox + c * 100 * scale; const y = oy + (3 - r) * 100 * scale; const sz = 100 * scale;
      ops.push(`${x.toFixed(1)} ${y.toFixed(1)} ${sz.toFixed(1)} ${sz.toFixed(1)} re S`);
      const h = ((sign - ascSign + 12) % 12) + 1;
      const gList = chart.grahas.filter((g) => g.signIndex === sign).map((g) => g.graha.slice(0, 2)).join(" ");
      ops.push(`BT /F1 7 Tf ${(x + 4).toFixed(1)} ${(y + sz - 11).toFixed(1)} Td (H${h} ${SIGN_SHORT[sign] ?? ""}${sign === ascSign ? " Asc" : ""}) Tj ET`);
      if (gList) ops.push(`BT /F1 7.5 Tf ${(x + 4).toFixed(1)} ${(y + sz - 24).toFixed(1)} Td (${escPdf(gList)}) Tj ET`);
    }
  }
  ops.push("Q");
  return ops;
}

function assemblePdf(objects: readonly Uint8Array[]): Uint8Array {
  const chunks: Uint8Array[] = [ascii("%PDF-1.4\n")]; const offsets: number[] = [0];
  let cursor = chunks[0]?.byteLength ?? 0;
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(cursor); const head = ascii(`${i + 1} 0 obj\n`); const body = objects[i] ?? new Uint8Array(0); const tail = ascii("\nendobj\n");
    chunks.push(head, body, tail); cursor += head.byteLength + body.byteLength + tail.byteLength;
  }
  const xref = [`xref\n0 ${objects.length + 1}\n`, "0000000000 65535 f \n"];
  for (let i = 1; i <= objects.length; i += 1) xref.push(`${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`);
  xref.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${cursor}\n%%EOF\n`);
  chunks.push(ascii(xref.join("")));
  return concatBytes(chunks);
}

function buildTextPdf(payload: PdfReportPayload): Uint8Array {
  const entries = [payload.clinicLine ?? "Tara Yantra", payload.title, payload.subtitle].filter((l) => l.trim().length > 0);
  const bodyLines = payload.lines.filter((l) => l.trim().length > 0);
  const cmds: string[] = ["BT", "/F1 16 Tf", "50 795 Td", `(${escPdf(entries[0] ?? "Tara Yantra")}) Tj`, "/F1 11 Tf"];
  for (const e of entries.slice(1)) cmds.push("0 -16 Td", `(${escPdf(e)}) Tj`);
  cmds.push("ET");
  if (payload.chart) cmds.push(...pdfVectorChartOps(payload.chart, payload.chartLayout ?? "south"));
  const yStart = payload.chart ? 440 : 730;
  cmds.push("BT", "/F1 10 Tf", `50 ${yStart} Td`);
  for (let i = 0; i < Math.min(bodyLines.length, 28); i += 1) cmds.push(i === 0 ? `(${escPdf(bodyLines[i] ?? "")}) Tj` : `0 -14 Td (${escPdf(bodyLines[i] ?? "")}) Tj`);
  if (payload.footer?.trim()) cmds.push(`0 -24 Td (${escPdf(payload.footer)}) Tj`);
  cmds.push("ET");
  const stream = ascii(cmds.join("\n"));
  return assemblePdf([
    ascii("<< /Type /Catalog /Pages 2 0 R >>"), ascii("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`),
    ascii("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
    concatBytes([ascii(`<< /Length ${stream.byteLength} >>\nstream\n`), stream, ascii("\nendstream")]),
  ]);
}

function drawCanvasChart(ctx: CanvasRenderingContext2D, chart: ChartOutput, lang: Language, layout: ChartLayout, ox: number, oy: number, size: number): void {
  const s = size / 400; const ascSign = ascSignOf(chart); const asc = getAscendantGlyph(lang); const ff = fontStack(lang);
  ctx.save(); ctx.translate(ox, oy); ctx.strokeStyle = "rgb(100,116,139)"; ctx.lineWidth = 2;
  if (layout === "north") {
    for (const sl of NORTH_SLOTS) {
      const p0 = sl.pts[0] ?? [0, 0]; ctx.beginPath(); ctx.moveTo(p0[0] * s, p0[1] * s);
      for (const pt of sl.pts.slice(1)) ctx.lineTo(pt[0] * s, pt[1] * s);
      ctx.closePath(); ctx.fillStyle = "rgb(255,255,255)"; ctx.fill(); ctx.stroke();
      const sIdx = (ascSign + sl.h - 1) % 12; ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `600 15px ${ff}`;
      ctx.fillText(String(sIdx + 1), sl.sx * s - 6, sl.sy * s);
      if (sl.h === 1) { ctx.fillStyle = "rgb(29,78,216)"; ctx.font = `700 17px ${ff}`; ctx.fillText(asc, sl.cx * s - 12, sl.cy * s - 28 * s); }
      ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `500 15px ${ff}`;
      chart.grahas.filter((g) => g.signIndex === sIdx).slice(0, 4).forEach((g, i) => ctx.fillText(token(g, lang), sl.cx * s - 16, sl.cy * s - 4 + i * 20));
    }
  } else {
    for (const [sign, r, c] of SOUTH_SLOTS) {
      const x = c * 100 * s; const y = r * 100 * s; const sz = 100 * s;
      ctx.fillStyle = "rgb(255,255,255)"; ctx.fillRect(x, y, sz, sz); ctx.strokeRect(x, y, sz, sz);
      ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `500 15px ${ff}`; ctx.fillText(`H${((sign - ascSign + 12) % 12) + 1} ${SIGN_SHORT[sign] ?? ""}`, x + 10, y + 24);
      if (sign === ascSign) { ctx.fillStyle = "rgb(29,78,216)"; ctx.font = `700 16px ${ff}`; ctx.fillText(asc, x + sz - 42, y + 24); }
      ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `500 16px ${ff}`;
      chart.grahas.filter((g) => g.signIndex === sign).slice(0, 6).forEach((g, i) => ctx.fillText(token(g, lang), x + (i < 4 ? 12 : sz / 2 + 4), y + 52 + (i % 4) * 22));
    }
  }
  ctx.restore();
}

function renderCanvasJpeg(payload: PdfReportPayload): Uint8Array | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas"); canvas.width = CW; canvas.height = CH;
  const ctx = canvas.getContext("2d"); if (!ctx) return null;
  const ff = fontStack(payload.language);
  ctx.fillStyle = "rgb(255,255,255)"; ctx.fillRect(0, 0, CW, CH);
  ctx.fillStyle = "rgb(29,78,216)"; ctx.fillRect(0, 0, CW, 14);
  ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `700 42px ${ff}`; ctx.fillText(payload.clinicLine || "Tara Yantra", 72, 108);
  ctx.font = `700 32px ${ff}`; ctx.fillText(payload.title, 72, 164);
  ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `500 22px ${ff}`; ctx.fillText(payload.subtitle, 72, 202);
  let y = 264;
  if (payload.chart) { drawCanvasChart(ctx, payload.chart, payload.language, payload.chartLayout ?? "south", 320, 238, 600); y = 890; }
  ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `400 22px ${ff}`;
  for (const line of payload.lines.slice(0, payload.chart ? 20 : 34)) { ctx.fillText(line.slice(0, 88), 72, y); y += 36; }
  if (payload.footer?.trim()) { ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `400 18px ${ff}`; ctx.fillText(payload.footer, 72, CH - 64); }
  const url = canvas.toDataURL("image/jpeg", 0.92); const comma = url.indexOf(",");
  return comma < 0 ? null : base64ToBytes(url.slice(comma + 1));
}

export function buildPdfDocument(payload: PdfReportPayload): Uint8Array {
  const jpeg = renderCanvasJpeg(payload);
  if (!jpeg) return buildTextPdf(payload);
  const drawCmd = ascii(`q ${A4_W} 0 0 ${A4_H} 0 0 cm /Im0 Do Q`);
  return assemblePdf([
    ascii("<< /Type /Catalog /Pages 2 0 R >>"), ascii("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W} ${A4_H}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`),
    concatBytes([ascii(`<< /Type /XObject /Subtype /Image /Width ${CW} /Height ${CH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.byteLength} >>\nstream\n`), jpeg, ascii("\nendstream")]),
    concatBytes([ascii(`<< /Length ${drawCmd.byteLength} >>\nstream\n`), drawCmd, ascii("\nendstream")]),
  ]);
}

export function chartToPdfLines(chart: ChartOutput | undefined, summary: string): readonly string[] {
  const lines: string[] = summary ? [summary] : [];
  if (!chart) return lines;
  lines.push(`Date of Birth: ${chart.input.birthDateIso}   Time: ${chart.input.birthTimeLocal}`);
  lines.push(`Place: ${chart.input.placeLabel} (${chart.input.latitudeDeg.toFixed(4)}, ${chart.input.longitudeDeg.toFixed(4)})`);
  lines.push(`Ascendant: ${(chart.ascendantDeg % 30).toFixed(2)} deg`);
  for (const g of chart.grahas) lines.push(`${g.graha}: ${g.degreeInSign.toFixed(2)} deg  |  House ${g.houseNumber}${g.isRetrograde ? " (R)" : ""}${g.isCombust ? " (C)" : ""}`);
  return lines;
}

export function downloadReportPdf(payload: PdfReportPayload): boolean {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return false;
  const bytes = buildPdfDocument(payload); const copy = new Uint8Array(bytes.byteLength); copy.set(bytes);
  const objectUrl = URL.createObjectURL(new Blob([copy], { type: "application/pdf" }));
  const link = document.createElement("a"); link.href = objectUrl; link.download = sanitizePdfFilename(payload.title); link.rel = "noopener";
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return true;
}
