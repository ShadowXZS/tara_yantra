/** Deterministic consultation export bundle builder, normalizer & zero-leak validator. */
import { buildDossierSections } from "../print/pdfExport";
import { computeGocharaPositions, deriveBidirectionalImpacts, deriveFamilyLoShuCoverage, deriveHouseCrossChecks, type ActiveClientProfile, type KutumbaMemberRecord } from "../state/consultationStore";
import { computeActiveDashaInfo, getTransitStateAt, isValidIsoDate } from "../state/timeTravel";
import type { ChartOutput, GrahaId, HouseCusp, Language, VargaSummary } from "../types/contracts";
import { formatDDMMYYYY } from "../utils/dateFormat";

export interface ExportClientRecord {
  readonly fullName: string; readonly gender?: string;
  readonly birthDateIso: string; readonly dobDisplay: string; readonly birthTimeLocal: string;
  readonly timezoneOffsetMinutes: number; readonly placeLabel: string;
  readonly latitudeDeg: number; readonly longitudeDeg: number;
  readonly birthTimeApproximate: boolean; readonly currentLocation: string;
  readonly activeGemstone: string; readonly language: Language;
}
export interface ExportChartSection {
  readonly chartId: string; readonly ascendantDeg: number; readonly ayanamshaDeg: number;
  readonly lagnaSignIndex: number; readonly lagnaSign: string; readonly lagnaDegreeInSign: number;
  readonly moonSignIndex: number | null; readonly moonSign: string | null;
  readonly moonNakshatraIndex: number | null; readonly moonNakshatra: string | null; readonly moonPada: number | null;
  readonly badge: ChartOutput["badge"];
  readonly longitudes: ReadonlyArray<{
    readonly graha: GrahaId; readonly longitudeDeg: number; readonly signIndex: number; readonly sign: string;
    readonly degreeInSign: number; readonly nakshatraIndex: number; readonly nakshatra: string; readonly pada: number;
    readonly houseNumber: number; readonly speedDegPerDay: number; readonly isRetrograde: boolean; readonly isCombust: boolean;
  }>;
  readonly cusps: readonly HouseCusp[]; readonly vargas: readonly VargaSummary[];
  readonly sandhiAlerts: ChartOutput["sandhiAlerts"]; readonly nodeMotionFlags: ChartOutput["nodeMotionFlags"];
  readonly remedyGuardrails: ChartOutput["remedyGuardrails"];
}
export interface ExportClientLike extends Partial<ActiveClientProfile> {
  readonly displayName?: string; readonly clientId?: string; readonly dob?: string; readonly dateOfBirth?: string;
  readonly tob?: string; readonly timeOfBirth?: string; readonly place?: string; readonly city?: string;
  readonly birthPlace?: string; readonly lat?: number | string; readonly latitude?: number | string;
  readonly lon?: number | string; readonly lng?: number | string; readonly longitude?: number | string;
  readonly tzOffset?: number | string; readonly tzOffsetMinutes?: number | string;
}
export interface ExportBundleInput {
  readonly chart?: ChartOutput | null;
  readonly client?: ExportClientLike | null; readonly activeClient?: ExportClientLike | null;
  readonly dasha?: unknown; readonly dashas?: unknown; readonly houses?: unknown;
  readonly transits?: unknown; readonly savAndYogas?: unknown; readonly numerology?: unknown;
  readonly kutumba?: unknown; readonly kutumbaMembers?: readonly KutumbaMemberRecord[];
  readonly milanMatches?: readonly unknown[]; readonly activeDate?: string;
  readonly currentLocation?: string; readonly activeGemstone?: string;
  readonly language?: Language; readonly [key: string]: unknown;
}
export interface ExportBundlePayload {
  readonly schemaVersion: "1.0"; readonly evaluationDate: string; readonly language: Language;
  readonly client: ExportClientRecord; readonly chart: ExportChartSection | null;
  readonly dashas: Record<string, unknown>; readonly transits: Record<string, unknown>;
  readonly savAndYogas: Record<string, unknown>; readonly numerology: Record<string, unknown>;
  readonly kutumba: Record<string, unknown>; readonly milanMatches: readonly unknown[];
  readonly houses?: unknown;
}
export type ExportBundleResult =
  | { readonly ok: true; readonly bundle: ExportBundlePayload; readonly json: string; readonly warnings: readonly string[] }
  | { readonly ok: false; readonly missingFields: readonly string[]; readonly reason: string; readonly issues: readonly string[] };

