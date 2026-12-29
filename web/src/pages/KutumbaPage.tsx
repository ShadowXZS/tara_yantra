import { useState, type FormEvent } from "react";
import { searchCityLocations, type CityLocation } from "../data/locations";
import { IMMEDIATE_RELATIONS, type FamilyImpactEdge, type ImmediateRelation } from "../types/contracts";
import { MAX_TIME_TRAVEL_DATE, MIN_TIME_TRAVEL_DATE, cursorToNormalizedProgress, normalizedProgressToCursor, type TransitBoundaryKind } from "../state/timeTravel";
import { detectDuplicateSoleRoles } from "../workbenches/NumerologyAndKutumbaBench";

export interface KutumbaEntry {
  readonly memberId: string; readonly name: string; readonly role: ImmediateRelation;
  readonly birthDateIso: string; readonly tobUnknown: boolean; readonly birthTimeLocal: string;
  readonly placeLabel: string; readonly latitudeDeg: number; readonly longitudeDeg: number;
  readonly fallbackNakshatra: string; readonly fallbackRashi: string;
}
export interface KutumbaPageProps {
  readonly members: readonly KutumbaEntry[]; readonly edges: readonly FamilyImpactEdge[];
  readonly cursorDateIso: string; readonly onAddMember: (entry: KutumbaEntry) => void;
  readonly onCursorChange: (dateIso: string) => void; readonly onJumpBoundary: (kind: TransitBoundaryKind) => void;
}

