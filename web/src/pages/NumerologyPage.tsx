import { useEffect, useState } from "react";
import { deriveBidirectionalImpacts, deriveFamilyLoShuCoverage, deriveHouseCrossChecks, type BidirectionalImpactItem, type ConsultationStore, type FamilyLoShuCoverage, type HouseCrossCheckItem, type KutumbaMemberRecord } from "../state/consultationStore";

export interface NumerologyPageProps {
  readonly store?: ConsultationStore; readonly fullName: string; readonly gender: "Male" | "Female"; readonly birthDateIso: string;
  readonly cursorDateIso: string; readonly familyMembers: readonly KutumbaMemberRecord[];
  readonly familyLoShuCoverage?: FamilyLoShuCoverage; readonly bidirectionalImpacts?: readonly BidirectionalImpactItem[];
  readonly houseCrossChecks?: readonly HouseCrossCheckItem[];
  readonly onIdentityChange?: (fullName: string, gender: "Male" | "Female") => void; readonly onNavigateKutumba?: () => void;
}
export interface AnalyzerResult { readonly normalized: string; readonly total: number; readonly validLength: boolean; readonly clash: boolean; readonly verdict: string; }
export interface LetterSuggestion { readonly value: number; readonly letters: readonly string[]; readonly reason: string; }

const CHALDEAN: Readonly<Record<string, number>> = { A: 1, I: 1, J: 1, Q: 1, Y: 1, B: 2, K: 2, R: 2, C: 3, G: 3, L: 3, S: 3, D: 4, M: 4, T: 4, E: 5, H: 5, N: 5, X: 5, U: 6, V: 6, W: 6, O: 7, Z: 7, F: 8, P: 8 };
const ANTI: Readonly<Record<number, readonly number[]>> = { 1: [8], 2: [4, 8, 9], 3: [6], 4: [2, 9], 6: [3], 8: [1, 2, 9], 9: [2, 4, 8] };
const FRIENDLY: Readonly<Record<number, readonly number[]>> = { 1: [1, 3, 5, 9], 2: [1, 3, 5], 3: [1, 2, 3, 5, 9], 4: [1, 5, 6, 7], 5: [1, 3, 5, 6], 6: [4, 5, 6, 7], 7: [4, 5, 6], 8: [5, 6], 9: [1, 3, 5] };
const LO_SHU_ORDER: readonly number[] = [4, 9, 2, 3, 5, 7, 8, 1, 6];
const PLANES: ReadonlyArray<readonly [string, string, readonly [number, number, number]]> = [
  ["4-9-2", "Mental Plane", [4, 9, 2]], ["3-5-7", "Emotional Plane", [3, 5, 7]], ["8-1-6", "Practical Plane", [8, 1, 6]], ["4-3-8", "Thought Plane", [4, 3, 8]],
  ["9-5-1", "Will Plane", [9, 5, 1]], ["2-7-6", "Action Plane", [2, 7, 6]], ["4-5-6", "Golden Raj Yog", [4, 5, 6]], ["2-5-8", "Silver Raj Yog", [2, 5, 8]],
];
const NUM_MEANING: Readonly<Record<number, string>> = { 1: "Sun: leadership & initiative", 2: "Moon: intuition & partnership", 3: "Jupiter: wisdom & growth", 4: "Rahu: structure & discipline", 5: "Mercury: commerce & adaptability", 6: "Venus: comfort & harmony", 7: "Ketu: research & insight", 8: "Saturn: endurance & order", 9: "Mars: courage & completion" };
const MASTER_MEANING: Readonly<Record<number, string>> = { 11: "Intuition & spiritual leadership", 22: "Master Builder & legacy", 33: "Master Teacher & service" };
const KUA_DIRS: Readonly<Record<number, string>> = { 1: "East · SE/E/S/N", 2: "West · NE/W/NW/SW", 3: "East · S/N/SE/E", 4: "East · N/S/E/SE", 6: "West · W/NE/SW/NW", 7: "West · NW/SW/NE/W", 8: "West · SW/NW/W/NE", 9: "East · E/SE/N/S" };
const REMEDY: Readonly<Record<number, string>> = { 1: "Copper water, Sun focus", 2: "Silver accent, lunar calm", 3: "Wood element, Guru study", 4: "Declutter SE, green accent", 5: "Yellow quartz at center", 6: "White/metal accents", 7: "Metal chime, journaling", 8: "Structured savings, earth tone", 9: "South lamp, active service" };
const NP_CSS = `.ty-np{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-np-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}.ty-np-sub{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);display:grid;gap:var(--space-1)}.ty-np-title{margin:0;font-size:var(--text-h2);font-weight:600}.ty-np-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-np-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:var(--space-3)}.ty-np-loshu{display:grid;grid-template-columns:repeat(3,minmax(48px,1fr));gap:var(--space-1);max-width:240px}.ty-np-cell{padding:var(--space-2);border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-base);text-align:center;font-size:var(--text-caption)}.ty-np-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-np-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-np-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-np-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-np-inp{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-np-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-np-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal)}`;

