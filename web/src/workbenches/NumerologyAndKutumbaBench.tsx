import { useState } from "react";
import type { KutumbaMemberRecord } from "../state/consultationStore";
import { MAX_TIME_TRAVEL_DATE, MIN_TIME_TRAVEL_DATE, RASHI_NAMES, getTransitStateAt, type TransitBoundaryKind } from "../state/timeTravel";
import { IMMEDIATE_RELATIONS, type FamilyImpactEdge, type ImmediateRelation } from "../types/contracts";

export interface CheckItemResult { readonly normalized: string; readonly total: number; readonly clash: boolean; readonly reason?: string; }
export interface NumerologySummary {
  readonly mulank: number; readonly bhagyank: number; readonly masterNumbers: readonly number[];
  readonly kua: number; readonly personalYear: number; readonly personalMonth: number; readonly personalDay: number;
  readonly gridCounts: readonly number[]; readonly completedPlanes: readonly string[]; readonly missingDigits: readonly number[];
  readonly chaldeanScore: number; readonly pythagoreanScore: number;
  readonly mulankClash?: boolean; readonly bhagyankClash?: boolean; readonly clashNotes?: readonly string[];
  readonly phoneResult?: CheckItemResult; readonly plateResult?: CheckItemResult;
}
export interface KutumbaMemberNode { readonly clientId: string; readonly name: string; readonly relation: ImmediateRelation; readonly birthDateIso?: string; }
export interface MatrixEdgeSummary { readonly fromId: string; readonly toId: string; readonly relation: ImmediateRelation; readonly score: number; readonly sharedAxis: string; }
export interface HeatmapYearCell { readonly year: number; readonly window: "Golden" | "Pressure" | "Balanced" | "Mixed"; }
export type SaturnPhase = "SadeSatiRising" | "SadeSatiPeak" | "SadeSatiSetting" | "AshtamaShani" | "None";
export interface SaturnStatusItem { readonly memberId: string; readonly name: string; readonly phase: SaturnPhase; }
export interface RoleWarning { readonly relation: ImmediateRelation; readonly message: string; }
export interface ParentalCheckItem { readonly relation: "Father" | "Mother"; readonly name: string; readonly house: 9 | 4; readonly karaka: "Sun" | "Moon"; readonly status: string; readonly rashiLabel: string; }
export interface CombinedLoShuSummary { readonly gridCounts: readonly number[]; readonly totalDigits: number; readonly completedPlanes: readonly string[]; readonly missingDigits: readonly number[]; }
export interface HouseholdAnalysis { readonly heatmap: readonly HeatmapYearCell[]; readonly saturnStatuses: readonly SaturnStatusItem[]; readonly saturnOverlapCount: number; readonly parentalChecks: readonly ParentalCheckItem[]; readonly combinedLoShu: CombinedLoShuSummary; }
export interface NumerologyAndKutumbaBenchProps {
  readonly fullName?: string; readonly gender?: "Male" | "Female"; readonly birthDateIso?: string; readonly birthTimeLocal?: string;
  readonly onIdentityChange?: (fullName: string, gender: "Male" | "Female") => void;
  readonly numerology: NumerologySummary | null; readonly members: readonly KutumbaMemberNode[];
  readonly edges: readonly FamilyImpactEdge[]; readonly matrix: readonly MatrixEdgeSummary[];
  readonly heatmap: readonly HeatmapYearCell[]; readonly saturnStatuses: readonly SaturnStatusItem[];
  readonly parentalChecks?: readonly ParentalCheckItem[]; readonly combinedLoShu?: CombinedLoShuSummary;
  readonly cursorDateIso: string; readonly onCursorChange: (dateIso: string) => void;
  readonly onJumpBoundary: (kind: TransitBoundaryKind) => void; readonly onSelectMatrixEdge: (fromId: string, toId: string) => void;
  readonly onAddMemberRole: (relation: ImmediateRelation, alternateNote?: string) => void;
}

