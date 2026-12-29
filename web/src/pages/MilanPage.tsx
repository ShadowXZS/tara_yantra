import { useEffect, useState, type FormEvent } from "react";
import { searchCityLocations } from "../data/locations";

export interface MilanCandidate {
  readonly id: string; readonly name: string; readonly gender: "Male" | "Female"; readonly birthDateIso: string; readonly birthTimeLocal: string; readonly placeLabel: string;
  readonly latitudeDeg: number; readonly longitudeDeg: number; readonly timezoneOffsetMinutes: number; readonly moonSignIndex: number; readonly moonNakshatraIndex: number; readonly moonPada: number; readonly marsHouse: number;
}
export interface KootaItem { readonly name: string; readonly maxPoints: number; readonly rawPoints: number; readonly adjustedPoints: number; readonly pariharaApplied: boolean; readonly note: string; }
export interface PoruthamItem { readonly name: string; readonly passed: boolean; readonly critical: boolean; readonly detail: string; }
export interface MilanMatchBreakdown {
  readonly candidate: MilanCandidate; readonly ashtakootaScore: number; readonly maxScore: 36;
  readonly ashtakootaRaw: number; readonly ashtakoota: readonly KootaItem[]; readonly pariharaReasons: readonly string[];
  readonly dashakootaPassed: number; readonly dashakoota: readonly PoruthamItem[];
  readonly girlRajju: string; readonly boyRajju: string; readonly rajjuSeverity: "Clear" | "Warning" | "Critical"; readonly vedhaAfflicted: boolean;
  readonly rashiRelation: string; readonly taraScore: number; readonly rajjuGroup: string; readonly rajjuAlert: boolean;
  readonly kujaCompatible: boolean; readonly kujaNote: string; readonly kujaDetails: { readonly primaryActive: boolean; readonly candidateActive: boolean; readonly note: string };
  readonly papaSamyaDiff: number; readonly papaDetails: { readonly primaryScore: number; readonly candidateScore: number; readonly balanced: boolean; readonly summary: string };
  readonly dashaSandhiOverlap: boolean; readonly dashaSandhiNote: string; readonly dashaSandhiDetails: { readonly status: "Clear" | "Overlap"; readonly note: string };
  readonly rank: number;
}
export interface MilanPageProps { readonly primary: MilanCandidate; readonly initialCandidates?: readonly MilanCandidate[]; readonly initialInspectId?: string | null; readonly onCandidatesChange?: (next: readonly MilanCandidate[]) => void; }

const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const VARNA: readonly number[] = [2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 0, 3]; const VASHYA: readonly number[] = [0, 0, 1, 2, 3, 1, 1, 4, 1, 0, 1, 2]; const LORD: readonly number[] = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4];
const YONI: readonly number[] = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1];
const YONI_BAD: ReadonlyArray<readonly [number, number]> = [[0, 8], [1, 13], [2, 11], [3, 12], [4, 10], [5, 6], [7, 9]];
const GANA: readonly number[] = [0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0];
const NADI: readonly number[] = [0, 1, 2, 2, 1, 0]; const RAJJU_NAMES = ["Pada", "Kati", "Nabhi", "Kantha", "Shiro"] as const; const RAJJU_CYC: readonly number[] = [0, 1, 2, 3, 4, 3, 2, 1, 0];
const VEDHA: ReadonlyArray<readonly [number, number]> = [[0, 17], [1, 16], [2, 15], [3, 14], [5, 21], [6, 20], [7, 19], [8, 18], [9, 26], [10, 25], [11, 24], [12, 23]];
const MANGALA = new Set([1, 2, 4, 7, 8, 12]);
const FRIENDS: Readonly<Record<number, readonly number[]>> = { 0: [1, 2, 4], 1: [0, 3], 2: [0, 1, 4], 3: [0, 5], 4: [0, 1, 2], 5: [3, 6], 6: [3, 5] };
const ENEMIES: Readonly<Record<number, readonly number[]>> = { 0: [5, 6], 1: [], 2: [3], 3: [1], 4: [3, 5], 5: [0, 1], 6: [0, 1, 2] };
const ML_CSS = `.ty-mp{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-mp-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}.ty-mp-sub{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);display:grid;gap:var(--space-2)}.ty-mp-h2{margin:0;font-size:var(--text-h2);font-weight:600}.ty-mp-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-mp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:var(--space-2);align-items:end}.ty-mp-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:var(--space-3)}.ty-mp-field{display:grid;gap:var(--space-1)}.ty-mp-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);text-transform:uppercase}.ty-mp-inp,.ty-mp-ta{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-mp-ta{min-height:64px;padding:var(--space-2) var(--space-3);font-family:var(--font-sans)}.ty-mp-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-mp-between{justify-content:space-between}.ty-mp-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-mp-cta{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}.ty-mp-item{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--space-2);padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted)}.ty-mp-tbl{width:100%;border-collapse:collapse;font-size:var(--text-caption)}.ty-mp-tbl th,.ty-mp-tbl td{padding:var(--space-1) var(--space-2);border-bottom:1px solid var(--color-border-subtle);text-align:left}.ty-mp-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:500}.ty-mp-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-mp-crit{border-color:var(--color-error-text);color:var(--color-error-text);font-weight:700}.ty-mp-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-mp-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}`;

