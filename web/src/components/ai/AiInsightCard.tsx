/** Reusable opt-in AI Insight card synced to BYOK state with built-in name-free runner & real error surfacing. */
import { useState, useSyncExternalStore } from "react";
import { buildPrefixedPrompt, type AiPromptModuleKey } from "../../ai-prompt-prefixes";
import type { AiSummaryCacheEntry } from "../../ai/aiSummaryCache";
import { generateLlmInsight, resolveByokErrorKey, sanitizeAiSummaryOutput } from "../../ai/llmClient";
import { translate } from "../../i18n/i18n";
import { getActiveConsultationState } from "../../state/consultationStore";
import { getActiveByokConfig, getByokRevision, isByokConfigured, subscribeByokConfig, type StorageLike } from "../../storage/localPrefs";
import type { ChartOutput, Language } from "../../types/contracts";
import type { ByokRequestState } from "../../types/state";

export interface AiInsightCardProps {
  readonly title?: string; readonly providerLabel?: string; readonly modelId?: string;
  readonly language?: Language; readonly configured?: boolean; readonly storage?: StorageLike | null;
  readonly chart?: ChartOutput | null; readonly birthDateIso?: string; readonly cursorDateIso?: string; readonly promptContext?: string;
  readonly state: ByokRequestState; readonly cachedEntry?: AiSummaryCacheEntry | null;
  readonly onGenerate?: () => void; readonly onOpenSettings: () => void;
  readonly onOpenByokSettings?: () => void; readonly onRefresh?: () => void;
}
export interface DefaultAiRunOptions {
  readonly storage?: StorageLike | null; readonly language?: Language; readonly title?: string;
  readonly chart?: ChartOutput | null; readonly birthDateIso?: string; readonly cursorDateIso?: string; readonly promptContext?: string;
  readonly fetchFn?: typeof fetch; readonly delayFn?: (ms: number, signal?: AbortSignal) => Promise<void>;
  readonly randomFn?: () => number;
}

const CARD_CSS = `.ty-ai-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);font-family:var(--font-sans);color:var(--color-text-primary);box-shadow:var(--shadow-elevation-2);min-width:0}.ty-ai-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-ai-title{margin:0;font-size:var(--text-h3);font-weight:600}.ty-ai-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-ai-pill{display:inline-flex;align-items:center;padding-block:var(--space-1);padding-inline:var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500;max-width:100%;overflow-wrap:anywhere}.ty-ai-ok{border-color:var(--color-success-text);color:var(--color-success-text);background:var(--color-surface-elevated)}.ty-ai-err{border-color:var(--color-error-text);color:var(--color-error-text);background:var(--color-surface-elevated)}.ty-ai-body{margin:0;font-size:var(--text-body-sm);line-height:var(--leading-normal);white-space:pre-wrap;overflow-wrap:anywhere}.ty-ai-muted{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);overflow-wrap:anywhere}.ty-ai-btn{display:inline-flex;align-items:center;justify-content:center;padding-block:0;padding-inline:var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer}.ty-ai-btn-primary{border-color:var(--color-brand-primary);background:var(--color-brand-primary);color:var(--color-brand-on-primary);font-weight:600}.ty-ai-btn-primary:hover{background:var(--color-brand-primary-hover);border-color:var(--color-brand-primary-hover)}.ty-ai-btn:hover{border-color:var(--color-border-accent)}`;
const openSettingsOf = (p: AiInsightCardProps): (() => void) => p.onOpenByokSettings ?? p.onOpenSettings;

const resolvePromptModule = (title: string): AiPromptModuleKey => {
  const t = title.toLowerCase();
  if (t.includes("milan") || t.includes("marriage")) return "marriage-match";
  if (t.includes("kutumba") || t.includes("family")) return "family-reading";
  if (t.includes("numerology")) return "numerology";
  if (t.includes("panchang") || t.includes("muhurta")) return "panchang-muhurta";
  if (t.includes("vault") || t.includes("export")) return "vault-export";
  return "kundali-chart";
};
/** Builds a strictly name-free AI summary prompt using `ai-prompt-prefixes` and active DOB/chart JSON. */
export function buildDefaultInsightPrompt(opts: Pick<DefaultAiRunOptions, "title" | "language" | "chart" | "birthDateIso" | "cursorDateIso" | "promptContext">): string {
  const active = getActiveConsultationState();
  const lang: Language = opts.language ?? opts.chart?.input.language ?? active?.language ?? "en";
  const focus = (opts.title ?? translate("ai.title", lang)).trim();
  const chart = opts.chart ?? (active?.chart.status === "SUCCESS" ? active.chart.data : null);
  const dob = (opts.birthDateIso ?? chart?.input.birthDateIso ?? active?.activeClient.birthDateIso ?? "").trim();
  const evalDate = (opts.cursorDateIso ?? active?.timeTravel.cursorDateIso ?? "2026-12-29").trim();
  const input = { ...(active ? { client: active.activeClient, kutumbaMembers: active.kutumbaMembers, milanMatches: active.milanState.rankedMatches } : dob ? { client: { birthDateIso: dob } } : {}), ...(chart ? { chart } : {}), activeDate: evalDate, language: lang };
  const extra = [focus, (opts.promptContext ?? "").trim()].filter(Boolean).join(" — ");
  return buildPrefixedPrompt(resolvePromptModule(focus), input, evalDate, lang, extra);
}

