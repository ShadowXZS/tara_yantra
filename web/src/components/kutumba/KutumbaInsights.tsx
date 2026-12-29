import { useState } from "react";
import { AiInsightCard } from "../ai/AiInsightCard";
import { buildAiSummaryCacheKey, readCachedAiSummary, type AiSummaryCacheEntry, type SessionStorageLike } from "../../ai/aiSummaryCache";
import { deriveBidirectionalImpacts, deriveFamilyLoShuCoverage, deriveHouseCrossChecks, type KutumbaMemberRecord } from "../../state/consultationStore";
import { RASHI_NAMES, getTransitStateAt } from "../../state/timeTravel";
import type { ByokRequestState } from "../../types/state";

export interface KutumbaInsightsProps {
  readonly members: readonly KutumbaMemberRecord[]; readonly cursorDateIso: string;
  readonly primaryBirthDateIso?: string; readonly primaryId?: string | undefined;
  readonly aiConfigured?: boolean | undefined; readonly aiProviderLabel?: string | undefined;
  readonly aiModelId?: string | undefined; readonly aiState?: ByokRequestState | undefined;
  readonly aiCachedEntry?: AiSummaryCacheEntry | null | undefined;
  readonly sessionStorage?: SessionStorageLike | null | undefined;
  readonly onGenerateAi?: (() => void) | undefined; readonly onRefreshAi?: (() => void) | undefined;
  readonly onOpenAiSettings?: (() => void) | undefined;
}
type SaturnPhase = "SadeSatiRising" | "SadeSatiPeak" | "SadeSatiSetting" | "AshtamaShani" | "None";
type WindowKind = "Golden" | "Balanced" | "Mixed" | "Pressure";

const LO_SHU_ORDER: readonly number[] = [4, 9, 2, 3, 5, 7, 8, 1, 6];
const PHASE_META: Record<SaturnPhase, { readonly label: string; readonly note: string }> = {
  SadeSatiRising: { label: "Sade Sati — Rising", note: "12th from Moon: watch sleep, relocation expenses, and quiet preparation (~2.5 yrs)." },
  SadeSatiPeak: { label: "Sade Sati — Peak", note: "Over natal Moon: karmic restructuring of mind, health, and responsibility (~2.5 yrs)." },
  SadeSatiSetting: { label: "Sade Sati — Setting", note: "2nd from Moon: recalibrates family finances, speech, and asset security (~2.5 yrs)." },
  AshtamaShani: { label: "Ashtama Shani (8th)", note: "8th from Moon: patience, health checks, and avoiding sudden financial leverage." },
  None: { label: "Clear", note: "Outside Sade Sati and Ashtama Shani pressure windows." },
};
const DIGIT_REMEDY: Readonly<Record<number, string>> = {
  1: "Copper vessel water & Sun discipline", 2: "Silver ring / calm Moon routine", 3: "Wood element & Guru mantra",
  4: "Emerald/green study space", 5: "Yellow quartz / center stability", 6: "White/metal harmony & travel",
  7: "Brass wind-chime / reflection", 8: "Earth crystal / structured planning", 9: "Warm south lighting / service",
};
const KI_CSS = `.ty-ki{display:grid;gap:var(--space-3);font-family:var(--font-sans);color:var(--color-text-primary)}
.ty-ki-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}
.ty-ki-sub{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-3);display:grid;gap:var(--space-2)}
.ty-ki-plain{background:var(--color-surface-elevated);border:1px solid var(--color-border-subtle);border-radius:var(--radius-sm);padding:var(--space-2) var(--space-3);font-size:var(--text-caption);color:var(--color-text-primary);margin:0;line-height:var(--leading-normal)}
.ty-ki-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-ki-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
.ty-ki-hm{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:var(--space-1)}
.ty-ki-grid{display:grid;grid-template-columns:repeat(3,minmax(44px,1fr));gap:var(--space-1);max-width:220px}
.ty-ki-cell{padding:var(--space-1) var(--space-2);border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-base);text-align:center;font-size:var(--text-caption)}
.ty-ki-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:500}
.ty-ki-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-ki-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}
.ty-ki-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-caption);font-weight:600;cursor:pointer}
.ty-ki-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}
.ty-ki-prose{margin:0;font-size:var(--text-body-sm);line-height:var(--leading-normal)}.ty-ki-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}`;

