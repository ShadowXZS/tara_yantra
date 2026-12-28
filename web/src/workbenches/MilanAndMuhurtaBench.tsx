import type { ChangeEvent } from "react";

export type RajjuGroup = "Pada" | "Kati" | "Nabhi" | "Kantha" | "Shiro";
export type MatchSeverity = "Clear" | "Warning" | "Critical";
export type MuhurtaEvent = "Marriage" | "GrihaPravesh" | "BusinessLaunch" | "VehiclePurchase";
export type MarkerKind = "SolarEclipse" | "LunarEclipse" | "Sankranti" | "StationRetrograde" | "StationDirect" | "Panchaka" | "Gandanta";
export interface MilanPairSummary {
  readonly primaryId: string; readonly candidateId: string; readonly ashtakootaRaw: number; readonly ashtakootaAdjusted: number;
  readonly pariharaApplied: boolean; readonly pariharaReasons: readonly string[]; readonly dashakootaPassed: number;
  readonly girlRajju: RajjuGroup; readonly boyRajju: RajjuGroup; readonly rajjuWarning: MatchSeverity; readonly vedhaAfflicted: boolean;
  readonly kujaCompatible: boolean; readonly kujaNote: string; readonly dashaSandhiOverlap: boolean; readonly dashaSandhiWarning?: string;
  readonly papaSamyaDiff: number; readonly papaSamyaBalanced: boolean; readonly compositeScore: number;
}
export interface MuhurtaSlotSummary {
  readonly rank: number; readonly label: string; readonly lagnaLabel: string; readonly score: number;
  readonly abhijit: boolean; readonly beneficLagna: boolean; readonly filteredFlags: readonly string[];
}
export interface MuhurtaMetricsSummary {
  readonly daysScanned: number; readonly scanMs: number; readonly rejectedRikta: number;
  readonly rejectedVishti: number; readonly rejectedAshtamaChandra: number;
}
export interface TimelineMarkerSummary { readonly kind: MarkerKind; readonly dateIso: string; readonly label: string; }
export interface MilanAndMuhurtaBenchProps {
  readonly pair: MilanPairSummary | null; readonly batchRankings: readonly MilanPairSummary[];
  readonly muhurtaEvent: MuhurtaEvent; readonly allowRikta: boolean; readonly slots: readonly MuhurtaSlotSummary[];
  readonly metrics: MuhurtaMetricsSummary | null; readonly markers: readonly TimelineMarkerSummary[];
  readonly onEventChange: (event: MuhurtaEvent) => void; readonly onToggleRikta: (allow: boolean) => void;
  readonly onSelectCandidate: (candidateId: string) => void;
}

const EVENTS: readonly MuhurtaEvent[] = ["Marriage", "GrihaPravesh", "BusinessLaunch", "VehiclePurchase"];
const BENCH_CSS = `
.ty-wb{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}
.ty-wb-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}
.ty-wb-title{margin:0;font-size:var(--text-h3);font-weight:600;line-height:var(--leading-tight)}
.ty-wb-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
.ty-wb-pill{display:inline-flex;align-items:center;gap:var(--space-1);padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500}
.ty-wb-warn{border-color:var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated)}
.ty-wb-err{border-color:var(--color-error-text);color:var(--color-error-text);background:var(--color-surface-elevated)}
.ty-wb-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}
.ty-wb-btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer}
.ty-wb-btn:hover{border-color:var(--color-border-accent)}
.ty-wb-select{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-body-sm)}
.ty-wb-list{margin:0;padding:0;list-style:none;display:grid;gap:var(--space-2)}
.ty-wb-item{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--space-2);padding:var(--space-2) var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted);font-size:var(--text-body-sm)}
.ty-wb-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}
`;

function MilanSummarySection(props: { readonly pair: MilanPairSummary }) {
  const { pair } = props;
  const highRisk = pair.rajjuWarning !== "Clear" || ((pair.girlRajju === "Shiro" || pair.girlRajju === "Kantha") && pair.girlRajju === pair.boyRajju);
  const rajjuCls = pair.rajjuWarning === "Critical" ? "ty-wb-pill ty-wb-err" : highRisk ? "ty-wb-pill ty-wb-warn" : "ty-wb-pill ty-wb-ok";
  return (
    <div className="ty-wb-card">
      <div className="ty-wb-row">
        <span className="ty-wb-pill ty-numeric">{pair.ashtakootaAdjusted} / 36</span>
        <span className="ty-wb-muted ty-numeric">Raw {pair.ashtakootaRaw}</span>
        <span className="ty-wb-pill ty-numeric">Dashakoota {pair.dashakootaPassed} / 10</span>
        <span className={rajjuCls} role={highRisk ? "alert" : "status"}>Rajju: {pair.girlRajju}/{pair.boyRajju} ({pair.rajjuWarning})</span>
        {pair.vedhaAfflicted ? <span className="ty-wb-pill ty-wb-warn">Vedha</span> : null}
      </div>
      {highRisk ? <p className="ty-wb-pill ty-wb-err" role="alert">Shiro/Kantha Rajju match warning — verify classical Parihara before proceeding.</p> : null}
      {pair.pariharaApplied ? <p className="ty-wb-muted">{pair.pariharaReasons.join(" · ")}</p> : null}
      <div className="ty-wb-row">
        <span className={pair.kujaCompatible ? "ty-wb-pill ty-wb-ok" : "ty-wb-pill ty-wb-warn"}>Kuja Dosha: {pair.kujaNote}</span>
        <span className={pair.papaSamyaBalanced ? "ty-wb-pill ty-wb-ok ty-numeric" : "ty-wb-pill ty-wb-warn ty-numeric"}>Papa Samya Δ {pair.papaSamyaDiff.toFixed(1)}</span>
        {pair.dashaSandhiOverlap ? <span className="ty-wb-pill ty-wb-warn">{pair.dashaSandhiWarning ?? "Dasha Sandhi overlap"}</span> : null}
      </div>
    </div>
  );
}

