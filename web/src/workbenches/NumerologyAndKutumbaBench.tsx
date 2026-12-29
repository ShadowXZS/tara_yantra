import { useState } from "react";
import type { FamilyImpactEdge, ImmediateRelation } from "../types/contracts";
import type { TransitBoundaryKind } from "../state/timeTravel";

export interface CheckItemResult { readonly normalized: string; readonly total: number; readonly clash: boolean; readonly reason?: string; }
export interface NumerologySummary {
  readonly mulank: number; readonly bhagyank: number; readonly masterNumbers: readonly number[];
  readonly kua: number; readonly personalYear: number; readonly personalMonth: number; readonly personalDay: number;
  readonly gridCounts: readonly number[]; readonly completedPlanes: readonly string[]; readonly missingDigits: readonly number[];
  readonly chaldeanScore: number; readonly pythagoreanScore: number;
  readonly mulankClash?: boolean; readonly bhagyankClash?: boolean; readonly clashNotes?: readonly string[];
  readonly phoneResult?: CheckItemResult; readonly plateResult?: CheckItemResult;
}
export interface KutumbaMemberNode { readonly clientId: string; readonly name: string; readonly relation: ImmediateRelation; }
export interface MatrixEdgeSummary { readonly fromId: string; readonly toId: string; readonly relation: ImmediateRelation; readonly score: number; readonly sharedAxis: string; }
export interface HeatmapYearCell { readonly year: number; readonly window: "Golden" | "Pressure" | "Balanced" | "Mixed"; }
export type SaturnPhase = "SadeSatiRising" | "SadeSatiPeak" | "SadeSatiSetting" | "AshtamaShani" | "None";
export interface SaturnStatusItem { readonly memberId: string; readonly name: string; readonly phase: SaturnPhase; }
export interface RoleWarning { readonly relation: ImmediateRelation; readonly message: string; }
export interface NumerologyAndKutumbaBenchProps {
  readonly fullName?: string; readonly gender?: "Male" | "Female"; readonly birthDateIso?: string;
  readonly onIdentityChange?: (fullName: string, gender: "Male" | "Female") => void;
  readonly numerology: NumerologySummary | null; readonly members: readonly KutumbaMemberNode[];
  readonly edges: readonly FamilyImpactEdge[]; readonly matrix: readonly MatrixEdgeSummary[];
  readonly heatmap: readonly HeatmapYearCell[]; readonly saturnStatuses: readonly SaturnStatusItem[];
  readonly cursorDateIso: string; readonly onCursorChange: (dateIso: string) => void;
  readonly onJumpBoundary: (kind: TransitBoundaryKind) => void;
  readonly onSelectMatrixEdge: (fromId: string, toId: string) => void;
  readonly onAddMemberRole: (relation: ImmediateRelation, alternateNote?: string) => void;
}

const LO_SHU_ORDER: readonly number[] = [4, 9, 2, 3, 5, 7, 8, 1, 6];
const SOLE_ROLES: readonly ImmediateRelation[] = ["Father", "Mother", "Wife"];
const CHALDEAN: Record<string, number> = { A: 1, I: 1, J: 1, Q: 1, Y: 1, B: 2, K: 2, R: 2, C: 3, G: 3, L: 3, S: 3, D: 4, M: 4, T: 4, E: 5, H: 5, N: 5, X: 5, U: 6, V: 6, W: 6, O: 7, Z: 7, F: 8, P: 8 };
const ANTI: Record<number, readonly number[]> = { 1: [8], 2: [4, 8, 9], 3: [6], 4: [2, 9], 6: [3], 8: [1, 2, 9], 9: [2, 4, 8] };
const PLANES: ReadonlyArray<readonly [string, readonly [number, number, number]]> = [["4-9-2", [4, 9, 2]], ["3-5-7", [3, 5, 7]], ["8-1-6", [8, 1, 6]], ["4-3-8", [4, 3, 8]], ["9-5-1", [9, 5, 1]], ["2-7-6", [2, 7, 6]], ["4-5-6", [4, 5, 6]], ["2-5-8", [2, 5, 8]]];
const NK_CSS = `.ty-nk{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-nk-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}.ty-nk-title{margin:0;font-size:var(--text-h3);font-weight:600}.ty-nk-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-nk-grid{display:grid;grid-template-columns:repeat(3,minmax(44px,1fr));gap:var(--space-1);max-width:240px}.ty-nk-cell{padding:var(--space-2);border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-muted);text-align:center;font-size:var(--text-body-sm)}.ty-nk-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500}.ty-nk-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}.ty-nk-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}.ty-nk-input{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);font-size:var(--text-body-sm)}.ty-nk-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}`;

