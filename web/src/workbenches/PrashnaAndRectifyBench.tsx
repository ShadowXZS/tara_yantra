import type { ChangeEvent } from "react";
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
export interface PrashnaAndRectifyBenchProps {
  readonly clinicLat?: number; readonly clinicLon?: number; readonly horaryScheme: HoraryScheme; readonly horarySeed: number;
  readonly queryHouse: number; readonly significatorFilter: SignificatorFilterMode; readonly arudhaSignLabel: string;
  readonly applyingAspect: string; readonly rpFlags: readonly RpAbcdEntry[]; readonly rectifyScanMs: number | null;
  readonly rectifyOffsetSec: number; readonly candidates: readonly RectifyCandidateSummary[]; readonly selectedGraha: GrahaId;
  readonly remedyClass: RemedyGuardrailClass; readonly housesRuled: readonly number[]; readonly requestedRemedyKind: RemedyActionKind;
  readonly onHoraryChange: (scheme: HoraryScheme, seed: number, queryHouse: number) => void;
  readonly onFilterChange: (mode: SignificatorFilterMode) => void; readonly onNudge: (step: NudgeStepKind) => void;
  readonly onRunBacktest: () => void; readonly onRemedyChange: (kind: RemedyActionKind) => void;
}

const FILTERS: ReadonlyArray<readonly [SignificatorFilterMode, string]> = [["all", "All"], ["rp_only", "RP"], ["abcd_only", "ABCD"], ["rp_and_abcd", "RP + ABCD"]];
const REMEDY_KINDS: readonly RemedyActionKind[] = ["StrengtheningRatna", "Daana", "NakshatraDevata", "WeekdayCharity", "MantraPacification"];
const PR_CSS = `
.ty-pr{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}
.ty-pr-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}
.ty-pr-title{margin:0;font-size:var(--text-h3);font-weight:600}
.ty-pr-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
.ty-pr-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500}
.ty-pr-err{border-color:var(--color-error-text);color:var(--color-error-text);background:var(--color-surface-elevated)}
.ty-pr-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}
.ty-pr-btn{display:inline-flex;align-items:center;justify-content:center;padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer}
.ty-pr-btn[aria-pressed="true"],.ty-pr-btn:hover{border-color:var(--color-border-accent);color:var(--color-text-accent)}
.ty-pr-input{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-body-sm)}
.ty-pr-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}
`;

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

function PrashnaSection(props: PrashnaAndRectifyBenchProps) {
  const maxSeed = props.horaryScheme === "Kp249" ? 249 : 108;
  const lat = props.clinicLat ?? DEFAULT_CLINIC_LAT;
  const lon = props.clinicLon ?? DEFAULT_CLINIC_LON;
  const filtered = filterPrashnaSignificators(props.rpFlags, props.significatorFilter);
  const onScheme = (e: ChangeEvent<HTMLSelectElement>): void => {
    const scheme: HoraryScheme = e.target.value === "Kp108" ? "Kp108" : "Kp249";
    props.onHoraryChange(scheme, Math.min(props.horarySeed, scheme === "Kp249" ? 249 : 108), props.queryHouse);
  };
  return (
    <section className="ty-pr-card" aria-label="1-Click Prashna">
      <h2 className="ty-pr-title">1-Click Prashna</h2>
      <div className="ty-pr-row ty-numeric">
        <span className="ty-pr-pill">{lat.toFixed(4)}° N, {lon.toFixed(4)}° E</span>
        <span className="ty-pr-pill">Arudha: {props.horarySeed} % 12 = {props.horarySeed % 12} ({props.arudhaSignLabel})</span>
      </div>
      <div className="ty-pr-row">
        <select className="ty-touch-target ty-pr-input" aria-label="Horary scheme" value={props.horaryScheme} onChange={onScheme}><option value="Kp249">KP 1–249</option><option value="Kp108">KP 1–108</option></select>
        <input className="ty-touch-target ty-pr-input ty-numeric" type="number" aria-label="Horary seed" min={1} max={maxSeed} value={props.horarySeed} onChange={(e) => props.onHoraryChange(props.horaryScheme, Math.max(1, Math.min(maxSeed, Number(e.target.value) || 1)), props.queryHouse)} />
        <input className="ty-touch-target ty-pr-input ty-numeric" type="number" aria-label="Query house" min={1} max={12} value={props.queryHouse} onChange={(e) => props.onHoraryChange(props.horaryScheme, props.horarySeed, Math.max(1, Math.min(12, Number(e.target.value) || 1)))} />
      </div>
      <p className="ty-pr-muted">{props.applyingAspect}</p>
      <div className="ty-pr-row" role="group" aria-label="Significator filter">
        {FILTERS.map(([mode, label]) => <button key={mode} type="button" className="ty-touch-target ty-pr-btn" aria-pressed={props.significatorFilter === mode} onClick={() => props.onFilterChange(mode)}>{label}</button>)}
      </div>
      <div className="ty-pr-row" aria-label="Filtered RP and ABCD significators">
        {filtered.length === 0 ? <span className="ty-pr-muted">No grahas match the active RP/ABCD filter.</span> : null}
        {filtered.map((item) => <span key={item.graha} className="ty-pr-pill">{item.graha}{item.abcdGrades.length > 0 ? ` [${item.abcdGrades.join(",")}]` : ""}</span>)}
      </div>
    </section>
  );
}

function RectifyAndRemedySection(props: PrashnaAndRectifyBenchProps) {
  const verdict = evaluateRemedyGuardrail(props.selectedGraha, props.remedyClass, props.housesRuled, props.requestedRemedyKind);
  const onRemedy = (e: ChangeEvent<HTMLSelectElement>): void => {
    const found = REMEDY_KINDS.find((k) => k === e.target.value);
    if (found) props.onRemedyChange(found);
  };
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
      <div className="ty-pr-row">
        <span className="ty-pr-pill ty-numeric">{props.selectedGraha} · {props.remedyClass} · H{props.housesRuled.join(",")}</span>
        <select className="ty-touch-target ty-pr-input" aria-label="Remedy kind" value={props.requestedRemedyKind} onChange={onRemedy}>{REMEDY_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select>
      </div>
      <p className={verdict.allowed ? "ty-pr-pill ty-pr-ok" : "ty-pr-pill ty-pr-err"} role={verdict.allowed ? "status" : "alert"}>{verdict.allowed ? "Allowed" : `Blocked (${verdict.reasons.join(", ")})`} — {verdict.guidance}</p>
    </section>
  );
}

export function PrashnaAndRectifyBench(props: PrashnaAndRectifyBenchProps) {
  return (
    <>
      <style>{PR_CSS}</style>
      <div className="ty-pr"><PrashnaSection {...props} /><RectifyAndRemedySection {...props} /></div>
    </>
  );
}
