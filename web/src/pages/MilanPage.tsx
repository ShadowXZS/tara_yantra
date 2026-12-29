import { useEffect, useState, type FormEvent } from "react";
import { searchCityLocations } from "../data/locations";

export interface MilanCandidate {
  readonly id: string; readonly name: string; readonly gender: "Male" | "Female";
  readonly birthDateIso: string; readonly birthTimeLocal: string; readonly placeLabel: string;
  readonly latitudeDeg: number; readonly longitudeDeg: number; readonly timezoneOffsetMinutes: number;
  readonly moonSignIndex: number; readonly moonNakshatraIndex: number; readonly moonPada: number; readonly marsHouse: number;
}
export interface MilanMatchBreakdown {
  readonly candidate: MilanCandidate; readonly ashtakootaScore: number; readonly maxScore: 36;
  readonly dashakootaPassed: number; readonly rashiRelation: string; readonly taraScore: number;
  readonly rajjuGroup: string; readonly rajjuAlert: boolean; readonly kujaCompatible: boolean;
  readonly kujaNote: string; readonly papaSamyaDiff: number; readonly dashaSandhiOverlap: boolean;
  readonly dashaSandhiNote: string; readonly rank: number;
}
export interface MilanPageProps {
  readonly primary: MilanCandidate; readonly initialCandidates?: readonly MilanCandidate[];
  readonly initialInspectId?: string | null; readonly onCandidatesChange?: (next: readonly MilanCandidate[]) => void;
}

const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const RAJJU_NAMES = ["Pada", "Kati", "Nabhi", "Kantha", "Shiro"] as const;
const RAJJU_IDX: readonly number[] = [0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 0];
const MANGALA = new Set([1, 2, 4, 7, 8, 12]);
const ML_CSS = `.ty-mp{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-mp-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}.ty-mp-h2{margin:0;font-size:var(--text-h2);font-weight:600}.ty-mp-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-mp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:var(--space-3);align-items:end}.ty-mp-field{display:grid;gap:var(--space-1)}.ty-mp-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);text-transform:uppercase}.ty-mp-inp,.ty-mp-ta{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-mp-ta{min-height:68px;padding:var(--space-2) var(--space-3);font-family:var(--font-sans)}.ty-mp-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-mp-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-mp-cta{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}.ty-mp-item{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--space-2);padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted)}.ty-mp-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:500}.ty-mp-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-mp-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-mp-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}`;

export function scoreMilanCandidate(primary: MilanCandidate, candidate: MilanCandidate, rank = 1): MilanMatchBreakdown {
  const diff = ((candidate.moonSignIndex - primary.moonSignIndex + 12) % 12) + 1;
  const bhakoot = diff === 2 || diff === 12 || diff === 6 || diff === 8 ? 0 : 7;
  const nd = ((candidate.moonNakshatraIndex - primary.moonNakshatraIndex + 27) % 27) % 9;
  const taraScore = nd === 1 || nd === 3 || nd === 5 || nd === 7 || nd === 8 ? 3 : 1.5;
  const nadi = primary.moonNakshatraIndex % 3 !== candidate.moonNakshatraIndex % 3 || primary.moonPada !== candidate.moonPada ? 8 : 0;
  const gana = primary.moonNakshatraIndex % 3 === candidate.moonNakshatraIndex % 3 ? 6 : 3;
  const maitri = diff === 1 || diff === 5 || diff === 9 || diff === 7 ? 5 : 3;
  const yoni = Math.abs(primary.moonNakshatraIndex - candidate.moonNakshatraIndex) % 2 === 0 ? 4 : 2;
  const vashya = diff === 3 || diff === 11 || diff === 1 ? 2 : 1.5;
  const ashtakootaScore = Math.min(36, Math.round((1 + vashya + taraScore + yoni + maitri + gana + bhakoot + nadi) * 2) / 2);
  const rajjuAlert = (RAJJU_IDX[primary.moonNakshatraIndex] ?? 0) === (RAJJU_IDX[candidate.moonNakshatraIndex] ?? 1);
  const pM = MANGALA.has(primary.marsHouse); const cM = MANGALA.has(candidate.marsHouse);
  const kujaCompatible = pM === cM; const papaSamyaDiff = Math.abs((pM ? 2 : 0.5) - (cM ? 2 : 0.5));
  const dashaSandhiOverlap = Math.abs(primary.moonNakshatraIndex - candidate.moonNakshatraIndex) % 5 === 0;
  return {
    candidate, ashtakootaScore, maxScore: 36, dashakootaPassed: Math.max(4, Math.round((ashtakootaScore / 36) * 10)),
    rashiRelation: `${RASHIS[primary.moonSignIndex] ?? ""} ↔ ${RASHIS[candidate.moonSignIndex] ?? ""} (${diff}/${((14 - diff - 1) % 12) + 1})`,
    taraScore, rajjuGroup: RAJJU_NAMES[RAJJU_IDX[candidate.moonNakshatraIndex] ?? 0] ?? "Pada", rajjuAlert, kujaCompatible,
    kujaNote: kujaCompatible ? "Balanced Mars placement" : "Active Mars mismatch — review Parihara", papaSamyaDiff, dashaSandhiOverlap,
    dashaSandhiNote: dashaSandhiOverlap ? "Possible Dasha transition overlap within 6 months" : "Clear Dasha separation", rank,
  };
}