function BatchRankings(props: { readonly items: readonly MilanPairSummary[]; readonly onSelect: (id: string) => void }) {
  const capped = props.items.slice(0, 10);
  if (capped.length === 0) return <p className="ty-wb-muted">Add 1–10 candidates to rank Vivaha Milan compatibility.</p>;
  return (
    <ul className="ty-wb-list" aria-label="1-to-10 batch rankings">
      {capped.map((entry, idx) => (
        <li key={entry.candidateId} className="ty-wb-item">
          <span className="ty-numeric">#{idx + 1} · {entry.candidateId} · {entry.ashtakootaAdjusted}/36 · {entry.compositeScore.toFixed(1)}</span>
          <button type="button" className="ty-touch-target ty-wb-btn" onClick={() => props.onSelect(entry.candidateId)}>Inspect</button>
        </li>
      ))}
    </ul>
  );
}

function MuhurtaSlotList(props: { readonly slots: readonly MuhurtaSlotSummary[]; readonly markers: readonly TimelineMarkerSummary[] }) {
  return (
    <>
      <ul className="ty-wb-list" aria-label="Ranked Muhurta slots">
        {props.slots.length === 0 ? <li className="ty-wb-muted">No matching slots yet. Run scan to rank windows.</li> : null}
        {props.slots.map((slot) => (
          <li key={`${slot.rank}-${slot.label}`} className="ty-wb-item">
            <span className="ty-numeric">#{slot.rank} · {slot.label} · {slot.lagnaLabel}</span>
            <span className="ty-wb-row">
              {slot.abhijit ? <span className="ty-wb-pill ty-wb-ok">Abhijit</span> : null}
              {slot.beneficLagna ? <span className="ty-wb-pill ty-wb-ok">Benefic</span> : null}
              <span className="ty-wb-pill ty-numeric">{slot.score.toFixed(1)}</span>
            </span>
          </li>
        ))}
      </ul>
      {props.markers.length > 0 ? <div className="ty-wb-row" aria-label="Timeline markers">{props.markers.map((m) => <span key={`${m.kind}-${m.dateIso}`} className="ty-wb-pill ty-wb-warn ty-numeric">{m.kind} · {m.dateIso} · {m.label}</span>)}</div> : null}
    </>
  );
}

function MuhurtaSection(props: Omit<MilanAndMuhurtaBenchProps, "pair" | "batchRankings" | "onSelectCandidate">) {
  const onEvent = (ev: ChangeEvent<HTMLSelectElement>): void => {
    const found = EVENTS.find((item) => item === ev.target.value);
    if (found) props.onEventChange(found);
  };
  return (
    <section className="ty-wb-card" aria-label="Panchang and Kutumba Muhurta">
      <h2 className="ty-wb-title">Panchang &amp; Kutumba Muhurta</h2>
      <div className="ty-wb-row">
        <select className="ty-touch-target ty-wb-select" aria-label="Muhurta event" value={props.muhurtaEvent} onChange={onEvent}>{EVENTS.map((ev) => <option key={ev} value={ev}>{ev}</option>)}</select>
        <button type="button" className="ty-touch-target ty-wb-btn" aria-pressed={!props.allowRikta} onClick={() => props.onToggleRikta(!props.allowRikta)}>{props.allowRikta ? "Rikta Allowed" : "Rikta Filtered"}</button>
      </div>
      {props.metrics ? (
        <div className="ty-wb-row ty-numeric">
          <span className="ty-wb-pill">{props.metrics.daysScanned} days · {props.metrics.scanMs.toFixed(1)} ms</span>
          <span className="ty-wb-pill">Rikta −{props.metrics.rejectedRikta}</span>
          <span className="ty-wb-pill">Vishti −{props.metrics.rejectedVishti}</span>
          <span className="ty-wb-pill">Ashtama Chandra −{props.metrics.rejectedAshtamaChandra}</span>
        </div>
      ) : null}
      <MuhurtaSlotList slots={props.slots} markers={props.markers} />
    </section>
  );
}

export function MilanAndMuhurtaBench(props: MilanAndMuhurtaBenchProps) {
  return (
    <>
      <style>{BENCH_CSS}</style>
      <div className="ty-wb">
        <section className="ty-wb-card" aria-label="Vivaha Milan Pro">
          <h2 className="ty-wb-title">Vivaha Milan Pro</h2>
          {props.pair ? <MilanSummarySection pair={props.pair} /> : <p className="ty-wb-muted">Select two charts to evaluate Ashtakoota, Dashakoota, Rajju, and Kuja Dosha.</p>}
          <BatchRankings items={props.batchRankings} onSelect={props.onSelectCandidate} />
        </section>
        <MuhurtaSection muhurtaEvent={props.muhurtaEvent} allowRikta={props.allowRikta} slots={props.slots} metrics={props.metrics} markers={props.markers} onEventChange={props.onEventChange} onToggleRikta={props.onToggleRikta} />
      </div>
    </>
  );
}
