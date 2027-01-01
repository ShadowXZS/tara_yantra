/** Shared Match Sheet & Muhurta Slip preview/PDF resolvers, readiness & Canvas renderers. */
import { getGrahaName, translate } from "../i18n/i18n";
import { loadPersistedMilanState } from "../state/consultationStore";
import type { StorageLike } from "../storage/localPrefs";
import type { ChartOutput, GrahaId, Language } from "../types/contracts";
import { MAX_TIMELINE_ISO_DATE, MIN_TIMELINE_ISO_DATE, clampTimelineIsoDate, formatDDMMYYYY, formatIsoDatesInText, getLocalTodayIso } from "../utils/dateFormat";

export type PresetKind = "single_kundali" | "vivaha_milan" | "muhurta_slip";
export interface MatchSummaryRow { readonly factor: string; readonly score: string; readonly status: string; }
export interface MuhurtaSlot { readonly dateIso: string; readonly window: string; readonly taraLabel: string; readonly quality: string; }
export type StoredMuhurtaSlip = MuhurtaSlot;
export const MUHURTA_SLIP_STORAGE_KEY = "taraYantra.v1.selectedMuhurtaSlip" as const;
const ISO_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;
const VIM_ORDER: readonly GrahaId[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"];
const VIM_YRS: readonly number[] = [7, 20, 6, 10, 7, 18, 16, 19, 17];
const MS_PER_YEAR = 365.2425 * 86_400_000;
const RAW_ENGINE_TAG_RE = /swisseph(?:-rs)?(?:\s+v?\d+(?:\.\d+)*)?(?:\s*\([^)]*\))?|\b(?:Sripati(?:\s+Bhava\s+Chalit)?|Moshier|Se1Memory|Whole\s*Sign|Placidus|Drik\s+Ganita|Mean\s*Node|True\s*Node|ephemeris(?:\s+version|\s+file)?)\b|\.se1\b|ಶ್ರೀಪತಿ(?:\s+ಭಾವ\s+ಚಲಿತ)?|ಮೋಶಿಯರ್|ಎಫೆಮೆರಿಸ್|श्रीपति(?:\s+भाव\s+चलित)?|मोशियर|एफेमेरिस/gi;