const mod = (n: number, m: number): number => ((n % m) + m) % m;
const natRel = (a: number, b: number): number => ((FRIENDS[a] ?? []).includes(b) ? 1 : (ENEMIES[a] ?? []).includes(b) ? -1 : 0);
const maitriPts = (a: number, b: number): number => { if (a === b) return 5; const r1 = natRel(a, b); const r2 = natRel(b, a); return r1 === 1 && r2 === 1 ? 5 : r1 + r2 === 1 ? 4 : r1 === 0 && r2 === 0 ? 3 : r1 + r2 === 0 ? 1 : r1 + r2 === -1 ? 0.5 : 0; };
const vashyaPts = (gs: number, bs: number): number => { const a = VASHYA[gs] ?? 0; const b = VASHYA[bs] ?? 0; return a === b ? 2 : a === 3 || b === 3 ? 0 : a === 4 || b === 4 ? 0.5 : 1; };
const yoniPts = (gn: number, bn: number): number => { const a = YONI[gn] ?? 0; const b = YONI[bn] ?? 0; return a === b ? 4 : YONI_BAD.some(([x, y]) => (x === a && y === b) || (x === b && y === a)) ? 0 : 2; };
const taraPts = (gn: number, bn: number): number => { const ok = (t: number): boolean => t !== 2 && t !== 4 && t !== 6; const a = ok(((bn - gn + 27) % 27) % 9); const b = ok(((gn - bn + 27) % 27) % 9); return a && b ? 3 : a || b ? 1.5 : 0; };
const ganaPts = (gn: number, bn: number): number => { const a = GANA[gn] ?? 0; const b = GANA[bn] ?? 0; return a === b || (a === 0 && b === 1) ? 6 : a === 1 && b === 0 ? 5 : a === 2 && b === 0 ? 1 : 0; };
const isVedha = (a: number, b: number): boolean => (a !== b && [4, 13, 22].includes(a) && [4, 13, 22].includes(b)) || VEDHA.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
const koota = (name: string, maxPoints: number, rawPoints: number, adjustedPoints: number, pariharaApplied: boolean, note: string): KootaItem => ({ name, maxPoints, rawPoints, adjustedPoints, pariharaApplied, note });
const por = (name: string, passed: boolean, critical: boolean, detail: string): PoruthamItem => ({ name, passed, critical, detail });