/** Runs live LLM summary generation with shared BYOK config, retry/backoff, and model fallback. */
export async function runAiSummaryRequest(opts: DefaultAiRunOptions): Promise<ByokRequestState> {
  const shared = getActiveByokConfig(opts.storage);
  if (!isByokConfigured(shared) || !shared.provider) {
    return { status: "FAILURE", error: { code: "NotConfigured", message: "API key not configured." }, recoveryHint: "Open BYOK Settings to configure a key or local endpoint.", failedAtMs: Date.now() };
  }
  const lang: Language = opts.language ?? opts.chart?.input.language ?? "en";
  const model = (shared.discoveredModel ?? shared.modelId ?? "").trim();
  const endpoint = (shared.endpoint ?? shared.endpointUrl ?? shared.baseUrl ?? "").trim();
  return generateLlmInsight({
    config: {
      provider: shared.provider, ...(opts.storage !== undefined ? { storage: opts.storage } : {}),
      ...(model ? { model, discoveredModel: model } : {}),
      ...(shared.discoveredModels?.length ? { discoveredModels: shared.discoveredModels } : {}),
      ...(endpoint ? { endpointUrl: endpoint } : {}),
      ...(shared.apiKey ? { apiKey: shared.apiKey } : {}),
    },
    userPrompt: buildDefaultInsightPrompt(opts),
    language: lang,
    ...(opts.delayFn ? { delayFn: opts.delayFn } : {}),
    ...(opts.randomFn ? { randomFn: opts.randomFn } : {}),
  }, opts.fetchFn);
}

