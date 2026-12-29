import { useState, type FormEvent } from "react";
import { GocharaDashaTimeline } from "../components/GocharaDashaTimeline";
import { geocodePlace, lookupOfflineLocations, type GeocodingResult } from "../data/geocoder";
import { SOLE_KUTUMBA_ROLES, validateAddKutumbaMember, type KutumbaMemberRecord } from "../state/consultationStore";
import { getTransitStateAt, type PlaybackStatus, type TimeStepUnit, type TransitBoundaryKind } from "../state/timeTravel";
import { IMMEDIATE_RELATIONS, type FamilyImpactEdge, type ImmediateRelation } from "../types/contracts";
import { buildHouseholdAnalysis, type SaturnPhase } from "../workbenches/NumerologyAndKutumbaBench";

export interface KutumbaPageProps {
  readonly members: readonly KutumbaMemberRecord[]; readonly edges: readonly FamilyImpactEdge[];
  readonly kutumbaError?: string | null; readonly cursorDateIso: string;
  readonly playback: PlaybackStatus; readonly stepUnit: TimeStepUnit;
  readonly birthDateIso?: string; readonly moonLongitudeDeg?: number;
  readonly onAddMember: (entry: KutumbaMemberRecord) => void;
  readonly onDeleteMember: (memberId: string) => void;
  readonly onCursorChange: (dateIso: string) => void;
  readonly onStep: (delta: number) => void;
  readonly onUnitChange: (unit: TimeStepUnit) => void;
  readonly onTogglePlayback: () => void;
  readonly onTick?: () => void;
  readonly onJumpBoundary: (kind: TransitBoundaryKind) => void;
}

const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const NAKSHATRAS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"] as const;
const LO_SHU_ORDER: readonly number[] = [4, 9, 2, 3, 5, 7, 8, 1, 6];
const PHASE_TXT: Record<SaturnPhase, string> = { SadeSatiRising: "Sade Sati (Rising)", SadeSatiPeak: "Sade Sati (Peak)", SadeSatiSetting: "Sade Sati (Setting)", AshtamaShani: "Ashtama Shani (8th)", None: "Clear" };
const KT_CSS = `.ty-kt{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-kt-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}.ty-kt-sub{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);display:grid;gap:var(--space-2)}.ty-kt-title{margin:0;font-size:var(--text-h2);font-weight:600}.ty-kt-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-kt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:var(--space-2);align-items:end}.ty-kt-hm{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:var(--space-1)}.ty-kt-loshu{display:grid;grid-template-columns:repeat(3,minmax(44px,1fr));gap:var(--space-1);max-width:220px}.ty-kt-cell{padding:var(--space-1) var(--space-2);border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-base);text-align:center;font-size:var(--text-caption)}.ty-kt-field{display:grid;gap:var(--space-1);position:relative}.ty-kt-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);text-transform:uppercase}.ty-kt-inp{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-kt-sugg{position:absolute;top:100%;left:0;right:0;z-index:var(--z-modal);background:var(--color-surface-elevated);border:1px solid var(--color-border-accent);border-radius:var(--radius-md);box-shadow:var(--shadow-elevation-4);display:grid;overflow:hidden}.ty-kt-opt{width:100%;text-align:left;padding:var(--space-2) var(--space-3);border:0;border-bottom:1px solid var(--color-border-subtle);background:var(--color-surface-elevated);color:var(--color-text-primary);cursor:pointer;font-size:var(--text-body-sm)}.ty-kt-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-kt-cta{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}.ty-kt-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-kt-item{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2);padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted)}.ty-kt-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:500}.ty-kt-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-kt-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-kt-err{padding:var(--space-2) var(--space-3);border:1px solid var(--color-error-text);border-radius:var(--radius-md);color:var(--color-error-text);font-size:var(--text-caption);margin:0}.ty-kt-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}`;
const BLANK_DRAFT: KutumbaMemberRecord = {
  memberId: "", name: "", role: "Father", birthDateIso: "", tobUnknown: false, birthTimeLocal: "",
  placeLabel: "", latitudeDeg: 0, longitudeDeg: 0, timezoneOffsetMinutes: 330, fallbackNakshatra: "Rohini", fallbackRashi: "Taurus",
};

