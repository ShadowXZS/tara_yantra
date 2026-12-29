import { useState, type ChangeEvent } from "react";
import { getKaranaName, getNakshatraName, getRashiName, getTaraName, getTithiName, getVaraName, getYogaName, translate } from "../i18n/i18n";
import { downloadReportPdf, saveSelectedMuhurtaSlip } from "../print/pdfExport";
import type { Language } from "../types/contracts";
import { formatDDMMYYYY } from "../utils/dateFormat";
import { DEFAULT_MUHURTA_BASELINE_ISO, MUHURTA_STEP_DAYS, MUHURTA_YEAR_STEP_DAYS, addUtcDays, createMuhurtaWindow, shiftMuhurtaWindow, type MuhurtaWindowState } from "../utils/muhurtaWindow";
export type RajjuGroup = "Pada" | "Kati" | "Nabhi" | "Kantha" | "Shiro"; export type MatchSeverity = "Clear" | "Warning" | "Critical";
export type MuhurtaEvent = "Marriage" | "GrihaPravesh" | "BusinessLaunch" | "VehiclePurchase";
export type MarkerKind = "SolarEclipse" | "LunarEclipse" | "Sankranti" | "StationRetrograde" | "StationDirect" | "Panchaka" | "Gandanta";
export interface MilanPairSummary { readonly primaryId: string; readonly candidateId: string; readonly ashtakootaRaw: number; readonly ashtakootaAdjusted: number; readonly pariharaApplied: boolean; readonly pariharaReasons: readonly string[]; readonly dashakootaPassed: number; readonly girlRajju: RajjuGroup; readonly boyRajju: RajjuGroup; readonly rajjuWarning: MatchSeverity; readonly vedhaAfflicted: boolean; readonly kujaCompatible: boolean; readonly kujaNote: string; readonly dashaSandhiOverlap: boolean; readonly dashaSandhiWarning?: string; readonly papaSamyaDiff: number; readonly papaSamyaBalanced: boolean; readonly compositeScore: number; }
export interface MuhurtaSlotSummary { readonly rank: number; readonly label: string; readonly lagnaLabel: string; readonly score: number; readonly abhijit: boolean; readonly beneficLagna: boolean; readonly filteredFlags: readonly string[]; }
export interface MuhurtaMetricsSummary { readonly daysScanned: number; readonly scanMs: number; readonly rejectedRikta: number; readonly rejectedVishti: number; readonly rejectedAshtamaChandra: number; }
export interface TimelineMarkerSummary { readonly kind: MarkerKind; readonly dateIso: string; readonly label: string; }
export interface DailyPanchang { readonly dateIso: string; readonly sunrise: string; readonly sunset: string; readonly vara: string; readonly varaIndex: number; readonly tithi: string; readonly tithiIndex: number; readonly isRikta: boolean; readonly isAmavasya: boolean; readonly nakshatra: string; readonly nakIndex: number; readonly pada: number; readonly yoga: string; readonly karana: string; readonly isVishti: boolean; readonly rahuKalam: string; readonly yamaganda: string; readonly gulikaKalam: string; readonly abhijitMuhurta: string; readonly moonSign: number; readonly sunSign: number; readonly sunLon: number; readonly moonLon: number; }
export interface PersonalDayEntry { readonly dateIso: string; readonly nakshatra: string; readonly tarabala: string; readonly taraOk: boolean; readonly chandrabalaHouse: number; readonly chandraOk: boolean; readonly isAshtama: boolean; }
export interface MuhurtaScanInput { readonly anchorDateIso: string; readonly latitudeDeg: number; readonly longitudeDeg: number; readonly timezoneOffsetMinutes: number; readonly event: MuhurtaEvent; readonly allowRikta: boolean; readonly natalMoonSignIndex: number; readonly natalMoonNakshatraIndex: number; readonly familyMembers?: ReadonlyArray<{ readonly moonSignIndex: number; readonly moonNakshatraIndex: number; readonly name?: string; readonly role?: string }>; }
export interface MilanAndMuhurtaBenchProps {
  readonly language?: Language; readonly pair: MilanPairSummary | null; readonly batchRankings: readonly MilanPairSummary[]; readonly muhurtaEvent: MuhurtaEvent; readonly allowRikta: boolean; readonly slots: readonly MuhurtaSlotSummary[]; readonly metrics: MuhurtaMetricsSummary | null; readonly markers: readonly TimelineMarkerSummary[];
  readonly anchorDateIso?: string; readonly latitudeDeg?: number; readonly longitudeDeg?: number; readonly timezoneOffsetMinutes?: number; readonly natalMoonSignIndex?: number; readonly natalMoonNakshatraIndex?: number;
  readonly familyMembers?: ReadonlyArray<{ readonly moonSignIndex: number; readonly moonNakshatraIndex: number; readonly name?: string; readonly role?: string }>;
  readonly onEventChange: (event: MuhurtaEvent) => void; readonly onToggleRikta: (allow: boolean) => void; readonly onSelectCandidate: (candidateId: string) => void; readonly onExportMuhurtaSlip?: (slot: MuhurtaSlotSummary) => void; readonly muhurtaWindow?: MuhurtaWindowState; readonly onShiftMuhurtaWindow?: (deltaDays: number) => void;
}