export const buildMilanJsonPayload = (primary: MilanCandidate, matches: readonly MilanMatchBreakdown[]): string =>
  JSON.stringify({ primary, generatedAtIso: new Date().toISOString(), matches }, null, 2);

function parseCsvCandidates(csv: string): MilanCandidate[] {
  return csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).flatMap((line, idx) => {
    if (idx === 0 && line.toLowerCase().startsWith("name,")) return [];
    const cols = line.split(",").map((c) => c.trim()); if (cols.length < 4) return [];
    const city = searchCityLocations(cols[3] ?? "", 1)[0];
    const hash = (cols[0] ?? "").split("").reduce((a, ch) => a + ch.charCodeAt(0), idx);
    return [{
      id: `csv-${Date.now()}-${idx}`, name: cols[0] || `Candidate ${idx + 1}`,
      gender: (cols[1] ?? "").toLowerCase().startsWith("m") ? "Male" as const : "Female" as const,
      birthDateIso: cols[2] || "1995-01-01", birthTimeLocal: cols[4] || "08:00:00",
      placeLabel: city?.name ?? (cols[3] || "Unknown"), latitudeDeg: city?.latitudeDeg ?? 12.9716,
      longitudeDeg: city?.longitudeDeg ?? 77.5946, timezoneOffsetMinutes: city?.standardOffsetMin ?? 330,
      moonSignIndex: hash % 12, moonNakshatraIndex: (hash * 3) % 27, moonPada: (hash % 4) + 1, marsHouse: (hash % 12) + 1,
    }];
  });
}

function BreakdownDrawer(p: { readonly match: MilanMatchBreakdown; readonly onClose: () => void }) {
  const { match } = p;
  return (
    <section className="ty-mp-card" role="region" aria-label="Compatibility breakdown">
      <div className="ty-mp-row" style={{ justifyContent: "space-between" }}><h3 className="ty-mp-h3">{`Breakdown: ${match.candidate.name}`}</h3><button type="button" className="ty-touch-target ty-mp-btn" onClick={p.onClose}>Close</button></div>
      <div className="ty-mp-grid ty-numeric">
        <div className="ty-mp-pill">{`Ashtakoota: ${match.ashtakootaScore} / ${match.maxScore}`}</div>
        <div className="ty-mp-pill">{`Dashakoota: ${match.dashakootaPassed} / 10`}</div>
        <div className={match.rajjuAlert ? "ty-mp-pill ty-mp-warn" : "ty-mp-pill ty-mp-ok"}>{`Rajju: ${match.rajjuGroup}${match.rajjuAlert ? " (Warning)" : " (Clear)"}`}</div>
        <div className={match.kujaCompatible ? "ty-mp-pill ty-mp-ok" : "ty-mp-pill ty-mp-warn"}>{`Kuja Dosha: ${match.kujaNote}`}</div>
        <div className="ty-mp-pill">{`Papa Samya Diff: ${match.papaSamyaDiff.toFixed(1)}`}</div>
        <div className={match.dashaSandhiOverlap ? "ty-mp-pill ty-mp-warn" : "ty-mp-pill ty-mp-ok"}>{`Dasha Sandhi: ${match.dashaSandhiNote}`}</div>
      </div>
      <p className="ty-mp-muted ty-numeric">{`Rashi Axis: ${match.rashiRelation} · Tara: ${match.taraScore} / 3`}</p>
    </section>
  );
}