const dSum = (n: number): number => String(Math.abs(Math.trunc(n))).split("").reduce((a, c) => a + Number(c), 0);
const reduceRoot = (n: number): number => { let v = Math.abs(Math.trunc(n)); while (v > 9) v = dSum(v); return v; };
const reduceMaster = (n: number): number | null => { let v = Math.abs(Math.trunc(n)); while (v > 9 && v !== 11 && v !== 22 && v !== 33) v = dSum(v); return v === 11 || v === 22 || v === 33 ? v : null; };
const kuaOf = (yr: number, gender: "Male" | "Female"): number => { const r = reduceRoot(yr); const raw = gender === "Male" ? reduceRoot(Math.max(1, 11 - r)) : reduceRoot(4 + r); return raw === 5 ? (gender === "Male" ? 2 : 8) : raw; };
const chSum = (txt: string): number => [...txt.toUpperCase()].reduce((s, ch) => s + (CHALDEAN[ch] ?? (/[0-9]/.test(ch) ? Number(ch) : 0)), 0);
const pySum = (txt: string): number => [...txt.toUpperCase()].reduce((s, ch) => { const c = ch.charCodeAt(0); return s + (c >= 65 && c <= 90 ? ((c - 65) % 9) + 1 : /[0-9]/.test(ch) ? Number(ch) : 0); }, 0);
const hasClash = (val: number, m: number, b: number): boolean => val > 0 && ((ANTI[m] ?? []).includes(val) || (ANTI[b] ?? []).includes(val));

export function analyzePhone(rawPhone: string, mulankRoot: number, bhagyankRoot: number): AnalyzerResult {
  const norm = rawPhone.replace(/\D/g, ""); const total = norm ? reduceRoot([...norm].reduce((a, c) => a + Number(c), 0)) : 0;
  const clash = hasClash(total, mulankRoot, bhagyankRoot); const valid = norm.length === 10;
  return { normalized: norm, total, validLength: valid, clash, verdict: !norm ? "Enter a 10-digit mobile number." : clash ? `Total ${total} clashes with Mulank ${mulankRoot}/Bhagyank ${bhagyankRoot}.` : `${valid ? "10-digit valid" : `${norm.length} digits`} · Harmonic total ${total} (${NUM_MEANING[total] ?? "Balanced"}).` };
}
export function analyzeVehiclePlate(rawPlate: string, mulankRoot: number, bhagyankRoot: number): AnalyzerResult {
  const norm = rawPlate.toUpperCase().replace(/[^A-Z0-9]/g, ""); const raw = chSum(norm);
  const total = raw > 0 ? reduceRoot(raw) : 0; const clash = hasClash(total, mulankRoot, bhagyankRoot);
  return { normalized: norm, total, validLength: norm.length >= 6, clash, verdict: !norm ? "Enter plate (e.g. KA-01-XX-1234)." : clash ? `Plate ${total} clashes with Mulank ${mulankRoot}/Bhagyank ${bhagyankRoot}.` : `Plate ${total} supports ${NUM_MEANING[total] ?? "smooth mobility"}.` };
}
export function suggestNameLetters(currentChaldeanRoot: number, mulankRoot: number): readonly LetterSuggestion[] {
  return (FRIENDLY[mulankRoot] ?? [1, 5, 6]).slice(0, 3).map((t) => {
    const chVal = (((t - currentChaldeanRoot) % 9 + 9) % 9) || 1;
    const letters = Object.entries(CHALDEAN).filter(([, v]) => v === (chVal > 8 ? 1 : chVal)).map(([k]) => k);
    return { value: chVal, letters, reason: `Add (${letters.join("/")}) to steer Chaldean total toward ${t}.` };
  });
}