/** Removes raw engine/ephemeris/house-system metadata tags from exported PDF/print copy. */
export function stripRawEngineMetadata(raw: string): string {
  return raw
    .replace(RAW_ENGINE_TAG_RE, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s*(?:[·•|]\s*){2,}/g, " · ")
    .replace(/^\s*[·•|,:-]+\s*|\s*[·•|,:-]+\s*$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Resolves and clamps the active export target date (`YYYY-MM-DD`) within `[2026-01-01, 2040-12-31]`. */
export function resolveExportTargetDate(explicit?: string, snapshotDate?: string, fallbackDate?: string): string {
  for (const candidate of [explicit, snapshotDate, fallbackDate]) {
    const trimmed = candidate?.trim() ?? "";
    const match = ISO_DAY_RE.exec(trimmed);
    if (match) return clampTimelineIsoDate(`${match[1]}-${match[2]}-${match[3]}`, MIN_TIMELINE_ISO_DATE, MAX_TIMELINE_ISO_DATE);
  }
  return getLocalTodayIso();
}

/** Computes Vimshottari `MD / AD / PD` and birth balance strictly synced to `targetDateIso`. */
export function computeVimshottariMdAdPd(chart: ChartOutput, lang: Language, targetDateIso: string): { readonly balance: string; readonly active: string; readonly md: GrahaId | null; readonly ad: GrahaId | null; readonly pd: GrahaId | null; readonly targetDisplay: string } {
  const targetIso = resolveExportTargetDate(targetDateIso);
  const targetDisplay = formatDDMMYYYY(targetIso);
  const moon = chart.grahas.find((g) => g.graha === "Moon");
  const bm = ISO_DAY_RE.exec(chart.input.birthDateIso.trim());
  const tm = ISO_DAY_RE.exec(targetIso);
  if (!moon || !bm || !tm) return { balance: "—", active: "—", md: null, ad: null, pd: null, targetDisplay };
  const lon = ((moon.longitudeDeg % 360) + 360) % 360;
  const span = 360 / 27; const nak = Math.floor(lon / span); const sIdx = nak % 9;
  const el = (lon - nak * span) / span; const balY = (VIM_YRS[sIdx] ?? 7) * (1 - el);
  const bMs = Date.UTC(Number(bm[1]), Number(bm[2]) - 1, Number(bm[3]));
  const tMs = Math.max(bMs, Date.UTC(Number(tm[1]), Number(tm[2]) - 1, Number(tm[3])));
  const balance = `${getGrahaName(VIM_ORDER[sIdx] ?? "Ketu", lang)} · ${Math.floor(balY)}/${Math.floor((balY % 1) * 12)}`;
  let mdCur = bMs - el * (VIM_YRS[sIdx] ?? 7) * MS_PER_YEAR;
  for (let i = 0; i < 18; i += 1) {
    const mi = (sIdx + i) % 9; const mdDur = (VIM_YRS[mi] ?? 7) * MS_PER_YEAR;
    if (tMs >= mdCur + mdDur) { mdCur += mdDur; continue; }
    let adCur = mdCur;
    for (let j = 0; j < 9; j += 1) {
      const ai = (mi + j) % 9; const adDur = (mdDur * (VIM_YRS[ai] ?? 7)) / 120;
      if (tMs >= adCur + adDur) { adCur += adDur; continue; }
      let pdCur = adCur;
      for (let k = 0; k < 9; k += 1) {
        const pi = (ai + k) % 9; const pdDur = (adDur * (VIM_YRS[pi] ?? 7)) / 120;
        if (tMs < pdCur + pdDur || k === 8) {
          const md = VIM_ORDER[mi] ?? "Ketu"; const ad = VIM_ORDER[ai] ?? "Ketu"; const pd = VIM_ORDER[pi] ?? "Ketu";
          const range = `${formatDDMMYYYY(new Date(Math.max(bMs, pdCur)))} – ${formatDDMMYYYY(new Date(pdCur + pdDur))}`;
          return { balance, active: `${getGrahaName(md, lang)} / ${getGrahaName(ad, lang)} / ${getGrahaName(pd, lang)} (${targetDisplay} · ${range})`, md, ad, pd, targetDisplay };
        }
        pdCur += pdDur;
      }
    }
  }
  return { balance, active: "—", md: null, ad: null, pd: null, targetDisplay };
}

export const saveSelectedMuhurtaSlip = (slip: StoredMuhurtaSlip): void => {
  try { if (typeof localStorage !== "undefined") localStorage.setItem(MUHURTA_SLIP_STORAGE_KEY, JSON.stringify(slip)); } catch { /* Ignore quota errors. */ }
};

export function loadSelectedMuhurtaSlip(): StoredMuhurtaSlip | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw: unknown = JSON.parse(localStorage.getItem(MUHURTA_SLIP_STORAGE_KEY) ?? "null");
    if (typeof raw !== "object" || raw === null) return null;
    const r = raw as Record<string, unknown>;
    return typeof r["dateIso"] === "string" && typeof r["window"] === "string"
      ? { dateIso: r["dateIso"], window: r["window"], taraLabel: String(r["taraLabel"] ?? "—"), quality: String(r["quality"] ?? "—") }
      : null;
  } catch { return null; }
}

export function resolveMatchSummaryRows(lang: Language, explicit?: readonly MatchSummaryRow[], storage?: StorageLike | null, profileId?: string): readonly MatchSummaryRow[] {
  if (explicit !== undefined) return explicit;
  return loadPersistedMilanState(storage, profileId).rankedMatches.map((m) => ({
    factor: `#${m.rank} ${m.candidateName}${m.placeLabel ? ` (${m.placeLabel})` : ""}`,
    score: `${m.ashtakootaScore} / ${m.maxScore} · ${m.dashakootaPassed}/10`,
    status: `${translate("glossary.rajju.label", lang)}: ${m.rajjuSeverity} · ${translate("ui.kujaDosha", lang)}: ${translate(m.kujaCompatible ? "ui.balanced" : "ui.mismatch", lang)} · ${translate("ui.papaSamya", lang)}: ${translate(m.papaBalanced ? "ui.balanced" : "ui.review", lang)} · ${translate("ui.dashaSandhi", lang)}: ${translate(m.dashaSandhiOverlap ? "ui.overlap" : "ui.clear", lang)}`,
  }));
}