const digitSum = (n: number): number => String(Math.abs(Math.trunc(n))).split("").reduce((a, c) => a + Number(c), 0);
const reduceRoot = (n: number): number => { let v = Math.abs(Math.trunc(n)); while (v > 9) v = digitSum(v); return v; };
const reduceMaster = (n: number): number | null => { let v = Math.abs(Math.trunc(n)); while (v > 9 && v !== 11 && v !== 22 && v !== 33) v = digitSum(v); return v === 11 || v === 22 || v === 33 ? v : null; };

export function computeKua(year: number, gender: "Male" | "Female"): number {
  const yr = reduceRoot(year);
  const raw = gender === "Male" ? reduceRoot(Math.max(1, 11 - yr)) : reduceRoot(4 + yr);
  return raw === 5 ? (gender === "Male" ? 2 : 8) : raw;
}

export function scoreTextChaldean(text: string): number {
  let sum = 0;
  for (const ch of text.toUpperCase()) sum += CHALDEAN[ch] ?? (/[0-9]/.test(ch) ? Number(ch) : 0);
  return sum > 0 ? reduceRoot(sum) : 0;
}

export function scoreTextPythagorean(text: string): number {
  let sum = 0;
  for (const ch of text.toUpperCase()) {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) sum += ((code - 65) % 9) + 1;
    else if (code >= 48 && code <= 57) sum += Number(ch);
  }
  return sum > 0 ? reduceRoot(sum) : 0;
}

export function computeLiveNumerology(fullName: string, gender: "Male" | "Female", birthDateIso: string, targetDateIso = "2026-12-29"): NumerologySummary | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDateIso.trim());
  const t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(targetDateIso.trim());
  if (!m || !t) return null;
  const by = Number(m[1]); const bm = Number(m[2]); const bd = Number(m[3]);
  const ty = Number(t[1]); const tm = Number(t[2]); const td = Number(t[3]);
  const mulankRoot = reduceRoot(bd);
  const dobSum = digitSum(by) + digitSum(bm) + digitSum(bd);
  const bhagyankRoot = reduceRoot(dobSum);
  const masters = [reduceMaster(bd), reduceMaster(dobSum)].filter((v): v is number => v !== null);
  const counts = Array<number>(9).fill(0);
  for (const ch of `${bd}${bm}${by}`) { const d = Number(ch); if (d >= 1 && d <= 9) counts[d - 1] = (counts[d - 1] ?? 0) + 1; }
  const py = reduceRoot(digitSum(bd) + digitSum(bm) + digitSum(ty));
  const pm = reduceRoot(py + tm);
  const pd = reduceRoot(pm + td);
  const chScore = scoreTextChaldean(fullName);
  const pyScore = scoreTextPythagorean(fullName);
  const mClash = chScore > 0 && (ANTI[mulankRoot] ?? []).includes(chScore);
  const bClash = chScore > 0 && (ANTI[bhagyankRoot] ?? []).includes(chScore);
  const clashNotes = [...(mClash ? [`Chaldean ${chScore} clashes with Mulank ${mulankRoot}`] : []), ...(bClash ? [`Chaldean ${chScore} clashes with Bhagyank ${bhagyankRoot}`] : [])];
  return {
    mulank: masters[0] ?? mulankRoot, bhagyank: masters[1] ?? bhagyankRoot, masterNumbers: [...new Set(masters)],
    kua: computeKua(by, gender), personalYear: py, personalMonth: pm, personalDay: pd, gridCounts: counts,
    completedPlanes: PLANES.filter(([, ds]) => ds.every((d) => (counts[d - 1] ?? 0) > 0)).map(([id]) => id),
    missingDigits: [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => (counts[d - 1] ?? 0) === 0),
    chaldeanScore: chScore, pythagoreanScore: pyScore, mulankClash: mClash, bhagyankClash: bClash, clashNotes,
  };
}

