import { useState } from "react";
import { AiInsightCard } from "../ai/AiInsightCard";
import { getGrahaName, getRashiName, getRelationLabel, translate } from "../../i18n/i18n";
import type { ChartOutput, Language } from "../../types/contracts";
import { buildAiSummaryCacheKey, readCachedAiSummary, writeCachedAiSummary, type AiSummaryCacheEntry, type AiSummaryCacheKeyInput, type SessionStorageLike } from "../../ai/aiSummaryCache";
import { LLM_PROVIDERS, generateLlmInsight, type LlmProviderId } from "../../ai/llmClient";
import { deriveBidirectionalImpacts, deriveBrotherCrossChecks, deriveFamilyLoShuCoverage, deriveHouseCrossChecks, deriveHusbandCrossChecks, deriveMemberKundalis, deriveSisterCrossChecks, evaluateSaturnPhase, type KutumbaMemberRecord, type MemberKundaliRecord, type SaturnPhaseName } from "../../state/consultationStore";
import { getTransitStateAt } from "../../state/timeTravel";
import { getMaskedByokConfig } from "../../storage/localPrefs";
import type { ByokRequestState } from "../../types/state";
import { formatDDMMYYYY } from "../../utils/dateFormat";

export interface KutumbaInsightsProps {
  readonly members: readonly KutumbaMemberRecord[]; readonly cursorDateIso: string; readonly language?: Language;
  readonly primaryBirthDateIso?: string; readonly primaryId?: string | undefined;
  readonly memberKundalis?: readonly MemberKundaliRecord[] | undefined;
  readonly primaryChart?: ChartOutput | undefined; readonly primaryTobUnknown?: boolean | undefined;
  readonly memberChartsById?: Readonly<Record<string, ChartOutput>> | undefined;
  readonly aiConfigured?: boolean | undefined; readonly aiProvider?: LlmProviderId | undefined;
  readonly aiProviderLabel?: string | undefined; readonly aiModelId?: string | undefined;
  readonly aiApiKey?: string | undefined; readonly aiEndpointUrl?: string | undefined;
  readonly aiState?: ByokRequestState | undefined; readonly aiCachedEntry?: AiSummaryCacheEntry | null | undefined;
  readonly sessionStorage?: SessionStorageLike | null | undefined;
  readonly onGenerateAi?: (() => void) | undefined; readonly onRefreshAi?: (() => void) | undefined;
  readonly onOpenAiSettings?: (() => void) | undefined;
}
type WindowKind = "Golden" | "Balanced" | "Mixed" | "Pressure";

const LO_SHU_ORDER: readonly number[] = [4, 9, 2, 3, 5, 7, 8, 1, 6];
const PHASE_META: Record<SaturnPhaseName, string> = {
  SadeSatiRising: "12th from Moon: watch sleep, relocation costs, and quiet preparation (~2.5 yrs).",
  SadeSatiPeak: "Over Natal Moon: restructuring of mind, health, and responsibility (~2.5 yrs).",
  SadeSatiSetting: "2nd from Moon: recalibrates finances, speech, and asset security (~2.5 yrs).",
  AshtamaShani: "8th from Moon: patience, health checks, and avoiding sudden leverage.",
  None: "Outside Sade Sati and Ashtama Shani pressure windows.",
};
const formatDigitRemedy = (d: number, lang: Language): string => `${translate(`numerology.remedyChips.${d}.a`, lang)} · ${translate(`numerology.remedyChips.${d}.b`, lang)}`;
const KI_CSS = `.ty-ki{display:grid;gap:var(--space-4);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-ki-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-5);display:grid;gap:var(--space-4);box-shadow:var(--shadow-elevation-2)}.ty-ki-sub{background:var(--color-surface-muted);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);padding:var(--space-4);display:grid;gap:var(--space-3)}.ty-ki-plain{background:var(--color-surface-elevated);border:1px solid var(--color-border-subtle);border-radius:var(--radius-sm);padding:var(--space-2) var(--space-3);font-size:var(--text-caption);color:var(--color-text-primary);margin:0;line-height:var(--leading-normal)}.ty-ki-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-ki-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-ki-hm{display:grid;grid-template-columns:repeat(auto-fill,minmax(108px,1fr));gap:var(--space-2)}.ty-ki-grid{display:grid;grid-template-columns:repeat(3,minmax(48px,1fr));gap:var(--space-2);max-width:228px}.ty-ki-cell{padding:var(--space-2);border:1px solid var(--color-border-standard);border-radius:var(--radius-sm);background:var(--color-surface-base);text-align:center;font-size:var(--text-caption)}.ty-ki-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:500}.ty-ki-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-ki-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-ki-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-caption);font-weight:600;cursor:pointer}.ty-ki-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-ki-prose{margin:0;font-size:var(--text-body-sm);line-height:var(--leading-normal)}.ty-ki-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}`;
const PHASE_KEY: Record<SaturnPhaseName, string> = { SadeSatiRising: "ui.phaseRising", SadeSatiPeak: "ui.phasePeak", SadeSatiSetting: "ui.phaseSetting", AshtamaShani: "ui.phaseAshtama", None: "ui.phaseClear" };
const WIN_KEY: Record<WindowKind, string> = { Golden: "ui.windowGolden", Balanced: "ui.windowBalanced", Mixed: "ui.windowMixed", Pressure: "ui.windowPressure" };
const entryExit = (yr: number, ph: SaturnPhaseName): string => ph === "None" ? "No active Saturn transit window" : `${yr - 1} entry → ${yr + 2} exit (~2.5-yr transit)`;
const PlainNote = (p: { readonly lang: Language; readonly text: string }) => <p className="ty-ki-plain"><strong>{`${translate("ui.familyMeaningLead", p.lang)} `}</strong>{p.text}</p>;