export function resolveMuhurtaSlots(explicit?: readonly MuhurtaSlot[]): readonly MuhurtaSlot[] {
  if (explicit !== undefined) return explicit;
  const persisted = loadSelectedMuhurtaSlip();
  return persisted ? [persisted] : [];
}

export function resolveMilanAiSummary(preset: PresetKind, explicitAiSummary?: string | null, storage?: StorageLike | null, profileId?: string): string | null {
  if (explicitAiSummary && explicitAiSummary.trim().length > 0) return explicitAiSummary;
  if (preset !== "vivaha_milan") return explicitAiSummary ?? null;
  const saved = loadPersistedMilanState(storage, profileId).rankedMatches.filter((m) => m.aiSummary && m.aiSummary.trim().length > 0);
  return saved.length > 0 ? saved.map((m) => `${m.candidateName}: ${m.aiSummary}`).join(" | ") : (explicitAiSummary ?? null);
}

export function buildPresetBodyLines(preset: PresetKind, lang: Language, matchRows: readonly MatchSummaryRow[], muhurtaSlots: readonly MuhurtaSlot[]): readonly string[] {
  if (preset === "vivaha_milan") {
    return matchRows.length === 0 ? [translate("print.emptyMilan", lang)] : matchRows.map((r) => `${r.factor} · ${r.score} · ${formatIsoDatesInText(r.status)}`);
  }
  if (preset === "muhurta_slip") {
    return muhurtaSlots.length === 0 ? [translate("print.emptyMuhurta", lang)] : muhurtaSlots.map((s) => `${formatDDMMYYYY(s.dateIso)} · ${s.window} · ${s.taraLabel} · ${s.quality}`);
  }
  return [];
}

function waitForImage(img: HTMLImageElement, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (): void => { if (settled) return; settled = true; clearTimeout(timer); img.removeEventListener("load", onLoad); img.removeEventListener("error", finish); resolve(); };
    const onLoad = (): void => { if (typeof img.decode === "function") void img.decode().catch(() => undefined).finally(finish); else finish(); };
    const timer = setTimeout(finish, timeoutMs);
    if (img.complete) { onLoad(); return; }
    img.addEventListener("load", onLoad, { once: true });
    img.addEventListener("error", finish, { once: true });
  });
}

function waitForLayoutFrames(timeoutMs: number): Promise<void> {
  if (typeof requestAnimationFrame !== "function") return Promise.resolve();
  return Promise.race([
    new Promise<void>((resolve) => { requestAnimationFrame(() => { requestAnimationFrame(() => resolve()); }); }),
    new Promise<void>((resolve) => { setTimeout(resolve, Math.min(timeoutMs, 100)); }),
  ]);
}

export async function waitForPrintReadiness(root?: ParentNode | null, timeoutMs = 1500): Promise<void> {
  if (typeof document === "undefined") return;
  await Promise.resolve();
  const fontsReady = document.fonts?.ready;
  if (fontsReady && typeof fontsReady.then === "function") {
    await Promise.race([fontsReady.then(() => undefined).catch(() => undefined), new Promise<void>((r) => { setTimeout(r, timeoutMs); })]);
  }
  const scope = root ?? document.querySelector(".ty-print-sheet") ?? document;
  const images = Array.from(scope.querySelectorAll("img"));
  if (images.length > 0) await Promise.all(images.map((img) => waitForImage(img, timeoutMs)));
  await waitForLayoutFrames(timeoutMs);
}

export async function withExportingFlag<T>(el: Element | null, fn: () => T | Promise<T>): Promise<T> {
  if (el) el.setAttribute("data-exporting", "true");
  try { return await fn(); } finally { if (el) el.removeAttribute("data-exporting"); }
}

export function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): readonly string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const out: string[] = []; let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (!cur || ctx.measureText(next).width <= maxWidth) cur = next;
    else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  return out;
}