const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const NAKSHATRAS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"] as const;
const KT_CSS = `.ty-kt{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-kt-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}.ty-kt-title{margin:0;font-size:var(--text-h2);font-weight:600}.ty-kt-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-kt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:var(--space-3);align-items:end}.ty-kt-field{display:grid;gap:var(--space-1);position:relative}.ty-kt-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:var(--tracking-label)}.ty-kt-inp{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-kt-sugg{position:absolute;top:100%;left:0;right:0;z-index:var(--z-modal);background:var(--color-surface-elevated);border:1px solid var(--color-border-accent);border-radius:var(--radius-md);box-shadow:var(--shadow-elevation-4);display:grid;overflow:hidden}.ty-kt-opt{width:100%;text-align:left;padding:var(--space-2) var(--space-3);border:0;border-bottom:1px solid var(--color-border-subtle);background:var(--color-surface-elevated);color:var(--color-text-primary);cursor:pointer;font-size:var(--text-body-sm)}.ty-kt-opt:hover{background:var(--color-surface-muted);color:var(--color-text-accent)}.ty-kt-btn{display:inline-flex;align-items:center;justify-content:center;padding:0 var(--space-4);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-kt-btn:hover,.ty-kt-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-kt-cta{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}.ty-kt-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-kt-pair{padding:var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-muted);text-align:left;color:var(--color-text-primary);cursor:pointer;display:grid;gap:var(--space-1)}.ty-kt-pair[aria-pressed="true"]{border-color:var(--color-border-accent);background:var(--color-surface-elevated)}.ty-kt-warn{padding:var(--space-2) var(--space-3);border:1px solid var(--color-warning-text);border-radius:var(--radius-md);color:var(--color-warning-text);font-size:var(--text-caption);margin:0}.ty-kt-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-body-sm)}`;
const DEFAULT_DRAFT: KutumbaEntry = { memberId: "", name: "", role: "Father", birthDateIso: "1965-04-12", tobUnknown: false, birthTimeLocal: "07:00:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946, fallbackNakshatra: "Rohini", fallbackRashi: "Taurus" };

function MemberForm(p: { readonly onAdd: (entry: KutumbaEntry) => void }) {
  const [draft, setDraft] = useState<KutumbaEntry>(DEFAULT_DRAFT);
  const [suggOpen, setSuggOpen] = useState(false);
  const patch = (next: Partial<KutumbaEntry>): void => setDraft((prev) => ({ ...prev, ...next }));
  const pickCity = (city: CityLocation): void => { patch({ placeLabel: city.name, latitudeDeg: city.latitudeDeg, longitudeDeg: city.longitudeDeg }); setSuggOpen(false); };
  const submit = (e: FormEvent<HTMLFormElement>): void => { e.preventDefault(); p.onAdd({ ...draft, memberId: `kt-${Date.now()}`, name: draft.name.trim() || draft.role }); setDraft({ ...DEFAULT_DRAFT, role: draft.role }); };
  const matches = suggOpen ? searchCityLocations(draft.placeLabel, 5) : [];
  return (
    <form className="ty-kt-card" onSubmit={submit} aria-label="Add family member">
      <h3 className="ty-kt-h3">Family Member Details</h3>
      <div className="ty-kt-grid">
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-role">Role</label><select id="kt-role" className="ty-touch-target ty-kt-inp" aria-label="Role" value={draft.role} onChange={(e) => { const r = IMMEDIATE_RELATIONS.find((x) => x === e.target.value); if (r) patch({ role: r }); }}>{IMMEDIATE_RELATIONS.map((rel) => <option key={rel} value={rel}>{rel}</option>)}</select></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-name">Member Name</label><input id="kt-name" className="ty-touch-target ty-kt-inp" type="text" placeholder="Full name" value={draft.name} onChange={(e) => patch({ name: e.target.value })} /></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-dob">DOB</label><input id="kt-dob" className="ty-touch-target ty-kt-inp ty-numeric" type="date" value={draft.birthDateIso} onChange={(e) => patch({ birthDateIso: e.target.value })} /></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-tob">TOB</label><input id="kt-tob" className="ty-touch-target ty-kt-inp ty-numeric" type="time" step="1" disabled={draft.tobUnknown} value={draft.birthTimeLocal} onChange={(e) => patch({ birthTimeLocal: e.target.value })} /></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-place">Place of Birth</label><input id="kt-place" className="ty-touch-target ty-kt-inp" type="text" autoComplete="off" value={draft.placeLabel} onFocus={() => setSuggOpen(true)} onChange={(e) => { setSuggOpen(true); patch({ placeLabel: e.target.value }); }} />{matches.length > 0 ? <div role="listbox" aria-label="Kutumba location suggestions" className="ty-kt-sugg">{matches.map((c) => <button key={c.id} type="button" role="option" aria-selected={false} className="ty-touch-target ty-kt-opt" onClick={() => pickCity(c)}>{c.name}, {c.region}</button>)}</div> : null}</div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-lat">Latitude</label><input id="kt-lat" className="ty-touch-target ty-kt-inp ty-numeric" type="number" step="0.0001" value={draft.latitudeDeg} onChange={(e) => patch({ latitudeDeg: Number(e.target.value) })} /></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-lon">Longitude</label><input id="kt-lon" className="ty-touch-target ty-kt-inp ty-numeric" type="number" step="0.0001" value={draft.longitudeDeg} onChange={(e) => patch({ longitudeDeg: Number(e.target.value) })} /></div>
      </div>
      <label className="ty-kt-row ty-touch-target" style={{ cursor: "pointer", fontSize: "var(--text-label)" }}><input type="checkbox" checked={draft.tobUnknown} onChange={(e) => patch({ tobUnknown: e.target.checked })} /><span>TOB unknown — use Nakshatra &amp; Rashi fallback</span></label>
      {draft.tobUnknown ? (
        <div className="ty-kt-grid" aria-label="Nakshatra and Rashi fallback">
          <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-nak">Nakshatra</label><select id="kt-nak" className="ty-touch-target ty-kt-inp" aria-label="Fallback Nakshatra" value={draft.fallbackNakshatra} onChange={(e) => patch({ fallbackNakshatra: e.target.value })}>{NAKSHATRAS.map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
          <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-rashi">Rashi</label><select id="kt-rashi" className="ty-touch-target ty-kt-inp" aria-label="Fallback Rashi" value={draft.fallbackRashi} onChange={(e) => patch({ fallbackRashi: e.target.value })}>{RASHIS.map((r) => <option key={r} value={r}>{r}</option>)}</select></div>
        </div>
      ) : null}
      <div className="ty-kt-row"><button type="submit" className="ty-touch-target ty-kt-btn ty-kt-cta">Save Family Member</button></div>
    </form>
  );
}

export function KutumbaPage(props: KutumbaPageProps) {
  const [selectedPairKey, setSelectedPairKey] = useState<string | null>(null);
  const warnings = detectDuplicateSoleRoles(props.edges);
  const pairs: Array<{ readonly key: string; readonly a: KutumbaEntry; readonly b: KutumbaEntry }> = [];
  for (let i = 0; i < props.members.length; i += 1) {
    for (let j = i + 1; j < props.members.length; j += 1) {
      const a = props.members[i]; const b = props.members[j];
      if (a && b) pairs.push({ key: `${a.memberId}:${b.memberId}`, a, b });
    }
  }
  const activePair = pairs.find((x) => x.key === selectedPairKey) ?? pairs[0] ?? null;
  const progress = Math.round(cursorToNormalizedProgress(props.cursorDateIso) * 1000);
  return (
    <><style>{KT_CSS}</style>
      <div className="ty-kt">
        <div className="ty-kt-card"><h2 className="ty-kt-title">Kutumba Family Analysis</h2><p className="ty-kt-muted">Immediate family analysis strictly scoped to Father, Mother, Son, Daughter, and Wife.</p>{warnings.map((w) => <p key={w.relation} className="ty-kt-warn" role="alert">{w.message}</p>)}</div>
        <MemberForm onAdd={props.onAddMember} />
        <section className="ty-kt-card" aria-label="Bidirectional family impact">
          <h3 className="ty-kt-h3">Bidirectional A ↔ B Impact</h3>
          {pairs.length === 0 ? <p className="ty-kt-muted">Save at least two family members to inspect bidirectional A ↔ B links.</p> : <div className="ty-kt-grid">{pairs.map((pair) => <button key={pair.key} type="button" className="ty-touch-target ty-kt-pair" aria-pressed={activePair?.key === pair.key} onClick={() => setSelectedPairKey(pair.key)}><strong>{`${pair.a.name} (${pair.a.role}) ↔ ${pair.b.name} (${pair.b.role})`}</strong><span className="ty-kt-muted ty-numeric">{`${pair.a.tobUnknown ? `${pair.a.fallbackNakshatra} · ${pair.a.fallbackRashi}` : pair.a.birthTimeLocal} / ${pair.b.tobUnknown ? `${pair.b.fallbackNakshatra} · ${pair.b.fallbackRashi}` : pair.b.birthTimeLocal}`}</span></button>)}</div>}
          {activePair ? <p className="ty-kt-muted" role="status">{`Inspecting ${activePair.a.name} ↔ ${activePair.b.name}: mutual house & Moon axis ready for ${props.cursorDateIso}.`}</p> : null}
        </section>
        <section className="ty-kt-card" aria-label="2026 to 2040 timeline">
          <h3 className="ty-kt-h3">2026–2040 Time-Travel</h3>
          <div className="ty-kt-row ty-numeric"><span>{MIN_TIME_TRAVEL_DATE}</span><strong>{props.cursorDateIso}</strong><span>{MAX_TIME_TRAVEL_DATE}</span></div>
          <input className="ty-touch-target" type="range" style={{ width: "100%" }} aria-label="Time-travel scrubber 2026 to 2040" min={0} max={1000} value={progress} onChange={(e) => props.onCursorChange(normalizedProgressToCursor(Number(e.target.value) / 1000))} />
          <div className="ty-kt-row">
            <button type="button" className="ty-touch-target ty-kt-btn" onClick={() => props.onJumpBoundary("SATURN_SHIFT")}>Next Saturn Shift</button>
            <button type="button" className="ty-touch-target ty-kt-btn" onClick={() => props.onJumpBoundary("JUPITER_SHIFT")}>Next Jupiter Shift</button>
            <button type="button" className="ty-touch-target ty-kt-btn" onClick={() => props.onJumpBoundary("FAMILY_DASHA_CHANGE")}>Next Dasha Change</button>
          </div>
        </section>
      </div>
    </>
  );
}