import { useEffect, useState } from "react";
import { translate } from "../i18n/i18n";
import { deriveBidirectionalImpacts, deriveFamilyLoShuCoverage, deriveHouseCrossChecks, type BidirectionalImpactItem, type ConsultationStore, type FamilyLoShuCoverage, type HouseCrossCheckItem, type KutumbaMemberRecord } from "../state/consultationStore";
import type { Language } from "../types/contracts";

export interface NumerologyPageProps {
  readonly store?: ConsultationStore; readonly fullName: string; readonly gender: "Male" | "Female"; readonly birthDateIso: string;
  readonly cursorDateIso: string; readonly familyMembers: readonly KutumbaMemberRecord[]; readonly language?: Language;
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
const PLANES: ReadonlyArray<readonly [string, readonly [number, number, number]]> = [
  ["4-9-2", [4, 9, 2]], ["3-5-7", [3, 5, 7]], ["8-1-6", [8, 1, 6]], ["4-3-8", [4, 3, 8]],
  ["9-5-1", [9, 5, 1]], ["2-7-6", [2, 7, 6]], ["4-5-6", [4, 5, 6]], ["2-5-8", [2, 5, 8]],
];
const numMeaning = (d: number, lang: Language): string => translate(`numerology.meaning.${d}`, lang);
const remedyChips = (d: number, lang: Language): readonly string[] => [translate(`numerology.remedyChips.${d}.a`, lang), translate(`numerology.remedyChips.${d}.b`, lang)];
const tNum = (k: string, lang: Language, p?: Readonly<Record<string, string | number>>): string => translate(`numerology.${k}`, lang, p);
const NP_CSS = `.ty-np{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-np-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}.ty-np-sub{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);display:grid;gap:var(--space-1)}.ty-np-title{margin:0;font-size:var(--text-h2);font-weight:600}.ty-np-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-np-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:var(--space-3)}.ty-np-loshu{display:grid;grid-template-columns:repeat(3,minmax(48px,1fr));gap:var(--space-1);max-width:240px}.ty-np-cell{padding:var(--space-2);border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-base);text-align:center;font-size:var(--text-caption)}.ty-np-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-np-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-np-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-np-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-np-inp{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-np-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-np-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-normal)}`;

const dSum = (n: number): number => String(Math.abs(Math.trunc(n))).split("").reduce((a, c) => a + Number(c), 0);
const reduceRoot = (n: number): number => { let v = Math.abs(Math.trunc(n)); while (v > 9) v = dSum(v); return v; };
const reduceMaster = (n: number): number | null => { let v = Math.abs(Math.trunc(n)); while (v > 9 && v !== 11 && v !== 22 && v !== 33) v = dSum(v); return v === 11 || v === 22 || v === 33 ? v : null; };
const kuaOf = (yr: number, gender: "Male" | "Female"): number => { const r = reduceRoot(yr); const raw = gender === "Male" ? reduceRoot(Math.max(1, 11 - r)) : reduceRoot(4 + r); return raw === 5 ? (gender === "Male" ? 2 : 8) : raw; };
const chSum = (txt: string): number => [...txt.toUpperCase()].reduce((s, ch) => s + (CHALDEAN[ch] ?? (/[0-9]/.test(ch) ? Number(ch) : 0)), 0);
const pySum = (txt: string): number => [...txt.toUpperCase()].reduce((s, ch) => { const c = ch.charCodeAt(0); return s + (c >= 65 && c <= 90 ? ((c - 65) % 9) + 1 : /[0-9]/.test(ch) ? Number(ch) : 0); }, 0);
const hasClash = (val: number, m: number, b: number): boolean => val > 0 && ((ANTI[m] ?? []).includes(val) || (ANTI[b] ?? []).includes(val));

export function analyzePhone(rawPhone: string, mulankRoot: number, bhagyankRoot: number, lang: Language = "en"): AnalyzerResult {
  const norm = rawPhone.replace(/\D/g, ""); const total = norm ? reduceRoot([...norm].reduce((a, c) => a + Number(c), 0)) : 0;
  const clash = hasClash(total, mulankRoot, bhagyankRoot); const valid = norm.length === 10;
  const status = valid ? translate("numerology.phoneValid", lang) : translate("numerology.phoneDigits", lang, { count: norm.length });
  const meaning = total >= 1 && total <= 9 ? numMeaning(total, lang) : translate("numerology.balancedFallback", lang);
  const verdict = !norm ? translate("numerology.phoneEmpty", lang) : clash ? translate("numerology.phoneClash", lang, { total, mulank: mulankRoot, bhagyank: bhagyankRoot }) : translate("numerology.phoneHarmonic", lang, { status, total, meaning });
  return { normalized: norm, total, validLength: valid, clash, verdict };
}
export function analyzeVehiclePlate(rawPlate: string, mulankRoot: number, bhagyankRoot: number, lang: Language = "en"): AnalyzerResult {
  const norm = rawPlate.toUpperCase().replace(/[^A-Z0-9]/g, ""); const raw = chSum(norm);
  const total = raw > 0 ? reduceRoot(raw) : 0; const clash = hasClash(total, mulankRoot, bhagyankRoot);
  const meaning = total >= 1 && total <= 9 ? numMeaning(total, lang) : translate("numerology.mobilityFallback", lang);
  const verdict = !norm ? translate("numerology.plateEmpty", lang) : clash ? translate("numerology.plateClash", lang, { total, mulank: mulankRoot, bhagyank: bhagyankRoot }) : translate("numerology.plateSupports", lang, { total, meaning });
  return { normalized: norm, total, validLength: norm.length >= 6, clash, verdict };
}
export function suggestNameLetters(currentChaldeanRoot: number, mulankRoot: number, lang: Language = "en"): readonly LetterSuggestion[] {
  return (FRIENDLY[mulankRoot] ?? [1, 5, 6]).slice(0, 3).map((t) => {
    const chVal = (((t - currentChaldeanRoot) % 9 + 9) % 9) || 1;
    const letters = Object.entries(CHALDEAN).filter(([, v]) => v === (chVal > 8 ? 1 : chVal)).map(([k]) => k);
    return { value: chVal, letters, reason: translate("numerology.letterReason", lang, { letters: letters.join("/"), target: t }) };
  });
}

function RemedyChipsRow(p: { readonly digits: readonly number[]; readonly lang: Language }) {
  return <div className="ty-np-row">{p.digits.length === 0 ? <span className="ty-np-pill ty-np-ok">{translate("ui.allBalanced", p.lang)}</span> : p.digits.map((d) => <span key={d} className="ty-np-row" style={{ gap: "var(--space-1)" }}><span className="ty-np-pill ty-np-warn">{tNum("missingRemedyLabel", p.lang, { digit: d })}</span>{remedyChips(d, p.lang).map((chip) => <span key={`${d}-${chip}`} className="ty-np-pill ty-np-warn">{chip}</span>)}</span>)}</div>;
}
function CoreNumbersCard(p: { readonly lang: Language; readonly mRoot: number; readonly bRoot: number; readonly masters: readonly number[]; readonly kua: number; readonly py: number; readonly pm: number; readonly pd: number }) {
  const { lang } = p; const kuaDir = tNum(`kuaDirs.${p.kua}`, lang);
  return (
    <section className="ty-np-card" aria-label={tNum("coreTitle", lang)}>
      <h3 className="ty-np-h3">{tNum("coreTitle", lang)}</h3>
      <div className="ty-np-grid2 ty-numeric">
        <div className="ty-np-sub"><strong>{tNum("mulankLabel", lang, { value: p.mRoot })}</strong><p className="ty-np-muted">{numMeaning(p.mRoot, lang)}</p><p className="ty-np-muted">{tNum("mulankGuide", lang)}</p></div>
        <div className="ty-np-sub"><strong>{tNum("bhagyankLabel", lang, { value: p.bRoot })}</strong><p className="ty-np-muted">{numMeaning(p.bRoot, lang)}</p><p className="ty-np-muted">{tNum("bhagyankGuide", lang)}</p></div>
        <div className="ty-np-sub"><strong>{tNum("kuaLabel", lang, { value: p.kua })}</strong><p className="ty-np-muted">{kuaDir.startsWith("numerology.") ? tNum("kuaDirs.1", lang) : kuaDir}</p><p className="ty-np-muted">{tNum("kuaGuide", lang)}</p></div>
        <div className="ty-np-sub"><strong>{tNum("personalTitle", lang, { y: p.py, m: p.pm, d: p.pd })}</strong><p className="ty-np-muted">{tNum("personalSummary", lang, { y: numMeaning(p.py, lang), m: numMeaning(p.pm, lang), d: numMeaning(p.pd, lang) })}</p><p className="ty-np-muted">{tNum("personalGuide", lang)}</p></div>
      </div>
      <p className="ty-np-muted">{tNum("masterNote", lang)}</p>
      <div className="ty-np-row">{([11, 22, 33] as const).map((mn) => <span key={mn} className={p.masters.includes(mn) ? "ty-np-pill ty-np-ok ty-numeric" : "ty-np-pill ty-numeric"}>{tNum("masterLabel", lang, { num: mn, tag: p.masters.includes(mn) ? ` ${tNum("activeTag", lang)}` : "", meaning: tNum(`master.${mn}`, lang) })}</span>)}</div>
    </section>
  );
}
function SandboxAndAnalyzers(p: { readonly lang: Language; readonly defaultName: string; readonly mRoot: number; readonly bRoot: number; readonly onNameSync?: (v: string) => void }) {
  const { lang } = p; const [brand, setBrand] = useState(p.defaultName); const [phone, setPhone] = useState("9876543210"); const [plate, setPlate] = useState("KA-01-XX-1234");
  const chRaw = chSum(brand); const chRoot = chRaw > 0 ? reduceRoot(chRaw) : 0; const pyRoot = pySum(brand) > 0 ? reduceRoot(pySum(brand)) : 0;
  const phoneRes = analyzePhone(phone, p.mRoot, p.bRoot, lang); const plateRes = analyzeVehiclePlate(plate, p.mRoot, p.bRoot, lang);
  return (
    <div className="ty-np-grid2">
      <section className="ty-np-card" aria-label={tNum("sandboxTitle", lang)}>
        <h3 className="ty-np-h3">{tNum("sandboxTitle", lang)}</h3><p className="ty-np-muted">{tNum("sandboxGuide", lang)}</p>
        <input className="ty-touch-target ty-np-inp" aria-label={tNum("sandboxAria", lang)} placeholder={tNum("sandboxPlaceholder", lang)} value={brand} onChange={(e) => { setBrand(e.target.value); p.onNameSync?.(e.target.value); }} />
        <div className="ty-np-row ty-numeric"><span className={hasClash(chRoot, p.mRoot, p.bRoot) ? "ty-np-pill ty-np-warn" : "ty-np-pill ty-np-ok"}>{tNum("chaldeanLabel", lang, { raw: chRaw, root: chRoot })}</span><span className="ty-np-pill">{tNum("pythagoreanLabel", lang, { root: pyRoot })}</span></div>
        <div className="ty-np-sub"><strong>{tNum("letterSuggestionsTitle", lang)}</strong>{suggestNameLetters(chRoot, p.mRoot, lang).map((s) => <p key={s.value} className="ty-np-muted">{s.reason}</p>)}</div>
      </section>
      <section className="ty-np-card" aria-label={tNum("analyzerTitle", lang)}>
        <h3 className="ty-np-h3">{tNum("analyzerTitle", lang)}</h3><p className="ty-np-muted">{tNum("analyzerGuide", lang)}</p>
        <input className="ty-touch-target ty-np-inp ty-numeric" aria-label={tNum("phoneAria", lang)} value={phone} onChange={(e) => setPhone(e.target.value)} />
        <p className={phoneRes.clash ? "ty-np-pill ty-np-warn" : "ty-np-pill ty-np-ok"}>{tNum("phoneLabel", lang, { num: phoneRes.normalized, verdict: phoneRes.verdict })}</p>
        <input className="ty-touch-target ty-np-inp ty-numeric" aria-label={tNum("plateAria", lang)} value={plate} onChange={(e) => setPlate(e.target.value)} />
        <p className={plateRes.clash ? "ty-np-pill ty-np-warn" : "ty-np-pill ty-np-ok"}>{tNum("plateLabel", lang, { num: plateRes.normalized, verdict: plateRes.verdict })}</p>
      </section>
    </div>
  );
}
function FamilyLoShuCard(p: { readonly lang: Language; readonly members: readonly KutumbaMemberRecord[]; readonly loShu: FamilyLoShuCoverage; readonly impacts: readonly BidirectionalImpactItem[]; readonly checks: readonly HouseCrossCheckItem[]; readonly onOpenKutumba?: () => void }) {
  const { lang } = p;
  return (
    <section className="ty-np-card" aria-label={tNum("familyLoShuTitle", lang)}>
      <div className="ty-np-row" style={{ justifyContent: "space-between" }}><h3 className="ty-np-h3">{tNum("familyLoShuTitle", lang)}</h3>{p.onOpenKutumba ? <button type="button" className="ty-touch-target ty-np-btn" onClick={p.onOpenKutumba}>{tNum("manageKutumba", lang)}</button> : null}</div>
      <p className="ty-np-muted">{tNum("familyLoShuGuide", lang)}</p>
      {p.members.length === 0 ? <p className="ty-np-muted">{tNum("familyLoShuEmpty", lang)}</p> : <>
        <div className="ty-np-loshu ty-numeric">{LO_SHU_ORDER.map((d) => <div key={d} className="ty-np-cell"><strong>{d}</strong>{` ×${p.loShu.gridCounts[d - 1] ?? 0}`}</div>)}</div>
        <div className="ty-np-row ty-numeric">{p.loShu.memberContributions.map((c) => <span key={c.memberId} className="ty-np-pill">{`${c.name} (${translate(`family.relation.${c.role}`, lang)}): [${c.digits.join(",")}]`}</span>)}</div>
        <div className="ty-np-row ty-numeric">{p.loShu.completedPlanes.map((pl) => <span key={pl} className="ty-np-pill ty-np-ok">{tNum("planeLabel", lang, { id: pl })}</span>)}</div>
        <RemedyChipsRow digits={p.loShu.missingDigits} lang={lang} />
        {p.impacts.length > 0 ? <div className="ty-np-row">{p.impacts.map((imp) => <span key={imp.pairKey} className="ty-np-pill">{`${imp.fromName} ↔ ${imp.toName} (${imp.orbDeg.toFixed(1)}°)`}</span>)}</div> : null}
        {p.checks.length > 0 ? <div className="ty-np-row">{p.checks.map((c) => <span key={c.relation} className="ty-np-pill ty-np-ok">{tNum("houseCheckFormat", lang, { house: c.house, lineage: c.lineage, karaka: c.karaka, name: c.name })}</span>)}</div> : null}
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
  const lang: Language = props.language ?? "en"; const live = useLiveNumerologyStore(props);
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(live.dob.trim()); const cm = /^(\d{4})-(\d{2})-(\d{2})$/.exec((props.cursorDateIso || "2026-12-29").trim());
  const [by, bm, bd] = dm ? [Number(dm[1]), Number(dm[2]), Number(dm[3])] : [1992, 5, 14]; const [ty, tm, td] = cm ? [Number(cm[1]), Number(cm[2]), Number(cm[3])] : [2026, 12, 29];
  const mRoot = reduceRoot(bd); const dobSum = dSum(by) + dSum(bm) + dSum(bd); const bRoot = reduceRoot(dobSum);
  const masters = [reduceMaster(bd), reduceMaster(dobSum)].filter((v): v is number => v !== null);
  const kua = kuaOf(by, props.gender); const py = reduceRoot(dSum(bd) + dSum(bm) + dSum(ty)); const pm = reduceRoot(py + tm); const pd = reduceRoot(pm + td);
  const counts = Array<number>(9).fill(0); for (const ch of `${bd}${bm}${by}`) { const d = Number(ch); if (d >= 1 && d <= 9) counts[d - 1] = (counts[d - 1] ?? 0) + 1; }
  const missing = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => (counts[d - 1] ?? 0) === 0);
  return (
    <><style>{NP_CSS}</style><div className="ty-np" lang={lang}>
      <div className="ty-np-card"><h2 className="ty-np-title">{translate("numerology.title", lang)}</h2><p className="ty-np-muted">{`${props.fullName || translate("numerology.primaryNative", lang)} · ${live.dob} · ${translate("numerology.syncedCount", lang, { count: live.members.length })}`}</p></div>
      <CoreNumbersCard lang={lang} mRoot={mRoot} bRoot={bRoot} masters={masters} kua={kua} py={py} pm={pm} pd={pd} />
      <section className="ty-np-card" aria-label={tNum("loShuTitle", lang)}>
        <h3 className="ty-np-h3">{tNum("loShuTitle", lang)}</h3><p className="ty-np-muted">{tNum("loShuGuide", lang)}</p>
        <div className="ty-np-loshu ty-numeric">{LO_SHU_ORDER.map((d) => <div key={d} className="ty-np-cell"><strong>{d}</strong>{` ×${counts[d - 1] ?? 0}`}</div>)}</div>
        <div className="ty-np-row ty-numeric">{PLANES.map(([id, ds]) => { const ok = ds.every((d) => (counts[d - 1] ?? 0) > 0); return <span key={id} className={ok ? "ty-np-pill ty-np-ok" : "ty-np-pill"}>{`${id} · ${translate(`numerology.planes.${id}`, lang)}${ok ? ` ${translate("numerology.planeComplete", lang)}` : ""}`}</span>; })}</div>
        <RemedyChipsRow digits={missing} lang={lang} />
      </section>
      <SandboxAndAnalyzers lang={lang} defaultName={props.fullName} mRoot={mRoot} bRoot={bRoot} {...(props.onIdentityChange ? { onNameSync: (v) => props.onIdentityChange?.(v, props.gender) } : {})} />
      <FamilyLoShuCard lang={lang} members={live.members} loShu={live.loShu} impacts={live.impacts} checks={live.checks} {...(props.onNavigateKutumba ? { onOpenKutumba: props.onNavigateKutumba } : {})} />
    </div></>
  );
}