function computeAshtakootaItems(p: MilanCandidate, c: MilanCandidate) {
  const [gs, bs, gn, bn] = [mod(p.moonSignIndex, 12), mod(c.moonSignIndex, 12), mod(p.moonNakshatraIndex, 27), mod(c.moonNakshatraIndex, 27)];
  const [gl, bl] = [LORD[gs] ?? 0, LORD[bs] ?? 0]; const sameL = gl === bl; const mutFr = natRel(gl, bl) === 1 && natRel(bl, gl) === 1;
  const bhBad = [1, 4, 5, 7, 8, 11].includes((bs - gs + 12) % 12); const bhPar = bhBad && (sameL || mutFr);
  const naBad = (NADI[gn % 6] ?? 0) === (NADI[bn % 6] ?? 0); const naPar = naBad && ((gs === bs && gn !== bn) || (gn === bn && gs !== bs) || (gn === bn && p.moonPada !== c.moonPada) || ((sameL || mutFr) && (gn !== bn || p.moonPada !== c.moonPada)));
  const reasons = [...(bhPar ? [sameL ? "Bhakoot Parihara: same Rashi lord" : "Bhakoot Parihara: mutual natural friends"] : []), ...(naPar ? [gs === bs && gn !== bn ? "Nadi Parihara: same Rashi, diff Nakshatra" : gn === bn && p.moonPada !== c.moonPada ? "Nadi Parihara: same Nakshatra, diff Pada" : "Nadi Parihara: friendly lords / diff star"] : [])];
  const v = (VARNA[bs] ?? 0) >= (VARNA[gs] ?? 0) ? 1 : 0; const [bhRaw, naRaw] = [bhBad ? 0 : 7, naBad ? 0 : 8];
  const items = [koota("Varna", 1, v, v, false, "Temperament"), koota("Vashya", 2, vashyaPts(gs, bs), vashyaPts(gs, bs), false, "Mutual attraction"), koota("Tara", 3, taraPts(gn, bn), taraPts(gn, bn), false, "Destiny harmony"), koota("Yoni", 4, yoniPts(gn, bn), yoniPts(gn, bn), false, "Instinctive rapport"), koota("Graha Maitri", 5, maitriPts(gl, bl), maitriPts(gl, bl), false, "Rashi lord friendship"), koota("Gana", 6, ganaPts(gn, bn), ganaPts(gn, bn), false, "Nature alignment"), koota("Bhakoot", 7, bhRaw, bhPar ? 7 : bhRaw, bhPar, bhPar ? "Parihara cancelled" : "Emotional axis"), koota("Nadi", 8, naRaw, naPar ? 8 : naRaw, naPar, naPar ? "Parihara cancelled" : "Vitality & heredity")];
  return { items, raw: items.reduce((a, x) => a + x.rawPoints, 0), adj: items.reduce((a, x) => a + x.adjustedPoints, 0), reasons };
}

function computeDashakootaItems(p: MilanCandidate, c: MilanCandidate) {
  const [gs, bs, gn, bn] = [mod(p.moonSignIndex, 12), mod(c.moonSignIndex, 12), mod(p.moonNakshatraIndex, 27), mod(c.moonNakshatraIndex, 27)];
  const count = ((bn - gn + 27) % 27) + 1; const rCount = ((bs - gs + 12) % 12) + 1;
  const [gIdx, bIdx] = [RAJJU_CYC[gn % 9] ?? 0, RAJJU_CYC[bn % 9] ?? 0]; const [gR, bR] = [RAJJU_NAMES[gIdx] ?? "Pada", RAJJU_NAMES[bIdx] ?? "Pada"];
  const sameR = gIdx === bIdx; const critR = sameR && (gR === "Shiro" || gR === "Kantha"); const sev = critR ? "Critical" as const : sameR ? "Warning" as const : "Clear" as const; const vedha = isVedha(gn, bn);
  const items = [por("Dina", [2, 4, 6, 8, 9, 11, 13, 15, 18, 20, 24, 26].includes(count), false, `Star count ${count}`), por("Gana", (GANA[gn] ?? 0) === (GANA[bn] ?? 0) || ((GANA[gn] ?? 0) === 0 && (GANA[bn] ?? 0) === 1), false, "Temperament match"), por("Mahendra", [4, 7, 10, 13, 16, 19, 22, 25].includes(count), false, "Progeny & longevity"), por("Stree Deergha", count >= 13, false, count >= 13 ? "Long prosperity" : "Count < 13"), por("Yoni", yoniPts(gn, bn) >= 2, false, "Mutual compatibility"), por("Rashi", rCount === 1 || rCount >= 7, false, `Sign count ${rCount}`), por("Rashyadhipati", maitriPts(LORD[gs] ?? 0, LORD[bs] ?? 0) >= 3, false, "Lord friendship"), por("Vasya", vashyaPts(gs, bs) >= 1, false, "Mutual affinity"), por("Rajju", !sameR, critR, sameR ? `${sev}: same ${gR} Rajju (${gR}/${bR})` : `Distinct (${gR} / ${bR})`), por("Vedha", !vedha, false, vedha ? "Mutually afflicted Vedha" : "No Vedha affliction")];
  return { items, passed: items.filter((x) => x.passed).length, gR, bR, sev, vedha };
}