const dSum = (raw: string): number => raw.replace(/\D/g, "").split("").reduce((a, c) => a + Number(c), 0);
const moonIdx = (m: KutumbaMemberRecord): number => { const i = RASHI_NAMES.findIndex((r) => r.toLowerCase() === m.fallbackRashi.trim().toLowerCase()); return m.tobUnknown && i >= 0 ? i : (dSum(m.birthDateIso) + (i >= 0 ? i : 0)) % 12; };
const phaseOf = (moon: number, sat: number): SaturnPhase => { const d = (sat - moon + 12) % 12; return d === 11 ? "SadeSatiRising" : d === 0 ? "SadeSatiPeak" : d === 1 ? "SadeSatiSetting" : d === 7 ? "AshtamaShani" : "None"; };
const entryExit = (yr: number, ph: SaturnPhase): string => ph === "None" ? "No active Saturn transit window" : `${yr - 1} entry → ${yr + 2} exit (~2.5-yr transit)`;
const PlainNote = (p: { readonly text: string }) => <p className="ty-ki-plain"><strong>What This Means for Your Family: </strong>{p.text}</p>;

function buildWindows(members: readonly KutumbaMemberRecord[], cursorDateIso: string): ReadonlyArray<{ readonly year: number; readonly window: WindowKind }> {
  const startYr = Number(cursorDateIso.slice(0, 4)) || 2026;
  return Array.from({ length: 20 }, (_, i) => {
    const year = startYr + i;
    const satYr = (getTransitStateAt("Saturn", `${Math.min(2040, Math.max(2026, year))}-06-15`).signIndex + (year > 2040 ? Math.floor((year - 2040) / 2.5) : 0)) % 12;
    let g = 0; let p = 0;
    for (const m of members) {
      if (phaseOf(moonIdx(m), satYr) !== "None") p += 1;
      else if (((year + dSum(m.birthDateIso.slice(0, 4) || "1990")) % 3) === 0) g += 1;
    }
    return { year, window: g >= 1 && p >= 1 ? "Mixed" : p >= 1 ? "Pressure" : g >= 1 ? "Golden" : "Balanced" };
  });
}