const LO_SHU_ORDER: readonly number[] = [4, 9, 2, 3, 5, 7, 8, 1, 6];
const SOLE_ROLES: readonly ImmediateRelation[] = ["Father", "Mother", "Wife"];
const CHALDEAN: Record<string, number> = { A: 1, I: 1, J: 1, Q: 1, Y: 1, B: 2, K: 2, R: 2, C: 3, G: 3, L: 3, S: 3, D: 4, M: 4, T: 4, E: 5, H: 5, N: 5, X: 5, U: 6, V: 6, W: 6, O: 7, Z: 7, F: 8, P: 8 };
const ANTI: Record<number, readonly number[]> = { 1: [8], 2: [4, 8, 9], 3: [6], 4: [2, 9], 6: [3], 8: [1, 2, 9], 9: [2, 4, 8] };
const PLANES: ReadonlyArray<readonly [string, readonly [number, number, number]]> = [["4-9-2", [4, 9, 2]], ["3-5-7", [3, 5, 7]], ["8-1-6", [8, 1, 6]], ["4-3-8", [4, 3, 8]], ["9-5-1", [9, 5, 1]], ["2-7-6", [2, 7, 6]], ["4-5-6", [4, 5, 6]], ["2-5-8", [2, 5, 8]]];
const PHASE_LABEL: Record<SaturnPhase, string> = { SadeSatiRising: "Sade Sati (Rising)", SadeSatiPeak: "Sade Sati (Peak)", SadeSatiSetting: "Sade Sati (Setting)", AshtamaShani: "Ashtama Shani (8th)", None: "Clear" };
const NK_CSS = `.ty-nk{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-nk-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}.ty-nk-title{margin:0;font-size:var(--text-h2);font-weight:600}.ty-nk-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-nk-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-nk-grid{display:grid;grid-template-columns:repeat(3,minmax(44px,1fr));gap:var(--space-1);max-width:240px}.ty-nk-hm{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:var(--space-1)}.ty-nk-cell{padding:var(--space-2);border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-muted);text-align:center;font-size:var(--text-caption)}.ty-nk-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500}.ty-nk-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}.ty-nk-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}.ty-nk-btn,.ty-nk-input{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);font-size:var(--text-body-sm)}.ty-nk-btn{background:var(--color-surface-elevated);cursor:pointer;font-weight:600}.ty-nk-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}`;

const digitSum = (n: number): number => String(Math.abs(Math.trunc(n))).split("").reduce((a, c) => a + Number(c), 0);
const reduceRoot = (n: number): number => { let v = Math.abs(Math.trunc(n)); while (v > 9) v = digitSum(v); return v; };
const reduceMaster = (n: number): number | null => { let v = Math.abs(Math.trunc(n)); while (v > 9 && v !== 11 && v !== 22 && v !== 33) v = digitSum(v); return v === 11 || v === 22 || v === 33 ? v : null; };
export const computeKua = (year: number, gender: "Male" | "Female"): number => { const yr = reduceRoot(year); const raw = gender === "Male" ? reduceRoot(Math.max(1, 11 - yr)) : reduceRoot(4 + yr); return raw === 5 ? (gender === "Male" ? 2 : 8) : raw; };
export const scoreTextChaldean = (text: string): number => { let s = 0; for (const ch of text.toUpperCase()) s += CHALDEAN[ch] ?? (/[0-9]/.test(ch) ? Number(ch) : 0); return s > 0 ? reduceRoot(s) : 0; };
export const scoreTextPythagorean = (text: string): number => { let s = 0; for (const ch of text.toUpperCase()) { const c = ch.charCodeAt(0); if (c >= 65 && c <= 90) s += ((c - 65) % 9) + 1; else if (c >= 48 && c <= 57) s += Number(ch); } return s > 0 ? reduceRoot(s) : 0; };