function CoreNumbersCard(p: { readonly mRoot: number; readonly bRoot: number; readonly masters: readonly number[]; readonly kua: number; readonly py: number; readonly pm: number; readonly pd: number }) {
  return (
    <section className="ty-np-card" aria-label="Core Numbers and Meanings">
      <h3 className="ty-np-h3">Core Numbers &amp; Plain-Language Guide</h3>
      <div className="ty-np-grid2 ty-numeric">
        <div className="ty-np-sub"><strong>{`Mulank (Driver): ${p.mRoot}`}</strong><p className="ty-np-muted">{NUM_MEANING[p.mRoot]}</p><p className="ty-np-muted">Shows your everyday instincts and natural decision style (from birth day).</p></div>
        <div className="ty-np-sub"><strong>{`Bhagyank (Conductor): ${p.bRoot}`}</strong><p className="ty-np-muted">{NUM_MEANING[p.bRoot]}</p><p className="ty-np-muted">Shows your long-term direction and life lessons (from full birth date).</p></div>
        <div className="ty-np-sub"><strong>{`Kua ${p.kua} — Lucky Directions`}</strong><p className="ty-np-muted">{KUA_DIRS[p.kua] ?? KUA_DIRS[1]}</p><p className="ty-np-muted">Personal compass number for desk, sleep, and home-office directions.</p></div>
        <div className="ty-np-sub"><strong>{`Personal Year ${p.py} / Personal Month ${p.pm} / Personal Day ${p.pd}`}</strong><p className="ty-np-muted">{`Y: ${NUM_MEANING[p.py]} · M: ${NUM_MEANING[p.pm]} · D: ${NUM_MEANING[p.pd]}`}</p><p className="ty-np-muted">Tracks your annual, monthly, and daily focus rhythm for planning actions.</p></div>
      </div>
      <p className="ty-np-muted">Master Numbers (11, 22, 33) keep double-digit energy for stronger intuition, building, or teaching when present in your date.</p>
      <div className="ty-np-row">{([11, 22, 33] as const).map((mn) => <span key={mn} className={p.masters.includes(mn) ? "ty-np-pill ty-np-ok ty-numeric" : "ty-np-pill ty-numeric"}>{`Master ${mn}${p.masters.includes(mn) ? " (Active)" : ""}: ${MASTER_MEANING[mn]}`}</span>)}</div>
    </section>
  );
}

function SandboxAndAnalyzers(p: { readonly defaultName: string; readonly mRoot: number; readonly bRoot: number; readonly onNameSync?: (v: string) => void }) {
  const [brand, setBrand] = useState(p.defaultName); const [phone, setPhone] = useState("9876543210"); const [plate, setPlate] = useState("KA-01-XX-1234");
  const chRaw = chSum(brand); const chRoot = chRaw > 0 ? reduceRoot(chRaw) : 0; const pyRoot = pySum(brand) > 0 ? reduceRoot(pySum(brand)) : 0;
  const phoneRes = analyzePhone(phone, p.mRoot, p.bRoot); const plateRes = analyzeVehiclePlate(plate, p.mRoot, p.bRoot);
  return (
    <div className="ty-np-grid2">
      <section className="ty-np-card" aria-label="Chaldean and Pythagorean sandbox">
        <h3 className="ty-np-h3">Name / Brand Lab (Chaldean 1–8 &amp; Pythagorean 1–9)</h3>
        <p className="ty-np-muted">Chaldean measures how your name sounds when spoken; Pythagorean counts letter positions. Small tweaks shift total balance.</p>
        <input className="ty-touch-target ty-np-inp" aria-label="Name or brand sandbox" placeholder="Type name or brand" value={brand} onChange={(e) => { setBrand(e.target.value); p.onNameSync?.(e.target.value); }} />
        <div className="ty-np-row ty-numeric"><span className={hasClash(chRoot, p.mRoot, p.bRoot) ? "ty-np-pill ty-np-warn" : "ty-np-pill ty-np-ok"}>{`Chaldean ${chRaw} → ${chRoot}`}</span><span className="ty-np-pill">{`Pythagorean ${pyRoot}`}</span></div>
        <div className="ty-np-sub"><strong>Letter Suggestions</strong>{suggestNameLetters(chRoot, p.mRoot).map((s) => <p key={s.value} className="ty-np-muted">{s.reason}</p>)}</div>
      </section>
      <section className="ty-np-card" aria-label="Phone and vehicle analyzer">
        <h3 className="ty-np-h3">10-Digit Phone &amp; Vehicle Plate Analyzer</h3>
        <p className="ty-np-muted">Checks whether your daily mobile number and vehicle plate flow smoothly with your core numbers or create friction (clash).</p>
        <input className="ty-touch-target ty-np-inp ty-numeric" aria-label="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <p className={phoneRes.clash ? "ty-np-pill ty-np-warn" : "ty-np-pill ty-np-ok"}>{`Phone ${phoneRes.normalized}: ${phoneRes.verdict}`}</p>
        <input className="ty-touch-target ty-np-inp ty-numeric" aria-label="Vehicle plate" value={plate} onChange={(e) => setPlate(e.target.value)} />
        <p className={plateRes.clash ? "ty-np-pill ty-np-warn" : "ty-np-pill ty-np-ok"}>{`Plate ${plateRes.normalized}: ${plateRes.verdict}`}</p>
      </section>
    </div>
  );
}

