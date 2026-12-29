import { useState, type FormEvent } from "react";
import { searchCityLocations } from "../data/locations";
import {
  parseCsvCharts,
  type BatchMilanComparison,
  type ChartGender,
  type MultiChartArrowStore,
  type StoredChartRecord,
} from "../storage/multiChartArrowStore";

export interface MilanPageProps {
  readonly store: MultiChartArrowStore;
  readonly primaryId: string;
  readonly primaryName: string;
  readonly onStoreUpdated?: () => void;
}

const MILAN_CSS = `
.ty-mp{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}
.ty-mp-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}
.ty-mp-h2{margin:0;font-size:var(--text-h2);font-weight:600}.ty-mp-h3{margin:0;font-size:var(--text-h3);font-weight:600}
.ty-mp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:var(--space-3);align-items:end}
.ty-mp-field{display:grid;gap:var(--space-1)}
.ty-mp-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:var(--tracking-label)}
.ty-mp-inp,.ty-mp-ta{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}
.ty-mp-ta{min-height:76px;padding:var(--space-2) var(--space-3);font-family:var(--font-sans)}
.ty-mp-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
.ty-mp-btn{display:inline-flex;align-items:center;justify-content:center;padding:0 var(--space-4);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}
.ty-mp-cta{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}
.ty-mp-item{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--space-2);padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted)}
.ty-mp-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:500}
.ty-mp-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}
.ty-mp-ok{border-color:var(--color-success-text);color:var(--color-success-text)}
.ty-mp-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}
`;

function AddCandidateForm(p: { readonly onAdd: (rec: StoredChartRecord) => void }) {
  const [name, setName] = useState("");
  const [gender, setGender] = useState<ChartGender>("Female");
  const [dob, setDob] = useState("1995-08-21");
  const [tob, setTob] = useState("09:15:00");
  const [place, setPlace] = useState("Bengaluru");
  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    const city = searchCityLocations(place, 1)[0];
    const hash = name.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), dob.length);
    p.onAdd({
      id: `cand-${Date.now()}-${hash}`, name: name.trim() || "Candidate", gender,
      birthDateIso: dob, birthTimeLocal: tob, placeLabel: city?.name ?? place,
      latitudeDeg: city?.latitudeDeg ?? 12.9716, longitudeDeg: city?.longitudeDeg ?? 77.5946,
      timezoneOffsetMinutes: city?.standardOffsetMin ?? 330,
      moonSignIndex: hash % 12, moonNakshatraIndex: hash % 27,
      moonPada: (hash % 4) + 1, marsHouse: (hash % 12) + 1,
    });
    setName("");
  };
  return (
    <form className="ty-mp-card" onSubmit={submit} aria-label="Add Vivaha Milan candidate">
      <h3 className="ty-mp-h3">Add Candidate to Offline Arrow Store</h3>
      <div className="ty-mp-grid">
        <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-name">Name</label><input id="ml-name" className="ty-touch-target ty-mp-inp" type="text" placeholder="Candidate name" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-gender">Gender</label><select id="ml-gender" className="ty-touch-target ty-mp-inp" value={gender} onChange={(e) => setGender(e.target.value === "Male" ? "Male" : "Female")}><option value="Female">Female</option><option value="Male">Male</option></select></div>
        <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-dob">DOB</label><input id="ml-dob" className="ty-touch-target ty-mp-inp ty-numeric" type="date" value={dob} onChange={(e) => setDob(e.target.value)} /></div>
        <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-tob">TOB</label><input id="ml-tob" className="ty-touch-target ty-mp-inp ty-numeric" type="time" step="1" value={tob} onChange={(e) => setTob(e.target.value)} /></div>
        <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-place">Place</label><input id="ml-place" className="ty-touch-target ty-mp-inp" type="text" value={place} onChange={(e) => setPlace(e.target.value)} /></div>
      </div>
      <div className="ty-mp-row"><button type="submit" className="ty-touch-target ty-mp-btn ty-mp-cta">Add Candidate</button></div>
    </form>
  );
}