export function computeLiveNumerology(fullName: string, gender: "Male" | "Female", birthDateIso: string, targetDateIso = "2026-12-29"): NumerologySummary | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDateIso.trim()); const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(targetDateIso.trim()); if (!m || !t) return null;
  const [by, bm, bd] = [Number(m[1]), Number(m[2]), Number(m[3])]; const [ty, tm, td] = [Number(t[1]), Number(t[2]), Number(t[3])];
  const mulankRoot = reduceRoot(bd); const dobSum = digitSum(by) + digitSum(bm) + digitSum(bd); const bhagyankRoot = reduceRoot(dobSum);
  const masters = [reduceMaster(bd), reduceMaster(dobSum)].filter((v): v is number => v !== null);
  const counts = Array<number>(9).fill(0); for (const ch of `${bd}${bm}${by}`) { const d = Number(ch); if (d >= 1 && d <= 9) counts[d - 1] = (counts[d - 1] ?? 0) + 1; }
  const py = reduceRoot(digitSum(bd) + digitSum(bm) + digitSum(ty)); const pm = reduceRoot(py + tm); const pd = reduceRoot(pm + td);
  const chScore = scoreTextChaldean(fullName); const pyScore = scoreTextPythagorean(fullName);
  const mClash = chScore > 0 && (ANTI[mulankRoot] ?? []).includes(chScore); const bClash = chScore > 0 && (ANTI[bhagyankRoot] ?? []).includes(chScore);
  const clashNotes = [...(mClash ? [`Chaldean ${chScore} clashes with Mulank ${mulankRoot}`] : []), ...(bClash ? [`Chaldean ${chScore} clashes with Bhagyank ${bhagyankRoot}`] : [])];
  return { mulank: masters[0] ?? mulankRoot, bhagyank: masters[1] ?? bhagyankRoot, masterNumbers: [...new Set(masters)], kua: computeKua(by, gender), personalYear: py, personalMonth: pm, personalDay: pd, gridCounts: counts, completedPlanes: PLANES.filter(([, ds]) => ds.every((d) => (counts[d - 1] ?? 0) > 0)).map(([id]) => id), missingDigits: [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => (counts[d - 1] ?? 0) === 0), chaldeanScore: chScore, pythagoreanScore: pyScore, mulankClash: mClash, bhagyankClash: bClash, clashNotes };
}
export function buildCombinedFamilyLoShu(dobs: readonly string[]): CombinedLoShuSummary {
  const counts = Array<number>(9).fill(0); for (const dob of dobs) for (const ch of dob.replace(/\D/g, "")) { const d = Number(ch); if (d >= 1 && d <= 9) counts[d - 1] = (counts[d - 1] ?? 0) + 1; }
  return { gridCounts: counts, totalDigits: counts.reduce((a, b) => a + b, 0), completedPlanes: PLANES.filter(([, ds]) => ds.every((d) => (counts[d - 1] ?? 0) > 0)).map(([id]) => id), missingDigits: [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => (counts[d - 1] ?? 0) === 0) };
}
const moonSignForMember = (m: KutumbaMemberRecord): number => { const idx = RASHI_NAMES.findIndex((r) => r.toLowerCase() === m.fallbackRashi.trim().toLowerCase()); return m.tobUnknown && idx >= 0 ? idx : (digitSum(Number(m.birthDateIso.replace(/\D/g, "") || 0)) + (idx >= 0 ? idx : 0)) % 12; };
const saturnPhase = (moon: number, sat: number): SaturnPhase => { const d = (sat - moon + 12) % 12; return d === 11 ? "SadeSatiRising" : d === 0 ? "SadeSatiPeak" : d === 1 ? "SadeSatiSetting" : d === 7 ? "AshtamaShani" : "None"; };

