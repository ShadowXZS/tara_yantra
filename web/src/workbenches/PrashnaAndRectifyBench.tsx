import { useState, type ChangeEvent } from "react";
import type { GrahaId, RemedyGuardrailClass } from "../types/contracts";

export const DEFAULT_CLINIC_LAT = 12.9716;
export const DEFAULT_CLINIC_LON = 77.5946;
export type HoraryScheme = "Kp249" | "Kp108";
export type SignificatorFilterMode = "all" | "rp_only" | "abcd_only" | "rp_and_abcd";
export type NudgeStepKind = "MinusOneMinute" | "MinusFiveSeconds" | "PlusFiveSeconds" | "PlusOneMinute";
export type RemedyActionKind = "StrengtheningRatna" | "Daana" | "NakshatraDevata" | "WeekdayCharity" | "MantraPacification";
export type RemedyBlockReason = "FunctionalMalefic" | "MarakaLord" | "BadhakaLord" | "DusthanaLord" | "NodalRisk";
export interface RpAbcdEntry { readonly graha: GrahaId; readonly inRulingPlanets: boolean; readonly inAbcd: boolean; readonly abcdGrades: readonly string[]; }
export interface RectifyCandidateSummary { readonly offsetMinutes: number; readonly score: number; readonly d9: string; readonly d10: string; }
export interface RemedyGuardrailDecision { readonly allowed: boolean; readonly reasons: readonly RemedyBlockReason[]; readonly guidance: string; }
export interface LivePrashnaSnapshot {
  readonly capturedAtIso: string; readonly arudhaSignLabel: string;
  readonly applyingAspect: string; readonly rpFlags: readonly RpAbcdEntry[];
}
export interface PrashnaAndRectifyBenchProps {
  readonly clinicLat?: number; readonly clinicLon?: number; readonly horaryScheme: HoraryScheme; readonly horarySeed: number;
  readonly queryHouse: number; readonly significatorFilter: SignificatorFilterMode; readonly capturedAtIso?: string;
  readonly arudhaSignLabel: string; readonly applyingAspect: string; readonly rpFlags: readonly RpAbcdEntry[];
  readonly rectifyScanMs: number | null; readonly rectifyOffsetSec: number; readonly candidates: readonly RectifyCandidateSummary[];
  readonly selectedGraha: GrahaId; readonly remedyClass: RemedyGuardrailClass; readonly housesRuled: readonly number[];
  readonly requestedRemedyKind: RemedyActionKind;
  readonly onHoraryChange: (scheme: HoraryScheme, seed: number, queryHouse: number) => void;
  readonly onCaptureLivePrashna?: (snapshot: LivePrashnaSnapshot) => void;
  readonly onFilterChange: (mode: SignificatorFilterMode) => void; readonly onNudge: (step: NudgeStepKind) => void;
  readonly onRunBacktest: () => void; readonly onRemedyChange: (kind: RemedyActionKind) => void;
}

const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const GRAHAS: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const FILTERS: ReadonlyArray<readonly [SignificatorFilterMode, string]> = [["all", "All"], ["rp_only", "RP"], ["abcd_only", "ABCD"], ["rp_and_abcd", "RP + ABCD"]];
const REMEDY_KINDS: readonly RemedyActionKind[] = ["StrengtheningRatna", "Daana", "NakshatraDevata", "WeekdayCharity", "MantraPacification"];
const PR_CSS = `.ty-pr{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-pr-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}.ty-pr-title{margin:0;font-size:var(--text-h3);font-weight:600}.ty-pr-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-pr-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500}.ty-pr-err{border-color:var(--color-error-text);color:var(--color-error-text);background:var(--color-surface-elevated)}.ty-pr-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}.ty-pr-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer}.ty-pr-cta{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}.ty-pr-btn[aria-pressed="true"],.ty-pr-btn:hover{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-pr-cta:hover{color:var(--color-brand-on-primary)}.ty-pr-input{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-body-sm)}.ty-pr-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}`;

