/**
 * Pure-browser, offline-first A4 PDF 1.4 exporter.
 * Uses native HTML5 Canvas text shaping (`Inter`, `Noto Sans Kannada`,
 * `Noto Sans Devanagari`) when available for accurate Indic conjunct rendering,
 * and falls back cleanly to a valid structured PDF 1.4 text document in SSR/tests.
 */
import type { ChartOutput, Language } from "../types/contracts";

export interface PdfReportPayload {
  readonly title: string;
  readonly subtitle: string;
  readonly language: Language;
  readonly clinicLine?: string;
  readonly lines: readonly string[];
  readonly footer?: string;
}

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const CANVAS_W = 1240;
const CANVAS_H = 1754;

export function sanitizePdfFilename(rawTitle: string): string {
  const clean = rawTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return `${clean || "tara-yantra-report"}.pdf`;
}

function escapePdfText(value: string): string {
  return value
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .slice(0, 110);
}

function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    out[i] = text.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function base64ToBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function assemblePdf(objects: readonly Uint8Array[]): Uint8Array {
  const chunks: Uint8Array[] = [asciiBytes("%PDF-1.4\n")];
  const offsets: number[] = [0];
  let cursor = chunks[0]?.byteLength ?? 0;
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(cursor);
    const head = asciiBytes(`${i + 1} 0 obj\n`);
    const body = objects[i] ?? new Uint8Array(0);
    const tail = asciiBytes("\nendobj\n");
    chunks.push(head, body, tail);
    cursor += head.byteLength + body.byteLength + tail.byteLength;
  }
  const xrefStart = cursor;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n`, "0000000000 65535 f \n"];
  for (let i = 1; i <= objects.length; i += 1) {
    xrefLines.push(`${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`);
  }
  xrefLines.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);
  chunks.push(asciiBytes(xrefLines.join("")));
  return concatBytes(chunks);
}

function buildTextPdf(payload: PdfReportPayload): Uint8Array {
  const entries = [
    payload.clinicLine ?? "Tara Yantra",
    payload.title,
    payload.subtitle,
    ...payload.lines,
    payload.footer ?? "Offline local-first report",
  ].filter((line) => line.trim().length > 0);
  const cmds: string[] = ["BT", "/F1 16 Tf", "50 790 Td", `(${escapePdfText(entries[0] ?? "Tara Yantra")}) Tj`];
  cmds.push("/F1 11 Tf");
  for (let i = 1; i < Math.min(entries.length, 44); i += 1) {
    cmds.push("0 -16 Td", `(${escapePdfText(entries[i] ?? "")}) Tj`);
  }
  cmds.push("ET");
  const stream = asciiBytes(cmds.join("\n"));
  const objects: Uint8Array[] = [
    asciiBytes("<< /Type /Catalog /Pages 2 0 R >>"),
    asciiBytes("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    asciiBytes(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT} ${A4_HEIGHT_PT}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`),
    asciiBytes("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"),
    concatBytes([asciiBytes(`<< /Length ${stream.byteLength} >>\nstream\n`), stream, asciiBytes("\nendstream")]),
  ];
  return assemblePdf(objects);
}

function buildImagePdf(jpegBytes: Uint8Array): Uint8Array {
  const drawCmd = asciiBytes(`q ${A4_WIDTH_PT} 0 0 ${A4_HEIGHT_PT} 0 0 cm /Im0 Do Q`);
  const objects: Uint8Array[] = [
    asciiBytes("<< /Type /Catalog /Pages 2 0 R >>"),
    asciiBytes("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    asciiBytes(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT} ${A4_HEIGHT_PT}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`),
    concatBytes([
      asciiBytes(`<< /Type /XObject /Subtype /Image /Width ${CANVAS_W} /Height ${CANVAS_H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.byteLength} >>\nstream\n`),
      jpegBytes,
      asciiBytes("\nendstream"),
    ]),
    concatBytes([asciiBytes(`<< /Length ${drawCmd.byteLength} >>\nstream\n`), drawCmd, asciiBytes("\nendstream")]),
  ];
  return assemblePdf(objects);
}

function fontStackForLanguage(language: Language): string {
  if (language === "kn") return "'Noto Sans Kannada', 'Inter', system-ui, sans-serif";
  if (language === "hi") return "'Noto Sans Devanagari', 'Inter', system-ui, sans-serif";
  return "'Inter', 'Noto Sans Kannada', 'Noto Sans Devanagari', system-ui, sans-serif";
}

function drawPdfHeader(ctx: CanvasRenderingContext2D, payload: PdfReportPayload, family: string): void {
  ctx.fillStyle = "rgb(255, 255, 255)"; ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = "rgb(29, 78, 216)"; ctx.fillRect(0, 0, CANVAS_W, 14);
  ctx.fillStyle = "rgb(15, 23, 42)"; ctx.font = `700 42px ${family}`;
  ctx.fillText(payload.clinicLine || "Tara Yantra", 72, 108);
  ctx.font = `700 32px ${family}`; ctx.fillText(payload.title, 72, 168);
  ctx.fillStyle = "rgb(71, 85, 105)"; ctx.font = `500 22px ${family}`;
  ctx.fillText(payload.subtitle, 72, 206);
  ctx.strokeStyle = "rgb(203, 213, 225)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(72, 234); ctx.lineTo(CANVAS_W - 72, 234); ctx.stroke();
}

function renderCanvasJpeg(payload: PdfReportPayload): Uint8Array | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W; canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const family = fontStackForLanguage(payload.language);
  drawPdfHeader(ctx, payload, family);
  ctx.fillStyle = "rgb(15, 23, 42)"; ctx.font = `400 23px ${family}`;
  let y = 286;
  for (const line of payload.lines.slice(0, 34)) { ctx.fillText(line.slice(0, 88), 72, y); y += 38; }
  ctx.fillStyle = "rgb(71, 85, 105)"; ctx.font = `400 18px ${family}`;
  ctx.fillText(payload.footer ?? "Tara Yantra — 100% offline client-side report", 72, CANVAS_H - 64);
  const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
  const comma = dataUrl.indexOf(",");
  return comma < 0 ? null : base64ToBytes(dataUrl.slice(comma + 1));
}

export function buildPdfDocument(payload: PdfReportPayload): Uint8Array {
  const jpeg = renderCanvasJpeg(payload);
  return jpeg ? buildImagePdf(jpeg) : buildTextPdf(payload);
}

export function chartToPdfLines(chart: ChartOutput | undefined, summary: string): readonly string[] {
  const lines: string[] = summary ? [summary] : [];
  if (!chart) return lines;
  lines.push(`Date of Birth: ${chart.input.birthDateIso}   Time: ${chart.input.birthTimeLocal}`);
  lines.push(`Place: ${chart.input.placeLabel} (${chart.input.latitudeDeg.toFixed(4)}, ${chart.input.longitudeDeg.toFixed(4)})`);
  lines.push(`Ascendant: ${(chart.ascendantDeg % 30).toFixed(2)} deg`);
  for (const g of chart.grahas) {
    lines.push(`${g.graha}: ${g.degreeInSign.toFixed(2)} deg  |  House ${g.houseNumber}${g.isRetrograde ? " (R)" : ""}${g.isCombust ? " (C)" : ""}`);
  }
  return lines;
}

export function downloadReportPdf(payload: PdfReportPayload): boolean {
  if (typeof document === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return false;
  }
  const bytes = buildPdfDocument(payload);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: "application/pdf" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = sanitizePdfFilename(payload.title);
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return true;
}