function PlaceInputField(p: { readonly draft: KutumbaMemberRecord; readonly results: readonly GeocodingResult[]; readonly onType: (val: string) => void; readonly onFind: () => void; readonly onPick: (r: GeocodingResult) => void }) {
  return (
    <div className="ty-kt-field">
      <label className="ty-kt-lbl" htmlFor="kt-place">Place of Birth</label>
      <div style={{ display: "flex", gap: "var(--space-1)" }}>
        <input id="kt-place" className="ty-touch-target ty-kt-inp" type="text" autoComplete="off" placeholder="City name" value={p.draft.placeLabel} onChange={(e) => p.onType(e.target.value)} />
        <button type="button" className="ty-touch-target ty-kt-btn" onClick={p.onFind}>Find</button>
      </div>
      {p.results.length > 0 ? <div role="listbox" aria-label="Kutumba location suggestions" className="ty-kt-sugg">{p.results.map((r) => <button key={r.id} type="button" role="option" aria-selected={false} className="ty-touch-target ty-kt-opt" onClick={() => p.onPick(r)}>{`${r.name} · ${r.tzLabel} (${r.source})`}</button>)}</div> : null}
    </div>
  );
}

function MemberForm(p: { readonly members: readonly KutumbaMemberRecord[]; readonly onAdd: (m: KutumbaMemberRecord) => void }) {
  const [draft, setDraft] = useState<KutumbaMemberRecord>(BLANK_DRAFT); const [results, setResults] = useState<readonly GeocodingResult[]>([]); const [localErr, setLocalErr] = useState<string | null>(null);
  const patch = (next: Partial<KutumbaMemberRecord>): void => { setLocalErr(null); setDraft((prev) => ({ ...prev, ...next })); };
  const pickPlace = (r: GeocodingResult): void => { patch({ placeLabel: r.region ? `${r.name}, ${r.region}` : r.name, latitudeDeg: r.latitudeDeg, longitudeDeg: r.longitudeDeg, timezoneOffsetMinutes: r.timezoneOffsetMinutes }); setResults([]); };
  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault(); if (!draft.name.trim() || !draft.birthDateIso) { setLocalErr("Enter member Name and DOB."); return; }
    const candidate: KutumbaMemberRecord = { ...draft, memberId: `kt-${Date.now()}-${p.members.length}`, name: draft.name.trim() };
    const check = validateAddKutumbaMember(p.members, candidate); if (!check.ok) { setLocalErr(check.reason); return; }
    p.onAdd(candidate); setDraft({ ...BLANK_DRAFT, role: SOLE_KUTUMBA_ROLES.includes(draft.role) ? "Son" : draft.role });
  };
  const used = (rel: ImmediateRelation): boolean => SOLE_KUTUMBA_ROLES.includes(rel) && p.members.some((m) => m.role === rel);
  return (
    <form className="ty-kt-card" onSubmit={submit} aria-label="Add family member"><h3 className="ty-kt-h3">Add Family Member</h3>
      <div className="ty-kt-grid">
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-role">Role</label><select id="kt-role" className="ty-touch-target ty-kt-inp" aria-label="Role" value={draft.role} onChange={(e) => { const r = IMMEDIATE_RELATIONS.find((x) => x === e.target.value); if (r) patch({ role: r }); }}>{IMMEDIATE_RELATIONS.map((rel) => <option key={rel} value={rel}>{`${rel}${used(rel) ? " (1/1 used)" : ""}`}</option>)}</select></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-name">Name</label><input id="kt-name" className="ty-touch-target ty-kt-inp" type="text" required placeholder="Full name" value={draft.name} onChange={(e) => patch({ name: e.target.value })} /></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-dob">DOB</label><input id="kt-dob" className="ty-touch-target ty-kt-inp ty-numeric" type="date" required value={draft.birthDateIso} onChange={(e) => patch({ birthDateIso: e.target.value })} /></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-tob">TOB</label><input id="kt-tob" className="ty-touch-target ty-kt-inp ty-numeric" type="time" step="1" disabled={draft.tobUnknown} value={draft.birthTimeLocal} onChange={(e) => patch({ birthTimeLocal: e.target.value })} /></div>
        <PlaceInputField draft={draft} results={results} onType={(val) => { patch({ placeLabel: val }); setResults(lookupOfflineLocations(val, draft.birthDateIso, draft.birthTimeLocal, 5)); }} onFind={() => { void geocodePlace(draft.placeLabel, draft.birthDateIso, draft.birthTimeLocal).then(setResults); }} onPick={pickPlace} />
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-lat">Latitude</label><input id="kt-lat" className="ty-touch-target ty-kt-inp ty-numeric" type="number" step="0.0001" value={draft.latitudeDeg} onChange={(e) => patch({ latitudeDeg: Number(e.target.value) })} /></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-lon">Longitude</label><input id="kt-lon" className="ty-touch-target ty-kt-inp ty-numeric" type="number" step="0.0001" value={draft.longitudeDeg} onChange={(e) => patch({ longitudeDeg: Number(e.target.value) })} /></div>
      </div>
      <label className="ty-kt-row ty-touch-target" style={{ cursor: "pointer", fontSize: "var(--text-label)" }}><input type="checkbox" checked={draft.tobUnknown} onChange={(e) => patch({ tobUnknown: e.target.checked })} /><span>TOB unknown — use Nakshatra &amp; Rashi fallback</span></label>
      {draft.tobUnknown ? <div className="ty-kt-grid"><div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-nak">Nakshatra</label><select id="kt-nak" className="ty-touch-target ty-kt-inp" value={draft.fallbackNakshatra} onChange={(e) => patch({ fallbackNakshatra: e.target.value })}>{NAKSHATRAS.map((n) => <option key={n} value={n}>{n}</option>)}</select></div><div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-rashi">Rashi</label><select id="kt-rashi" className="ty-touch-target ty-kt-inp" value={draft.fallbackRashi} onChange={(e) => patch({ fallbackRashi: e.target.value })}>{RASHIS.map((r) => <option key={r} value={r}>{r}</option>)}</select></div></div> : null}
      {localErr ? <p className="ty-kt-err" role="alert">{localErr}</p> : null}
      <div><button type="submit" className="ty-touch-target ty-kt-btn ty-kt-cta">Save Family Member</button></div>
    </form>
  );
}

