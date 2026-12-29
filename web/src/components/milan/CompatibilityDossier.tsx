import { AiInsightCard } from "../ai/AiInsightCard";
import type { AiSummaryCacheEntry } from "../../ai/aiSummaryCache";
import type { KootaItem, MilanMatchBreakdown, PoruthamItem } from "../../pages/MilanPage";
import type { ByokRequestState } from "../../types/state";

export interface CompatibilityDossierProps {
  readonly match: MilanMatchBreakdown; readonly onClose: () => void;
  readonly cacheKey?: string | undefined; readonly aiConfigured?: boolean | undefined;
  readonly aiProviderLabel?: string | undefined; readonly aiModelId?: string | undefined;
  readonly aiState?: ByokRequestState | undefined; readonly aiCachedEntry?: AiSummaryCacheEntry | null | undefined;
  readonly onGenerateAi?: (() => void) | undefined; readonly onRefreshAi?: (() => void) | undefined;
  readonly onOpenAiSettings?: (() => void) | undefined;
}
export const RAJJU_BODY_PARTS: Readonly<Record<string, string>> = {
  Pada: "Foot / Ankles — mobility & wanderlust",
  Kati: "Waist / Hip — financial stability & balance",
  Nabhi: "Navel / Abdomen — progeny & family growth",
  Kantha: "Neck / Throat — marital longevity & voice",
  Shiro: "Head / Crown — primary vitality & protection",
};
export const ASHTAKOOTA_MEANINGS: Readonly<Record<string, string>> = {
  Varna: "Values, work ethos & inner outlook", Vashya: "Mutual warmth, affection & influence",
  Tara: "Fortune rhythm & shared destiny timing", Yoni: "Instinctive rapport & physical harmony",
  "Graha Maitri": "Mental kinship & Rashi lord friendship", Gana: "Core temperament & conflict style",
  Bhakoot: "Emotional bond & household prosperity", Nadi: "Vitality, energy polarity & lineage",
};

const CD_CSS = `.ty-cd{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-3);min-width:0}.ty-cd-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--space-2);border-bottom:1px solid var(--color-border-subtle);padding-bottom:var(--space-2)}.ty-cd-eyebrow{margin:0;font-size:var(--text-caption);font-weight:600;text-transform:uppercase;letter-spacing:var(--tracking-label);color:var(--color-text-accent)}.ty-cd-title{margin:0;font-size:var(--text-h2);font-weight:700;letter-spacing:var(--tracking-tight)}.ty-cd-sub{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);line-height:var(--leading-snug)}.ty-cd-sec{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);display:grid;gap:var(--space-2);min-width:0}.ty-cd-heroes{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:var(--space-2);align-items:stretch}.ty-cd-hero{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);padding:var(--space-3);display:grid;gap:var(--space-1);align-content:start;box-shadow:var(--shadow-elevation-2);min-width:0}.ty-cd-hero-ok{border-color:var(--color-success-text)}.ty-cd-hero-warn{border-color:var(--color-warning-text)}.ty-cd-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-cd-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600;white-space:nowrap;line-height:1.25}.ty-cd-pill-wrap{white-space:normal;overflow-wrap:anywhere}.ty-cd-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-cd-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-cd-crit{border-color:var(--color-error-text);color:var(--color-error-text)}.ty-cd-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-cd-btn:hover{border-color:var(--color-border-accent)}.ty-cd-tbl{width:100%;table-layout:fixed;border-collapse:collapse;font-size:var(--text-caption)}.ty-cd-tbl th{padding:var(--space-1) var(--space-2);border-bottom:1px solid var(--color-border-standard);text-align:left;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:var(--tracking-label)}.ty-cd-tbl td{padding:var(--space-2);border-bottom:1px solid var(--color-border-subtle);vertical-align:middle;overflow-wrap:anywhere}.ty-cd-bar{width:100%;height:6px;background:var(--color-surface-elevated);border:1px solid var(--color-border-subtle);border-radius:var(--radius-full);overflow:hidden}.ty-cd-fill{height:100%;transform-origin:left center;border-radius:var(--radius-full);transition:transform var(--duration-base) var(--ease-standard)}.ty-cd-dk{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--space-2);align-items:stretch}.ty-cd-por{background:var(--color-surface-elevated);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-2) var(--space-3);display:grid;gap:var(--space-1);align-content:start;min-width:0}.ty-cd-spot{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);padding:var(--space-2) var(--space-3);display:grid;gap:var(--space-1);min-width:0}.ty-cd-ring-txt{font-size:var(--text-caption);font-weight:700;fill:var(--color-text-primary)}`;