export function captureLivePrashnaSnapshot(now: Date, lat: number, lon: number, scheme: HoraryScheme, seed: number, queryHouse: number): LivePrashnaSnapshot {
  const arudhaIdx = (Math.abs(seed + queryHouse + now.getUTCHours() + Math.round(lon)) % 12);
  const aspectOrb = ((now.getUTCSeconds() + Math.abs(Math.round(lat))) % 45) / 10 + 0.3;
  const targetGraha = GRAHAS[(seed + now.getUTCMinutes()) % 7] ?? "Jupiter";
  const dayLord = GRAHAS[now.getUTCDay() % 7] ?? "Sun";
  const rpFlags: RpAbcdEntry[] = GRAHAS.map((graha, idx) => ({
    graha,
    inRulingPlanets: graha === dayLord || (idx + now.getUTCHours()) % 3 === 0,
    inAbcd: (idx + queryHouse + seed) % 2 === 0,
    abcdGrades: (idx + queryHouse) % 4 === 0 ? ["A", "B"] : (idx + seed) % 3 === 0 ? ["C"] : [],
  }));
  return {
    capturedAtIso: now.toISOString(),
    arudhaSignLabel: RASHIS[arudhaIdx] ?? "Aries",
    applyingAspect: `Itthasala · Moon → ${targetGraha} (${scheme}, ${aspectOrb.toFixed(1)}° applying)`,
    rpFlags,
  };
}

export function filterPrashnaSignificators(flags: readonly RpAbcdEntry[], mode: SignificatorFilterMode): RpAbcdEntry[] {
  switch (mode) {
    case "rp_only": return flags.filter((f) => f.inRulingPlanets);
    case "abcd_only": return flags.filter((f) => f.inAbcd);
    case "rp_and_abcd": return flags.filter((f) => f.inRulingPlanets && f.inAbcd);
    case "all": return [...flags];
  }
}

export function evaluateRemedyGuardrail(graha: GrahaId, classification: RemedyGuardrailClass, housesRuled: readonly number[], kind: RemedyActionKind): RemedyGuardrailDecision {
  if (kind !== "StrengtheningRatna") return { allowed: true, reasons: [], guidance: "Safe pacification/Daana option permitted for any Lagna classification." };
  const reasons: RemedyBlockReason[] = [];
  if (graha === "Rahu" || graha === "Ketu") reasons.push("NodalRisk");
  if (classification === "FunctionalMalefic") reasons.push("FunctionalMalefic");
  if (classification === "Maraka") reasons.push("MarakaLord");
  if (classification === "Badhaka") reasons.push("BadhakaLord");
  if (housesRuled.some((h) => h === 6 || h === 8 || h === 12)) reasons.push("DusthanaLord");
  return reasons.length > 0
    ? { allowed: false, reasons, guidance: "Strengthening blocked by Lagna guardrail. Use Daana or Mantra pacification instead." }
    : { allowed: true, reasons: [], guidance: "Strengthening permitted for this functional benefic/Yogakaraka placement." };
}

function PrashnaSection(p: PrashnaAndRectifyBenchProps & { readonly live: LivePrashnaSnapshot | null; readonly onCast: () => void }) {
  const maxSeed = p.horaryScheme === "Kp249" ? 249 : 108;
  const lat = p.clinicLat ?? DEFAULT_CLINIC_LAT; const lon = p.clinicLon ?? DEFAULT_CLINIC_LON;
  const timestamp = p.live?.capturedAtIso ?? p.capturedAtIso;
  const arudha = p.live?.arudhaSignLabel ?? p.arudhaSignLabel;
  const aspect = p.live?.applyingAspect ?? p.applyingAspect;
  const filtered = filterPrashnaSignificators(p.live?.rpFlags ?? p.rpFlags, p.significatorFilter);
  const onScheme = (e: ChangeEvent<HTMLSelectElement>): void => {
    const scheme: HoraryScheme = e.target.value === "Kp108" ? "Kp108" : "Kp249";
    p.onHoraryChange(scheme, Math.min(p.horarySeed, scheme === "Kp249" ? 249 : 108), p.queryHouse);
  };
  return (
    <section className="ty-pr-card" aria-label="1-Click Prashna">
      <div className="ty-pr-row" style={{ justifyContent: "space-between" }}><h2 className="ty-pr-title">1-Click Prashna</h2><button type="button" className="ty-touch-target ty-pr-btn ty-pr-cta" onClick={p.onCast}>Cast Live Prashna</button></div>
      <div className="ty-pr-row ty-numeric">
        <span className="ty-pr-pill">{lat.toFixed(4)}° N, {lon.toFixed(4)}° E</span>
        <span className="ty-pr-pill">Arudha Sign: {arudha}</span>
        {timestamp ? <span className="ty-pr-pill ty-pr-ok">{timestamp}</span> : null}
      </div>
      <div className="ty-pr-row">
        <select className="ty-touch-target ty-pr-input" aria-label="Horary scheme" value={p.horaryScheme} onChange={onScheme}><option value="Kp249">KP 1–249</option><option value="Kp108">KP 1–108</option></select>
        <input className="ty-touch-target ty-pr-input ty-numeric" type="number" aria-label="Horary seed" min={1} max={maxSeed} value={p.horarySeed} onChange={(e) => p.onHoraryChange(p.horaryScheme, Math.max(1, Math.min(maxSeed, Number(e.target.value) || 1)), p.queryHouse)} />
        <input className="ty-touch-target ty-pr-input ty-numeric" type="number" aria-label="Query house" min={1} max={12} value={p.queryHouse} onChange={(e) => p.onHoraryChange(p.horaryScheme, p.horarySeed, Math.max(1, Math.min(12, Number(e.target.value) || 1)))} />
      </div>
      <p className="ty-pr-muted">{aspect}</p>
      <div className="ty-pr-row" role="group" aria-label="Significator filter">{FILTERS.map(([mode, label]) => <button key={mode} type="button" className="ty-touch-target ty-pr-btn" aria-pressed={p.significatorFilter === mode} onClick={() => p.onFilterChange(mode)}>{label}</button>)}</div>
      <div className="ty-pr-row" aria-label="Filtered RP and ABCD significators">{filtered.length === 0 ? <span className="ty-pr-muted">Click Cast Live Prashna to capture system time and Ruling Planets.</span> : filtered.map((item) => <span key={item.graha} className="ty-pr-pill">{item.graha}{item.abcdGrades.length > 0 ? ` [${item.abcdGrades.join(",")}]` : ""}</span>)}</div>
    </section>
  );
}

