import { useEffect, useState } from "react";
import { buildAiSummaryCacheKey, readCachedAiSummary, writeCachedAiSummary, type AiSummaryCacheEntry, type AiSummaryCacheKeyInput, type SessionStorageLike } from "../ai/aiSummaryCache";
import { LLM_PROVIDERS, generateLlmInsight, type LlmProviderId } from "../ai/llmClient";
import { CandidateForm } from "../components/milan/CandidateForm";
import { CompatibilityDossier } from "../components/milan/CompatibilityDossier";
import { getMaskedByokConfig } from "../storage/localPrefs";
import type { ByokRequestState } from "../types/state";

export interface MilanCandidate { readonly id: string; readonly name: string; readonly gender: "Male" | "Female"; readonly birthDateIso: string; readonly birthTimeLocal: string; readonly placeLabel: string; readonly latitudeDeg: number; readonly longitudeDeg: number; readonly timezoneOffsetMinutes: number; readonly moonSignIndex: number; readonly moonNakshatraIndex: number; readonly moonPada: number; readonly marsHouse: number; }
export interface KootaItem { readonly name: string; readonly maxPoints: number; readonly rawPoints: number; readonly adjustedPoints: number; readonly pariharaApplied: boolean; readonly note: string; }
export interface PoruthamItem { readonly name: string; readonly passed: boolean; readonly critical: boolean; readonly detail: string; }
export interface MilanMatchBreakdown {
  readonly candidate: MilanCandidate; readonly ashtakootaScore: number; readonly maxScore: 36; readonly ashtakootaRaw: number; readonly ashtakoota: readonly KootaItem[]; readonly pariharaReasons: readonly string[];
  readonly dashakootaPassed: number; readonly dashakoota: readonly PoruthamItem[]; readonly girlRajju: string; readonly boyRajju: string; readonly rajjuSeverity: "Clear" | "Warning" | "Critical"; readonly vedhaAfflicted: boolean;
  readonly rashiRelation: string; readonly taraScore: number; readonly rajjuGroup: string; readonly rajjuAlert: boolean;
  readonly kujaCompatible: boolean; readonly kujaNote: string; readonly kujaDetails: { readonly primaryActive: boolean; readonly candidateActive: boolean; readonly note: string };
  readonly papaSamyaDiff: number; readonly papaDetails: { readonly primaryScore: number; readonly candidateScore: number; readonly balanced: boolean; readonly summary: string };
  readonly dashaSandhiOverlap: boolean; readonly dashaSandhiNote: string; readonly dashaSandhiDetails: { readonly status: "Clear" | "Overlap"; readonly note: string }; readonly rank: number;
}
export interface MilanPayloadOptions { readonly dateIso?: string; readonly provider?: string; readonly model?: string; readonly sessionStorage?: SessionStorageLike | null; }
export interface MilanPageProps {
  readonly primary: MilanCandidate; readonly initialCandidates?: readonly MilanCandidate[]; readonly initialInspectId?: string | null; readonly activeDateIso?: string; readonly onCandidatesChange?: (next: readonly MilanCandidate[]) => void;
  readonly aiConfigured?: boolean; readonly aiProvider?: LlmProviderId; readonly aiProviderLabel?: string; readonly aiModelId?: string; readonly aiApiKey?: string; readonly aiEndpointUrl?: string; readonly aiState?: ByokRequestState;
  readonly sessionStorage?: SessionStorageLike | null; readonly onOpenAiSettings?: () => void; readonly onGenerateAi?: (match: MilanMatchBreakdown, keyInput: AiSummaryCacheKeyInput) => void; readonly onRefreshAi?: (match: MilanMatchBreakdown, keyInput: AiSummaryCacheKeyInput) => void;
}