function FamilyLoShuCard(p: { readonly members: readonly KutumbaMemberRecord[]; readonly loShu: FamilyLoShuCoverage; readonly impacts: readonly BidirectionalImpactItem[]; readonly checks: readonly HouseCrossCheckItem[]; readonly onOpenKutumba?: () => void }) {
  return (
    <section className="ty-np-card" aria-label="Family Lo Shu Balancing Card">
      <div className="ty-np-row" style={{ justifyContent: "space-between" }}><h3 className="ty-np-h3">Live Family Lo Shu Balancing Card</h3>{p.onOpenKutumba ? <button type="button" className="ty-touch-target ty-np-btn" onClick={p.onOpenKutumba}>Manage Kutumba</button> : null}</div>
      <p className="ty-np-muted">Pools birth-date digits live across Father, Mother, Wife, Son, Daughter, and Sister — any member holding a missing digit balances it for the home.</p>
      {p.members.length === 0 ? <p className="ty-np-muted">Open Kutumba to save family members and activate live household digit balancing, reciprocal edges, and 9th/4th house checks.</p> : <>
        <div className="ty-np-loshu ty-numeric">{LO_SHU_ORDER.map((d) => <div key={d} className="ty-np-cell"><strong>{d}</strong>{` ×${p.loShu.gridCounts[d - 1] ?? 0}`}</div>)}</div>
        <div className="ty-np-row ty-numeric">{p.loShu.memberContributions.map((c) => <span key={c.memberId} className="ty-np-pill">{`${c.name} (${c.role}): [${c.digits.join(",")}]`}</span>)}</div>
        <div className="ty-np-row ty-numeric">{p.loShu.completedPlanes.map((pl) => <span key={pl} className="ty-np-pill ty-np-ok">{`Plane ${pl}`}</span>)}{p.loShu.missingDigits.map((d) => <span key={d} className="ty-np-pill ty-np-warn">{`Missing ${d} Remedy: ${REMEDY[d]}`}</span>)}</div>
        {p.impacts.length > 0 ? <div className="ty-np-row">{p.impacts.map((imp) => <span key={imp.pairKey} className="ty-np-pill">{`${imp.fromName} ↔ ${imp.toName} (${imp.orbDeg.toFixed(1)}°)`}</span>)}</div> : null}
        {p.checks.length > 0 ? <div className="ty-np-row">{p.checks.map((c) => <span key={c.relation} className="ty-np-pill ty-np-ok">{`${c.house}th House (${c.lineage} / ${c.karaka}): ${c.name}`}</span>)}</div> : null}
      </>}
    </section>
  );
}