const SECRET_KEY_RE = /^(api[_-]?key|authorization|auth[_-]?token|access[_-]?token|secret|password|keyhint)$/i;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/; const DMY_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const TIME_RE = /^\d{2}:\d{2}(?::\d{2})?$/;
const LO_SHU_PLANES: ReadonlyArray<readonly [string, readonly [number, number, number]]> = [
  ["4-9-2", [4, 9, 2]], ["3-5-7", [3, 5, 7]], ["8-1-6", [8, 1, 6]], ["4-3-8", [4, 3, 8]],
  ["9-5-1", [9, 5, 1]], ["2-7-6", [2, 7, 6]], ["4-5-6", [4, 5, 6]], ["2-5-8", [2, 5, 8]],
];
const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const NAKSHATRAS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"] as const;
const normDeg = (d: number): number => ((d % 360) + 360) % 360;
const TOAST_MSGS: Readonly<Record<Language, { readonly ok: string; readonly warn: string; readonly missing: string; readonly leak: string }>> = {
  en: { ok: "Verified JSON & master prompt copied.", warn: "Cannot copy incomplete export. Missing:", missing: "Add required birth details before copying:", leak: "Export blocked by payload validation:" },
  kn: { ok: "ಪರಿಶೀಲಿಸಿದ JSON ಮತ್ತು ಪ್ರಾಂಪ್ಟ್ ನಕಲಿಸಲಾಗಿದೆ.", warn: "ಅಪೂರ್ಣ ರಫ್ತು ನಕಲಿಸಲು ಸಾಧ್ಯವಿಲ್ಲ. ಕೊರತೆ:", missing: "ನಕಲಿಸುವ ಮೊದಲು ಅಗತ್ಯ ಜನನ ವಿವರಗಳನ್ನು ಸೇರಿಸಿ:", leak: "ಪೇಲೋಡ್ ಪರಿಶೀಲನೆಯಿಂದ ರಫ್ತು ತಡೆಯಲಾಗಿದೆ:" },
  hi: { ok: "सत्यापित JSON और प्रॉम्प्ट कॉपी किए गए।", warn: "अपूर्ण निर्यात कॉपी नहीं किया जा सकता। अभाव:", missing: "कॉपी करने से पहले आवश्यक जन्म विवरण जोड़ें:", leak: "पेलोड सत्यापन द्वारा निर्यात रोका गया:" },
};
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const dSum = (s: string): number => s.replace(/\D/g, "").split("").reduce((a, c) => a + Number(c), 0);
const reduceRoot = (n: number): number => { let v = Math.abs(Math.trunc(n)); while (v > 9) v = dSum(String(v)); return v; };
const asCleanObj = (v: unknown): Record<string, unknown> => (isRec(v) ? (stripSecrets(v) as Record<string, unknown>) : {});
const strTrim = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const finNum = (v: unknown): number | null => typeof v === "number" && Number.isFinite(v) ? v : (typeof v === "string" && v.trim() && Number.isFinite(Number(v.trim())) ? Number(v.trim()) : null);
const normalizeDate = (raw: string): string => { const s = raw.trim(); const dmy = DMY_RE.exec(s); return DATE_RE.test(s) ? s : (dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : s); };
const pickStr = (sources: readonly unknown[], keys: readonly string[]): string => { for (const src of sources) if (isRec(src)) for (const k of keys) { const v = strTrim(src[k]); if (v) return v; } return ""; };
const pickNum = (sources: readonly unknown[], keys: readonly string[]): number | null => { for (const src of sources) if (isRec(src)) for (const k of keys) { const v = finNum(src[k]); if (v !== null) return v; } return null; };
export function stripSecrets(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map((item) => stripSecrets(item, depth + 1));
  if (typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) if (!SECRET_KEY_RE.test(k) && v !== undefined) out[k] = stripSecrets(v, depth + 1);
  return out;
}
function resolveClient(input: ExportBundleInput, lang: Language): { readonly client: ExportClientRecord | null; readonly missing: readonly string[] } {
  const sources: readonly unknown[] = [input.client, input.activeClient, input.chart?.input, input];
  const birthDateIso = normalizeDate(pickStr(sources, ["birthDateIso", "dob", "dateOfBirth"]));
  const birthTimeLocal = pickStr(sources, ["birthTimeLocal", "tob", "timeOfBirth"]);
  const placeLabel = pickStr(sources, ["placeLabel", "place", "birthPlace", "city"]);
  const latitudeDeg = pickNum(sources, ["latitudeDeg", "lat", "latitude"]);
  const longitudeDeg = pickNum(sources, ["longitudeDeg", "lon", "lng", "longitude"]);
  const tz = pickNum(sources, ["timezoneOffsetMinutes", "tzOffsetMinutes", "tzOffset"]) ?? 330;
  const missing: string[] = [];
  if (!DATE_RE.test(birthDateIso) || !isValidIsoDate(birthDateIso)) missing.push("birthDateIso");
  if (!TIME_RE.test(birthTimeLocal)) missing.push("birthTimeLocal");
  if (!placeLabel) missing.push("placeLabel");
  if (latitudeDeg === null) missing.push("latitudeDeg");
  if (longitudeDeg === null) missing.push("longitudeDeg");
  if (missing.length > 0 || latitudeDeg === null || longitudeDeg === null) return { client: null, missing };
  const fullName = pickStr(sources, ["fullName", "displayName", "clientId"]) || "Client";
  const gender = pickStr(sources, ["gender"]);
  const approx = Boolean(input.client?.birthTimeApproximate ?? input.activeClient?.birthTimeApproximate ?? input.chart?.input?.birthTimeApproximate);
  return {
    missing: [],
    client: {
      fullName, ...(gender ? { gender } : {}), birthDateIso, dobDisplay: formatDDMMYYYY(birthDateIso), birthTimeLocal, timezoneOffsetMinutes: tz,
      placeLabel, latitudeDeg, longitudeDeg, birthTimeApproximate: approx,
      currentLocation: strTrim(input.currentLocation) || `${placeLabel} (${latitudeDeg.toFixed(4)}, ${longitudeDeg.toFixed(4)})`,
      activeGemstone: strTrim(input.activeGemstone) || "None", language: lang,
    },
  };
}
function buildChartSection(chart: ChartOutput | null | undefined): ExportChartSection | null {
  if (!chart) return null;
  const ascIdx = Math.floor(normDeg(chart.ascendantDeg) / 30); const moon = chart.grahas.find((g) => g.graha === "Moon");
  return {
    chartId: chart.chartId, ascendantDeg: chart.ascendantDeg, ayanamshaDeg: chart.ayanamshaDeg,
    lagnaSignIndex: ascIdx, lagnaSign: RASHIS[ascIdx] ?? "Aries", lagnaDegreeInSign: Number((normDeg(chart.ascendantDeg) % 30).toFixed(2)),
    moonSignIndex: moon?.signIndex ?? null, moonSign: moon ? (RASHIS[moon.signIndex] ?? null) : null,
    moonNakshatraIndex: moon?.nakshatraIndex ?? null, moonNakshatra: moon ? (NAKSHATRAS[moon.nakshatraIndex] ?? null) : null, moonPada: moon?.pada ?? null, badge: chart.badge,
    longitudes: chart.grahas.map((g) => ({ graha: g.graha, longitudeDeg: g.longitudeDeg, signIndex: g.signIndex, sign: RASHIS[g.signIndex] ?? "Aries", degreeInSign: g.degreeInSign, nakshatraIndex: g.nakshatraIndex, nakshatra: NAKSHATRAS[g.nakshatraIndex] ?? "Ashwini", pada: g.pada, houseNumber: g.houseNumber, speedDegPerDay: g.speedDegPerDay, isRetrograde: g.isRetrograde, isCombust: g.isCombust })),
    cusps: chart.houses.map((h) => ({ houseNumber: h.houseNumber, longitudeDeg: h.longitudeDeg, signIndex: h.signIndex })),
    vargas: chart.vargas.map((v) => ({ varga: v.varga, ascendantSignIndex: v.ascendantSignIndex, grahaSigns: v.grahaSigns.map((gs) => ({ graha: gs.graha, signIndex: gs.signIndex })) })),
    sandhiAlerts: chart.sandhiAlerts, nodeMotionFlags: chart.nodeMotionFlags, remedyGuardrails: chart.remedyGuardrails,
  };
}
function buildNumerologySection(client: ExportClientRecord, evalDate: string, override: unknown): Record<string, unknown> {
  const m = DATE_RE.exec(client.birthDateIso); const em = DATE_RE.exec(evalDate);
  const day = m ? Number(m[3]) : 1; const mon = m ? Number(m[2]) : 1; const yr = m ? Number(m[1]) : 2000;
  const rawTotal = m ? dSum(`${m[1]}${m[2]}${m[3]}`) : 0;
  const masters = [day, rawTotal].filter((n) => n === 11 || n === 22 || n === 33);
  const kuaRaw = client.gender === "Female" ? reduceRoot(4 + reduceRoot(yr)) : reduceRoot(Math.max(1, 11 - reduceRoot(yr)));
  const kua = kuaRaw === 5 ? (client.gender === "Female" ? 8 : 2) : kuaRaw;
  const py = em ? reduceRoot(day + mon + dSum(em[1] ?? "2026")) : 1;
  const pm = em ? reduceRoot(py + Number(em[2])) : 1; const pd = em ? reduceRoot(pm + Number(em[3])) : 1;
  const counts = Array<number>(9).fill(0);
  for (const ch of client.birthDateIso.replace(/\D/g, "")) { const d = Number(ch); if (d >= 1 && d <= 9) counts[d - 1] = (counts[d - 1] ?? 0) + 1; }
  const completedPlanes = LO_SHU_PLANES.filter(([, ds]) => ds.every((d) => (counts[d - 1] ?? 0) > 0)).map(([id]) => id);
  const missingDigits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => (counts[d - 1] ?? 0) === 0);
  return { mulank: reduceRoot(day), bhagyank: reduceRoot(rawTotal), masterNumbers: masters, kua, personalYear: py, personalMonth: pm, personalDay: pd, loShuCounts: counts, completedPlanes, missingDigits, ...asCleanObj(override) };
}
function buildDashaAndSav(client: ExportClientRecord, chart: ChartOutput | null | undefined, evalDate: string, lang: Language, input: ExportBundleInput) {
  const moonLon = chart?.grahas.find((g) => g.graha === "Moon")?.longitudeDeg;
  const active = computeActiveDashaInfo(client.birthDateIso, moonLon, evalDate);
  const dossier = chart ? buildDossierSections(chart, lang) : null;
  const dashas: Record<string, unknown> = { ...(active ? { md: active.md, ad: active.ad, pd: active.pd, label: active.label, nextChangeDateIso: active.nextChangeDateIso, nextChangeLabel: active.nextChangeLabel } : {}), ...(dossier ? { birthBalance: dossier.dashaBalance, activeSummary: dossier.dashaActive } : {}), ...asCleanObj(input.dasha), ...asCleanObj(input.dashas) };
  const savBindus = dossier?.savBindus ?? [];
  const savAndYogas: Record<string, unknown> = { savBindus, totalBindus: savBindus.reduce((a, b) => a + b, 0), yogas: dossier?.yogas ?? [], ...(dossier ? { remedyNote: dossier.remedyNote } : {}), ...asCleanObj(input.savAndYogas) };
  return { dashas, savAndYogas };
}
function buildKutumbaSection(client: ExportClientRecord, evalDate: string, input: ExportBundleInput): Record<string, unknown> {
  const members = input.kutumbaMembers ?? [];
  const sanitizedMembers = members.map((m) => ({ memberId: m.memberId, name: m.name, role: m.role, birthDateIso: m.birthDateIso, tobUnknown: m.tobUnknown, placeLabel: m.placeLabel, fallbackNakshatra: m.fallbackNakshatra, fallbackRashi: m.fallbackRashi }));
  return { memberCount: members.length, members: sanitizedMembers, familyLoShuCoverage: deriveFamilyLoShuCoverage(members, client.birthDateIso), bidirectionalImpacts: deriveBidirectionalImpacts(members, evalDate), houseCrossChecks: deriveHouseCrossChecks(members), ...asCleanObj(input.kutumba) };
}
function scanLeaks(json: string): readonly string[] {
  const issues: string[] = [];
  if (/"client"\s*:\s*null\b/.test(json)) issues.push('Payload contains "client": null');
  if (/not provided/i.test(json)) issues.push('Payload contains "Not provided" placeholder');
  if (json.includes("{{") || json.includes("}}")) issues.push("Payload contains unresolved {{...}} token");
  return issues;
}
export function getExportToastMessage(res: ExportBundleResult, lang: Language = "en"): string {
  const t = TOAST_MSGS[lang];
  return res.ok ? t.ok : res.missingFields.length > 0 ? `${t.warn} ${res.missingFields.join(", ")}` : `${t.leak} ${res.issues.join("; ")}`;
}
export function getExportPreviewFallback(res: Extract<ExportBundleResult, { readonly ok: false }>, lang: Language = "en"): string {
  const t = TOAST_MSGS[lang];
  return res.missingFields.length > 0 ? `${t.missing} ${res.missingFields.join(", ")}` : `${t.leak} ${res.issues.join("; ")}`;
}
/** Builds and strictly validates the active consultation export bundle. */
export function buildExportBundle(input: ExportBundleInput | null | undefined, activeDate?: string, lang?: Language): ExportBundleResult {
  if (!input) return { ok: false, missingFields: ["client", "birthDateIso", "birthTimeLocal", "placeLabel", "latitudeDeg", "longitudeDeg"], reason: "No active client data available.", issues: ["Missing export input"] };
  const resolvedLang: Language = lang ?? input.language ?? input.chart?.input?.language ?? "en";
  const evalDate = strTrim(activeDate) || strTrim(input.activeDate) || new Date().toISOString().slice(0, 10);
  const { client, missing } = resolveClient(input, resolvedLang);
  if (!client) return { ok: false, missingFields: missing, reason: `Missing required client fields: ${missing.join(", ")}`, issues: missing.map((f) => `Missing ${f}`) };
  const { dashas, savAndYogas } = buildDashaAndSav(client, input.chart, evalDate, resolvedLang, input);
  const chartSec = buildChartSection(input.chart); const refSign = chartSec ? (client.birthTimeApproximate ? (chartSec.moonSignIndex ?? chartSec.lagnaSignIndex) : chartSec.lagnaSignIndex) : 0;
  const gochara = computeGocharaPositions(evalDate, refSign).map((g) => ({ graha: g.graha, signIndex: g.signIndex, sign: RASHIS[g.signIndex] ?? "Aries", degreeInSign: Number(g.degreeInSign.toFixed(2)), houseNumber: g.houseNumber, isRetrograde: g.isRetrograde }));
  const transits: Record<string, unknown> = { cursorDateIso: evalDate, cursorDateDisplay: formatDDMMYYYY(evalDate), saturn: getTransitStateAt("Saturn", evalDate), jupiter: getTransitStateAt("Jupiter", evalDate), gochara, ...asCleanObj(input.transits) };
  const milanRaw = Array.isArray(input.milanMatches) ? (stripSecrets(input.milanMatches) as readonly unknown[]) : [];
  const bundle: ExportBundlePayload = {
    schemaVersion: "1.0", evaluationDate: evalDate, language: resolvedLang, client, chart: chartSec,
    dashas, transits, savAndYogas, numerology: buildNumerologySection(client, evalDate, input.numerology),
    kutumba: buildKutumbaSection(client, evalDate, input), milanMatches: milanRaw, ...(input.houses !== undefined ? { houses: stripSecrets(input.houses) } : {}),
  };
  const json = JSON.stringify(bundle, null, 2);
  const issues = scanLeaks(json);
  if (issues.length > 0) return { ok: false, missingFields: [], reason: issues.join("; "), issues };
  return { ok: true, bundle, json, warnings: bundle.chart ? [] : ["Chart longitudes not computed yet."] };
}