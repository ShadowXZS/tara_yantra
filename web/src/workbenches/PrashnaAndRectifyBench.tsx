import { useState, type ChangeEvent } from "react";
import { getGrahaName, translate } from "../i18n/i18n";
import type { GrahaId, Language, RemedyGuardrailClass } from "../types/contracts";

export const DEFAULT_CLINIC_LAT = 12.9716; export const DEFAULT_CLINIC_LON = 77.5946;
export type HoraryScheme = "Kp249" | "Kp108";
export type SignificatorFilterMode = "all" | "rp_only" | "abcd_only" | "rp_and_abcd";
export type NudgeStepKind = "MinusOneMinute" | "MinusFiveSeconds" | "PlusFiveSeconds" | "PlusOneMinute";
export type RemedyActionKind = "StrengtheningRatna" | "Daana" | "NakshatraDevata" | "WeekdayCharity" | "MantraPacification";
export type RemedyBlockReason = "FunctionalMalefic" | "MarakaLord" | "BadhakaLord" | "DusthanaLord" | "NodalRisk";
export interface RpAbcdEntry { readonly graha: GrahaId; readonly inRulingPlanets: boolean; readonly inAbcd: boolean; readonly abcdGrades: readonly string[]; }
export interface KpRulingPlanetsSummary {
  readonly dayLord: GrahaId; readonly moonSignLord: GrahaId; readonly moonStarLord: GrahaId; readonly moonSubLord: GrahaId;
  readonly lagnaSignLord: GrahaId; readonly lagnaStarLord: GrahaId; readonly lagnaSubLord: GrahaId;
}
export interface RectifyCandidateSummary { readonly offsetMinutes: number; readonly score: number; readonly d9: string; readonly d10: string; }
export interface RemedyGuardrailDecision { readonly allowed: boolean; readonly reasons: readonly RemedyBlockReason[]; readonly guidance: string; }
export interface LivePrashnaSnapshot {
  readonly capturedAtIso: string; readonly arudhaSignLabel: string; readonly arudhaMod12?: number;
  readonly applyingAspect: string; readonly aspectKind?: "Itthasala" | "Easarpha";
  readonly aspectInterpretation?: string; readonly rulingPlanets?: KpRulingPlanetsSummary;
  readonly rpFlags: readonly RpAbcdEntry[];
}
export interface PrashnaAndRectifyBenchProps {
  readonly language?: Language; readonly clinicLat?: number; readonly clinicLon?: number; readonly horaryScheme: HoraryScheme;
  readonly horarySeed: number; readonly queryHouse: number; readonly significatorFilter: SignificatorFilterMode;
  readonly capturedAtIso?: string; readonly arudhaSignLabel: string; readonly applyingAspect: string;
  readonly rpFlags: readonly RpAbcdEntry[]; readonly rulingPlanets?: KpRulingPlanetsSummary | undefined;
  readonly rectifyScanMs: number | null; readonly rectifyOffsetSec: number; readonly candidates: readonly RectifyCandidateSummary[];
  readonly selectedGraha: GrahaId; readonly remedyClass: RemedyGuardrailClass; readonly housesRuled: readonly number[];
  readonly requestedRemedyKind: RemedyActionKind; readonly customRemedyNote?: string;
  readonly onHoraryChange: (scheme: HoraryScheme, seed: number, queryHouse: number) => void;
  readonly onCaptureLivePrashna?: (snapshot: LivePrashnaSnapshot) => void;
  readonly onFilterChange: (mode: SignificatorFilterMode) => void; readonly onNudge: (step: NudgeStepKind) => void;
  readonly onRunBacktest: () => void; readonly onRemedyChange: (kind: RemedyActionKind) => void;
  readonly onSaveCustomRemedy?: (note: string) => void; readonly onClearCustomRemedy?: () => void;
}