const EVENTS: readonly MuhurtaEvent[] = ["Marriage", "GrihaPravesh", "BusinessLaunch", "VehiclePurchase"];
const VARAS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const TITHIS = ["Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami", "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima/Amavasya"] as const;
const NAKS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"] as const;
const YOGAS = ["Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda", "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi", "Dhruva", "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyana", "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha", "Shukla", "Brahma", "Indra", "Vaidhriti"] as const;
const KARANAS = ["Bava", "Balava", "Kaulava", "Taitila", "Garaja", "Vanija", "Vishti", "Kimstughna", "Shakuni", "Chatushpada", "Naga"] as const;
const TARAS = ["Janma", "Sampat", "Vipat", "Kshema", "Pratyari", "Sadhana", "Vadha", "Mitra", "Parama Mitra"] as const;
const RAHU_OCT = [7, 1, 6, 4, 5, 3, 2] as const; const YAMA_OCT = [4, 3, 2, 1, 0, 6, 5] as const; const GUL_OCT = [6, 5, 4, 3, 2, 1, 0] as const;
const BENCH_CSS = `.ty-wb{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary);min-width:0}.ty-wb-grid{display:grid;gap:var(--space-4);grid-template-columns:repeat(auto-fit,minmax(290px,1fr));align-items:start}.ty-wb-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2);min-width:0}.ty-wb-title{margin:0;font-size:var(--text-h3);font-weight:600;line-height:var(--leading-tight)}.ty-wb-kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:var(--space-2)}.ty-wb-cell{padding:var(--space-2);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted);display:grid;gap:2px;font-size:var(--text-caption)}.ty-wb-k{color:var(--color-text-muted);font-weight:500}.ty-wb-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-wb-pill{display:inline-flex;align-items:center;gap:var(--space-1);padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500}.ty-wb-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}.ty-wb-err{border-color:var(--color-error-text);color:var(--color-error-text);background:var(--color-surface-elevated)}.ty-wb-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}.ty-wb-btn,.ty-wb-select{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer}.ty-wb-btn:hover:not(:disabled),.ty-wb-select:hover{border-color:var(--color-border-accent)}.ty-wb-btn:disabled{opacity:0.45;cursor:not-allowed}.ty-wb-btn-pri{background:var(--color-brand-primary);color:var(--color-brand-on-primary);border-color:var(--color-brand-primary)}.ty-wb-list{margin:0;padding:0;list-style:none;display:grid;gap:var(--space-2)}.ty-wb-item{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--space-2);padding:var(--space-2) var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted);font-size:var(--text-body-sm)}.ty-wb-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}.ty-wb-tbl{width:100%;border-collapse:collapse;font-size:var(--text-caption)}.ty-wb-tbl th,.ty-wb-tbl td{padding:var(--space-2);border-bottom:1px solid var(--color-border-subtle);text-align:start}`;
const norm = (d: number): number => ((d % 360) + 360) % 360; const rad = (d: number): number => (d * Math.PI) / 180;
const parseUtc = (iso: string): number => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Date.UTC(2026, 11, 29); };
const fmtMin = (m: number): string => { const t = ((Math.round(m) % 1440) + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };

function sunMoonSidereal(dateIso: string, hourUtc: number): { readonly sun: number; readonly moon: number } {
  const d = (parseUtc(dateIso) + hourUtc * 3_600_000 - Date.UTC(2000, 0, 1, 12)) / 86_400_000;
  const aya = 23.856 + (d / 365.25) * 0.013969; const mS = norm(357.529 + 0.98560028 * d);
  const sunT = norm(280.466 + 0.98564736 * d + 1.915 * Math.sin(rad(mS)) + 0.02 * Math.sin(rad(2 * mS)));
  const lM = norm(218.316 + 13.176396 * d); const mM = norm(134.963 + 13.064993 * d); const dM = norm(297.85 + 12.190749 * d);
  return { sun: norm(sunT - aya), moon: norm(lM + 6.289 * Math.sin(rad(mM)) - 1.274 * Math.sin(rad(mM - 2 * dM)) + 0.658 * Math.sin(rad(2 * dM)) - aya) };
}
export function computeDailyPanchang(dateIso: string, lat = 12.9716, lon = 77.5946, tzMin = 330): DailyPanchang {
  const dt = new Date(parseUtc(dateIso)); const doy = Math.floor((dt.getTime() - Date.UTC(dt.getUTCFullYear(), 0, 0)) / 86_400_000);
  const decl = rad(23.44 * Math.sin(rad((360 / 365) * (doy - 81))));
  const half = (Math.acos(Math.max(-0.98, Math.min(0.98, (Math.cos(rad(90.833)) - Math.sin(rad(lat)) * Math.sin(decl)) / (Math.cos(rad(lat)) * Math.cos(decl))))) * 180) / Math.PI * 4;
  const noon = 720 - lon * 4 + tzMin; const srMin = noon - half; const ssMin = noon + half;
  const { sun, moon } = sunMoonSidereal(dateIso, (srMin - tzMin) / 60);
  const varaIndex = dt.getUTCDay(); const tithiIndex = Math.floor(norm(moon - sun) / 12) + 1;
  const nakQ = moon / (360 / 27); const nakIndex = Math.floor(nakQ) % 27; const pada = Math.floor((nakQ % 1) * 4) + 1;
  const yogaIdx = Math.floor(norm(sun + moon) / (360 / 27)) % 27; const slot = Math.floor(norm(moon - sun) / 6) % 60;
  const karIdx = slot === 0 ? 7 : slot === 57 ? 8 : slot === 58 ? 9 : slot === 59 ? 10 : (slot - 1) % 7;
  const oct = (ssMin - srMin) / 8; const abh = (ssMin - srMin) / 30;
  const win = (k: number): string => `${fmtMin(srMin + k * oct)}–${fmtMin(srMin + (k + 1) * oct)}`;
  return {
    dateIso, sunrise: fmtMin(srMin), sunset: fmtMin(ssMin), vara: VARAS[varaIndex] ?? "Sunday", varaIndex,
    tithi: `${tithiIndex <= 15 ? "Shukla" : "Krishna"} ${TITHIS[(tithiIndex - 1) % 15] ?? "Pratipada"}`, tithiIndex,
    isRikta: [4, 9, 14, 19, 24, 29].includes(tithiIndex), isAmavasya: tithiIndex === 30,
    nakshatra: `${NAKS[nakIndex] ?? "Ashwini"} (P${pada})`, nakIndex, pada, yoga: YOGAS[yogaIdx] ?? "Vishkambha",
    karana: KARANAS[karIdx] ?? "Bava", isVishti: karIdx === 6, rahuKalam: win(RAHU_OCT[varaIndex] ?? 7),
    yamaganda: win(YAMA_OCT[varaIndex] ?? 4), gulikaKalam: win(GUL_OCT[varaIndex] ?? 6),
    abhijitMuhurta: `${fmtMin(noon - abh)}–${fmtMin(noon + abh)}`, moonSign: Math.floor(moon / 30) % 12, sunSign: Math.floor(sun / 30) % 12, sunLon: sun, moonLon: moon,
  };
}
export function buildPersonalCalendar(anchorIso: string, natalNak: number, natalSign: number, days = 7, lat = 12.9716, lon = 77.5946, tzMin = 330): PersonalDayEntry[] {
  return Array.from({ length: days }, (_, i) => {
    const p = computeDailyPanchang(addUtcDays(anchorIso, i), lat, lon, tzMin);
    const tIdx = ((p.nakIndex - natalNak) % 27 + 27) % 27 % 9; const chHouse = ((p.moonSign - natalSign) % 12 + 12) % 12 + 1;
    return { dateIso: p.dateIso, nakshatra: p.nakshatra, tarabala: TARAS[tIdx] ?? "Janma", taraOk: [1, 3, 5, 7, 8].includes(tIdx), chandrabalaHouse: chHouse, chandraOk: [1, 3, 6, 7, 10, 11].includes(chHouse), isAshtama: chHouse === 8 };
  });
}
export function runMuhurtaScan60(inp: MuhurtaScanInput): { readonly slots: MuhurtaSlotSummary[]; readonly metrics: MuhurtaMetricsSummary; readonly markers: TimelineMarkerSummary[] } {
  const t0 = typeof performance !== "undefined" ? performance.now() : 0;
  let rejectedRikta = 0; let rejectedVishti = 0; let rejectedAshtamaChandra = 0; let prevSun = -1;
  const members = [{ moonSignIndex: inp.natalMoonSignIndex, moonNakshatraIndex: inp.natalMoonNakshatraIndex }, ...(inp.familyMembers ?? [])];
  const raw: Array<Omit<MuhurtaSlotSummary, "rank">> = []; const markers: TimelineMarkerSummary[] = [];
  for (let i = 0; i < 60; i += 1) {
    const p = computeDailyPanchang(addUtcDays(inp.anchorDateIso, i), inp.latitudeDeg, inp.longitudeDeg, inp.timezoneOffsetMinutes);
    if (prevSun >= 0 && p.sunSign !== prevSun) markers.push({ kind: "Sankranti", dateIso: p.dateIso, label: `${RASHIS[p.sunSign] ?? ""} Sankranti` });
    prevSun = p.sunSign; if (p.moonLon >= 293.33 && markers.length < 6) markers.push({ kind: "Panchaka", dateIso: p.dateIso, label: "Panchaka Moon" });
    if (p.isAmavasya) continue;
    if (p.isRikta && !inp.allowRikta) { rejectedRikta += 1; continue; }
    if (p.isVishti) { rejectedVishti += 1; continue; }
    if (members.some((mb) => ((p.moonSign - mb.moonSignIndex) % 12 + 12) % 12 + 1 === 8)) { rejectedAshtamaChandra += 1; continue; }
    const fam = members.reduce((s, mb) => s + ([1, 3, 5, 7, 8].includes(((p.nakIndex - mb.moonNakshatraIndex) % 27 + 27) % 27 % 9) ? 12 : 2) + ([1, 3, 6, 7, 10, 11].includes(((p.moonSign - mb.moonSignIndex) % 12 + 12) % 12 + 1) ? 10 : 3), 0) / members.length;
    const okVara = [1, 3, 4, 5].includes(p.varaIndex);
    const evBonus = inp.event === "Marriage" && okVara ? 14 : inp.event === "GrihaPravesh" && p.varaIndex === 4 ? 16 : inp.event === "BusinessLaunch" && p.varaIndex === 3 ? 16 : 10;
    raw.push({ label: `${p.dateIso} ${p.abhijitMuhurta}`, lagnaLabel: RASHIS[(p.sunSign + (inp.event === "BusinessLaunch" ? 2 : 1)) % 12] ?? "Taurus", score: Math.min(99, Math.round((52 + fam + evBonus + (okVara ? 8 : 0) - (p.isRikta ? 6 : 0)) * 10) / 10), abhijit: true, beneficLagna: okVara, filteredFlags: p.isRikta ? ["Rikta"] : [] });
  }
  raw.sort((a, b) => b.score - a.score);
  return { slots: raw.slice(0, 6).map((r, i) => ({ ...r, rank: i + 1 })), metrics: { daysScanned: 60, scanMs: Math.max(0.1, (typeof performance !== "undefined" ? performance.now() : 0.4) - t0), rejectedRikta, rejectedVishti, rejectedAshtamaChandra }, markers: markers.slice(0, 4) };
}
function markerTooltip(kind: MarkerKind, lang: Language): string { return kind === "Panchaka" ? translate("panchangam.panchakaTooltip", lang) : kind === "Sankranti" ? translate("panchangam.sankrantiTooltip", lang) : kind; }
function DailyPanchangCard(props: { readonly p: DailyPanchang; readonly lang: Language }) {
  const { p, lang } = props;
  const yogaIdx = YOGAS.indexOf(p.yoga as (typeof YOGAS)[number]); const karIdx = KARANAS.indexOf(p.karana as (typeof KARANAS)[number]);
  const tithiLbl = getTithiName(p.tithiIndex, lang); const nakLbl = `${getNakshatraName(p.nakIndex, lang)} (P${p.pada})`;
  const cells: ReadonlyArray<readonly [string, string]> = [[translate("panchangam.sunrise", lang), p.sunrise], [translate("panchangam.sunset", lang), p.sunset], [translate("panchangam.vara", lang), getVaraName(p.varaIndex, lang)], [translate("panchangam.tithi", lang), tithiLbl], [translate("panchangam.nakshatra", lang), nakLbl], [translate("panchangam.yoga", lang), getYogaName(Math.max(0, yogaIdx), lang)], [translate("panchangam.karana", lang), getKaranaName(Math.max(0, karIdx), lang)], [translate("panchangam.rahuKalam", lang), p.rahuKalam], [translate("panchangam.yamaganda", lang), p.yamaganda], [translate("panchangam.gulikaKalam", lang), p.gulikaKalam], [translate("panchangam.abhijitMuhurta", lang), p.abhijitMuhurta]];
  return <section className="ty-wb-card" data-section="daily-panchang" aria-label={translate("panchangam.dailyHeading", lang)}><h2 className="ty-wb-title">{translate("panchangam.dailyHeading", lang)} · {p.dateIso}</h2><div className="ty-wb-kv ty-numeric">{cells.map(([k, v]) => <div key={k} className="ty-wb-cell"><span className="ty-wb-k">{k}</span><strong>{v}</strong></div>)}</div></section>;
}
function TarabalaCalendarCard(props: { readonly days: readonly PersonalDayEntry[]; readonly lang: Language }) {
  const { lang } = props;
  return <section className="ty-wb-card" data-section="tarabala-calendar" aria-label={translate("panchangam.tarabalaHeading", lang)}><h2 className="ty-wb-title">{translate("panchangam.tarabalaHeading", lang)}</h2><div style={{ overflowX: "auto" }}><table className="ty-wb-tbl ty-numeric"><thead><tr><th>{translate("panchangam.date", lang)}</th><th>{translate("panchangam.nakshatra", lang)}</th><th>{translate("panchangam.tarabala", lang)}</th><th>{translate("panchangam.chandrabala", lang)}</th></tr></thead><tbody>{props.days.map((d) => { const tIdx = TARAS.indexOf(d.tarabala as (typeof TARAS)[number]); return <tr key={d.dateIso}><td>{d.dateIso}</td><td>{d.nakshatra}</td><td><span className={d.taraOk ? "ty-wb-pill ty-wb-ok" : "ty-wb-pill ty-wb-warn"}>{getTaraName(Math.max(0, tIdx), lang)}</span></td><td><span className={d.isAshtama ? "ty-wb-pill ty-wb-err" : d.chandraOk ? "ty-wb-pill ty-wb-ok" : "ty-wb-pill"}>{d.isAshtama ? `H8 ${translate("panchangam.ashtamaChandra", lang)}` : `H${d.chandrabalaHouse}`}</span></td></tr>; })}</tbody></table></div></section>;
}
function MilanSummarySection(props: { readonly pair: MilanPairSummary | null; readonly items: readonly MilanPairSummary[]; readonly onSelect: (id: string) => void }) {
  const { pair } = props; if (!pair && props.items.length === 0) return null;
  const highRisk = pair ? pair.rajjuWarning !== "Clear" || ((pair.girlRajju === "Shiro" || pair.girlRajju === "Kantha") && pair.girlRajju === pair.boyRajju) : false;
  return <section className="ty-wb-card" aria-label="Vivaha Milan Pro"><h2 className="ty-wb-title">Vivaha Milan Pro</h2>{pair ? <div className="ty-wb-row"><span className="ty-wb-pill ty-numeric">{pair.ashtakootaAdjusted} / 36</span><span className="ty-wb-pill ty-numeric">Dashakoota {pair.dashakootaPassed} / 10</span><span className={highRisk ? "ty-wb-pill ty-wb-err" : "ty-wb-pill ty-wb-ok"} role={highRisk ? "alert" : "status"}>Rajju: {pair.girlRajju}/{pair.boyRajju} ({pair.rajjuWarning})</span>{pair.pariharaApplied ? <span className="ty-wb-muted">{pair.pariharaReasons.join(" · ")}</span> : null}{pair.dashaSandhiOverlap ? <span className="ty-wb-pill ty-wb-warn">{pair.dashaSandhiWarning ?? "Dasha Sandhi overlap"}</span> : null}</div> : null}{props.items.slice(0, 10).map((e, i) => <div key={e.candidateId} className="ty-wb-item"><span className="ty-numeric">#{i + 1} · {e.candidateId} · {e.ashtakootaAdjusted}/36</span><button type="button" className="ty-touch-target ty-wb-btn" onClick={() => props.onSelect(e.candidateId)}>Inspect</button></div>)}</section>;
}
function MuhurtaWindowHeader(props: { readonly win: MuhurtaWindowState; readonly lang: Language; readonly onShift: (deltaDays: number) => void }) {
  const { win, lang, onShift } = props;
  const notice = win.isAtMaxBound || win.clampedMax ? translate("panchangam.atMaxBound", lang, { date: win.displayHorizonEnd }) : win.isAtMinBound || win.clampedMin ? translate("panchangam.atMinBound", lang, { date: formatDDMMYYYY(win.horizonStartIso) }) : "";
  return <div style={{ display: "grid", gap: "var(--space-2)" }} data-section="muhurta-window-header"><div className="ty-wb-row" style={{ justifyContent: "space-between" }}><span className="ty-wb-pill ty-numeric" data-window-range={win.displayRange}>{translate("panchangam.windowRangeLabel", lang, { start: win.displayStart, end: win.displayEnd })}</span><span className="ty-wb-pill ty-numeric" data-horizon-end={win.displayHorizonEnd}>{translate("panchangam.horizonLimit", lang, { date: win.displayHorizonEnd })}</span></div><div className="ty-wb-row" role="group" aria-label={translate("panchangam.windowNavAria", lang)}><button type="button" className="ty-touch-target ty-wb-btn" data-window-btn="prev-60" disabled={!win.canStepBack} onClick={() => onShift(-MUHURTA_STEP_DAYS)}>{translate("panchangam.prev60Days", lang)}</button><button type="button" className="ty-touch-target ty-wb-btn" data-window-btn="next-60" disabled={!win.canStepForward} onClick={() => onShift(MUHURTA_STEP_DAYS)}>{translate("panchangam.next60Days", lang)}</button><button type="button" className="ty-touch-target ty-wb-btn" data-window-btn="next-year" disabled={!win.canStepForward} onClick={() => onShift(MUHURTA_YEAR_STEP_DAYS)}>{translate("panchangam.nextYear", lang)}</button></div>{notice ? <p className="ty-wb-pill ty-wb-warn ty-numeric" role="status">{notice}</p> : null}</div>;
}
export function MilanAndMuhurtaBench(props: MilanAndMuhurtaBenchProps) {
  const [exported, setExported] = useState("");
  const lang = props.language ?? "en"; const anchor = props.anchorDateIso ?? DEFAULT_MUHURTA_BASELINE_ISO;
  const [localWin, setLocalWin] = useState<MuhurtaWindowState>(() => createMuhurtaWindow(anchor));
  const win = props.muhurtaWindow ?? (localWin.baselineDateIso === anchor ? localWin : createMuhurtaWindow(anchor));
  const onShift = (d: number): void => { if (props.onShiftMuhurtaWindow) props.onShiftMuhurtaWindow(d); else setLocalWin((p) => shiftMuhurtaWindow(p.baselineDateIso === anchor ? p : createMuhurtaWindow(anchor), d)); };
  const lat = props.latitudeDeg ?? 12.9716; const lon = props.longitudeDeg ?? 77.5946; const tz = props.timezoneOffsetMinutes ?? 330;
  const daily = computeDailyPanchang(anchor, lat, lon, tz); const calendar = buildPersonalCalendar(anchor, props.natalMoonNakshatraIndex ?? 4, props.natalMoonSignIndex ?? 2, 7, lat, lon, tz);
  const autoScan = props.slots.length === 0 && !props.metrics ? runMuhurtaScan60({ anchorDateIso: win.startDateIso, latitudeDeg: lat, longitudeDeg: lon, timezoneOffsetMinutes: tz, event: props.muhurtaEvent, allowRikta: props.allowRikta, natalMoonSignIndex: props.natalMoonSignIndex ?? 2, natalMoonNakshatraIndex: props.natalMoonNakshatraIndex ?? 4, ...(props.familyMembers ? { familyMembers: props.familyMembers } : {}) }) : null;
  const slots = autoScan ? autoScan.slots : props.slots; const metrics = autoScan ? autoScan.metrics : props.metrics; const markers = props.markers.length > 0 ? props.markers : (autoScan?.markers ?? []);
  const onEvent = (ev: ChangeEvent<HTMLSelectElement>): void => { const f = EVENTS.find((x) => x === ev.target.value); if (f) props.onEventChange(f); };
  const handleExportSlip = (s: MuhurtaSlotSummary): void => {
    const [dateIso = win.startDateIso, window = s.label] = s.label.split(" ");
    saveSelectedMuhurtaSlip({ dateIso, window, taraLabel: s.lagnaLabel, quality: `Score ${s.score.toFixed(1)}` });
    downloadReportPdf({ title: `${props.muhurtaEvent} Muhurta Slip`, subtitle: s.label, language: lang, lines: [`Event: ${props.muhurtaEvent}`, `Slot: ${s.label}`, `Lagna: ${s.lagnaLabel}`, `Score: ${s.score.toFixed(1)}`, `Tithi: ${daily.tithi} | Nakshatra: ${daily.nakshatra}`] });
    props.onExportMuhurtaSlip?.(s); setExported(translate("panchangam.slotExported", lang));
  };
  return (
    <><style>{BENCH_CSS}</style><div className="ty-wb" lang={lang}>
      <MilanSummarySection pair={props.pair} items={props.batchRankings} onSelect={props.onSelectCandidate} />
      <div className="ty-wb-grid"><DailyPanchangCard p={daily} lang={lang} /><TarabalaCalendarCard days={calendar} lang={lang} /></div>
      <section className="ty-wb-card" data-section="muhurta-results" aria-label={translate("panchangam.muhurtaHeading", lang)}>
        <div className="ty-wb-row" style={{ justifyContent: "space-between" }}><h2 className="ty-wb-title">{translate("panchangam.muhurtaHeading", lang)}</h2><div className="ty-wb-row"><select className="ty-touch-target ty-wb-select" aria-label={translate("panchangam.muhurtaHeading", lang)} value={props.muhurtaEvent} onChange={onEvent}>{EVENTS.map((ev) => <option key={ev} value={ev}>{translate(`astro.event.${ev}`, lang)}</option>)}</select><button type="button" className="ty-touch-target ty-wb-btn" title={translate("panchangam.riktaTooltip", lang)} aria-pressed={!props.allowRikta} onClick={() => props.onToggleRikta(!props.allowRikta)}>{props.allowRikta ? translate("panchangam.riktaAllowed", lang) : translate("panchangam.riktaFiltered", lang)}</button></div></div>
        <MuhurtaWindowHeader win={win} lang={lang} onShift={onShift} />
        {props.familyMembers && props.familyMembers.length > 0 ? <div className="ty-wb-row" role="status" data-family-muhurta-count={props.familyMembers.length}><span className="ty-wb-pill ty-wb-ok">{translate("panchangam.familyScanActive", lang, { count: props.familyMembers.length })}</span>{props.familyMembers.map((fm, idx) => fm.name ? <span key={`${fm.name}-${idx}`} className="ty-wb-pill">{fm.name}</span> : null)}</div> : null}
        {metrics ? <div className="ty-wb-row ty-numeric"><span className="ty-wb-pill">{translate("panchangam.daysScanned", lang, { days: metrics.daysScanned, ms: metrics.scanMs.toFixed(1) })}</span><span className="ty-wb-pill" title={translate("panchangam.riktaTooltip", lang)}>{translate("panchangam.rikta", lang)} −{metrics.rejectedRikta}</span><span className="ty-wb-pill" title={translate("panchangam.vishtiTooltip", lang)}>{translate("panchangam.vishti", lang)} −{metrics.rejectedVishti}</span><span className="ty-wb-pill">{translate("panchangam.ashtamaChandra", lang)} −{metrics.rejectedAshtamaChandra}</span></div> : null}
        <ul className="ty-wb-list" aria-label={translate("panchangam.muhurtaHeading", lang)}>{slots.map((s) => { const ri = RASHIS.indexOf(s.lagnaLabel as (typeof RASHIS)[number]); return <li key={`${s.rank}-${s.label}`} className="ty-wb-item"><span className="ty-numeric">#{s.rank} · {s.label} · {ri >= 0 ? getRashiName(ri, lang) : s.lagnaLabel}</span><span className="ty-wb-row">{s.abhijit ? <span className="ty-wb-pill ty-wb-ok">{translate("panchangam.abhijit", lang)}</span> : null}{s.beneficLagna ? <span className="ty-wb-pill ty-wb-ok">{translate("panchangam.benefic", lang)}</span> : null}<span className="ty-wb-pill ty-numeric">{s.score.toFixed(1)}</span><button type="button" className="ty-touch-target ty-wb-btn ty-wb-btn-pri" onClick={() => handleExportSlip(s)}>{translate("panchangam.exportSlip", lang)}</button></span></li>; })}</ul>
        {exported ? <p className="ty-wb-pill ty-wb-ok" role="status">{exported}</p> : null}
        {markers.length > 0 ? <div className="ty-wb-row" aria-label="Timeline markers">{markers.map((m) => <span key={`${m.kind}-${m.dateIso}`} className="ty-wb-pill ty-wb-warn ty-numeric" title={markerTooltip(m.kind, lang)}>{m.kind} · {m.dateIso} · {m.label}</span>)}</div> : null}
      </section>
    </div></>
  );
}