function HouseholdInsights(p: { readonly members: readonly KutumbaMemberRecord[]; readonly cursorDateIso: string }) {
  const analysis = buildHouseholdAnalysis(p.members, p.cursorDateIso);
  const satName = getTransitStateAt("Saturn", p.cursorDateIso).signName;
  return (
    <section className="ty-kt-card" aria-label="Deep household analysis">
      <div className="ty-kt-row" style={{ justifyContent: "space-between" }}><h3 className="ty-kt-h3">Household Analysis (20-Year Windows &amp; Cross-Checks)</h3><span className="ty-kt-pill ty-numeric">{`Saturn Transit: ${satName} · ${p.cursorDateIso}`}</span></div>
      <div className="ty-kt-sub"><strong>Cross-Chart Sade Sati &amp; Ashtama Shani</strong><div className="ty-kt-row">{analysis.saturnStatuses.map((s) => <span key={s.memberId} className={s.phase === "None" ? "ty-kt-pill" : "ty-kt-pill ty-kt-warn"}>{`${s.name}: ${PHASE_TXT[s.phase]}`}</span>)}</div>{analysis.saturnOverlapCount >= 2 ? <span className="ty-kt-pill ty-kt-warn">{`Alert: ${analysis.saturnOverlapCount} members share active Saturn pressure.`}</span> : null}</div>
      <div className="ty-kt-sub"><strong>9th House (Father) &amp; 4th House (Mother) Cross-Checks</strong><div className="ty-kt-row">{analysis.parentalChecks.length > 0 ? analysis.parentalChecks.map((c) => <span key={c.relation} className="ty-kt-pill">{`${c.house}th House (${c.relation}): ${c.name} · ${c.karaka} / ${c.rashiLabel} · ${c.status}`}</span>) : <span className="ty-kt-muted">Add Father or Mother to run 9th/4th house cross-checks (N/A).</span>}</div></div>
      <div className="ty-kt-sub"><strong>20-Year Dasha / Golden &amp; Pressure Windows</strong><div className="ty-kt-hm ty-numeric">{analysis.heatmap.map((h) => <div key={h.year} className={h.window === "Golden" ? "ty-kt-cell ty-kt-ok" : h.window === "Pressure" || h.window === "Mixed" ? "ty-kt-cell ty-kt-warn" : "ty-kt-cell"}>{`${h.year}: ${h.window}`}</div>)}</div></div>
      <div className="ty-kt-sub"><strong>Combined Family Lo Shu Balancing</strong><div className="ty-kt-loshu ty-numeric">{LO_SHU_ORDER.map((d) => <div key={d} className="ty-kt-cell"><strong>{d}</strong>{` ×${analysis.combinedLoShu.gridCounts[d - 1] ?? 0}`}</div>)}</div><div className="ty-kt-row ty-numeric">{analysis.combinedLoShu.completedPlanes.map((pl) => <span key={pl} className="ty-kt-pill ty-kt-ok">{`Plane ${pl}`}</span>)}{analysis.combinedLoShu.missingDigits.length > 0 ? <span className="ty-kt-pill ty-kt-warn">{`Missing: ${analysis.combinedLoShu.missingDigits.join(", ")}`}</span> : <span className="ty-kt-pill ty-kt-ok">All 9 digits balanced</span>}</div></div>
    </section>
  );
}