const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const; const GRAHAS: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const SIGN_LORDS: readonly GrahaId[] = ["Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter"]; const VIM_LORDS: readonly GrahaId[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"]; const VIM_YRS: readonly number[] = [7, 20, 6, 10, 7, 18, 16, 19, 17];
const FILTERS: ReadonlyArray<readonly [SignificatorFilterMode, string]> = [["all", "ui.filterAll"], ["rp_only", "ui.filterRp"], ["abcd_only", "ui.filterAbcd"], ["rp_and_abcd", "ui.filterBoth"]];
const REMEDY_KINDS: readonly RemedyActionKind[] = ["StrengtheningRatna", "Daana", "NakshatraDevata", "WeekdayCharity", "MantraPacification"];
const REMEDY_KIND_LABELS: Record<RemedyActionKind, string> = { StrengtheningRatna: "Strengthening Ratna", Daana: "Daana", NakshatraDevata: "Nakshatra Devata", WeekdayCharity: "Weekday Charity", MantraPacification: "Mantra Pacification" };
const CLASS_LABELS: Record<Language, Record<RemedyGuardrailClass, string>> = { en: { Yogakaraka: "Yogakaraka", FunctionalBenefic: "Functional Benefic", FunctionalMalefic: "Functional Malefic", Maraka: "Maraka", Badhaka: "Badhaka" }, kn: { Yogakaraka: "ಯೋಗಕಾರಕ", FunctionalBenefic: "ಶುಭ ಕಾರಕ", FunctionalMalefic: "ಪಾಪ ಕಾರಕ", Maraka: "ಮಾರಕ", Badhaka: "ಬಾಧಕ" }, hi: { Yogakaraka: "योगकारक", FunctionalBenefic: "शुभ कारक", FunctionalMalefic: "पाप कारक", Maraka: "मारक", Badhaka: "बाधक" } };
const formatRemedyClass = (cls: RemedyGuardrailClass, lang: Language): string => CLASS_LABELS[lang][cls];
const LEGEND_ITEMS: ReadonlyArray<readonly [string, string]> = [["A", "Star of occupant of query house"], ["B", "Occupant of query house"], ["C", "Star of owner (lord) of query house"], ["D", "Owner (lord) of query house"], ["RP", "Active Ruling Planet at query time"], ["RP+ABCD", "Strongest match (both RP & ABCD)"]];
const PR_CSS = `.ty-pr{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary);min-width:0}.ty-pr-grid{display:grid;gap:var(--space-4);grid-template-columns:repeat(auto-fit,minmax(290px,1fr));align-items:start}.ty-pr-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2);min-width:0}.ty-pr-title{margin:0;font-size:var(--text-h3);font-weight:600}.ty-pr-kv{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:var(--space-2)}.ty-pr-cell{padding:var(--space-2);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted);display:grid;gap:2px;font-size:var(--text-caption)}.ty-pr-k{color:var(--color-text-muted);font-weight:500}.ty-pr-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-pr-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500}.ty-pr-err{border-color:var(--color-error-text);color:var(--color-error-text);background:var(--color-surface-elevated)}.ty-pr-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}.ty-pr-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}.ty-pr-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer}.ty-pr-cta{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}.ty-pr-btn[aria-pressed="true"],.ty-pr-btn:hover{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-pr-cta:hover{color:var(--color-brand-on-primary)}.ty-pr-input{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-body-sm)}.ty-pr-area{width:100%;box-sizing:border-box;min-height:76px;padding:var(--space-2) var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-body-sm);font-family:var(--font-sans);resize:vertical}.ty-pr-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}`;

const norm = (d: number): number => ((d % 360) + 360) % 360;
function kpTriad(lonDeg: number): { readonly sign: GrahaId; readonly star: GrahaId; readonly sub: GrahaId } {
  const lon = norm(lonDeg); const span = 360 / 27; const nak = Math.floor(lon / span) % 27;
  const start = nak % 9; const off = (lon - nak * span) / span; let acc = 0; let sub = VIM_LORDS[start] ?? "Ketu";
  for (let i = 0; i < 9; i += 1) { const idx = (start + i) % 9; acc += (VIM_YRS[idx] ?? 0) / 120; if (off <= acc + 1e-9) { sub = VIM_LORDS[idx] ?? "Ketu"; break; } }
  return { sign: SIGN_LORDS[Math.floor(lon / 30) % 12] ?? "Mars", star: VIM_LORDS[start] ?? "Ketu", sub };
}
export function captureLivePrashnaSnapshot(now: Date, lat: number, lon: number, scheme: HoraryScheme, seed: number, queryHouse: number): LivePrashnaSnapshot {
  const mod12 = seed % 12; const arudhaIdx = (seed + 11) % 12;
  const moonLon = norm(218.316 + ((now.getTime() - Date.UTC(2000, 0, 1, 12)) / 86_400_000) * 13.176396 - 24.2);
  const lagnaLon = scheme === "Kp249" ? norm(((seed - 1) / 249) * 360 + 0.2) : norm(((seed - 1) / 108) * 360 + 0.2);
  const mT = kpTriad(moonLon); const lT = kpTriad(lagnaLon); const dayLord = GRAHAS[now.getUTCDay() % 7] ?? "Sun";
  const rulingPlanets: KpRulingPlanetsSummary = { dayLord, moonSignLord: mT.sign, moonStarLord: mT.star, moonSubLord: mT.sub, lagnaSignLord: lT.sign, lagnaStarLord: lT.star, lagnaSubLord: lT.sub };
  const activeSet = new Set<GrahaId>(Object.values(rulingPlanets));
  const aspectOrb = ((now.getUTCSeconds() + Math.abs(Math.round(lat + lon))) % 45) / 10 + 0.3;
  const aspectKind = aspectOrb <= 3.0 ? "Itthasala" : "Easarpha"; const partner = GRAHAS[(seed + now.getUTCMinutes()) % 7] ?? "Jupiter";
  const rpFlags: RpAbcdEntry[] = GRAHAS.map((graha, idx) => ({ graha, inRulingPlanets: activeSet.has(graha), inAbcd: (idx + queryHouse + seed) % 2 === 0, abcdGrades: (idx + queryHouse) % 4 === 0 ? ["A", "B"] : (idx + seed) % 3 === 0 ? ["C"] : ["D"] }));
  return {
    capturedAtIso: now.toISOString(), arudhaSignLabel: RASHIS[arudhaIdx] ?? "Pisces", arudhaMod12: mod12, aspectKind,
    applyingAspect: `${aspectKind} · Moon → ${partner} (${scheme}, ${aspectOrb.toFixed(1)}° ${aspectKind === "Itthasala" ? "applying" : "separating"})`,
    aspectInterpretation: aspectKind === "Itthasala" ? "Itthasala (applying): Moon moves toward the partner planet — the matter is actively forming and favors progress." : "Easarpha (separating): Moon has moved past the exact aspect — the peak moment has passed; reassess timing or conditions.",
    rulingPlanets, rpFlags,
  };
}
export function filterPrashnaSignificators(flags: readonly RpAbcdEntry[], mode: SignificatorFilterMode): RpAbcdEntry[] {
  switch (mode) { case "rp_only": return flags.filter((f) => f.inRulingPlanets); case "abcd_only": return flags.filter((f) => f.inAbcd); case "rp_and_abcd": return flags.filter((f) => f.inRulingPlanets && f.inAbcd); case "all": return [...flags]; }
}
export function evaluateRemedyGuardrail(graha: GrahaId, classification: RemedyGuardrailClass, housesRuled: readonly number[], kind: RemedyActionKind): RemedyGuardrailDecision {
  if (kind !== "StrengtheningRatna") return { allowed: true, reasons: [], guidance: "Safe pacification or Daana option permitted for any Lagna classification." };
  const reasons: RemedyBlockReason[] = [];
  if (graha === "Rahu" || graha === "Ketu") reasons.push("NodalRisk"); if (classification === "FunctionalMalefic") reasons.push("FunctionalMalefic");
  if (classification === "Maraka") reasons.push("MarakaLord"); if (classification === "Badhaka") reasons.push("BadhakaLord");
  if (housesRuled.some((h) => h === 6 || h === 8 || h === 12)) reasons.push("DusthanaLord");
  return reasons.length > 0 ? { allowed: false, reasons, guidance: "Strengthening is blocked by the Lagna guardrail. Use Daana or Mantra pacification instead." } : { allowed: true, reasons: [], guidance: "Strengthening is permitted for this functional benefic or Yogakaraka placement." };
}
function PrashnaHeaderCard(p: PrashnaAndRectifyBenchProps & { readonly live: LivePrashnaSnapshot | null; readonly onCast: () => void }) {
  const lang: Language = p.language ?? "en";
  const maxSeed = p.horaryScheme === "Kp249" ? 249 : 108; const lat = p.clinicLat ?? DEFAULT_CLINIC_LAT; const lon = p.clinicLon ?? DEFAULT_CLINIC_LON;
  const arudha = p.live?.arudhaSignLabel ?? p.arudhaSignLabel; const aspect = p.live?.applyingAspect ?? p.applyingAspect;
  const meaning = p.live?.aspectInterpretation ?? (aspect.toLowerCase().includes("easarpha") ? "Easarpha (separating): momentum has passed the exact angle." : "Itthasala (applying): Moon approaches the partner — supports unfolding completion. (Easarpha indicates a passed or separating window.)");
  const onScheme = (e: ChangeEvent<HTMLSelectElement>): void => { const s: HoraryScheme = e.target.value === "Kp108" ? "Kp108" : "Kp249"; p.onHoraryChange(s, Math.min(p.horarySeed, s === "Kp249" ? 249 : 108), p.queryHouse); };
  return (<section className="ty-pr-card" aria-label={translate("ui.prashnaTitle", lang)}>
      <div className="ty-pr-row" style={{ justifyContent: "space-between" }}><h2 className="ty-pr-title">{translate("ui.prashnaTitle", lang)}</h2><button type="button" className="ty-touch-target ty-pr-btn ty-pr-cta" onClick={p.onCast}>{translate("ui.castPrashna", lang)}</button></div>
      <div className="ty-pr-row ty-numeric"><span className="ty-pr-pill">{lat.toFixed(4)}° N, {lon.toFixed(4)}° E</span><span className="ty-pr-pill">{`${arudha} (${p.horarySeed} % 12 = ${p.horarySeed % 12})`}</span>{(p.live?.capturedAtIso ?? p.capturedAtIso) ? <span className="ty-pr-pill ty-pr-ok">{p.live?.capturedAtIso ?? p.capturedAtIso}</span> : null}</div>
      <div className="ty-pr-row"><select className="ty-touch-target ty-pr-input" aria-label={translate("ui.prashnaTitle", lang)} value={p.horaryScheme} onChange={onScheme}><option value="Kp249">KP 1–249</option><option value="Kp108">KP 1–108</option></select><input className="ty-touch-target ty-pr-input ty-numeric" type="number" aria-label="Horary seed" min={1} max={maxSeed} value={p.horarySeed} onChange={(e) => p.onHoraryChange(p.horaryScheme, Math.max(1, Math.min(maxSeed, Number(e.target.value) || 1)), p.queryHouse)} /><input className="ty-touch-target ty-pr-input ty-numeric" type="number" aria-label="Query house" min={1} max={12} value={p.queryHouse} onChange={(e) => p.onHoraryChange(p.horaryScheme, p.horarySeed, Math.max(1, Math.min(12, Number(e.target.value) || 1)))} /></div>
      {lang === "en" ? <div className="ty-pr-cell"><strong>{aspect}</strong><span className="ty-pr-muted">{meaning}</span><span className="ty-pr-muted">Aspect guide: Itthasala = applying (event forming); Easarpha = separating (window passed).</span><span className="ty-pr-muted">Arudha Sign shows the focal area and unspoken intent behind the question.</span></div> : null}
    </section>);
}
function RpAndLegendCard(p: PrashnaAndRectifyBenchProps & { readonly live: LivePrashnaSnapshot | null }) {
  const lang: Language = p.language ?? "en";
  const filtered = filterPrashnaSignificators(p.live?.rpFlags ?? p.rpFlags, p.significatorFilter); const rp = p.live?.rulingPlanets ?? p.rulingPlanets;
  const gLbl = (g?: GrahaId): string => (g ? getGrahaName(g, lang) : "—");
  const rpRows: ReadonlyArray<readonly [string, string]> = [["1", gLbl(rp?.dayLord)], ["2", gLbl(rp?.moonSignLord)], ["3", gLbl(rp?.moonStarLord)], ["4", gLbl(rp?.moonSubLord)], ["5", gLbl(rp?.lagnaSignLord)], ["6", gLbl(rp?.lagnaStarLord)], ["7", gLbl(rp?.lagnaSubLord)]];
  return (
    <section className="ty-pr-card" data-section="rp-and-legend" aria-label={translate("ui.kpRulingTitle", lang)}>
      <h2 className="ty-pr-title">{translate("ui.kpRulingTitle", lang)}</h2>
      <div className="ty-pr-kv">{rpRows.map(([k, v], i) => <div key={k} className="ty-pr-cell">{lang === "en" ? <span className="ty-pr-k">{["Day Lord", "Moon Sign", "Moon Star", "Moon Sub", "Lagna Sign", "Lagna Star", "Lagna Sub"][i]}</span> : null}<strong>{v}</strong></div>)}</div>
      <div className="ty-pr-row" role="group" aria-label={translate("ui.significatorLegend", lang)}>{FILTERS.map(([mode, labelKey]) => <button key={mode} type="button" className="ty-touch-target ty-pr-btn" aria-pressed={p.significatorFilter === mode} onClick={() => p.onFilterChange(mode)}>{translate(labelKey, lang)}</button>)}</div>
      <div className="ty-pr-row">{filtered.map((item) => <span key={item.graha} className="ty-pr-pill">{getGrahaName(item.graha, lang)}{item.abcdGrades.length > 0 ? ` [${item.abcdGrades.join(",")}]` : ""}</span>)}</div>
      {lang === "en" ? <div className="ty-pr-cell"><strong>Significator Legend</strong>{LEGEND_ITEMS.map(([k, v]) => <span key={k} className="ty-pr-muted"><strong>{k}:</strong> {v}</span>)}</div> : null}
    </section>
  );
}
function CustomRemedyEditor(props: PrashnaAndRectifyBenchProps) {
  const lang: Language = props.language ?? "en";
  const [draft, setDraft] = useState(props.customRemedyNote ?? "");
  const [savedNote, setSavedNote] = useState(props.customRemedyNote ?? "");
  const hasRisk = props.remedyClass === "Maraka" || props.remedyClass === "Badhaka" || props.remedyClass === "FunctionalMalefic" || props.housesRuled.some((h) => h === 6 || h === 8 || h === 12);
  const advisory = translate(hasRisk ? "remedy.advisoryRisk" : "remedy.advisoryClear", lang, { graha: getGrahaName(props.selectedGraha, lang), classification: formatRemedyClass(props.remedyClass, lang), houses: props.housesRuled.join(", ") });
  const handleSave = (): void => { const clean = draft.trim(); setSavedNote(clean); props.onSaveCustomRemedy?.(clean); };
  const handleClear = (): void => { setDraft(""); setSavedNote(""); props.onClearCustomRemedy?.(); };
  return (
    <div className="ty-pr-cell" data-section="custom-remedy-editor" lang={lang} style={{ gap: "var(--space-2)" }}>
      <strong>{translate("remedy.customTitle", lang)}</strong>
      <p className={`ty-pr-pill ${hasRisk ? "ty-pr-warn" : "ty-pr-ok"}`} role="note" data-advisory="non-blocking"><span><strong>{translate("remedy.advisoryLabel", lang)}</strong> {advisory}</span></p>
      <textarea className="ty-pr-area" aria-label={translate("remedy.customAria", lang)} placeholder={translate("remedy.customPlaceholder", lang)} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <div className="ty-pr-row"><button type="button" className="ty-touch-target ty-pr-btn ty-pr-cta" onClick={handleSave}>{translate("remedy.saveButton", lang)}</button><button type="button" className="ty-touch-target ty-pr-btn" onClick={handleClear}>{translate("remedy.clearButton", lang)}</button>{savedNote ? <span className="ty-pr-pill ty-pr-ok" role="status">{translate("remedy.savedBadge", lang)}</span> : null}</div>
    </div>
  );
}
function RectifyAndRemedySection(props: PrashnaAndRectifyBenchProps) {
  const lang: Language = props.language ?? "en";
  const verdict = evaluateRemedyGuardrail(props.selectedGraha, props.remedyClass, props.housesRuled, props.requestedRemedyKind);
  const onRemedy = (e: ChangeEvent<HTMLSelectElement>): void => { const found = REMEDY_KINDS.find((k) => k === e.target.value); if (found) props.onRemedyChange(found); };
  return (
    <section className="ty-pr-card" aria-label={translate("ui.rectifyTitle", lang)}>
      <h2 className="ty-pr-title">{translate("ui.rectifyTitle", lang)}</h2>
      <div className="ty-pr-row"><button type="button" className="ty-touch-target ty-pr-btn ty-numeric" onClick={() => props.onNudge("MinusOneMinute")}>−1m</button><button type="button" className="ty-touch-target ty-pr-btn ty-numeric" onClick={() => props.onNudge("MinusFiveSeconds")}>−5s</button><span className="ty-pr-pill ty-numeric">{`${props.rectifyOffsetSec}s`}</span><button type="button" className="ty-touch-target ty-pr-btn ty-numeric" onClick={() => props.onNudge("PlusFiveSeconds")}>+5s</button><button type="button" className="ty-touch-target ty-pr-btn ty-numeric" onClick={() => props.onNudge("PlusOneMinute")}>+1m</button><button type="button" className="ty-touch-target ty-pr-btn" onClick={props.onRunBacktest}>{translate("ui.runBacktest", lang)}</button>{props.rectifyScanMs !== null ? <span className="ty-pr-pill ty-numeric">{props.rectifyScanMs.toFixed(1)} ms</span> : null}</div>
      <div className="ty-pr-row">{props.candidates.map((c) => <span key={c.offsetMinutes} className="ty-pr-pill ty-numeric">{c.offsetMinutes}m · {c.score.toFixed(1)} · D9 {c.d9} / D10 {c.d10}</span>)}</div>
      <div className="ty-pr-row"><span className="ty-pr-pill ty-numeric">{getGrahaName(props.selectedGraha, lang)} · H{props.housesRuled.join(", ")}</span><select className="ty-touch-target ty-pr-input" aria-label={translate("remedy.customTitle", lang)} value={props.requestedRemedyKind} onChange={onRemedy}>{REMEDY_KINDS.map((k) => <option key={k} value={k}>{REMEDY_KIND_LABELS[k]}</option>)}</select></div>
      <p className={verdict.allowed ? "ty-pr-pill ty-pr-ok" : "ty-pr-pill ty-pr-err"} role={verdict.allowed ? "status" : "alert"}>{translate(verdict.allowed ? "ui.allowed" : "ui.blocked", lang)}{lang === "en" ? ` — ${verdict.guidance}` : ""}</p>
      <CustomRemedyEditor {...props} />
    </section>
  );
}
export function PrashnaAndRectifyBench(props: PrashnaAndRectifyBenchProps) {
  const [live, setLive] = useState<LivePrashnaSnapshot | null>(null);
  const cast = (): void => { const snap = captureLivePrashnaSnapshot(new Date(), props.clinicLat ?? DEFAULT_CLINIC_LAT, props.clinicLon ?? DEFAULT_CLINIC_LON, props.horaryScheme, props.horarySeed, props.queryHouse); setLive(snap); props.onCaptureLivePrashna?.(snap); };
  return <><style>{PR_CSS}</style><div className="ty-pr" lang={props.language ?? "en"}><div className="ty-pr-grid"><PrashnaHeaderCard {...props} live={live} onCast={cast} /><RpAndLegendCard {...props} live={live} /></div><RectifyAndRemedySection {...props} /></div></>;
}