function buildWindows(kundalis: readonly MemberKundaliRecord[], cursorDateIso: string): ReadonlyArray<{ readonly year: number; readonly window: WindowKind }> {
  const startYr = Number(cursorDateIso.slice(0, 4)) || 2026;
  return Array.from({ length: 20 }, (_, i) => {
    const year = startYr + i;
    const satYr = (getTransitStateAt("Saturn", `${Math.min(2040, Math.max(2026, year))}-06-15`).signIndex + (year > 2040 ? Math.floor((year - 2040) / 2.5) : 0)) % 12;
    let g = 0; let p = 0;
    for (const k of kundalis) { if (evaluateSaturnPhase(k.moonSignIndex, satYr) !== "None") p += 1; else if (k.activeMd && ["Jupiter", "Venus", "Mercury", "Moon"].includes(k.activeMd)) g += 1; }
    return { year, window: g >= 1 && p >= 1 ? "Mixed" : p >= 1 ? "Pressure" : g >= 1 ? "Golden" : "Balanced" };
  });
}
function useKutumbaAi(props: KutumbaInsightsProps, kundalis: readonly MemberKundaliRecord[]) {
  const masked = getMaskedByokConfig(); const provider: LlmProviderId = props.aiProvider ?? masked.provider ?? "gemini";
  const model = props.aiModelId ?? masked.modelId ?? LLM_PROVIDERS[provider].defaultModel;
  const label = props.aiProviderLabel ?? masked.providerLabel ?? LLM_PROVIDERS[provider].label;
  const configured = props.aiConfigured ?? Boolean(masked.enabled && (provider === "ollama" || masked.hasKey || props.aiApiKey));
  const memberSig = kundalis.map((k) => `${k.role}:${k.birthDateIso}:${k.tobUnknown ? "u" : "k"}:${k.moonSignIndex}:${k.moonNakshatraIndex}`).sort().join(",");
  const ki: AiSummaryCacheKeyInput = { module: "kutumba", primaryId: props.primaryId || "primary", secondaryId: memberSig || "none", scoreOrDate: props.cursorDateIso, language: props.language ?? "en", provider: provider.toLowerCase(), model, ...(props.primaryBirthDateIso ? { chartSignature: { birthDateIso: props.primaryBirthDateIso, birthTimeLocal: "", latitudeDeg: null, longitudeDeg: null, timezoneOffsetMinutes: 330, tobUnknown: true } } : {}) };
  const cacheKey = buildAiSummaryCacheKey(ki);
  const cached = props.aiCachedEntry !== undefined ? props.aiCachedEntry : readCachedAiSummary(ki, props.sessionStorage);
  const [aiState, setAiState] = useState<ByokRequestState>({ status: "IDLE" });
  const run = async (force: boolean): Promise<void> => {
    if (!force && readCachedAiSummary(ki, props.sessionStorage)) { setAiState({ status: "IDLE" }); return; }
    if (force ? props.onRefreshAi : props.onGenerateAi) { (force ? props.onRefreshAi : props.onGenerateAi)?.(); return; }
    setAiState({ status: "PROCESSING", progress: "Generating family summary…", startedAtMs: Date.now() });
    const roster = kundalis.map((k, i) => `${k.role} ${i + 1} (DOB ${formatDDMMYYYY(k.birthDateIso)}, Moon ${k.moonSignName}/${k.moonNakshatra}${k.tobUnknown ? ", TOB Unknown" : ""})`).join(", ");
    const res = await generateLlmInsight({ config: { provider, model, ...(props.aiEndpointUrl ?? masked.endpointUrl ? { endpointUrl: props.aiEndpointUrl ?? masked.endpointUrl } : {}), ...(props.aiApiKey ? { apiKey: props.aiApiKey } : {}) }, userPrompt: `Summarize household dynamics as of ${formatDDMMYYYY(props.cursorDateIso)} for roles: ${roster}. Keep concise and plain-language.` });
    if (res.status === "SUCCESS") writeCachedAiSummary(ki, res.data.content, props.sessionStorage);
    setAiState(res);
  };
  return { cacheKey, cached, label, model, configured, state: props.aiState ?? aiState, onGenerate: () => { void run(false); }, onRefresh: () => { void run(true); } };
}