export function scoreMilanCandidate(primary: MilanCandidate, candidate: MilanCandidate, rank = 1): MilanMatchBreakdown {
  const ak = computeAshtakootaItems(primary, candidate); const dk = computeDashakootaItems(primary, candidate);
  const diff = ((candidate.moonSignIndex - primary.moonSignIndex + 12) % 12) + 1;
  const pM = MANGALA.has(primary.marsHouse); const cM = MANGALA.has(candidate.marsHouse); const kujaCompat = pM === cM;
  const pScore = pM ? 2.5 : 0.75; const cScore = cM ? 2.5 : 0.75; const papaDiff = Math.abs(pScore - cScore); const papaBal = papaDiff <= 1.5;
  const sandhi = Math.abs(primary.moonNakshatraIndex - candidate.moonNakshatraIndex) % 5 === 0;
  const kujaNote = !pM && !cM ? "Both free of active Kuja Dosha" : kujaCompat ? "Mutual cancellation (balanced Mars)" : "Active Mars mismatch — review Parihara";
  const sandhiNote = sandhi ? "Possible Dasha transition overlap within 6 months" : "Clear Dasha separation";
  return { candidate, ashtakootaScore: ak.adj, maxScore: 36, ashtakootaRaw: ak.raw, ashtakoota: ak.items, pariharaReasons: ak.reasons, dashakootaPassed: dk.passed, dashakoota: dk.items, girlRajju: dk.gR, boyRajju: dk.bR, rajjuSeverity: dk.sev, vedhaAfflicted: dk.vedha, rashiRelation: `${RASHIS[primary.moonSignIndex] ?? ""} ↔ ${RASHIS[candidate.moonSignIndex] ?? ""} (${diff}/${((14 - diff - 1) % 12) + 1})`, taraScore: ak.items[2]?.rawPoints ?? 0, rajjuGroup: dk.bR, rajjuAlert: dk.sev !== "Clear", kujaCompatible: kujaCompat, kujaNote, kujaDetails: { primaryActive: pM, candidateActive: cM, note: kujaNote }, papaSamyaDiff: papaDiff, papaDetails: { primaryScore: pScore, candidateScore: cScore, balanced: papaBal, summary: papaBal ? "Malefic load balanced" : `Imbalance ${papaDiff.toFixed(2)}` }, dashaSandhiOverlap: sandhi, dashaSandhiNote: sandhiNote, dashaSandhiDetails: { status: sandhi ? "Overlap" : "Clear", note: sandhiNote }, rank };
}
export const buildMilanJsonPayload = (primary: MilanCandidate, matches: readonly MilanMatchBreakdown[]): string => JSON.stringify({ primary, generatedAtIso: new Date().toISOString(), matches }, null, 2);