function useLiveNumerologyStore(props: NumerologyPageProps) {
  const [, bump] = useState(0);
  useEffect(() => { if (!props.store) return; return props.store.subscribe(() => bump((n) => n + 1)); }, [props.store]);
  const members = props.store ? props.store.familyMembers : props.familyMembers;
  const dob = props.birthDateIso || props.store?.getState().activeClient.birthDateIso || "1992-05-14";
  return { members, dob, loShu: props.store ? props.store.familyLoShuCoverage : (props.familyLoShuCoverage ?? deriveFamilyLoShuCoverage(members, dob)), impacts: props.store ? props.store.bidirectionalImpacts : (props.bidirectionalImpacts ?? deriveBidirectionalImpacts(members, props.cursorDateIso)), checks: props.store ? props.store.houseCrossChecks : (props.houseCrossChecks ?? deriveHouseCrossChecks(members)) };
}

export function NumerologyPage(props: NumerologyPageProps) {
  const live = useLiveNumerologyStore(props);
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(live.dob.trim()); const cm = /^(\d{4})-(\d{2})-(\d{2})$/.exec((props.cursorDateIso || "2026-12-29").trim());
  const [by, bm, bd] = dm ? [Number(dm[1]), Number(dm[2]), Number(dm[3])] : [1992, 5, 14]; const [ty, tm, td] = cm ? [Number(cm[1]), Number(cm[2]), Number(cm[3])] : [2026, 12, 29];
  const mRoot = reduceRoot(bd); const dobSum = dSum(by) + dSum(bm) + dSum(bd); const bRoot = reduceRoot(dobSum);
  const masters = [reduceMaster(bd), reduceMaster(dobSum)].filter((v): v is number => v !== null);
  const kua = kuaOf(by, props.gender); const py = reduceRoot(dSum(bd) + dSum(bm) + dSum(ty)); const pm = reduceRoot(py + tm); const pd = reduceRoot(pm + td);
  const counts = Array<number>(9).fill(0); for (const ch of `${bd}${bm}${by}`) { const d = Number(ch); if (d >= 1 && d <= 9) counts[d - 1] = (counts[d - 1] ?? 0) + 1; }
  const missing = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => (counts[d - 1] ?? 0) === 0);
  return (
    <><style>{NP_CSS}</style><div className="ty-np">
      <div className="ty-np-card"><h2 className="ty-np-title">Numerology &amp; Lo Shu Consultation</h2><p className="ty-np-muted">{`${props.fullName || "Primary Native"} · ${live.dob} · Synced with ${live.members.length} Kutumba member(s).`}</p></div>
      <CoreNumbersCard mRoot={mRoot} bRoot={bRoot} masters={masters} kua={kua} py={py} pm={pm} pd={pd} />
      <section className="ty-np-card" aria-label="3x3 Lo Shu Grid and Planes">
        <h3 className="ty-np-h3">3×3 Lo Shu Grid, Planes &amp; Missing-Number Remedies</h3>
        <p className="ty-np-muted">Each plane links 3 digits representing a practical strength (thinking, feeling, or action). Simple daily remedies gently support missing digits.</p>
        <div className="ty-np-loshu ty-numeric">{LO_SHU_ORDER.map((d) => <div key={d} className="ty-np-cell"><strong>{d}</strong>{` ×${counts[d - 1] ?? 0}`}</div>)}</div>
        <div className="ty-np-row ty-numeric">{PLANES.map(([id, label, ds]) => { const ok = ds.every((d) => (counts[d - 1] ?? 0) > 0); return <span key={id} className={ok ? "ty-np-pill ty-np-ok" : "ty-np-pill"}>{`${id} · ${label}${ok ? " (Complete)" : ""}`}</span>; })}</div>
        <div className="ty-np-row">{missing.map((d) => <span key={d} className="ty-np-pill ty-np-warn">{`Missing ${d} Remedy: ${REMEDY[d]}`}</span>)}</div>
      </section>
      <SandboxAndAnalyzers defaultName={props.fullName} mRoot={mRoot} bRoot={bRoot} {...(props.onIdentityChange ? { onNameSync: (v) => props.onIdentityChange?.(v, props.gender) } : {})} />
      <FamilyLoShuCard members={live.members} loShu={live.loShu} impacts={live.impacts} checks={live.checks} {...(props.onNavigateKutumba ? { onOpenKutumba: props.onNavigateKutumba } : {})} />
    </div></>
  );
}