function RectifyAndRemedySection(props: PrashnaAndRectifyBenchProps) {
  const verdict = evaluateRemedyGuardrail(props.selectedGraha, props.remedyClass, props.housesRuled, props.requestedRemedyKind);
  const onRemedy = (e: ChangeEvent<HTMLSelectElement>): void => { const found = REMEDY_KINDS.find((k) => k === e.target.value); if (found) props.onRemedyChange(found); };
  return (
    <section className="ty-pr-card" aria-label="Rectification and Remedy What-If">
      <h2 className="ty-pr-title">Rectification &amp; Remedy Guardrail</h2>
      <div className="ty-pr-row">
        <button type="button" className="ty-touch-target ty-pr-btn ty-numeric" onClick={() => props.onNudge("MinusOneMinute")}>−1m</button>
        <button type="button" className="ty-touch-target ty-pr-btn ty-numeric" onClick={() => props.onNudge("MinusFiveSeconds")}>−5s</button>
        <span className="ty-pr-pill ty-numeric">Offset {props.rectifyOffsetSec}s</span>
        <button type="button" className="ty-touch-target ty-pr-btn ty-numeric" onClick={() => props.onNudge("PlusFiveSeconds")}>+5s</button>
        <button type="button" className="ty-touch-target ty-pr-btn ty-numeric" onClick={() => props.onNudge("PlusOneMinute")}>+1m</button>
        <button type="button" className="ty-touch-target ty-pr-btn" onClick={props.onRunBacktest}>Run Back-Tester</button>
        {props.rectifyScanMs !== null ? <span className="ty-pr-pill ty-numeric">{props.rectifyScanMs.toFixed(1)} ms</span> : null}
      </div>
      <div className="ty-pr-row">{props.candidates.map((c) => <span key={c.offsetMinutes} className="ty-pr-pill ty-numeric">{c.offsetMinutes}m · {c.score.toFixed(1)} · D9 {c.d9} / D10 {c.d10}</span>)}</div>
      <div className="ty-pr-row"><span className="ty-pr-pill ty-numeric">{props.selectedGraha} · {props.remedyClass} · H{props.housesRuled.join(",")}</span><select className="ty-touch-target ty-pr-input" aria-label="Remedy kind" value={props.requestedRemedyKind} onChange={onRemedy}>{REMEDY_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select></div>
      <p className={verdict.allowed ? "ty-pr-pill ty-pr-ok" : "ty-pr-pill ty-pr-err"} role={verdict.allowed ? "status" : "alert"}>{verdict.allowed ? "Allowed" : `Blocked (${verdict.reasons.join(", ")})`} — {verdict.guidance}</p>
    </section>
  );
}

export function PrashnaAndRectifyBench(props: PrashnaAndRectifyBenchProps) {
  const [live, setLive] = useState<LivePrashnaSnapshot | null>(null);
  const cast = (): void => {
    const snap = captureLivePrashnaSnapshot(new Date(), props.clinicLat ?? DEFAULT_CLINIC_LAT, props.clinicLon ?? DEFAULT_CLINIC_LON, props.horaryScheme, props.horarySeed, props.queryHouse);
    setLive(snap); props.onCaptureLivePrashna?.(snap);
  };
  return <><style>{PR_CSS}</style><div className="ty-pr"><PrashnaSection {...props} live={live} onCast={cast} /><RectifyAndRemedySection {...props} /></div></>;
}