function BidirectionalPanel(p: { readonly lang: Language; readonly members: readonly KutumbaMemberRecord[]; readonly kundalis: readonly MemberKundaliRecord[]; readonly cursorDateIso: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const impacts = deriveBidirectionalImpacts(p.members, p.cursorDateIso, p.kundalis);
  const active = impacts.find((i) => i.pairKey === selected) ?? impacts[0] ?? null;
  return (
    <div className="ty-ki-sub" aria-label={translate("ui.bidirectionalTitle", p.lang)}>
      <strong>{translate("ui.bidirectionalTitle", p.lang)}</strong>
      {impacts.length === 0 ? <p className="ty-ki-muted">{translate("ui.bidirectionalEmpty", p.lang)}</p> : <>
        <div className="ty-ki-row">{impacts.map((imp) => <button key={imp.pairKey} type="button" className="ty-touch-target ty-ki-btn" aria-pressed={active?.pairKey === imp.pairKey} onClick={() => setSelected(imp.pairKey)}>{`${imp.fromName} (${getRelationLabel(imp.fromRole, p.lang)}) ↔ ${imp.toName} (${getRelationLabel(imp.toRole, p.lang)})`}</button>)}</div>
        {active ? <div className="ty-ki-card" role="status"><strong className="ty-numeric">{`${active.fromName} ↔ ${active.toName} · ${active.orbDeg.toFixed(1)}°`}</strong>{p.lang === "en" ? <p className="ty-ki-prose">{`${active.houseLink}. ${active.dashaRipple}`}</p> : null}</div> : null}
      </>}
      {p.lang === "en" ? <PlainNote lang={p.lang} text={active ? `Big life shifts for ${active.fromName} often ripple into ${active.toName}'s schedule or household choices — plan shared conversations early.` : "Once two members are added, this shows how one person's timing gently affects the other at home."} /> : null}
    </div>
  );
}

function SaturnPanel(p: { readonly lang: Language; readonly kundalis: readonly MemberKundaliRecord[]; readonly cursorDateIso: string }) {
  const sat = getTransitStateAt("Saturn", p.cursorDateIso); const curYr = Number(p.cursorDateIso.slice(0, 4)) || 2026;
  const rows = p.kundalis.map((k) => ({ k, phase: evaluateSaturnPhase(k.moonSignIndex, sat.signIndex) }));
  const overlap = rows.filter((r) => r.phase !== "None").length;
  return (
    <div className="ty-ki-sub" aria-label={translate("ui.sadeSatiPanelTitle", p.lang)}>
      <div className="ty-ki-row" style={{ justifyContent: "space-between" }}><strong>{translate("ui.sadeSatiPanelTitle", p.lang)}</strong><div className="ty-ki-row">{overlap >= 2 ? <span className="ty-ki-pill ty-ki-warn" role="alert">{translate("ui.simultaneousAlert", p.lang)}</span> : null}<span className="ty-ki-pill ty-numeric">{`${getRashiName(sat.signIndex, p.lang)} · ${formatDDMMYYYY(p.cursorDateIso)}`}</span></div></div>
      {rows.map(({ k, phase }) => <p key={k.memberId} className="ty-ki-prose"><span className={phase === "None" ? "ty-ki-pill" : "ty-ki-pill ty-ki-warn"}>{`${k.name} (${getRelationLabel(k.role, p.lang)}): ${translate(PHASE_KEY[phase], p.lang)}`}</span>{p.lang === "en" ? ` ${PHASE_META[phase]} ${entryExit(curYr, phase)}.` : ""}</p>)}
      {p.lang === "en" ? <PlainNote lang={p.lang} text={overlap >= 2 ? "Multiple members share slower, patience-testing years — avoid stacking big loans or stressful moves." : overlap === 1 ? "One member is in a rebuilding phase; predictable rest and steady support help the home stay calm." : "No heavy Saturn pressure cycles overlap right now, supporting steady household routines."} /> : null}
    </div>
  );
}

function ParentalAndWindowsPanel(p: { readonly lang: Language; readonly members: readonly KutumbaMemberRecord[]; readonly kundalis: readonly MemberKundaliRecord[]; readonly cursorDateIso: string; readonly primaryChart?: ChartOutput | undefined; readonly primaryTobUnknown?: boolean | undefined }) {
  const checks = deriveHouseCrossChecks(p.members, p.kundalis); const sisChecks = deriveSisterCrossChecks(p.members, p.kundalis); const broChecks = deriveBrotherCrossChecks(p.members, p.kundalis); const husChecks = deriveHusbandCrossChecks(p.members, p.kundalis, p.primaryChart, p.primaryTobUnknown);
  const years = buildWindows(p.kundalis, p.cursorDateIso);
  const gCnt = years.filter((y) => y.window === "Golden").length; const pCnt = years.filter((y) => y.window === "Pressure" || y.window === "Mixed").length; const bCnt = years.filter((y) => y.window === "Balanced").length;
  return (
    <>
      <div className="ty-ki-sub" aria-label={translate("ui.parentalTitle", p.lang)}>
        <strong>{translate("ui.parentalTitle", p.lang)}</strong>
        {checks.length > 0 ? checks.map((c) => <p key={c.relation} className="ty-ki-prose"><span className="ty-ki-pill ty-ki-ok">{`${c.house} · ${getRelationLabel(c.relation, p.lang)} (${c.name})`}</span>{p.lang === "en" ? ` ${c.explanation}` : ""}</p>) : <p className="ty-ki-muted">{translate("ui.parentalEmpty", p.lang)}</p>}
        {husChecks.map((h) => <p key={h.memberId} className="ty-ki-prose"><span className={h.lagnaAware ? "ty-ki-pill ty-ki-ok" : "ty-ki-pill ty-ki-warn"}>{`${translate("mesh.husbandCheckTitle", p.lang)} · ${h.name}${h.house7Lord ? ` (${getGrahaName(h.house7Lord, p.lang)})` : ""}`}</span>{p.lang === "en" ? ` ${h.explanation}` : ""}</p>)}
        {sisChecks.map((s) => <p key={s.memberId} className="ty-ki-prose"><span className="ty-ki-pill ty-ki-ok">{`${translate("mesh.sisterCheckTitle", p.lang)} · ${s.name}`}</span>{p.lang === "en" ? ` ${s.explanation}` : ""}</p>)}{broChecks.map((b) => <p key={b.memberId} className="ty-ki-prose"><span className="ty-ki-pill ty-ki-ok">{`${translate("mesh.brotherCheckTitle", p.lang)} · ${b.name}`}</span>{p.lang === "en" ? ` ${b.explanation}` : ""}</p>)}
        {p.lang === "en" ? <PlainNote lang={p.lang} text="Father's line reflects guidance, values, and luck; Mother's line reflects comfort at home, sleep, and emotional security; Husband's 7th House (Kalatra Bhava) with Jupiter (Guru) and 7th Lord reflects partnership and shared dharma; Sister's and Brother's 3rd/11th House (Bhratru Bhava) line reflects courage, communication, and mutual gains." /> : null}
      </div>
      <div className="ty-ki-sub" aria-label={translate("ui.windowsTitle", p.lang)}>
        <strong>{translate("ui.windowsTitle", p.lang)}</strong>
        <p className="ty-ki-prose ty-numeric">{`${translate("ui.windowGolden", p.lang)}: ${gCnt} · ${translate("ui.windowBalanced", p.lang)}: ${bCnt} · ${translate("ui.windowPressure", p.lang)}: ${pCnt}`}</p>
        <div className="ty-ki-hm ty-numeric">{years.map((h) => <div key={h.year} className={h.window === "Golden" ? "ty-ki-cell ty-ki-ok" : h.window === "Pressure" || h.window === "Mixed" ? "ty-ki-cell ty-ki-warn" : "ty-ki-cell"}>{`${h.year}: ${translate(WIN_KEY[h.window], p.lang)}`}</div>)}</div>
        {p.lang === "en" ? <PlainNote lang={p.lang} text="Golden years suit big milestones; Balanced years favor steady progress; Pressure years call for patience and savings buffers." /> : null}
      </div>
    </>
  );
}

export function KutumbaInsights(props: KutumbaInsightsProps) {
  const kundalis = props.memberKundalis ?? deriveMemberKundalis(props.members, props.memberChartsById, props.cursorDateIso); const loShu = deriveFamilyLoShuCoverage(props.members, props.primaryBirthDateIso);
  const ai = useKutumbaAi(props, kundalis); const lang: Language = props.language ?? "en";
  return (
    <><style>{KI_CSS}</style><section className="ty-ki ty-ki-card" lang={lang} aria-label={translate("ui.householdTitle", lang)}>
      <h3 className="ty-ki-h3">{translate("ui.householdTitle", lang)}</h3>
      <div data-ai-cache-key={ai.cacheKey}><AiInsightCard title={translate("ai.modules.kutumba", lang)} language={lang} configured={ai.configured} state={ai.state} onOpenSettings={props.onOpenAiSettings ?? (() => undefined)} providerLabel={ai.label} modelId={ai.model} {...(ai.cached !== undefined ? { cachedEntry: ai.cached } : {})} onGenerate={ai.onGenerate} onRefresh={ai.onRefresh} /></div>
      <BidirectionalPanel lang={lang} members={props.members} kundalis={kundalis} cursorDateIso={props.cursorDateIso} />
      <SaturnPanel lang={lang} kundalis={kundalis} cursorDateIso={props.cursorDateIso} />
      <ParentalAndWindowsPanel lang={lang} members={props.members} kundalis={kundalis} cursorDateIso={props.cursorDateIso} primaryChart={props.primaryChart} primaryTobUnknown={props.primaryTobUnknown} />
      <div className="ty-ki-sub" aria-label={translate("ui.combinedLoShuTitle", lang)}>
        <strong>{translate("ui.combinedLoShuTitle", lang)}</strong>
        <div className="ty-ki-grid ty-numeric">{LO_SHU_ORDER.map((d) => <div key={d} className="ty-ki-cell"><strong>{d}</strong>{` ×${loShu.gridCounts[d - 1] ?? 0}`}</div>)}</div>
        <div className="ty-ki-row ty-numeric">
          {loShu.completedPlanes.map((pl) => <span key={pl} className="ty-ki-pill ty-ki-ok">{translate("numerology.planeLabel", lang, { id: pl })}</span>)}
          {loShu.missingDigits.length > 0 ? loShu.missingDigits.map((d) => <span key={d} className="ty-ki-pill ty-ki-warn">{`${translate("numerology.missingRemedyLabel", lang, { digit: d })} ${formatDigitRemedy(d, lang)}`}</span>) : <span className="ty-ki-pill ty-ki-ok">{translate("ui.allBalanced", lang)}</span>}
        </div>
        {lang === "en" ? <PlainNote lang={lang} text={loShu.missingDigits.length > 0 ? `Family members cover each other's strengths. Only digit(s) ${loShu.missingDigits.join(", ")} are missing from everyone — simple daily habits above round out the home.` : "Every number from 1 to 9 is present across your household, giving a balanced mix of practical, emotional, and planning strengths."} /> : null}
      </div>
    </section></>
  );
}