export function findLoadedPreviewLogo(): HTMLImageElement | null {
  if (typeof document === "undefined") return null;
  const img = document.querySelector<HTMLImageElement>(".ty-print-sheet img.ty-print-logo");
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

export interface PresetCanvasInput {
  readonly ctx: CanvasRenderingContext2D; readonly language: Language; readonly preset: PresetKind;
  readonly margin: number; readonly width: number; readonly maxY: number; readonly startY: number;
  readonly fontFamily: string; readonly matchRows?: readonly MatchSummaryRow[]; readonly muhurtaSlots?: readonly MuhurtaSlot[];
  readonly lines: readonly string[];
}

function drawCardRow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, maxY: number, leftHead: string, rightMeta: string, subText: string, ff: string): number {
  ctx.font = `600 16px ${ff}`;
  const rightW = rightMeta ? Math.min(Math.floor(w * 0.45), Math.ceil(ctx.measureText(rightMeta).width) + 28) : 0;
  ctx.font = `600 17px ${ff}`;
  const headLines = wrapCanvasText(ctx, leftHead, Math.max(120, w - 32 - rightW));
  ctx.font = `400 15px ${ff}`;
  const subLines = subText ? wrapCanvasText(ctx, subText, w - 32) : [];
  const bh = 22 + Math.max(1, headLines.length) * 23 + subLines.length * 21;
  if (y + bh > maxY) return y;
  ctx.fillStyle = "rgb(255,255,255)"; ctx.fillRect(x, y, w, bh);
  ctx.strokeStyle = "rgb(203,213,225)"; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, bh);
  ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `600 17px ${ff}`;
  headLines.forEach((l, i) => ctx.fillText(l, x + 16, y + 26 + i * 23));
  if (rightMeta) { ctx.font = `600 16px ${ff}`; ctx.fillText(rightMeta, x + w - 16 - ctx.measureText(rightMeta).width, y + 26); }
  ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `400 15px ${ff}`;
  const subY = y + 26 + Math.max(1, headLines.length) * 23;
  subLines.forEach((l, i) => ctx.fillText(l, x + 16, subY + i * 21));
  return y + bh + 12;
}

export function drawPresetCanvasContent(input: PresetCanvasInput): number {
  const { ctx, language, preset, margin: m, width: w, maxY, fontFamily: ff } = input;
  let y = input.startY;
  if (preset === "vivaha_milan" && input.matchRows !== undefined) {
    if (input.matchRows.length === 0) return drawCardRow(ctx, m, y, w, maxY, translate("print.emptyMilan", language), "", "", ff);
    for (const r of input.matchRows) y = drawCardRow(ctx, m, y, w, maxY, r.factor, r.score, formatIsoDatesInText(r.status), ff);
    return y;
  }
  if (preset === "muhurta_slip" && input.muhurtaSlots !== undefined) {
    if (input.muhurtaSlots.length === 0) return drawCardRow(ctx, m, y, w, maxY, translate("print.emptyMuhurta", language), "", "", ff);
    for (const s of input.muhurtaSlots) y = drawCardRow(ctx, m, y, w, maxY, `${formatDDMMYYYY(s.dateIso)} · ${s.window}`, s.quality, s.taraLabel, ff);
    return y;
  }
  ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `400 16px ${ff}`;
  for (const raw of input.lines) {
    for (const l of wrapCanvasText(ctx, raw, w)) { if (y + 22 > maxY) return y; ctx.fillText(l, m, y); y += 22; }
  }
  return y;
}

export function drawLabeledCanvasBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, maxY: number, heading: string, lines: readonly string[], ff: string): number {
  if (lines.length === 0) return y;
  ctx.font = `400 14px ${ff}`;
  const wrapped = lines.flatMap((l) => wrapCanvasText(ctx, l, w - 28));
  const avail = Math.max(0, Math.floor((maxY - y - 42) / 20));
  const shown = wrapped.slice(0, Math.min(avail, 12));
  if (shown.length === 0) return y;
  const bh = 38 + shown.length * 20;
  ctx.fillStyle = "rgb(248,250,252)"; ctx.fillRect(x, y, w, bh);
  ctx.strokeStyle = "rgb(203,213,225)"; ctx.lineWidth = 1.25; ctx.strokeRect(x, y, w, bh);
  ctx.fillStyle = "rgb(15,23,42)"; ctx.font = `700 15px ${ff}`; ctx.fillText(heading, x + 14, y + 23);
  ctx.fillStyle = "rgb(71,85,105)"; ctx.font = `400 14px ${ff}`;
  shown.forEach((l, i) => ctx.fillText(l, x + 14, y + 45 + i * 20));
  return y + bh + 14;
}