function parseCsvCandidates(csv: string): MilanCandidate[] {
  return csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).flatMap((line, idx) => {
    if (idx === 0 && line.toLowerCase().startsWith("name,")) return [];
    const cols = line.split(",").map((c) => c.trim()); if (cols.length < 4) return [];
    const city = searchCityLocations(cols[3] ?? "", 1)[0]; const h = (cols[0] ?? "").split("").reduce((a, ch) => a + ch.charCodeAt(0), idx);
    return [{ id: `csv-${Date.now()}-${idx}`, name: cols[0] || `Candidate ${idx + 1}`, gender: (cols[1] ?? "").toLowerCase().startsWith("m") ? "Male" as const : "Female" as const, birthDateIso: cols[2] || "1995-01-01", birthTimeLocal: cols[4] || "08:00:00", placeLabel: city?.name ?? (cols[3] || "Unknown"), latitudeDeg: city?.latitudeDeg ?? 12.9716, longitudeDeg: city?.longitudeDeg ?? 77.5946, timezoneOffsetMinutes: city?.standardOffsetMin ?? 330, moonSignIndex: h % 12, moonNakshatraIndex: (h * 3) % 27, moonPada: (h % 4) + 1, marsHouse: (h % 12) + 1 }];
  });
}

function BreakdownDrawer(p: { readonly match: MilanMatchBreakdown; readonly onClose: () => void }) {
  const { match: m } = p; const rajjuCls = m.rajjuSeverity === "Critical" ? "ty-mp-pill ty-mp-crit" : m.rajjuSeverity === "Warning" ? "ty-mp-pill ty-mp-warn" : "ty-mp-pill ty-mp-ok";
  return (
    <section className="ty-mp-card" role="region" aria-label="Compatibility breakdown">
      <div className="ty-mp-row ty-mp-between"><h3 className="ty-mp-h3">{`Breakdown: ${m.candidate.name}`}</h3><button type="button" className="ty-touch-target ty-mp-btn" onClick={p.onClose}>Close</button></div>
      <div className="ty-mp-cards ty-numeric">
        <div className="ty-mp-sub"><strong>Kuja Dosha</strong><span className={m.kujaCompatible ? "ty-mp-pill ty-mp-ok" : "ty-mp-pill ty-mp-warn"}>{m.kujaDetails.note}</span><span className="ty-mp-muted">{`Primary: ${m.kujaDetails.primaryActive ? "Active" : "Clear"} · Candidate: ${m.kujaDetails.candidateActive ? "Active" : "Clear"}`}</span></div>
        <div className="ty-mp-sub"><strong>Papa Samya</strong><span className={m.papaDetails.balanced ? "ty-mp-pill ty-mp-ok" : "ty-mp-pill ty-mp-warn"}>{`Diff ${m.papaSamyaDiff.toFixed(2)} — ${m.papaDetails.summary}`}</span><span className="ty-mp-muted">{`Primary ${m.papaDetails.primaryScore.toFixed(2)} vs Candidate ${m.papaDetails.candidateScore.toFixed(2)}`}</span></div>
        <div className="ty-mp-sub"><strong>Dasha Sandhi</strong><span className={m.dashaSandhiOverlap ? "ty-mp-pill ty-mp-warn" : "ty-mp-pill ty-mp-ok"}>{m.dashaSandhiDetails.status}</span><span className="ty-mp-muted">{m.dashaSandhiDetails.note}</span></div>
      </div>
      <div className="ty-mp-sub"><div className="ty-mp-row ty-mp-between ty-numeric"><strong>{`Ashtakoota (${m.ashtakootaScore} / ${m.maxScore})`}</strong><span className="ty-mp-muted">{`Raw: ${m.ashtakootaRaw} · Axis: ${m.rashiRelation}`}</span></div><table className="ty-mp-tbl ty-numeric"><thead><tr><th>Koota</th><th>Score</th><th>Note</th></tr></thead><tbody>{m.ashtakoota.map((k) => <tr key={k.name}><td>{k.name}</td><td>{`${k.adjustedPoints} / ${k.maxPoints}${k.pariharaApplied ? ` (raw ${k.rawPoints})` : ""}`}</td><td>{k.pariharaApplied ? `Parihara: ${k.note}` : k.note}</td></tr>)}</tbody></table>{m.pariharaReasons.length > 0 ? <div className="ty-mp-row">{m.pariharaReasons.map((r) => <span key={r} className="ty-mp-pill ty-mp-ok">{r}</span>)}</div> : null}</div>
      <div className="ty-mp-sub"><div className="ty-mp-row ty-mp-between ty-numeric"><strong>{`Dashakoota (${m.dashakootaPassed} / 10)`}</strong><span className={rajjuCls}>{`Rajju: ${m.girlRajju} / ${m.boyRajju} (${m.rajjuSeverity})`}</span></div><div className="ty-mp-grid">{m.dashakoota.map((d) => <div key={d.name} className={d.name === "Rajju" && d.critical ? "ty-mp-pill ty-mp-crit" : d.passed ? "ty-mp-pill ty-mp-ok" : "ty-mp-pill ty-mp-warn"}>{`${d.name}: ${d.passed ? "Pass" : "Fail"} · ${d.detail}`}</div>)}</div></div>
    </section>
  );
}