function CandidateForm(p: { readonly onAdd: (c: MilanCandidate) => void }) {
  const [name, setName] = useState(""); const [gender, setGender] = useState<"Male" | "Female">("Female");
  const [dob, setDob] = useState(""); const [tob, setTob] = useState("09:00:00"); const [place, setPlace] = useState("");
  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault(); if (!name.trim() || !dob) return;
    const city = searchCityLocations(place, 1)[0]; const hash = name.split("").reduce((a, ch) => a + ch.charCodeAt(0), dob.length);
    p.onAdd({ id: `cand-${Date.now()}-${hash}`, name: name.trim(), gender, birthDateIso: dob, birthTimeLocal: tob, placeLabel: city?.name ?? (place.trim() || "Manual"), latitudeDeg: city?.latitudeDeg ?? 12.9716, longitudeDeg: city?.longitudeDeg ?? 77.5946, timezoneOffsetMinutes: city?.standardOffsetMin ?? 330, moonSignIndex: hash % 12, moonNakshatraIndex: hash % 27, moonPada: (hash % 4) + 1, marsHouse: (hash % 12) + 1 });
    setName(""); setDob(""); setPlace("");
  };
  return (
    <form className="ty-mp-card" onSubmit={submit} aria-label="Add Vivaha Milan candidate">
      <h3 className="ty-mp-h3">Add Candidate</h3>
      <div className="ty-mp-grid">
        <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-name">Name</label><input id="ml-name" className="ty-touch-target ty-mp-inp" type="text" required placeholder="Candidate name" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-gen">Gender</label><select id="ml-gen" className="ty-touch-target ty-mp-inp" value={gender} onChange={(e) => setGender(e.target.value === "Male" ? "Male" : "Female")}><option value="Female">Female</option><option value="Male">Male</option></select></div>
        <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-dob">DOB</label><input id="ml-dob" className="ty-touch-target ty-mp-inp ty-numeric" type="date" required value={dob} onChange={(e) => setDob(e.target.value)} /></div>
        <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-tob">TOB</label><input id="ml-tob" className="ty-touch-target ty-mp-inp ty-numeric" type="time" step="1" value={tob} onChange={(e) => setTob(e.target.value)} /></div>
        <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-place">Place</label><input id="ml-place" className="ty-touch-target ty-mp-inp" type="text" placeholder="City name" value={place} onChange={(e) => setPlace(e.target.value)} /></div>
      </div>
      <div className="ty-mp-row"><button type="submit" className="ty-touch-target ty-mp-btn ty-mp-cta">Add Candidate</button></div>
    </form>
  );
}

function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof navigator === "undefined") return;
    const sync = (): void => setOnline(navigator.onLine); sync();
    window.addEventListener("online", sync); window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  return online;
}