function RankingsList(p: { readonly rankings: readonly BatchMilanComparison[]; readonly selectedId: string | null; readonly onPick: (id: string) => void }) {
  if (p.rankings.length === 0) return <p className="ty-mp-muted">Add or import candidates below to run offline 1-to-many Vivaha Milan ranking.</p>;
  return (
    <div style={{ display: "grid", gap: "var(--space-2)" }} aria-label="Vivaha Milan batch rankings">
      {p.rankings.map((item) => (
        <div key={item.candidateId} className="ty-mp-item">
          <div className="ty-mp-row ty-numeric">
            <strong>{`#${item.rank} ${item.candidateName}`}</strong>
            <span className="ty-mp-pill">{`${item.candidatePlace}`}</span>
            <span className="ty-mp-pill ty-mp-ok">{`${item.ashtakootaScore} / ${item.maxScore}`}</span>
            <span className="ty-mp-pill">{item.rashiRelation}</span>
            {item.rajjuAlert ? <span className="ty-mp-pill ty-mp-warn" role="alert">Rajju Check</span> : null}
            {!item.kujaCompatible ? <span className="ty-mp-pill ty-mp-warn">Kuja Mismatch</span> : null}
          </div>
          <button type="button" className="ty-touch-target ty-mp-btn" aria-pressed={p.selectedId === item.candidateId} onClick={() => p.onPick(item.candidateId)}>Inspect</button>
        </div>
      ))}
    </div>
  );
}

function CsvImportCard(p: { readonly csvBatch: string; readonly filterText: string; readonly onCsv: (v: string) => void; readonly onFilter: (v: string) => void; readonly onImport: () => void }) {
  return (
    <section className="ty-mp-card" aria-label="Batch CSV import">
      <h3 className="ty-mp-h3">Batch Import (CSV Offline)</h3>
      <textarea className="ty-mp-ta" aria-label="Batch CSV candidates" placeholder="Name,Gender,DOB(YYYY-MM-DD),Place" value={p.csvBatch} onChange={(e) => p.onCsv(e.target.value)} />
      <div className="ty-mp-row">
        <button type="button" className="ty-touch-target ty-mp-btn" onClick={p.onImport}>Import CSV Batch</button>
        <input className="ty-touch-target ty-mp-inp" style={{ maxWidth: 260 }} aria-label="Filter candidates" placeholder="Filter by name or city" value={p.filterText} onChange={(e) => p.onFilter(e.target.value)} />
      </div>
    </section>
  );
}

export function MilanPage(props: MilanPageProps) {
  const [filterText, setFilterText] = useState("");
  const [csvBatch, setCsvBatch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const bump = (): void => { setVersion((v) => v + 1); props.onStoreUpdated?.(); };
  const status = props.store.getEngineStatus();
  const arrowRows = props.store.toArrowTable().numRows;
  const visible = new Set(props.store.queryCharts({ query: filterText }).map((r) => r.id));
  const rankings = props.store.compareAgainstPrimary(props.primaryId).filter((r) => visible.has(r.candidateId));
  const active = rankings.find((r) => r.candidateId === selectedId) ?? rankings[0] ?? null;
  const onImportCsv = (): void => { const parsed = parseCsvCharts(csvBatch); if (parsed.length > 0) { props.store.importBatch(parsed); setCsvBatch(""); bump(); } };
  return (
    <><style>{MILAN_CSS}</style>
      <div className="ty-mp" data-store-version={version}>
        <section className="ty-mp-card">
          <div className="ty-mp-row" style={{ justifyContent: "space-between" }}><h2 className="ty-mp-h2">Vivaha Milan — 1-to-Many Batch</h2><span className="ty-mp-pill ty-numeric">{`${status.backend} · ${arrowRows} rows · Offline`}</span></div>
          <p className="ty-mp-muted">{`Primary profile: ${props.primaryName}. Stored in local Apache Arrow columnar memory (zero remote backend).`}</p>
        </section>
        <AddCandidateForm onAdd={(rec) => { props.store.addChart(rec); bump(); }} />
        <CsvImportCard csvBatch={csvBatch} filterText={filterText} onCsv={setCsvBatch} onFilter={setFilterText} onImport={onImportCsv} />
        <section className="ty-mp-card" aria-label="Ranked compatibility comparison">
          <h3 className="ty-mp-h3">Ranked Matches</h3>
          <RankingsList rankings={rankings} selectedId={active?.candidateId ?? null} onPick={setSelectedId} />
          {active ? <p className="ty-mp-muted ty-numeric" role="status">{`Selected: ${active.candidateName} · Tara ${active.taraScore}/3 · ${active.rashiRelation}`}</p> : null}
        </section>
      </div>
    </>
  );
}