export function buildHouseholdAnalysis(members: readonly KutumbaMemberRecord[], cursorDateIso: string): HouseholdAnalysis {
  const satNow = getTransitStateAt("Saturn", cursorDateIso).signIndex; const startYr = Number(cursorDateIso.slice(0, 4)) || 2026;
  const saturnStatuses: SaturnStatusItem[] = members.map((m) => ({ memberId: m.memberId, name: m.name, phase: saturnPhase(moonSignForMember(m), satNow) }));
  const heatmap: HeatmapYearCell[] = Array.from({ length: 20 }, (_, i) => {
    const year = startYr + i; const satYr = getTransitStateAt("Saturn", `${Math.min(2040, Math.max(2026, year))}-06-15`).signIndex; let g = 0; let p = 0;
    for (const m of members) { const ph = saturnPhase(moonSignForMember(m), (satYr + (year > 2040 ? Math.floor((year - 2040) / 2.5) : 0)) % 12); if (ph !== "None") p += 1; else if (((year + digitSum(Number(m.birthDateIso.slice(0, 4) || 1990))) % 3) === 0) g += 1; }
    return { year, window: g >= 1 && p >= 1 ? "Mixed" : p >= 1 ? "Pressure" : g >= 1 ? "Golden" : "Balanced" };
  });
  const parentalChecks: ParentalCheckItem[] = (["Father", "Mother"] as const).flatMap((rel) => { const found = members.find((m) => m.role === rel); if (!found) return []; return [{ relation: rel, name: found.name, house: rel === "Father" ? 9 : 4, karaka: rel === "Father" ? "Sun" : "Moon", status: found.tobUnknown ? "Fallback Moon/Rashi cross-check" : "Aligned for review", rashiLabel: RASHI_NAMES[moonSignForMember(found)] ?? "Aries" }]; });
  return { heatmap, saturnStatuses, saturnOverlapCount: saturnStatuses.filter((s) => s.phase !== "None").length, parentalChecks, combinedLoShu: buildCombinedFamilyLoShu(members.map((m) => m.birthDateIso)) };
}
export function detectDuplicateSoleRoles(edges: readonly FamilyImpactEdge[]): RoleWarning[] {
  const counts = new Map<ImmediateRelation, number>();
  for (const edge of edges) if (SOLE_ROLES.some((r) => r === edge.relation) && (edge.alternateNote ?? "").trim().length === 0) counts.set(edge.relation, (counts.get(edge.relation) ?? 0) + 1);
  return [...counts.entries()].filter(([, c]) => c > 1).map(([relation, count]) => ({ relation, message: `Duplicate sole role "${relation}" (${count} links) — verify primary relationship.` }));
}