const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const VARNA: readonly number[] = [2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 0, 3]; const VASHYA: readonly number[] = [0, 0, 1, 2, 3, 1, 1, 4, 1, 0, 1, 2]; const LORD: readonly number[] = [2, 5, 3, 1, 0, 3, 5, 2, 4, 6, 6, 4];
const YONI: readonly number[] = [0, 1, 2, 3, 3, 4, 5, 2, 5, 6, 6, 7, 8, 9, 8, 9, 10, 10, 4, 11, 12, 11, 13, 0, 13, 7, 1];
const YONI_BAD: ReadonlyArray<readonly [number, number]> = [[0, 8], [1, 13], [2, 11], [3, 12], [4, 10], [5, 6], [7, 9]];
const GANA: readonly number[] = [0, 1, 2, 1, 0, 1, 0, 0, 2, 2, 1, 1, 0, 2, 0, 2, 0, 2, 2, 1, 1, 0, 2, 2, 1, 1, 0];
const NADI: readonly number[] = [0, 1, 2, 2, 1, 0]; const RAJJU_NAMES = ["Pada", "Kati", "Nabhi", "Kantha", "Shiro"] as const; const RAJJU_CYC: readonly number[] = [0, 1, 2, 3, 4, 3, 2, 1, 0];
const VEDHA: ReadonlyArray<readonly [number, number]> = [[0, 17], [1, 16], [2, 15], [3, 14], [5, 21], [6, 20], [7, 19], [8, 18], [9, 26], [10, 25], [11, 24], [12, 23]]; const MANGALA = new Set([1, 2, 4, 7, 8, 12]);
const FRIENDS: Readonly<Record<number, readonly number[]>> = { 0: [1, 2, 4], 1: [0, 3], 2: [0, 1, 4], 3: [0, 5], 4: [0, 1, 2], 5: [3, 6], 6: [3, 5] }; const ENEMIES: Readonly<Record<number, readonly number[]>> = { 0: [5, 6], 1: [], 2: [3], 3: [1], 4: [3, 5], 5: [0, 1], 6: [0, 1, 2] };
const MP_CSS = `.ty-mp{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-mp-cols{display:grid;gap:var(--space-4);align-items:start}@media (min-width:768px){.ty-mp-cols{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr)}}.ty-mp-col{display:grid;gap:var(--space-3);min-width:0}.ty-mp-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}.ty-mp-h2{margin:0;font-size:var(--text-h2);font-weight:700;letter-spacing:var(--tracking-tight)}.ty-mp-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-mp-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-mp-between{justify-content:space-between}.ty-mp-inp{width:100%;max-width:260px;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-mp-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-mp-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-mp-item{display:grid;gap:var(--space-2);padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted)}.ty-mp-item-active{border-color:var(--color-border-accent)}.ty-mp-bar{width:100%;height:5px;background:var(--color-surface-elevated);border-radius:var(--radius-full);overflow:hidden}.ty-mp-fill{height:100%;transform-origin:left center;border-radius:var(--radius-full)}.ty-mp-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600;white-space:nowrap}.ty-mp-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-mp-crit{border-color:var(--color-error-text);color:var(--color-error-text)}.ty-mp-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-mp-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}.ty-mp-prompt{background:var(--color-surface-elevated);border:1px dashed var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-6);display:grid;gap:var(--space-2);text-align:center}.ty-mp-ring-txt{font-size:var(--text-caption);font-weight:700;fill:var(--color-text-primary)}`;