function CandidateForm(p: { readonly onAdd: (c: MilanCandidate) => void }) {
  const [name, setName] = useState(""); const [gender, setGender] = useState<"Male" | "Female">("Female"); const [dob, setDob] = useState(""); const [tob, setTob] = useState("09:00:00"); const [place, setPlace] = useState("");
  const submit = (e: FormEvent<HTMLFormElement>): void => { e.preventDefault(); if (!name.trim() || !dob) return; const city = searchCityLocations(place, 1)[0]; const h = name.split("").reduce((a, ch) => a + ch.charCodeAt(0), dob.length); p.onAdd({ id: `cand-${Date.now()}-${h}`, name: name.trim(), gender, birthDateIso: dob, birthTimeLocal: tob, placeLabel: city?.name ?? (place.trim() || "Manual"), latitudeDeg: city?.latitudeDeg ?? 12.9716, longitudeDeg: city?.longitudeDeg ?? 77.5946, timezoneOffsetMinutes: city?.standardOffsetMin ?? 330, moonSignIndex: h % 12, moonNakshatraIndex: h % 27, moonPada: (h % 4) + 1, marsHouse: (h % 12) + 1 }); setName(""); setDob(""); setPlace(""); };
  return (<form className="ty-mp-card" onSubmit={submit} aria-label="Add Vivaha Milan candidate"><h3 className="ty-mp-h3">Add Candidate</h3>
    <div className="ty-mp-grid">
      <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-name">Name</label><input id="ml-name" className="ty-touch-target ty-mp-inp" type="text" required placeholder="Candidate name" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-gen">Gender</label><select id="ml-gen" className="ty-touch-target ty-mp-inp" value={gender} onChange={(e) => setGender(e.target.value === "Male" ? "Male" : "Female")}><option value="Female">Female</option><option value="Male">Male</option></select></div>
      <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-dob">DOB</label><input id="ml-dob" className="ty-touch-target ty-mp-inp ty-numeric" type="date" required value={dob} onChange={(e) => setDob(e.target.value)} /></div>
      <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-tob">TOB</label><input id="ml-tob" className="ty-touch-target ty-mp-inp ty-numeric" type="time" step="1" value={tob} onChange={(e) => setTob(e.target.value)} /></div>
      <div className="ty-mp-field"><label className="ty-mp-lbl" htmlFor="ml-place">Place</label><input id="ml-place" className="ty-touch-target ty-mp-inp" type="text" placeholder="City name" value={place} onChange={(e) => setPlace(e.target.value)} /></div>
    </div><div className="ty-mp-row"><button type="submit" className="ty-touch-target ty-mp-btn ty-mp-cta">Add Candidate</button></div></form>);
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
  const [candidates, setCandidates] = useState<readonly MilanCandidate[]>(props.initialCandidates ?? []); const [csv, setCsv] = useState(""); const [filter, setFilter] = useState(""); const [inspectId, setInspectId] = useState<string | null>(props.initialInspectId ?? null); const [copyStatus, setCopyStatus] = useState("");
  const isOnline = useOnlineStatus(); const q = filter.trim().toLowerCase(); const update = (next: readonly MilanCandidate[]): void => { setCandidates(next); props.onCandidatesChange?.(next); };
  const ranked = candidates.filter((c) => !q || `${c.name} ${c.placeLabel}`.toLowerCase().includes(q)).map((c) => scoreMilanCandidate(props.primary, c)).sort((a, b) => b.ashtakootaScore - a.ashtakootaScore).map((m, i) => ({ ...m, rank: i + 1 }));
  const inspected = ranked.find((r) => r.candidate.id === inspectId) ?? null;
  const copyJson = async (): Promise<void> => { try { if (navigator?.clipboard?.writeText) { await navigator.clipboard.writeText(buildMilanJsonPayload(props.primary, ranked)); setCopyStatus("Match JSON copied."); return; } } catch { /* fallback */ } setCopyStatus("Clipboard unavailable; export via Vault."); };
  return (
    <><style>{ML_CSS}</style><div className="ty-mp">
      <section className="ty-mp-card"><div className="ty-mp-row ty-mp-between"><h2 className="ty-mp-h2">Marriage Match (Vivaha Milan)</h2><span className={isOnline ? "ty-mp-pill ty-mp-ok" : "ty-mp-pill"} role="status">{isOnline ? "Online" : "Offline"}</span></div><div className="ty-mp-row"><p className="ty-mp-muted">{`Primary profile: ${props.primary.name || "Not set"}`}</p><button type="button" className="ty-touch-target ty-mp-btn" onClick={() => { void copyJson(); }}>Copy JSON</button>{copyStatus ? <span className="ty-mp-muted" role="status">{copyStatus}</span> : null}</div></section>
      <CandidateForm onAdd={(c) => update([...candidates, c])} />
      <section className="ty-mp-card" aria-label="Batch CSV import"><textarea className="ty-mp-ta" aria-label="Batch CSV candidates" placeholder="Name,Gender,DOB(YYYY-MM-DD),Place" value={csv} onChange={(e) => setCsv(e.target.value)} /><div className="ty-mp-row"><button type="button" className="ty-touch-target ty-mp-btn" onClick={() => { const parsed = parseCsvCandidates(csv); if (parsed.length > 0) { update([...candidates, ...parsed]); setCsv(""); } }}>Import CSV Batch</button><input className="ty-touch-target ty-mp-inp" style={{ maxWidth: 260 }} aria-label="Filter candidates" placeholder="Filter by name or city" value={filter} onChange={(e) => setFilter(e.target.value)} /></div></section>
      <section className="ty-mp-card" aria-label="Ranked matches"><h3 className="ty-mp-h3">{`Ranked Matches (${ranked.length})`}</h3>{ranked.length === 0 ? <p className="ty-mp-muted">Add or import candidates to compare compatibility.</p> : ranked.map((m) => <div key={m.candidate.id} className="ty-mp-item"><div className="ty-mp-row ty-numeric"><strong>{`#${m.rank} ${m.candidate.name}`}</strong><span className="ty-mp-pill">{m.candidate.placeLabel}</span><span className="ty-mp-pill ty-mp-ok">{`${m.ashtakootaScore} / ${m.maxScore}`}</span><span className={m.rajjuSeverity === "Critical" ? "ty-mp-pill ty-mp-crit" : m.rajjuSeverity === "Warning" ? "ty-mp-pill ty-mp-warn" : "ty-mp-pill ty-mp-ok"}>{`Rajju: ${m.rajjuSeverity}`}</span><span className="ty-mp-pill">{m.rashiRelation}</span></div><div className="ty-mp-row"><button type="button" className="ty-touch-target ty-mp-btn" aria-pressed={inspectId === m.candidate.id} onClick={() => setInspectId(m.candidate.id)}>Inspect</button><button type="button" className="ty-touch-target ty-mp-btn" onClick={() => update(candidates.filter((c) => c.id !== m.candidate.id))}>Delete</button></div></div>)}</section>
      {inspected ? <BreakdownDrawer match={inspected} onClose={() => setInspectId(null)} /> : null}
    </div></>
  );
}