function KutumbaSection(p: { readonly props: NumerologyAndKutumbaBenchProps; readonly warnings: readonly RoleWarning[]; readonly selIdx: number; readonly onSel: (i: number) => void }) {
  const { props } = p; const [role, setRole] = useState<ImmediateRelation>("Father");
  const nameById = (id: string): string => props.members.find((m) => m.clientId === id)?.name ?? id;
  const activeEdge = props.matrix[p.selIdx] ?? props.matrix[0] ?? null;
  const parental = props.parentalChecks ?? (["Father", "Mother"] as const).flatMap((rel) => { const m = props.members.find((x) => x.relation === rel); return m ? [{ relation: rel, name: m.name, house: rel === "Father" ? 9 as const : 4 as const, karaka: rel === "Father" ? "Sun" as const : "Moon" as const, status: "Cross-check active", rashiLabel: "Linked" }] : []; });
  const famLoShu = props.combinedLoShu ?? (props.members.some((m) => m.birthDateIso) ? buildCombinedFamilyLoShu(props.members.map((m) => m.birthDateIso ?? "")) : null);
  return (
    <section className="ty-nk-card" aria-label="Kutumba Deep Analysis">
      <div className="ty-nk-row" style={{ justifyContent: "space-between" }}><h3 className="ty-nk-h3">Kutumba Bidirectional Impact</h3><span className="ty-nk-pill ty-numeric">{`${MIN_TIME_TRAVEL_DATE} – ${MAX_TIME_TRAVEL_DATE} · ${props.cursorDateIso}`}</span></div>
      <div className="ty-nk-row"><select className="ty-touch-target ty-nk-input" aria-label="Family role" value={role} onChange={(e) => { const r = IMMEDIATE_RELATIONS.find((x) => x === e.target.value); if (r) setRole(r); }}>{IMMEDIATE_RELATIONS.map((r) => <option key={r} value={r}>{r}</option>)}</select><button type="button" className="ty-touch-target ty-nk-btn" onClick={() => props.onAddMemberRole(role)}>Add Role</button><button type="button" className="ty-touch-target ty-nk-btn" onClick={() => props.onJumpBoundary("SATURN_SHIFT")}>Next Saturn Shift</button></div>
      {p.warnings.map((w) => <p key={w.relation} className="ty-nk-pill ty-nk-warn" role="alert">{w.message}</p>)}
      <div className="ty-nk-row">{props.matrix.map((e, i) => <button key={`${e.fromId}-${e.toId}`} type="button" className="ty-touch-target ty-nk-btn ty-numeric" aria-pressed={p.selIdx === i} onClick={() => { p.onSel(i); props.onSelectMatrixEdge(e.fromId, e.toId); }}>{`${nameById(e.fromId)} ↔ ${nameById(e.toId)} (${e.score.toFixed(1)})`}</button>)}</div>
      {activeEdge ? <div className="ty-nk-pill ty-numeric">{`${nameById(activeEdge.fromId)} → ${nameById(activeEdge.toId)} · ${activeEdge.relation} · ${activeEdge.sharedAxis} · Score ${activeEdge.score.toFixed(1)}`}</div> : <p className="ty-nk-muted">No bidirectional edges yet (N/A).</p>}
      <div className="ty-nk-hm ty-numeric">{props.heatmap.map((h) => <div key={h.year} className={h.window === "Golden" ? "ty-nk-cell ty-nk-ok" : h.window === "Pressure" || h.window === "Mixed" ? "ty-nk-cell ty-nk-warn" : "ty-nk-cell"}>{`${h.year}: ${h.window}`}</div>)}</div>
      <div className="ty-nk-row">{props.saturnStatuses.map((s) => <span key={s.memberId} className={s.phase === "None" ? "ty-nk-pill" : "ty-nk-pill ty-nk-warn"}>{`${s.name}: ${PHASE_LABEL[s.phase]}`}</span>)}</div>
      <div className="ty-nk-row">{parental.length > 0 ? parental.map((c) => <span key={c.relation} className="ty-nk-pill">{`${c.house}th House (${c.relation}): ${c.name} · ${c.karaka} · ${c.status}`}</span>) : <span className="ty-nk-muted">9th / 4th House Checks: N/A</span>}</div>
      <div className="ty-nk-row ty-numeric">{famLoShu ? <><strong>Family Lo Shu:</strong><span className="ty-nk-pill">{`Digits ${famLoShu.totalDigits}`}</span>{famLoShu.completedPlanes.map((pl) => <span key={pl} className="ty-nk-pill ty-nk-ok">{`Plane ${pl}`}</span>)}{famLoShu.missingDigits.length > 0 ? <span className="ty-nk-pill ty-nk-warn">{`Missing: ${famLoShu.missingDigits.join(", ")}`}</span> : null}</> : <span className="ty-nk-muted">Family Lo Shu: N/A</span>}</div>
    </section>
  );
}