function UpdateSummaryButton(props: { readonly lang: Language; readonly onClick?: () => void }) {
  const label = translate("ai.updateSummary", props.lang);
  return <button type="button" data-action="update-ai-summary" className="ty-touch-target ty-ai-btn ty-ai-btn-primary" aria-label={label} onClick={props.onClick}>{label}</button>;
}
function UnconfiguredBody(props: { readonly lang: Language; readonly onOpen: () => void }) {
  return (
    <div className="ty-ai-row" role="note" aria-label={translate("ai.apiKeyNotConfigured", props.lang)}>
      <p className="ty-ai-body">{translate("ai.unconfiguredBody", props.lang)}</p>
      <button type="button" data-action="open-byok-settings" className="ty-touch-target ty-ai-btn ty-ai-btn-primary" onClick={props.onOpen}>{translate("ai.openByokSettings", props.lang)}</button>
    </div>
  );
}
function IdleBody(props: { readonly lang: Language; readonly cachedEntry?: AiSummaryCacheEntry | null; readonly onOpen: () => void; readonly onAction?: () => void }) {
  if (props.cachedEntry) {
    return (
      <>
        <div className="ty-ai-row">
          <span className="ty-ai-pill ty-ai-ok">{translate("ai.cached", props.lang)}</span>
          <span className="ty-ai-pill ty-numeric">{props.cachedEntry.model}</span>
          <span className="ty-ai-muted ty-numeric">{props.cachedEntry.cachedAtIso.slice(0, 16).replace("T", " ")}</span>
        </div>
        <p className="ty-ai-body">{sanitizeAiSummaryOutput(props.cachedEntry.content)}</p>
        <div className="ty-ai-row">
          <UpdateSummaryButton lang={props.lang} {...(props.onAction ? { onClick: props.onAction } : {})} />
          <button type="button" className="ty-touch-target ty-ai-btn" onClick={props.onOpen}>{translate("ai.byokSettings", props.lang)}</button>
        </div>
      </>
    );
  }
  return <div className="ty-ai-row"><p className="ty-ai-muted">{translate("ai.readyPrompt", props.lang)}</p><UpdateSummaryButton lang={props.lang} {...(props.onAction ? { onClick: props.onAction } : {})} /></div>;
}
function FailureBody(props: { readonly lang: Language; readonly state: Extract<ByokRequestState, { readonly status: "FAILURE" }>; readonly onOpen: () => void; readonly onAction?: () => void }) {
  const { state } = props;
  if (state.error.code === "NotConfigured") return <UnconfiguredBody lang={props.lang} onOpen={props.onOpen} />;
  const errorKey = resolveByokErrorKey(state);
  return (
    <>
      <p className="ty-ai-pill ty-ai-err" role="alert">{errorKey ? `${translate(errorKey, props.lang)} ` : ""}{state.error.message}</p>
      <p className="ty-ai-muted">{state.recoveryHint}</p>
      <div className="ty-ai-row">
        <UpdateSummaryButton lang={props.lang} {...(props.onAction ? { onClick: props.onAction } : {})} />
        <button type="button" className="ty-touch-target ty-ai-btn" onClick={props.onOpen}>{translate("ai.updateKeyOrEndpoint", props.lang)}</button>
      </div>
    </>
  );
}
function SuccessBody(props: { readonly lang: Language; readonly state: Extract<ByokRequestState, { readonly status: "SUCCESS" }>; readonly onAction?: () => void }) {
  const { data } = props.state;
  return (
    <>
      <div className="ty-ai-row"><span className="ty-ai-pill ty-ai-ok">{translate("ai.liveInsight", props.lang)}</span><span className="ty-ai-pill ty-numeric">{data.modelId}</span><span className="ty-ai-muted ty-numeric">{data.receivedAtIso.slice(0, 16).replace("T", " ")}</span></div>
      <p className="ty-ai-body">{sanitizeAiSummaryOutput(data.content)}</p>
      <div className="ty-ai-row"><UpdateSummaryButton lang={props.lang} {...(props.onAction ? { onClick: props.onAction } : {})} /></div>
    </>
  );
}
export function AiInsightCard(props: AiInsightCardProps) {
  useSyncExternalStore(subscribeByokConfig, getByokRevision, getByokRevision);
  const [localState, setLocalState] = useState<ByokRequestState | null>(null);
  const shared = getActiveByokConfig(props.storage);
  const configured = props.configured ?? isByokConfigured(shared);
  const providerLabel = props.providerLabel ?? shared.providerLabel;
  const modelId = props.modelId ?? shared.discoveredModel ?? shared.modelId;
  const lang: Language = props.language ?? "en";
  const heading = props.title ?? translate("ai.title", lang);
  const onOpen = openSettingsOf(props);
  const state = localState ?? props.state;
  const hasRealFailure = state.status === "FAILURE" && state.error.code !== "NotConfigured";
  const runDefault = (): void => { setLocalState({ status: "PROCESSING", progress: translate("ai.generating", lang), startedAtMs: Date.now() }); void runAiSummaryRequest({ ...(props.storage !== undefined ? { storage: props.storage } : {}), language: lang, title: heading, chart: props.chart ?? null, ...(props.birthDateIso ? { birthDateIso: props.birthDateIso } : {}), ...(props.cursorDateIso ? { cursorDateIso: props.cursorDateIso } : {}), ...(props.promptContext ? { promptContext: props.promptContext } : {}) }).then(setLocalState); };
  const idleAction = props.cachedEntry ? (props.onRefresh ?? props.onGenerate) : (props.onGenerate ?? props.onRefresh);
  const action = (props.onRefresh ?? props.onGenerate) ?? (configured ? runDefault : undefined);
  const resolvedIdle = idleAction ?? action;
  return (<><style>{CARD_CSS}</style><section className="ty-ai-card" lang={lang} aria-label={heading}><header className="ty-ai-head"><h3 className="ty-ai-title">{heading}</h3><div className="ty-ai-row">{providerLabel ? <span className="ty-ai-pill">{providerLabel}</span> : null}{modelId ? <span className="ty-ai-pill ty-numeric">{modelId}</span> : null}</div></header>{hasRealFailure ? <FailureBody lang={lang} state={state} onOpen={onOpen} {...(action ? { onAction: action } : {})} /> : null}{!configured && !hasRealFailure ? <UnconfiguredBody lang={lang} onOpen={onOpen} /> : null}{configured && state.status === "IDLE" ? <IdleBody lang={lang} {...(props.cachedEntry !== undefined ? { cachedEntry: props.cachedEntry } : {})} onOpen={onOpen} {...(resolvedIdle ? { onAction: resolvedIdle } : {})} /> : null}{configured && (state.status === "INITIALIZING" || state.status === "PROCESSING") ? <p className="ty-ai-pill" role="status">{translate("ai.generating", lang)}</p> : null}{configured && state.status === "SUCCESS" ? <SuccessBody lang={lang} state={state} {...(action ? { onAction: action } : {})} /> : null}</section></>);
}