export function detectDuplicateSoleRoles(edges: readonly FamilyImpactEdge[]): RoleWarning[] {
  const counts = new Map<ImmediateRelation, number>();
  for (const edge of edges) {
    if (SOLE_ROLES.some((r) => r === edge.relation) && (edge.alternateNote ?? "").trim().length === 0) counts.set(edge.relation, (counts.get(edge.relation) ?? 0) + 1);
  }
  return [...counts.entries()].filter(([, c]) => c > 1).map(([relation, count]) => ({ relation, message: `Duplicate sole role "${relation}" (${count} links) — verify primary relationship.` }));
}

export function NumerologyAndKutumbaBench(props: NumerologyAndKutumbaBenchProps) {
  const [localName, setLocalName] = useState(props.fullName ?? "");
  const [localGender, setLocalGender] = useState<"Male" | "Female">(props.gender ?? "Male");
  const activeName = props.fullName ?? localName;
  const activeGender = props.gender ?? localGender;
  const data = props.numerology ?? (props.birthDateIso ? computeLiveNumerology(activeName, activeGender, props.birthDateIso, props.cursorDateIso) : null);
  const warnings = detectDuplicateSoleRoles(props.edges);
  const onName = (v: string): void => { setLocalName(v); props.onIdentityChange?.(v, activeGender); };
  const onGender = (v: "Male" | "Female"): void => { setLocalGender(v); props.onIdentityChange?.(activeName, v); };
  return (
    <><style>{NK_CSS}</style>
      <div className="ty-nk">
        <section className="ty-nk-card" aria-label="Numerology and Lo Shu">
          <h2 className="ty-nk-title">Numerology &amp; Lo Shu</h2>
          <div className="ty-nk-row">
            <input className="ty-touch-target ty-nk-input" aria-label="Numerology name" placeholder="Full name for Chaldean & Pythagorean" value={activeName} onChange={(e) => onName(e.target.value)} />
            <select className="ty-touch-target ty-nk-input" aria-label="Numerology gender" value={activeGender} onChange={(e) => onGender(e.target.value === "Female" ? "Female" : "Male")}><option value="Male">Male</option><option value="Female">Female</option></select>
          </div>
          {!data ? <p className="ty-nk-muted">Enter a birth date above to calculate Mulank, Bhagyank, Kua, and Lo Shu planes.</p> : (
            <>
              <div className="ty-nk-row ty-numeric">
                <span className="ty-nk-pill">Mulank {data.mulank}</span><span className="ty-nk-pill">Bhagyank {data.bhagyank}</span>
                {data.masterNumbers.length > 0 ? <span className="ty-nk-pill ty-nk-ok">Master {data.masterNumbers.join("/")}</span> : null}
                <span className="ty-nk-pill">Kua {data.kua} ({activeGender})</span>
                <span className="ty-nk-pill">PY/PM/PD {data.personalYear}/{data.personalMonth}/{data.personalDay}</span>
                <span className="ty-nk-pill">Chaldean {data.chaldeanScore} · Pythagorean {data.pythagoreanScore}</span>
              </div>
              {(data.clashNotes ?? []).map((n) => <p key={n} className="ty-nk-pill ty-nk-warn" role="alert">{n}</p>)}
              <div className="ty-nk-grid" aria-label="3x3 Lo Shu grid">{LO_SHU_ORDER.map((d) => <div key={d} className="ty-nk-cell ty-numeric"><strong>{d}</strong> <span>×{data.gridCounts[d - 1] ?? 0}</span></div>)}</div>
              <div className="ty-nk-row">{data.completedPlanes.map((p) => <span key={p} className="ty-nk-pill ty-nk-ok ty-numeric">Plane {p}</span>)}{data.missingDigits.length > 0 ? <span className="ty-nk-pill ty-nk-warn ty-numeric">Missing: {data.missingDigits.join(", ")}</span> : null}</div>
              <div className="ty-nk-row ty-numeric">{data.phoneResult ? <span className={data.phoneResult.clash ? "ty-nk-pill ty-nk-warn" : "ty-nk-pill ty-nk-ok"}>{data.phoneResult.normalized} → {data.phoneResult.total}</span> : null}{data.plateResult ? <span className={data.plateResult.clash ? "ty-nk-pill ty-nk-warn" : "ty-nk-pill ty-nk-ok"}>{data.plateResult.normalized} → {data.plateResult.total}{data.plateResult.reason ? ` (${data.plateResult.reason})` : ""}</span> : null}</div>
            </>
          )}
          {warnings.map((w) => <p key={w.relation} className="ty-nk-pill ty-nk-warn" role="alert">{w.message}</p>)}
        </section>
      </div>
    </>
  );
}