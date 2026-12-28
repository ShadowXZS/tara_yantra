import { useState, type ChangeEvent } from "react";
import { IMMEDIATE_RELATIONS, type FamilyImpactEdge, type ImmediateRelation } from "../types/contracts";
import { MAX_TIME_TRAVEL_DATE, MIN_TIME_TRAVEL_DATE, cursorToNormalizedProgress, normalizedProgressToCursor, type TransitBoundaryKind } from "../state/timeTravel";

export interface CheckItemResult { readonly normalized: string; readonly total: number; readonly clash: boolean; readonly reason?: string; }
export interface NumerologySummary {
  readonly mulank: number; readonly bhagyank: number; readonly masterNumbers: readonly number[];
  readonly kua: number; readonly personalYear: number; readonly personalMonth: number; readonly personalDay: number;
  readonly gridCounts: readonly number[]; readonly completedPlanes: readonly string[]; readonly missingDigits: readonly number[];
  readonly chaldeanScore: number; readonly pythagoreanScore: number;
  readonly phoneResult?: CheckItemResult; readonly plateResult?: CheckItemResult;
}
export interface KutumbaMemberNode { readonly clientId: string; readonly name: string; readonly relation: ImmediateRelation; }
export interface MatrixEdgeSummary { readonly fromId: string; readonly toId: string; readonly relation: ImmediateRelation; readonly score: number; readonly sharedAxis: string; }
export interface HeatmapYearCell { readonly year: number; readonly window: "Golden" | "Pressure" | "Balanced" | "Mixed"; }
export type SaturnPhase = "SadeSatiRising" | "SadeSatiPeak" | "SadeSatiSetting" | "AshtamaShani" | "None";
export interface SaturnStatusItem { readonly memberId: string; readonly name: string; readonly phase: SaturnPhase; }
export interface RoleWarning { readonly relation: ImmediateRelation; readonly message: string; }
export interface NumerologyAndKutumbaBenchProps {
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
const PHASE_LABELS: Record<SaturnPhase, string> = { SadeSatiRising: "Sade Sati · Rising", SadeSatiPeak: "Sade Sati · Peak", SadeSatiSetting: "Sade Sati · Setting", AshtamaShani: "Ashtama Shani", None: "Clear" };
const NK_CSS = `
.ty-nk{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}
.ty-nk-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}
.ty-nk-title{margin:0;font-size:var(--text-h3);font-weight:600}.ty-nk-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
.ty-nk-grid{display:grid;grid-template-columns:repeat(3,minmax(44px,1fr));gap:var(--space-1);max-width:220px}
.ty-nk-cell{padding:var(--space-2);border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-muted);text-align:center;font-size:var(--text-body-sm)}
.ty-nk-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500}
.ty-nk-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}
.ty-nk-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}
.ty-nk-btn{display:inline-flex;align-items:center;justify-content:center;padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer}
.ty-nk-btn:hover{border-color:var(--color-border-accent)}.ty-nk-heat{display:grid;grid-template-columns:repeat(auto-fill,minmax(56px,1fr));gap:var(--space-1)}
.ty-nk-input{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-body-sm)}
.ty-nk-matrix{display:grid;gap:var(--space-1);overflow-x:auto}.ty-nk-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}.ty-nk-range{width:100%}
`;

export function detectDuplicateSoleRoles(edges: readonly FamilyImpactEdge[]): RoleWarning[] {
  const counts = new Map<ImmediateRelation, number>();
  for (const edge of edges) {
    if (SOLE_ROLES.some((r) => r === edge.relation) && (edge.alternateNote ?? "").trim().length === 0) {
      counts.set(edge.relation, (counts.get(edge.relation) ?? 0) + 1);
    }
  }
  const out: RoleWarning[] = [];
  for (const [relation, count] of counts.entries()) {
    if (count > 1) out.push({ relation, message: `Duplicate sole role "${relation}" (${count} links) — add an alternateNote if intentional.` });
  }
  return out;
}

function NumerologySection(props: { readonly data: NumerologySummary | null }) {
  const { data } = props;
  if (!data) return <section className="ty-nk-card"><h2 className="ty-nk-title">Numerology &amp; Lo Shu</h2><p className="ty-nk-muted">Enter a birth date to compute Mulank, Bhagyank, Kua, and Lo Shu planes.</p></section>;
  return (
    <section className="ty-nk-card" aria-label="Numerology and Lo Shu">
      <h2 className="ty-nk-title">Numerology &amp; Lo Shu</h2>
      <div className="ty-nk-row ty-numeric">
        <span className="ty-nk-pill">Mulank {data.mulank}</span><span className="ty-nk-pill">Bhagyank {data.bhagyank}</span>
        {data.masterNumbers.length > 0 ? <span className="ty-nk-pill ty-nk-ok">Master {data.masterNumbers.join("/")}</span> : null}
        <span className="ty-nk-pill">Kua {data.kua}</span><span className="ty-nk-pill">PY/PM/PD {data.personalYear}/{data.personalMonth}/{data.personalDay}</span>
        <span className="ty-nk-pill">Chaldean {data.chaldeanScore} · Pythagorean {data.pythagoreanScore}</span>
      </div>
      <div className="ty-nk-grid" aria-label="3x3 Lo Shu grid">
        {LO_SHU_ORDER.map((d) => <div key={d} className="ty-nk-cell ty-numeric"><strong>{d}</strong> <span>×{data.gridCounts[d - 1] ?? 0}</span></div>)}
      </div>
      <div className="ty-nk-row">
        {data.completedPlanes.map((p) => <span key={p} className="ty-nk-pill ty-nk-ok ty-numeric">Plane {p}</span>)}
        {data.missingDigits.length > 0 ? <span className="ty-nk-pill ty-nk-warn ty-numeric">Missing: {data.missingDigits.join(", ")}</span> : null}
      </div>
      <div className="ty-nk-row ty-numeric">
        {data.phoneResult ? <span className={data.phoneResult.clash ? "ty-nk-pill ty-nk-warn" : "ty-nk-pill ty-nk-ok"}>{data.phoneResult.normalized} → {data.phoneResult.total}</span> : null}
        {data.plateResult ? <span className={data.plateResult.clash ? "ty-nk-pill ty-nk-warn" : "ty-nk-pill ty-nk-ok"}>{data.plateResult.normalized} → {data.plateResult.total}{data.plateResult.reason ? ` (${data.plateResult.reason})` : ""}</span> : null}
      </div>
    </section>
  );
}

function MatrixSection(props: { readonly members: readonly KutumbaMemberNode[]; readonly matrix: readonly MatrixEdgeSummary[]; readonly onSelect: (a: string, b: string) => void }) {
  if (props.matrix.length === 0) return <p className="ty-nk-muted">Add family links to inspect bidirectional A &lt;-&gt; B impact.</p>;
  return (
    <div className="ty-nk-matrix" aria-label="Bidirectional impact matrix">
      {props.matrix.map((e) => {
        const from = props.members.find((m) => m.clientId === e.fromId)?.name ?? e.fromId;
        const to = props.members.find((m) => m.clientId === e.toId)?.name ?? e.toId;
        return <button key={`${e.fromId}-${e.toId}`} type="button" className="ty-touch-target ty-nk-btn ty-numeric" onClick={() => props.onSelect(e.fromId, e.toId)}>{from} &lt;-&gt; {to} · {e.relation} · {e.score.toFixed(1)} · {e.sharedAxis}</button>;
      })}
    </div>
  );
}

function KutumbaSection(props: Omit<NumerologyAndKutumbaBenchProps, "numerology">) {
  const [role, setRole] = useState<ImmediateRelation>("Father");
  const [altNote, setAltNote] = useState("");
  const warnings = detectDuplicateSoleRoles(props.edges);
  const progress = Math.round(cursorToNormalizedProgress(props.cursorDateIso) * 1000);
  const onRoleSelect = (ev: ChangeEvent<HTMLSelectElement>): void => {
    const matched = IMMEDIATE_RELATIONS.find((r) => r === ev.target.value);
    if (matched) setRole(matched);
  };
  return (
    <section className="ty-nk-card" aria-label="Kutumba family analysis">
      <h2 className="ty-nk-title">Kutumba Matrix &amp; 2026–2040 Time-Travel</h2>
      <div className="ty-nk-row">
        <select className="ty-touch-target ty-nk-input" aria-label="Immediate family role" value={role} onChange={onRoleSelect}>
          {IMMEDIATE_RELATIONS.map((rel) => <option key={rel} value={rel}>{rel}</option>)}
        </select>
        <input className="ty-touch-target ty-nk-input" aria-label="Alternate role note" placeholder="Optional alternate note" value={altNote} onChange={(e) => setAltNote(e.target.value)} />
        <button type="button" className="ty-touch-target ty-nk-btn" onClick={() => props.onAddMemberRole(role, altNote.trim() || undefined)}>Add Role</button>
      </div>
      {warnings.map((w) => <p key={w.relation} className="ty-nk-pill ty-nk-warn" role="alert">{w.message}</p>)}
      <div className="ty-nk-row">{props.saturnStatuses.map((s) => <span key={s.memberId} className={s.phase === "None" ? "ty-nk-pill ty-nk-ok" : "ty-nk-pill ty-nk-warn"}>{s.name}: {PHASE_LABELS[s.phase]}</span>)}</div>
      <MatrixSection members={props.members} matrix={props.matrix} onSelect={props.onSelectMatrixEdge} />
      <div className="ty-nk-heat" aria-label="20-year Dasha heatmap">{props.heatmap.slice(0, 20).map((c) => <span key={c.year} className={c.window === "Golden" ? "ty-nk-pill ty-nk-ok ty-numeric" : c.window === "Pressure" ? "ty-nk-pill ty-nk-warn ty-numeric" : "ty-nk-pill ty-numeric"}>{c.year} · {c.window}</span>)}</div>
      <div className="ty-nk-row ty-numeric"><span>{MIN_TIME_TRAVEL_DATE}</span><strong>{props.cursorDateIso}</strong><span>{MAX_TIME_TRAVEL_DATE}</span></div>
      <input className="ty-touch-target ty-nk-range" type="range" aria-label="Time-travel scrubber 2026 to 2040" min={0} max={1000} value={progress} onChange={(e) => props.onCursorChange(normalizedProgressToCursor(Number(e.target.value) / 1000))} />
      <div className="ty-nk-row">
        <button type="button" className="ty-touch-target ty-nk-btn" onClick={() => props.onJumpBoundary("SATURN_SHIFT")}>Next Saturn Shift</button>
        <button type="button" className="ty-touch-target ty-nk-btn" onClick={() => props.onJumpBoundary("JUPITER_SHIFT")}>Next Jupiter Shift</button>
        <button type="button" className="ty-touch-target ty-nk-btn" onClick={() => props.onJumpBoundary("FAMILY_DASHA_CHANGE")}>Next Dasha Change</button>
      </div>
    </section>
  );
}

export function NumerologyAndKutumbaBench(props: NumerologyAndKutumbaBenchProps) {
  return (
    <>
      <style>{NK_CSS}</style>
      <div className="ty-nk">
        <NumerologySection data={props.numerology} />
        <KutumbaSection members={props.members} edges={props.edges} matrix={props.matrix} heatmap={props.heatmap} saturnStatuses={props.saturnStatuses} cursorDateIso={props.cursorDateIso} onCursorChange={props.onCursorChange} onJumpBoundary={props.onJumpBoundary} onSelectMatrixEdge={props.onSelectMatrixEdge} onAddMemberRole={props.onAddMemberRole} />
      </div>
    </>
  );
}