function DossierRing(p: { readonly score: number; readonly max: number }) {
  const pct = Math.max(0, Math.min(100, Math.round((p.score / p.max) * 100)));
  const stroke = pct >= 66 ? "var(--color-success-text)" : pct >= 50 ? "var(--color-warning-text)" : "var(--color-error-text)";
  return (
    <svg width="48" height="48" viewBox="0 0 44 44" aria-label={`Ashtakoota ${p.score} out of ${p.max}`} role="img">
      <circle cx="22" cy="22" r="18" fill="none" stroke="var(--color-border-subtle)" strokeWidth="4" />
      <circle cx="22" cy="22" r="18" fill="none" stroke={stroke} strokeWidth="4" pathLength="100" strokeDasharray={`${pct} 100`} strokeLinecap="round" transform="rotate(-90 22 22)" />
      <text x="22" y="26" textAnchor="middle" className="ty-cd-ring-txt ty-numeric">{p.score}</text>
    </svg>
  );
}
function HeroVerdicts(p: { readonly match: MilanMatchBreakdown }) {
  const { match: m } = p;
  return (
    <div className="ty-cd-heroes ty-numeric">
      <article className={`ty-cd-hero ty-card-lift ${m.kujaCompatible ? "ty-cd-hero-ok" : "ty-cd-hero-warn"}`}>
        <div className="ty-cd-row"><strong>Kuja Dosha</strong><span className={m.kujaCompatible ? "ty-cd-pill ty-cd-ok" : "ty-cd-pill ty-cd-warn"}>{m.kujaCompatible ? "Balanced" : "Mismatch"}</span></div>
        <p className="ty-cd-sub">{m.kujaDetails.note}</p>
        <p className="ty-cd-sub">{`Primary: ${m.kujaDetails.primaryActive ? "Active" : "Clear"} · Candidate: ${m.kujaDetails.candidateActive ? "Active" : "Clear"}`}</p>
      </article>
      <article className={`ty-cd-hero ty-card-lift ${m.papaDetails.balanced ? "ty-cd-hero-ok" : "ty-cd-hero-warn"}`}>
        <div className="ty-cd-row"><strong>Papa Samya</strong><span className={m.papaDetails.balanced ? "ty-cd-pill ty-cd-ok" : "ty-cd-pill ty-cd-warn"}>{m.papaDetails.balanced ? "Balanced" : "Review"}</span></div>
        <p className="ty-cd-sub">{`Diff ${m.papaSamyaDiff.toFixed(2)} — ${m.papaDetails.summary}`}</p>
        <p className="ty-cd-sub">{`Primary ${m.papaDetails.primaryScore.toFixed(2)} vs Candidate ${m.papaDetails.candidateScore.toFixed(2)}`}</p>
      </article>
      <article className={`ty-cd-hero ty-card-lift ${m.dashaSandhiOverlap ? "ty-cd-hero-warn" : "ty-cd-hero-ok"}`}>
        <div className="ty-cd-row"><strong>Dasha Sandhi</strong><span className={m.dashaSandhiOverlap ? "ty-cd-pill ty-cd-warn" : "ty-cd-pill ty-cd-ok"}>{m.dashaSandhiDetails.status}</span></div>
        <p className="ty-cd-sub">{m.dashaSandhiDetails.note}</p>
      </article>
    </div>
  );
}
function AshtakootaRow(p: { readonly item: KootaItem }) {
  const { item: k } = p;
  const ratio = k.maxPoints > 0 ? Math.max(0, Math.min(1, k.adjustedPoints / k.maxPoints)) : 0;
  const fill = ratio >= 0.7 ? "var(--color-success-text)" : ratio >= 0.4 ? "var(--color-warning-text)" : "var(--color-error-text)";
  return (
    <tr data-koota-row={k.name}>
      <td><strong>{k.name}</strong><div className="ty-cd-sub">{ASHTAKOOTA_MEANINGS[k.name] ?? k.note}</div></td>
      <td><div className="ty-cd-bar" role="progressbar" aria-label={`${k.name} score`} aria-valuenow={k.adjustedPoints} aria-valuemin={0} aria-valuemax={k.maxPoints}><div className="ty-cd-fill" style={{ transform: `scaleX(${ratio})`, background: fill }} /></div></td>
      <td className="ty-numeric" style={{ whiteSpace: "nowrap" }}><strong>{`${k.adjustedPoints} / ${k.maxPoints}`}</strong>{k.pariharaApplied ? <div className="ty-cd-sub">{`raw ${k.rawPoints}`}</div> : null}</td>
      <td>{k.pariharaApplied ? <span className="ty-cd-pill ty-cd-pill-wrap ty-cd-ok">{k.note.startsWith("Parihara") ? k.note : `Parihara: ${k.note}`}</span> : <span className="ty-cd-sub">{k.note}</span>}</td>
    </tr>
  );
}
function DashakootaSpotlights(p: { readonly match: MilanMatchBreakdown }) {
  const { match: m } = p;
  const rajjuItem = m.dashakoota.find((d) => d.name === "Rajju");
  const vedhaItem = m.dashakoota.find((d) => d.name === "Vedha");
  const rajjuTone = m.rajjuSeverity === "Critical" ? "ty-cd-crit" : m.rajjuSeverity === "Warning" ? "ty-cd-warn" : "ty-cd-ok";
  const bodyPart = RAJJU_BODY_PARTS[m.girlRajju] ?? m.girlRajju;
  return (
    <div className="ty-cd-dk">
      <div className="ty-cd-spot" data-spotlight="rajju" style={{ borderColor: m.rajjuSeverity === "Critical" ? "var(--color-error-text)" : m.rajjuSeverity === "Warning" ? "var(--color-warning-text)" : "var(--color-success-text)" }}>
        <div className="ty-cd-row"><strong>Rajju Spotlight</strong><span className={`ty-cd-pill ${rajjuTone}`}>{`${rajjuItem?.passed ? "Pass" : "Fail"} · ${m.rajjuSeverity}`}</span></div>
        <div className="ty-cd-sub">{`Pair: ${m.girlRajju} / ${m.boyRajju}`}</div>
        <div className="ty-cd-sub">{`Body part: ${bodyPart}`}</div>
      </div>
      <div className="ty-cd-spot" data-spotlight="vedha" style={{ borderColor: m.vedhaAfflicted ? "var(--color-warning-text)" : "var(--color-success-text)" }}>
        <div className="ty-cd-row"><strong>Vedha Spotlight</strong><span className={m.vedhaAfflicted ? "ty-cd-pill ty-cd-warn" : "ty-cd-pill ty-cd-ok"}>{vedhaItem?.passed ? "Pass" : "Fail"}</span></div>
        <div className="ty-cd-sub">{m.vedhaAfflicted ? "Mutually afflicted Nakshatra pair — review exceptions." : "Clear of mutual Vedha affliction."}</div>
      </div>
    </div>
  );
}
function PoruthamTile(p: { readonly item: PoruthamItem }) {
  const { item: d } = p;
  const cls = d.name === "Rajju" && d.critical ? "ty-cd-crit" : d.passed ? "ty-cd-ok" : "ty-cd-warn";
  return (
    <div className="ty-cd-por">
      <div className="ty-cd-row"><strong>{d.name}</strong><span className={`ty-cd-pill ${cls}`}>{d.passed ? "Pass" : "Fail"}</span></div>
      <span className="ty-cd-sub">{d.detail}</span>
    </div>
  );
}
export function CompatibilityDossier(props: CompatibilityDossierProps) {
  const { match: m } = props;
  return (
    <><style>{CD_CSS}</style>
      <section className="ty-cd ty-tab-panel" role="region" aria-label="Compatibility dossier">
        <header className="ty-cd-head">
          <div style={{ minWidth: 0 }}>
            <p className="ty-cd-eyebrow">Compatibility Dossier</p>
            <h3 className="ty-cd-title">{m.candidate.name}</h3>
            <p className="ty-cd-sub ty-numeric">{`${m.candidate.placeLabel} · ${m.candidate.birthDateIso} · ${m.candidate.birthTimeLocal}`}</p>
          </div>
          <div className="ty-cd-row">
            <DossierRing score={m.ashtakootaScore} max={m.maxScore} />
            <span className="ty-cd-pill ty-numeric">{`Dashakoota ${m.dashakootaPassed}/10`}</span>
            <button type="button" className="ty-touch-target ty-cd-btn ty-seg-opt" onClick={props.onClose}>Close</button>
          </div>
        </header>
        <HeroVerdicts match={m} />
        <div data-ai-cache-key={props.cacheKey ?? ""}><AiInsightCard title="Match AI Summary" configured={props.aiConfigured ?? false} state={props.aiState ?? { status: "IDLE" }} onOpenSettings={props.onOpenAiSettings ?? (() => undefined)} {...(props.aiProviderLabel ? { providerLabel: props.aiProviderLabel } : {})} {...(props.aiModelId ? { modelId: props.aiModelId } : {})} {...(props.aiCachedEntry !== undefined ? { cachedEntry: props.aiCachedEntry } : {})} {...(props.onGenerateAi ? { onGenerate: props.onGenerateAi } : {})} {...(props.onRefreshAi ? { onRefresh: props.onRefreshAi } : {})} /></div>
        <div className="ty-cd-sec" data-ashtakoota-matrix="true">
          <div className="ty-cd-row ty-numeric"><strong>{`Ashtakoota Matrix (${m.ashtakootaScore} / ${m.maxScore})`}</strong><span className="ty-cd-sub">{`Raw: ${m.ashtakootaRaw} · Axis: ${m.rashiRelation}`}</span></div>
          <div style={{ overflowX: "auto" }}>
            <table className="ty-cd-tbl"><colgroup><col style={{ width: "36%" }} /><col style={{ width: "18%" }} /><col style={{ width: "18%" }} /><col style={{ width: "28%" }} /></colgroup>
              <thead><tr><th>Koota &amp; Meaning</th><th>Balance</th><th>Earned / Max</th><th>Parihara &amp; Note</th></tr></thead>
              <tbody>{m.ashtakoota.map((k) => <AshtakootaRow key={k.name} item={k} />)}</tbody>
            </table>
          </div>
          {m.pariharaReasons.length > 0 ? <div className="ty-cd-row" style={{ justifyContent: "flex-start" }}>{m.pariharaReasons.map((r) => <span key={r} className="ty-cd-pill ty-cd-pill-wrap ty-cd-ok">{r}</span>)}</div> : null}
        </div>
        <div className="ty-cd-sec" data-dashakoota-grid="true">
          <div className="ty-cd-row ty-numeric"><strong>{`Dashakoota (${m.dashakootaPassed} / 10)`}</strong><span className="ty-cd-sub">Rajju &amp; Vedha spotlight</span></div>
          <DashakootaSpotlights match={m} />
          <div className="ty-cd-dk">{m.dashakoota.map((d) => <PoruthamTile key={d.name} item={d} />)}</div>
        </div>
      </section>
    </>
  );
}