const mod = (n: number, m: number): number => ((n % m) + m) % m;
const natRel = (a: number, b: number): number => ((FRIENDS[a] ?? []).includes(b) ? 1 : (ENEMIES[a] ?? []).includes(b) ? -1 : 0); const maitriPts = (a: number, b: number): number => { if (a === b) return 5; const r1 = natRel(a, b); const r2 = natRel(b, a); return r1 === 1 && r2 === 1 ? 5 : r1 + r2 === 1 ? 4 : r1 === 0 && r2 === 0 ? 3 : r1 + r2 === 0 ? 1 : r1 + r2 === -1 ? 0.5 : 0; };
const vashyaPts = (gs: number, bs: number): number => { const a = VASHYA[gs] ?? 0; const b = VASHYA[bs] ?? 0; return a === b ? 2 : a === 3 || b === 3 ? 0 : a === 4 || b === 4 ? 0.5 : 1; }; const yoniPts = (gn: number, bn: number): number => { const a = YONI[gn] ?? 0; const b = YONI[bn] ?? 0; return a === b ? 4 : YONI_BAD.some(([x, y]) => (x === a && y === b) || (x === b && y === a)) ? 0 : 2; };
const taraPts = (gn: number, bn: number): number => { const ok = (t: number): boolean => t !== 2 && t !== 4 && t !== 6; const a = ok(((bn - gn + 27) % 27) % 9); const b = ok(((gn - bn + 27) % 27) % 9); return a && b ? 3 : a || b ? 1.5 : 0; }; const ganaPts = (gn: number, bn: number): number => { const a = GANA[gn] ?? 0; const b = GANA[bn] ?? 0; return a === b || (a === 0 && b === 1) ? 6 : a === 1 && b === 0 ? 5 : a === 2 && b === 0 ? 1 : 0; };
const isVedha = (a: number, b: number): boolean => (a !== b && [4, 13, 22].includes(a) && [4, 13, 22].includes(b)) || VEDHA.some(([x, y]) => (x === a && y === b) || (x === b && y === a)); const koota = (name: string, maxPoints: number, rawPoints: number, adjustedPoints: number, pariharaApplied: boolean, note: string): KootaItem => ({ name, maxPoints, rawPoints, adjustedPoints, pariharaApplied, note }); const por = (name: string, passed: boolean, critical: boolean, detail: string): PoruthamItem => ({ name, passed, critical, detail });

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
  const diff = ((candidate.moonSignIndex - primary.moonSignIndex + 12) % 12) + 1; const pM = MANGALA.has(primary.marsHouse); const cM = MANGALA.has(candidate.marsHouse); const kujaCompat = pM === cM;
  const pScore = pM ? 2.5 : 0.75; const cScore = cM ? 2.5 : 0.75; const papaDiff = Math.abs(pScore - cScore); const papaBal = papaDiff <= 1.5;
  const sandhi = Math.abs(primary.moonNakshatraIndex - candidate.moonNakshatraIndex) % 5 === 0;
  const kujaNote = !pM && !cM ? "Both free of active Kuja Dosha" : kujaCompat ? "Mutual cancellation (balanced Mars)" : "Active Mars mismatch — review Parihara";
  const sandhiNote = sandhi ? "Possible Dasha transition overlap within 6 months" : "Clear Dasha separation";
  return { candidate, ashtakootaScore: ak.adj, maxScore: 36, ashtakootaRaw: ak.raw, ashtakoota: ak.items, pariharaReasons: ak.reasons, dashakootaPassed: dk.passed, dashakoota: dk.items, girlRajju: dk.gR, boyRajju: dk.bR, rajjuSeverity: dk.sev, vedhaAfflicted: dk.vedha, rashiRelation: `${RASHIS[primary.moonSignIndex] ?? ""} ↔ ${RASHIS[candidate.moonSignIndex] ?? ""} (${diff}/${((14 - diff - 1) % 12) + 1})`, taraScore: ak.items[2]?.rawPoints ?? 0, rajjuGroup: dk.bR, rajjuAlert: dk.sev !== "Clear", kujaCompatible: kujaCompat, kujaNote, kujaDetails: { primaryActive: pM, candidateActive: cM, note: kujaNote }, papaSamyaDiff: papaDiff, papaDetails: { primaryScore: pScore, candidateScore: cScore, balanced: papaBal, summary: papaBal ? "Malefic load balanced" : `Imbalance ${papaDiff.toFixed(2)}` }, dashaSandhiOverlap: sandhi, dashaSandhiNote: sandhiNote, dashaSandhiDetails: { status: sandhi ? "Overlap" : "Clear", note: sandhiNote }, rank };
}
export const buildMilanAiCacheKeyInput = (primaryId: string, match: MilanMatchBreakdown, dateIso: string, provider: string, model: string): AiSummaryCacheKeyInput => ({ module: "milan", primaryId: primaryId || "primary", secondaryId: match.candidate.id, scoreOrDate: `${match.ashtakootaScore}@${dateIso}`, provider, model }); export const resolveMilanCachedAiSummary = (keyInput: AiSummaryCacheKeyInput, storage?: SessionStorageLike | null): AiSummaryCacheEntry | null => readCachedAiSummary(keyInput, storage);
export function buildMilanJsonPayload(primary: MilanCandidate, matches: readonly MilanMatchBreakdown[], opts?: MilanPayloadOptions): string {
  const dateIso = opts?.dateIso ?? new Date().toISOString().slice(0, 10); const prov = opts?.provider ?? "gemini"; const modId = opts?.model ?? LLM_PROVIDERS.gemini.defaultModel;
  const aiCacheKeysByCandidateId: Record<string, string> = {}; const aiSummariesByCandidateId: Record<string, string | null> = {};
  for (const m of matches) { const ki = buildMilanAiCacheKeyInput(primary.id, m, dateIso, prov, modId); aiCacheKeysByCandidateId[m.candidate.id] = buildAiSummaryCacheKey(ki); aiSummariesByCandidateId[m.candidate.id] = readCachedAiSummary(ki, opts?.sessionStorage)?.content ?? null; }
  return JSON.stringify({ primary, generatedAtIso: new Date().toISOString(), dateIso, matches, aiCacheKeysByCandidateId, aiSummariesByCandidateId }, null, 2);
}
function ScoreRing(p: { readonly score: number; readonly max: number }) {
  const pct = Math.max(0, Math.min(100, Math.round((p.score / p.max) * 100))); const color = pct >= 66 ? "var(--color-success-text)" : pct >= 50 ? "var(--color-warning-text)" : "var(--color-error-text)";
  return (<svg width="40" height="40" viewBox="0 0 40 40" data-score-ring="true" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="none" stroke="var(--color-border-subtle)" strokeWidth="3.5" /><circle cx="20" cy="20" r="16" fill="none" stroke={color} strokeWidth="3.5" pathLength="100" strokeDasharray={`${pct} 100`} strokeLinecap="round" transform="rotate(-90 20 20)" /><text x="20" y="24" textAnchor="middle" className="ty-mp-ring-txt ty-numeric">{p.score}</text></svg>);
}
function LeaderboardItem(p: { readonly match: MilanMatchBreakdown; readonly active: boolean; readonly onInspect: () => void; readonly onDelete: () => void }) {
  const { match: m } = p; const ratio = Math.max(0, Math.min(1, m.ashtakootaScore / m.maxScore));
  const fill = ratio >= 0.66 ? "var(--color-success-text)" : ratio >= 0.5 ? "var(--color-warning-text)" : "var(--color-error-text)"; const rajjuCls = m.rajjuSeverity === "Critical" ? "ty-mp-pill ty-mp-crit" : m.rajjuSeverity === "Warning" ? "ty-mp-pill ty-mp-warn" : "ty-mp-pill ty-mp-ok";
  return (
    <article className={`ty-mp-item ty-card-lift${p.active ? " ty-mp-item-active" : ""}`}>
    <div className="ty-mp-row ty-mp-between"><div className="ty-mp-row ty-numeric"><ScoreRing score={m.ashtakootaScore} max={m.maxScore} /><div><strong>{`#${m.rank} ${m.candidate.name}`}</strong><p className="ty-mp-muted">{`${m.candidate.placeLabel} · ${m.ashtakootaScore} / ${m.maxScore}`}</p></div></div><div className="ty-mp-row"><button type="button" className="ty-touch-target ty-mp-btn ty-seg-opt" aria-pressed={p.active} onClick={p.onInspect}>Inspect</button><button type="button" className="ty-touch-target ty-mp-btn ty-seg-opt" onClick={p.onDelete}>Delete</button></div></div>
      <div className="ty-mp-bar" data-score-bar="true"><div className="ty-mp-fill" style={{ transform: `scaleX(${ratio})`, background: fill }} /></div>
      <div className="ty-mp-row ty-numeric"><span className={rajjuCls}>{`Rajju: ${m.rajjuSeverity}`}</span><span className="ty-mp-pill">{m.rashiRelation}</span><span className="ty-mp-pill">{`DK ${m.dashakootaPassed}/10`}</span></div>
    </article>
  );
}
function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof navigator === "undefined") return;
    const sync = (): void => setOnline(navigator.onLine); sync(); window.addEventListener("online", sync); window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  return online;
}
function useMilanAi(props: MilanPageProps, inspected: MilanMatchBreakdown | null, dateIso: string) {
  const masked = getMaskedByokConfig(); const provider: LlmProviderId = props.aiProvider ?? masked.provider ?? "gemini";
  const model = props.aiModelId ?? masked.modelId ?? LLM_PROVIDERS[provider].defaultModel; const label = props.aiProviderLabel ?? masked.providerLabel ?? LLM_PROVIDERS[provider].label;
  const configured = props.aiConfigured ?? Boolean(masked.enabled && (provider === "ollama" || masked.hasKey || props.aiApiKey));
  const [aiStates, setAiStates] = useState<Readonly<Record<string, ByokRequestState>>>({});
  const keyInput = inspected ? buildMilanAiCacheKeyInput(props.primary.id, inspected, dateIso, provider, model) : null;
  const cacheKey = keyInput ? buildAiSummaryCacheKey(keyInput) : ""; const cachedEntry = keyInput ? resolveMilanCachedAiSummary(keyInput, props.sessionStorage) : null;
  const run = async (force: boolean): Promise<void> => {
    if (!inspected || !keyInput) return;
    if (!force && readCachedAiSummary(keyInput, props.sessionStorage)) { setAiStates((s) => ({ ...s, [cacheKey]: { status: "IDLE" } })); return; }
    if (force ? props.onRefreshAi : props.onGenerateAi) { (force ? props.onRefreshAi : props.onGenerateAi)?.(inspected, keyInput); return; }
    setAiStates((s) => ({ ...s, [cacheKey]: { status: "PROCESSING", progress: "Generating match insight…", startedAtMs: Date.now() } }));
    const res = await generateLlmInsight({ config: { provider, model, ...(props.aiEndpointUrl ?? masked.endpointUrl ? { endpointUrl: props.aiEndpointUrl ?? masked.endpointUrl } : {}), ...(props.aiApiKey ? { apiKey: props.aiApiKey } : {}) }, userPrompt: `Summarize compatibility for ${props.primary.name} and ${inspected.candidate.name}: Ashtakoota ${inspected.ashtakootaScore}/36, Dashakoota ${inspected.dashakootaPassed}/10, Rajju ${inspected.rajjuSeverity}, Kuja ${inspected.kujaDetails.note}. Keep plain-language.` });
    if (res.status === "SUCCESS") writeCachedAiSummary(keyInput, res.data.content, props.sessionStorage);
    setAiStates((s) => ({ ...s, [cacheKey]: res }));
  };
  return { provider, model, label, configured, cacheKey, cachedEntry, state: props.aiState ?? aiStates[cacheKey] ?? { status: "IDLE" }, onGenerate: () => { void run(false); }, onRefresh: () => { void run(true); } };
}
export function MilanPage(props: MilanPageProps) {
  const [candidates, setCandidates] = useState<readonly MilanCandidate[]>(props.initialCandidates ?? []);
  const [filter, setFilter] = useState(""); const [inspectId, setInspectId] = useState<string | null>(props.initialInspectId ?? null); const [copyStatus, setCopyStatus] = useState("");
  const isOnline = useOnlineStatus(); const dateIso = props.activeDateIso ?? new Date().toISOString().slice(0, 10);
  const q = filter.trim().toLowerCase(); const update = (next: readonly MilanCandidate[]): void => { setCandidates(next); props.onCandidatesChange?.(next); };
  const ranked = candidates.filter((c) => !q || `${c.name} ${c.placeLabel}`.toLowerCase().includes(q)).map((c) => scoreMilanCandidate(props.primary, c)).sort((a, b) => b.ashtakootaScore - a.ashtakootaScore).map((m, i) => ({ ...m, rank: i + 1 }));
  const inspected = ranked.find((r) => r.candidate.id === inspectId) ?? null; const ai = useMilanAi(props, inspected, dateIso);
  const copyJson = async (): Promise<void> => { try { if (navigator?.clipboard?.writeText) { await navigator.clipboard.writeText(buildMilanJsonPayload(props.primary, ranked, { dateIso, provider: ai.provider, model: ai.model, sessionStorage: props.sessionStorage ?? null })); setCopyStatus("Match JSON copied."); return; } } catch { /* fallback */ } setCopyStatus("Clipboard unavailable; export via Vault."); };
  return (
    <><style>{MP_CSS}</style><div className="ty-mp ty-view-enter">
      <section className="ty-mp-card">
        <div className="ty-mp-row ty-mp-between"><h2 className="ty-mp-h2">Marriage Match (Vivaha Milan)</h2><span className={isOnline ? "ty-mp-pill ty-mp-ok" : "ty-mp-pill"} role="status">{isOnline ? "Online" : "Offline"}</span></div>
        <div className="ty-mp-row ty-mp-between"><p className="ty-mp-muted ty-numeric">{`Primary profile: ${props.primary.name || "Not set"}${props.primary.placeLabel ? ` · ${props.primary.placeLabel}` : ""}`}</p><div className="ty-mp-row"><button type="button" className="ty-touch-target ty-mp-btn ty-seg-opt" onClick={() => { void copyJson(); }}>Copy JSON</button>{copyStatus ? <span className="ty-mp-muted" role="status">{copyStatus}</span> : null}</div></div>
      </section>
      <div className="ty-mp-cols" data-milan-layout="two-column">
        <div className="ty-mp-col">
          <CandidateForm onAdd={(c) => update([...candidates, c])} onImportBatch={(rows) => update([...candidates, ...rows])} />
          <section className="ty-mp-card" aria-label="Ranked matches">
            <div className="ty-mp-row ty-mp-between"><h3 className="ty-mp-h3">{`Ranked Matches (${ranked.length})`}</h3><input className="ty-touch-target ty-mp-inp" aria-label="Filter candidates" placeholder="Filter by name or city" value={filter} onChange={(e) => setFilter(e.target.value)} /></div>
            {ranked.length === 0 ? <p className="ty-mp-muted">Add or import candidates to compare compatibility.</p> : ranked.map((m) => <LeaderboardItem key={m.candidate.id} match={m} active={inspectId === m.candidate.id} onInspect={() => setInspectId(m.candidate.id)} onDelete={() => update(candidates.filter((c) => c.id !== m.candidate.id))} />)}
          </section>
        </div>
        <div className="ty-mp-col">
          {inspected ? <CompatibilityDossier match={inspected} onClose={() => setInspectId(null)} cacheKey={ai.cacheKey} aiConfigured={ai.configured} aiProviderLabel={ai.label} aiModelId={ai.model} aiState={ai.state} aiCachedEntry={ai.cachedEntry} onGenerateAi={ai.onGenerate} onRefreshAi={ai.onRefresh} onOpenAiSettings={props.onOpenAiSettings} /> : <section className="ty-mp-prompt" aria-label="Compatibility dossier placeholder"><h3 className="ty-mp-h3">Select a candidate to inspect</h3><p className="ty-mp-muted">Click Inspect on any ranked match to open the full Ashtakoota matrix, Dashakoota grid with Rajju &amp; Vedha spotlights, Kuja Dosha, Papa Samya, and Dasha Sandhi verdict cards.</p></section>}
        </div>
      </div>
    </div></>
  );
}