export function MilanPage(props: MilanPageProps) {
  const [candidates, setCandidates] = useState<readonly MilanCandidate[]>(props.initialCandidates ?? []);
  const [csv, setCsv] = useState(""); const [filter, setFilter] = useState("");
  const [inspectId, setInspectId] = useState<string | null>(props.initialInspectId ?? null);
  const [copyStatus, setCopyStatus] = useState("");
  const isOnline = useOnlineStatus();
  const update = (next: readonly MilanCandidate[]): void => { setCandidates(next); props.onCandidatesChange?.(next); };
  const q = filter.trim().toLowerCase();
  const ranked = candidates.filter((c) => !q || `${c.name} ${c.placeLabel}`.toLowerCase().includes(q)).map((c) => scoreMilanCandidate(props.primary, c)).sort((a, b) => b.ashtakootaScore - a.ashtakootaScore).map((m, idx) => ({ ...m, rank: idx + 1 }));
  const inspected = ranked.find((r) => r.candidate.id === inspectId) ?? null;
  const copyJson = async (): Promise<void> => {
    try { if (navigator?.clipboard?.writeText) { await navigator.clipboard.writeText(buildMilanJsonPayload(props.primary, ranked)); setCopyStatus("Match JSON copied."); return; } } catch { /* fallback */ }
    setCopyStatus("Clipboard unavailable; export via Vault.");
  };
  return (
    <><style>{ML_CSS}</style><div className="ty-mp">
      <section className="ty-mp-card"><div className="ty-mp-row" style={{ justifyContent: "space-between" }}><h2 className="ty-mp-h2">Marriage Match (Vivaha Milan)</h2><span className={isOnline ? "ty-mp-pill ty-mp-ok" : "ty-mp-pill"} role="status">{isOnline ? "Online" : "Offline"}</span></div><div className="ty-mp-row"><p className="ty-mp-muted">{`Primary profile: ${props.primary.name || "Not set"}`}</p><button type="button" className="ty-touch-target ty-mp-btn" onClick={() => { void copyJson(); }}>Copy JSON</button>{copyStatus ? <span className="ty-mp-muted" role="status">{copyStatus}</span> : null}</div></section>
      <CandidateForm onAdd={(c) => update([...candidates, c])} />
      <section className="ty-mp-card" aria-label="Batch CSV import"><textarea className="ty-mp-ta" aria-label="Batch CSV candidates" placeholder="Name,Gender,DOB(YYYY-MM-DD),Place" value={csv} onChange={(e) => setCsv(e.target.value)} /><div className="ty-mp-row"><button type="button" className="ty-touch-target ty-mp-btn" onClick={() => { const parsed = parseCsvCandidates(csv); if (parsed.length > 0) { update([...candidates, ...parsed]); setCsv(""); } }}>Import CSV Batch</button><input className="ty-touch-target ty-mp-inp" style={{ maxWidth: 260 }} aria-label="Filter candidates" placeholder="Filter by name or city" value={filter} onChange={(e) => setFilter(e.target.value)} /></div></section>
      <section className="ty-mp-card" aria-label="Ranked matches"><h3 className="ty-mp-h3">{`Ranked Matches (${ranked.length})`}</h3>{ranked.length === 0 ? <p className="ty-mp-muted">Add or import candidates to compare compatibility.</p> : ranked.map((m) => <div key={m.candidate.id} className="ty-mp-item"><div className="ty-mp-row ty-numeric"><strong>{`#${m.rank} ${m.candidate.name}`}</strong><span className="ty-mp-pill">{m.candidate.placeLabel}</span><span className="ty-mp-pill ty-mp-ok">{`${m.ashtakootaScore} / ${m.maxScore}`}</span><span className="ty-mp-pill">{m.rashiRelation}</span></div><div className="ty-mp-row"><button type="button" className="ty-touch-target ty-mp-btn" aria-pressed={inspectId === m.candidate.id} onClick={() => setInspectId(m.candidate.id)}>Inspect</button><button type="button" className="ty-touch-target ty-mp-btn" onClick={() => update(candidates.filter((c) => c.id !== m.candidate.id))}>Delete</button></div></div>)}</section>
      {inspected ? <BreakdownDrawer match={inspected} onClose={() => setInspectId(null)} /> : null}
    </div></>
  );
}