export function KutumbaPage(props: KutumbaPageProps) {
  const [pairKey, setPairKey] = useState<string | null>(null);
  const pairs: Array<{ readonly key: string; readonly a: KutumbaMemberRecord; readonly b: KutumbaMemberRecord }> = [];
  for (let i = 0; i < props.members.length; i += 1) {
    for (let j = i + 1; j < props.members.length; j += 1) {
      const a = props.members[i]; const b = props.members[j];
      if (a && b) pairs.push({ key: `${a.memberId}:${b.memberId}`, a, b });
    }
  }
  const activePair = pairs.find((x) => x.key === pairKey) ?? pairs[0] ?? null;
  return (
    <><style>{KT_CSS}</style><div className="ty-kt">
      <div className="ty-kt-card"><h2 className="ty-kt-title">Family Reading (Kutumba)</h2><p className="ty-kt-muted">Max 1 each for Father, Mother, and Wife. Multiple Son and Daughter entries are supported. TOB unknown uses Nakshatra &amp; Rashi fallback.</p>{props.kutumbaError ? <p className="ty-kt-err" role="alert">{props.kutumbaError}</p> : null}</div>
      <MemberForm members={props.members} onAdd={props.onAddMember} />
      <section className="ty-kt-card" aria-label="Saved family roster"><h3 className="ty-kt-h3">{`Saved Family Members (${props.members.length})`}</h3>{props.members.length === 0 ? <p className="ty-kt-muted">No family members saved yet.</p> : props.members.map((m) => <div key={m.memberId} className="ty-kt-item"><div><strong>{`${m.name} (${m.role})`}</strong><p className="ty-kt-muted ty-numeric">{`${m.birthDateIso} · ${m.tobUnknown ? `${m.fallbackNakshatra} / ${m.fallbackRashi}` : (m.birthTimeLocal || "Time not set")} · ${m.placeLabel || "Coords"}`}</p></div><button type="button" className="ty-touch-target ty-kt-btn" onClick={() => props.onDeleteMember(m.memberId)}>Delete</button></div>)}</section>
      {pairs.length > 0 ? <section className="ty-kt-card" aria-label="Bidirectional family matrix"><h3 className="ty-kt-h3">Bidirectional Impact (A ↔ B)</h3><div className="ty-kt-grid">{pairs.map((p) => <button key={p.key} type="button" className="ty-touch-target ty-kt-btn" aria-pressed={activePair?.key === p.key} onClick={() => setPairKey(p.key)}>{`${p.a.name} (${p.a.role}) ↔ ${p.b.name} (${p.b.role})`}</button>)}</div>{activePair ? <div className="ty-kt-sub ty-numeric" role="status"><strong>{`${activePair.a.name} ↔ ${activePair.b.name} (${props.cursorDateIso})`}</strong><span className="ty-kt-muted">{`A → B: ${activePair.a.role} axis links to ${activePair.b.name}'s ${activePair.b.tobUnknown ? activePair.b.fallbackRashi : "natal"} chart · B → A: reciprocal Dasha ripple active`}</span></div> : null}</section> : null}
      {props.members.length > 0 ? <HouseholdInsights members={props.members} cursorDateIso={props.cursorDateIso} /> : null}
      <GocharaDashaTimeline cursorDateIso={props.cursorDateIso} playback={props.playback} stepUnit={props.stepUnit} onCursorChange={props.onCursorChange} onStep={props.onStep} onUnitChange={props.onUnitChange} onTogglePlayback={props.onTogglePlayback} onJumpBoundary={props.onJumpBoundary} {...(props.birthDateIso ? { birthDateIso: props.birthDateIso } : {})} {...(props.moonLongitudeDeg !== undefined ? { moonLongitudeDeg: props.moonLongitudeDeg } : {})} {...(props.onTick ? { onTick: props.onTick } : {})} />
    </div></>
  );
}