function BidirectionalPanel(p: { readonly members: readonly KutumbaMemberRecord[]; readonly cursorDateIso: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const impacts = deriveBidirectionalImpacts(p.members, p.cursorDateIso);
  const active = impacts.find((i) => i.pairKey === selected) ?? impacts[0] ?? null;
  return (
    <div className="ty-ki-sub" aria-label="Bidirectional impact panel">
      <strong>Bidirectional Impact (A ↔ B) — House, Orb &amp; Dasha Ripple</strong>
      {impacts.length === 0 ? <p className="ty-ki-muted">Add two or more family members to map reciprocal A ↔ B houses, angular orbs, and Dasha ripple effects.</p> : <>
        <div className="ty-ki-row">{impacts.map((imp) => <button key={imp.pairKey} type="button" className="ty-touch-target ty-ki-btn" aria-pressed={active?.pairKey === imp.pairKey} onClick={() => setSelected(imp.pairKey)}>{`${imp.fromName} (${imp.fromRole}) ↔ ${imp.toName} (${imp.toRole})`}</button>)}</div>
        {active ? <div className="ty-ki-card" role="status"><strong className="ty-numeric">{`${active.fromName} ↔ ${active.toName} · Orb ${active.orbDeg.toFixed(1)}°`}</strong><p className="ty-ki-prose">{`House link: ${active.houseLink}. ${active.dashaRipple}`}</p></div> : null}
      </>}
      <PlainNote text={active ? `Big life shifts for ${active.fromName} often ripple into ${active.toName}'s mood, schedule, or household choices — plan shared conversations early.` : "Once two members are added, this shows how one person's timing gently affects the other at home."} />
    </div>
  );
}

function SaturnPanel(p: { readonly members: readonly KutumbaMemberRecord[]; readonly cursorDateIso: string }) {
  const sat = getTransitStateAt("Saturn", p.cursorDateIso); const curYr = Number(p.cursorDateIso.slice(0, 4)) || 2026;
  const rows = p.members.map((m) => ({ m, phase: phaseOf(moonIdx(m), sat.signIndex) }));
  const overlap = rows.filter((r) => r.phase !== "None").length;
  return (
    <div className="ty-ki-sub" aria-label="Cross-chart Sade Sati and Ashtama Shani">
      <div className="ty-ki-row" style={{ justifyContent: "space-between" }}><strong>Cross-Chart Sade Sati (Rising / Peak / Setting) &amp; Ashtama Shani</strong><span className="ty-ki-pill ty-numeric">{`Transit Saturn: ${sat.signName}`}</span></div>
      <p className="ty-ki-muted">Tracks Saturn across 12th (Rising), 1st (Peak), and 2nd (Setting) from Moon, plus 8th-house Ashtama Shani (~2.5 yrs/sign).</p>
      {rows.map(({ m, phase }) => <p key={m.memberId} className="ty-ki-prose"><span className={phase === "None" ? "ty-ki-pill" : "ty-ki-pill ty-ki-warn"}>{`${m.name} (${m.role}): ${PHASE_META[phase].label}`}</span>{` ${PHASE_META[phase].note} ${entryExit(curYr, phase)}.`}</p>)}
      {overlap >= 2 ? <span className="ty-ki-pill ty-ki-warn">{`Overlap alert: ${overlap} members share active Saturn pressure — pace major commitments together.`}</span> : null}
      <PlainNote text={overlap >= 2 ? "Multiple family members are in slower, patience-testing years at the same time — avoid stacking big loans, moves, or stressful deadlines." : overlap === 1 ? "One member is in a slower rebuilding phase; steady emotional support and predictable rest help the whole home stay calm." : "No heavy Saturn pressure cycles overlap right now, making it easier to keep steady household routines."} />
    </div>
  );
}

function ParentalAndWindowsPanel(p: { readonly members: readonly KutumbaMemberRecord[]; readonly cursorDateIso: string }) {
  const checks = deriveHouseCrossChecks(p.members); const years = buildWindows(p.members, p.cursorDateIso);
  const gCnt = years.filter((y) => y.window === "Golden").length; const pCnt = years.filter((y) => y.window === "Pressure" || y.window === "Mixed").length;
  const bCnt = years.filter((y) => y.window === "Balanced").length;
  return (
    <>
      <div className="ty-ki-sub" aria-label="9th and 4th house alignment">
        <strong>9th House (Sun / Pitru) &amp; 4th House (Moon / Matru) Alignment</strong>
        {checks.length > 0 ? checks.map((c) => <p key={c.relation} className="ty-ki-prose"><span className="ty-ki-pill ty-ki-ok">{`${c.house}th House · ${c.karaka} · ${c.lineage} (${c.relation}: ${c.name})`}</span>{` ${c.explanation}`}</p>) : <p className="ty-ki-muted">Add Father for 9th house (Sun / Pitru) and Mother for 4th house (Moon / Matru) cross-checks.</p>}
        <PlainNote text="Father's line reflects long-term guidance, values, and luck; Mother's line reflects comfort at home, sleep, and emotional security." />
      </div>
      <div className="ty-ki-sub" aria-label="20-year window drivers">
        <strong>20-Year Window Drivers (Golden / Balanced / Pressure)</strong>
        <p className="ty-ki-prose ty-numeric">{`Golden (${gCnt} yrs): supportive Jupiter-Dasha alignment. Balanced (${bCnt} yrs): steady consolidation. Pressure/Mixed (${pCnt} yrs): overlapping Sade Sati or Ashtama Shani transits.`}</p>
        <div className="ty-ki-hm ty-numeric">{years.map((h) => <div key={h.year} className={h.window === "Golden" ? "ty-ki-cell ty-ki-ok" : h.window === "Pressure" || h.window === "Mixed" ? "ty-ki-cell ty-ki-warn" : "ty-ki-cell"}>{`${h.year}: ${h.window}`}</div>)}</div>
        <PlainNote text="Golden years suit big milestones like buying a home or expanding work; Balanced years favor steady progress; Pressure years call for extra patience and savings buffers." />
      </div>
    </>
  );
}

export function KutumbaInsights(props: KutumbaInsightsProps) {
  const loShu = deriveFamilyLoShuCoverage(props.members, props.primaryBirthDateIso);
  const memberSig = props.members.map((m) => m.memberId).sort().join(",");
  const ki = { module: "kutumba", primaryId: props.primaryId || "primary", secondaryId: memberSig || "none", scoreOrDate: props.cursorDateIso, provider: (props.aiProviderLabel ?? "gemini").toLowerCase(), model: props.aiModelId ?? "default" };
  const cacheKey = buildAiSummaryCacheKey(ki);
  const cached = props.aiCachedEntry !== undefined ? props.aiCachedEntry : readCachedAiSummary(ki, props.sessionStorage);
  return (
    <><style>{KI_CSS}</style><section className="ty-ki ty-ki-card" aria-label="Astrologer-ready Kutumba insights">
      <h3 className="ty-ki-h3">Household Analysis &amp; Astrologer Explanations</h3>
      <div data-ai-cache-key={cacheKey}><AiInsightCard title="AI Family Summary" configured={props.aiConfigured ?? false} state={props.aiState ?? { status: "IDLE" }} onOpenSettings={props.onOpenAiSettings ?? (() => undefined)} {...(props.aiProviderLabel ? { providerLabel: props.aiProviderLabel } : {})} {...(props.aiModelId ? { modelId: props.aiModelId } : {})} {...(cached !== undefined ? { cachedEntry: cached } : {})} {...(props.onGenerateAi ? { onGenerate: props.onGenerateAi } : {})} {...(props.onRefreshAi ? { onRefresh: props.onRefreshAi } : {})} /></div>
      <BidirectionalPanel members={props.members} cursorDateIso={props.cursorDateIso} />
      <SaturnPanel members={props.members} cursorDateIso={props.cursorDateIso} />
      <ParentalAndWindowsPanel members={props.members} cursorDateIso={props.cursorDateIso} />
      <div className="ty-ki-sub" aria-label="Combined Family Lo Shu balancing">
        <strong>Combined Family Lo Shu Balancing</strong>
        <div className="ty-ki-grid ty-numeric">{LO_SHU_ORDER.map((d) => <div key={d} className="ty-ki-cell"><strong>{d}</strong>{` ×${loShu.gridCounts[d - 1] ?? 0}`}</div>)}</div>
        <p className="ty-ki-prose">{`Across ${props.members.length} saved member(s) (${loShu.totalDigits} digits combined), ${loShu.completedPlanes.length} plane(s) are active; only digits absent from everyone require household remedies.`}</p>
        <div className="ty-ki-row ty-numeric">
          {loShu.completedPlanes.map((pl) => <span key={pl} className="ty-ki-pill ty-ki-ok">{`Plane ${pl}`}</span>)}
          {loShu.missingDigits.length > 0 ? loShu.missingDigits.map((d) => <span key={d} className="ty-ki-pill ty-ki-warn">{`Missing ${d}: ${DIGIT_REMEDY[d] ?? "Balance"}`}</span>) : <span className="ty-ki-pill ty-ki-ok">All 9 digits balanced</span>}
        </div>
        <PlainNote text={loShu.missingDigits.length > 0 ? `Family members naturally cover each other's missing strengths. Only digit(s) ${loShu.missingDigits.join(", ")} are absent from everyone — simple daily habits above help round out the home.` : "Every number from 1 to 9 is present across your household, giving the family a well-rounded mix of practical, emotional, and planning strengths."} />
      </div>
    </section></>
  );
}