export function NumerologyAndKutumbaBench(props: NumerologyAndKutumbaBenchProps) {
  const [localName, setLocalName] = useState(props.fullName ?? ""); const [localGender, setLocalGender] = useState<"Male" | "Female">(props.gender ?? "Male"); const [selIdx, setSelIdx] = useState(0);
  const activeName = props.fullName ?? localName; const activeGender = props.gender ?? localGender;
  const data = props.numerology ?? (props.birthDateIso ? computeLiveNumerology(activeName, activeGender, props.birthDateIso, props.cursorDateIso) : null);
  const warnings = detectDuplicateSoleRoles(props.edges);
  const onName = (v: string): void => { setLocalName(v); props.onIdentityChange?.(v, activeGender); };
  const onGender = (v: "Male" | "Female"): void => { setLocalGender(v); props.onIdentityChange?.(activeName, v); };
  return (
    <><style>{NK_CSS}</style><div className="ty-nk">
      <section className="ty-nk-card" aria-label="Numerology and Lo Shu"><h2 className="ty-nk-title">Numerology &amp; Lo Shu</h2>
        <div className="ty-nk-row"><input className="ty-touch-target ty-nk-input" aria-label="Numerology name" placeholder="Full name for Chaldean & Pythagorean" value={activeName} onChange={(e) => onName(e.target.value)} /><select className="ty-touch-target ty-nk-input" aria-label="Numerology gender" value={activeGender} onChange={(e) => onGender(e.target.value === "Female" ? "Female" : "Male")}><option value="Male">Male</option><option value="Female">Female</option></select><span className="ty-nk-pill ty-numeric">{props.birthTimeLocal ? `Birth Time: ${props.birthTimeLocal}` : "Birth Time: not specified"}</span></div>
        {!data ? <p className="ty-nk-muted">Enter birth details to calculate Mulank, Bhagyank, Kua, and Lo Shu planes.</p> : <>
          <div className="ty-nk-row ty-numeric"><span className="ty-nk-pill">{`Mulank ${data.mulank}`}</span><span className="ty-nk-pill">{`Bhagyank ${data.bhagyank}`}</span>{data.masterNumbers.length > 0 ? <span className="ty-nk-pill ty-nk-ok">{`Master ${data.masterNumbers.join("/")}`}</span> : null}<span className="ty-nk-pill">{`Kua ${data.kua} (${activeGender})`}</span><span className="ty-nk-pill">{`PY/PM/PD ${data.personalYear}/${data.personalMonth}/${data.personalDay}`}</span><span className="ty-nk-pill">{`Chaldean ${data.chaldeanScore} · Pythagorean ${data.pythagoreanScore}`}</span>{data.phoneResult ? <span className={data.phoneResult.clash ? "ty-nk-pill ty-nk-warn" : "ty-nk-pill"}>{`Phone ${data.phoneResult.normalized}: ${data.phoneResult.total}`}</span> : null}{data.plateResult ? <span className={data.plateResult.clash ? "ty-nk-pill ty-nk-warn" : "ty-nk-pill"}>{`Plate ${data.plateResult.normalized}: ${data.plateResult.total}${data.plateResult.reason ? ` (${data.plateResult.reason})` : ""}`}</span> : null}</div>
          {(data.clashNotes ?? []).map((n) => <p key={n} className="ty-nk-pill ty-nk-warn" role="alert">{n}</p>)}
          <div className="ty-nk-grid" aria-label="3x3 Lo Shu grid">{LO_SHU_ORDER.map((d) => <div key={d} className="ty-nk-cell ty-numeric"><strong>{d}</strong> <span>{`×${data.gridCounts[d - 1] ?? 0}`}</span></div>)}</div>
          <div className="ty-nk-row ty-numeric">{data.completedPlanes.map((pl) => <span key={pl} className="ty-nk-pill ty-nk-ok">{`Plane ${pl}`}</span>)}{data.missingDigits.length > 0 ? <span className="ty-nk-pill ty-nk-warn">{`Missing: ${data.missingDigits.join(", ")}`}</span> : null}</div>
        </>}
      </section>
      <KutumbaSection props={props} warnings={warnings} selIdx={selIdx} onSel={setSelIdx} />
    </div></>
  );
}
