/** Centralized two-pane AI Summaries Hub with 6 categories, single top API Key button, depth toggle & custom prefix hash sync. */
import { useState, useSyncExternalStore } from "react";
import { buildCleanJsonPayload, buildPrefixedPrompt, type AiPromptModuleKey } from "../ai-prompt-prefixes";
import { buildAiSummaryCacheKey, buildChartBirthSignature, clearAiSummaryCache, readCachedAiSummary, writeCachedAiSummary, type AiSummaryCacheEntry, type AiSummaryCacheKeyInput, type ChartBirthSignature, type SessionStorageLike } from "../ai/aiSummaryCache";
import { LLM_PROVIDERS, generateLlmInsight, type LlmProviderId } from "../ai/llmClient";
import { AiSummaryDetailPane, type AiSummaryDepth } from "../components/ai/AiSummaryDetailPane";
import { AiSummarySidebar, type AiCategoryStatus, type AiSummaryCategoryItem } from "../components/ai/AiSummarySidebar";
import { translate } from "../i18n/i18n";
import { clearCustomPromptPrefix, getAiSummaryCacheRevision, getCustomPrefixRevision, loadCustomPromptPrefixes, notifyAiSummaryCacheUpdated, saveCustomPromptPrefix, subscribeAiSummaryCache, subscribeCustomPrefixes, type ActiveClientProfile, type KutumbaMemberRecord } from "../state/consultationStore";
import { getActiveByokConfig, getByokRevision, isByokConfigured, subscribeByokConfig, type StorageLike } from "../storage/localPrefs";
import type { ChartOutput, Language } from "../types/contracts";
import type { ByokRequestState } from "../types/state";

export type AiSummaryModuleId = "kundali" | "milan" | "kutumba" | "numerology" | "panchang" | "vault";
export interface AiSummaryModuleMeta { readonly id: AiSummaryModuleId; readonly prefixKey: AiPromptModuleKey; readonly title: string; readonly scopeNote: string; }
export const AI_SUMMARY_MODULES: readonly AiSummaryModuleMeta[] = [
  { id: "kundali", prefixKey: "kundali-chart", title: "Kundali & Chart", scopeNote: "Lagna, planets, houses, active Vimshottari Dasha, and SAV strength." },
  { id: "milan", prefixKey: "marriage-match", title: "Marriage Match (Vivaha Milan)", scopeNote: "Ashtakoota, Dashakoota, Rajju/Vedha, Kuja Dosha, and Dasha Sandhi." },
  { id: "kutumba", prefixKey: "family-reading", title: "Family Reading (Kutumba)", scopeNote: "Immediate family links, Sade Sati overlaps, and household rhythms." },
  { id: "numerology", prefixKey: "numerology", title: "Numerology", scopeNote: "Mulank, Bhagyank, Master Numbers, Kua, Lo Shu planes, and Personal Year." },
  { id: "panchang", prefixKey: "panchang-muhurta", title: "Panchang & Muhurta", scopeNote: "Daily five limbs, Kala windows, Tarabala/Chandrabala, and selected Muhurta windows." },
  { id: "vault", prefixKey: "vault-export", title: "Vault & Export", scopeNote: "Executive dossier synthesis, safety guardrails, and upcoming timing." },
] as const;

export interface AiModuleContext {
  readonly primaryId: string; readonly clientName: string; readonly birthDateIso: string;
  readonly placeLabel: string; readonly kutumbaCount: number; readonly cursorDateIso: string;
  readonly depth?: AiSummaryDepth | undefined; readonly customPrefix?: string; readonly provider: string; readonly model: string;
}
export interface AiSummariesPageProps {
  readonly activeClient: ActiveClientProfile; readonly chart?: ChartOutput | null;
  readonly cursorDateIso: string; readonly language: Language;
  readonly kutumbaMembers: readonly KutumbaMemberRecord[];
  readonly storage?: StorageLike | null; readonly sessionStorage?: SessionStorageLike | null;
  readonly aiConfigured?: boolean; readonly aiProvider?: LlmProviderId; readonly aiModelId?: string;
  readonly apiKey?: string; readonly endpointUrl?: string;
  readonly initialCategory?: AiPromptModuleKey; readonly initialDepth?: AiSummaryDepth;
  readonly onOpenSettings: () => void;
  readonly onGenerateModule?: (mod: AiSummaryModuleId, prompt: string) => Promise<ByokRequestState>;
}

const HUB_CSS = `.ty-ais-wrap{display:grid;gap:var(--space-4);min-width:0;font-family:var(--font-sans);color:var(--color-text-primary)}.ty-ais-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-3);background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding-block:var(--space-4);padding-inline:var(--space-4);box-shadow:var(--shadow-elevation-2)}.ty-ais-title{margin:0;font-size:var(--text-h1);font-weight:700;line-height:var(--leading-tight);color:var(--color-text-primary)}.ty-ais-sub{margin:0;font-size:var(--text-body-sm);color:var(--color-text-muted);overflow-wrap:anywhere}.ty-ais-panes{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-4);align-items:start;min-width:0}@media (min-width:768px){.ty-ais-panes{grid-template-columns:minmax(240px,260px) minmax(0,1fr)}}.ty-ais-badge{display:inline-flex;align-items:center;padding-block:var(--space-1);padding-inline:var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-ais-ok{border-color:var(--color-success-text);color:var(--color-success-text)}.ty-ais-btn{display:inline-flex;align-items:center;justify-content:center;min-height:var(--size-touch-min);padding-block:0;padding-inline:var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-ais-btn:hover{border-color:var(--color-border-accent)}.ty-ais-btn-pri{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}.ty-ais-btn-pri:hover{background:var(--color-brand-primary-hover);border-color:var(--color-brand-primary-hover)}.ty-ais-actions{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-ais-note{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}`;

const IDLE: ByokRequestState = { status: "IDLE" };
const DEPTH_FOCUS: Readonly<Record<AiSummaryDepth, string>> = {
  concise: "Depth: Concise (short, high-signal bullet takeaways).",
  detailed: "Depth: Detailed (structured classical rationale, timing nuances, and practical guidance).",
};
const secMap = (mod: AiSummaryModuleId, ctx: AiModuleContext): string => ({ kundali: ctx.placeLabel || "natal", milan: "match", kutumba: `members-${ctx.kutumbaCount}`, numerology: ctx.birthDateIso || "dob", panchang: ctx.placeLabel || "daily", vault: "export" })[mod];

export function buildModuleCacheKeyInput(mod: AiSummaryModuleId, ctx: AiModuleContext): AiSummaryCacheKeyInput {
  const cp = ctx.customPrefix?.trim();
  return { module: mod, ...(ctx.depth ? { itemId: ctx.depth } : {}), primaryId: ctx.primaryId || ctx.clientName || "primary", secondaryId: secMap(mod, ctx), scoreOrDate: ctx.cursorDateIso, ...(cp ? { customPrefix: cp } : {}), provider: ctx.provider, model: ctx.model };
}
const buildContext = (p: AiSummariesPageProps, provider: LlmProviderId, model: string, depth: AiSummaryDepth): AiModuleContext => ({ primaryId: p.chart?.chartId || p.activeClient.fullName || "primary", clientName: p.activeClient.fullName || "Client", birthDateIso: p.activeClient.birthDateIso || "", placeLabel: p.activeClient.placeLabel || "", kutumbaCount: p.kutumbaMembers.length, cursorDateIso: p.cursorDateIso, depth, provider, model });
const buildPayloadInput = (p: AiSummariesPageProps) => ({ chart: p.chart ?? null, client: p.activeClient, kutumbaMembers: p.kutumbaMembers, language: p.language, activeDate: p.cursorDateIso });
const buildChartSig = (p: AiSummariesPageProps): ChartBirthSignature => p.chart ? buildChartBirthSignature(p.chart) : ({ birthDateIso: p.activeClient.birthDateIso || "", birthTimeLocal: p.activeClient.birthTimeLocal || "", latitudeDeg: p.activeClient.latitudeDeg ?? null, longitudeDeg: p.activeClient.longitudeDeg ?? null, timezoneOffsetMinutes: p.activeClient.timezoneOffsetMinutes ?? 330, ayanamsha: "Lahiri", tobUnknown: p.activeClient.birthTimeApproximate });
const buildCacheKeyObj = (modId: AiSummaryModuleId, ctx: AiModuleContext, p: AiSummariesPageProps, customPrefix?: string): AiSummaryCacheKeyInput => ({ ...buildModuleCacheKeyInput(modId, { ...ctx, ...(customPrefix ? { customPrefix } : {}) }), chartSignature: buildChartSig(p), language: p.language });
const readModuleCache = (modId: AiSummaryModuleId, ctx: AiModuleContext, p: AiSummariesPageProps, customPrefix?: string): AiSummaryCacheEntry | null => readCachedAiSummary(buildCacheKeyObj(modId, ctx, p, customPrefix), p.sessionStorage) ?? (ctx.depth === "concise" ? readCachedAiSummary(buildCacheKeyObj(modId, { ...ctx, depth: undefined }, p, customPrefix), p.sessionStorage) : null);
const resolveStatus = (st: ByokRequestState, cached: AiSummaryCacheEntry | null): AiCategoryStatus =>
  st.status === "PROCESSING" || st.status === "INITIALIZING" ? "generating" : st.status === "FAILURE" ? "error" : st.status === "SUCCESS" || cached ? "cached" : "ready";

export async function executeModuleGeneration(
  mod: AiSummaryModuleMeta, props: AiSummariesPageProps, provider: LlmProviderId, modelId: string, endpointUrl: string, fetchFn?: typeof fetch, depth: AiSummaryDepth = "concise",
): Promise<ByokRequestState> {
  const saved = loadCustomPromptPrefixes(props.storage)[mod.prefixKey];
  const prompt = buildPrefixedPrompt(mod.prefixKey, buildPayloadInput(props), props.cursorDateIso, props.language, `${mod.title} — ${DEPTH_FOCUS[depth]}`, saved);
  if (props.onGenerateModule) return props.onGenerateModule(mod.id, prompt);
  const byok = getActiveByokConfig(props.storage);
  const activeKey = (props.apiKey ?? byok.apiKey ?? "").trim();
  const activeEndpoint = (endpointUrl || props.endpointUrl || byok.endpoint || byok.endpointUrl || LLM_PROVIDERS[provider].defaultEndpoint).trim();
  const activeModel = (modelId || byok.discoveredModel || byok.modelId || "").trim();
  if (!activeKey && provider !== "ollama") return { status: "FAILURE", error: { code: "NotConfigured", message: translate("ai.apiKeyNotConfigured", props.language) }, recoveryHint: translate("ai.unconfiguredBody", props.language), failedAtMs: Date.now() };
  return generateLlmInsight({ config: { provider, ...(activeModel ? { model: activeModel, discoveredModel: activeModel } : {}), endpointUrl: activeEndpoint, ...(activeKey ? { apiKey: activeKey } : {}) }, userPrompt: prompt, language: props.language }, fetchFn);
}
function removeCacheKey(key: string, session?: SessionStorageLike | null): void {
  try { (session ?? (typeof window !== "undefined" ? window.sessionStorage : null))?.removeItem(key); } catch { /* Sandboxed. */ }
}
function useAiHubState(props: AiSummariesPageProps) {
  useSyncExternalStore(subscribeByokConfig, getByokRevision, getByokRevision);
  const sharedCacheRev = useSyncExternalStore(subscribeAiSummaryCache, getAiSummaryCacheRevision, getAiSummaryCacheRevision);
  const prefixRev = useSyncExternalStore(subscribeCustomPrefixes, getCustomPrefixRevision, getCustomPrefixRevision);
  const byok = getActiveByokConfig(props.storage), customPrefixes = loadCustomPromptPrefixes(props.storage);
  const provider: LlmProviderId = props.aiProvider ?? byok.provider ?? "gemini", meta = LLM_PROVIDERS[provider];
  const modelId = props.aiModelId ?? byok.discoveredModel ?? byok.modelId ?? meta.defaultModel;
  const endpointUrl = props.endpointUrl ?? byok.endpoint ?? byok.endpointUrl ?? meta.defaultEndpoint;
  const configured = props.aiConfigured ?? isByokConfigured(byok);
  const [activeKey, setActiveKey] = useState<AiPromptModuleKey>(props.initialCategory ?? "kundali-chart");
  const [depth, setDepth] = useState<AiSummaryDepth>(props.initialDepth ?? "concise");
  const [states, setStates] = useState<Partial<Record<string, ByokRequestState>>>({});
  const [cacheRev, setCacheRev] = useState(0); const [notice, setNotice] = useState("");
  const ctx = buildContext(props, provider, modelId, depth);
  const activeMod = AI_SUMMARY_MODULES.find((m) => m.prefixKey === activeKey) ?? AI_SUMMARY_MODULES[0]!;
  const stateKey = `${activeMod.id}:${depth}`, activePrefix = customPrefixes[activeMod.prefixKey] ?? "";
  const activeKeyObj = buildCacheKeyObj(activeMod.id, ctx, props, activePrefix);
  const activeCacheKey = buildAiSummaryCacheKey(activeKeyObj);
  const activeCached = readModuleCache(activeMod.id, ctx, props, activePrefix);
  const bump = (): void => { notifyAiSummaryCacheUpdated(); setCacheRev((v) => v + 1); };
  const resetActive = (msg?: string): void => { setStates((prev) => ({ ...prev, [stateKey]: IDLE })); bump(); if (msg) setNotice(msg); };
  const categories: readonly AiSummaryCategoryItem[] = AI_SUMMARY_MODULES.map((m) => {
    const cp = customPrefixes[m.prefixKey] ?? "";
    return { key: m.prefixKey, labelKey: `ai.batchModules.${m.prefixKey}`, hasCustomPrefix: cp.length > 0, status: resolveStatus(states[`${m.id}:${depth}`] ?? IDLE, readModuleCache(m.id, ctx, props, cp)) };
  });
  const runActive = async (): Promise<void> => {
    setStates((prev) => ({ ...prev, [stateKey]: { status: "PROCESSING", progress: translate("ai.generating", props.language), startedAtMs: Date.now() } }));
    const res = await executeModuleGeneration(activeMod, props, provider, modelId, endpointUrl, undefined, depth);
    if (res.status === "SUCCESS") { writeCachedAiSummary(activeKeyObj, res.data.content, props.sessionStorage); bump(); }
    setStates((prev) => ({ ...prev, [stateKey]: res }));
  };
  const clearActive = (): void => { removeCacheKey(activeCacheKey, props.sessionStorage); resetActive(translate("ai.hub.cleared", props.language)); };
  const clearAll = (): void => { setStates({}); bump(); setNotice(translate("ui.cacheCleared", props.language, { count: clearAiSummaryCache(props.sessionStorage) })); };
  const onSavePrefix = (val: string): void => { saveCustomPromptPrefix(activeMod.prefixKey, val, props.storage); resetActive(); };
  const onResetPrefix = (): void => { clearCustomPromptPrefix(activeMod.prefixKey, props.storage); resetActive(); };
  return { meta, modelId, configured, activeKey, setActiveKey, depth, setDepth, notice, setNotice, rev: cacheRev + sharedCacheRev + prefixRev, activeMod, activePrefix, activeCacheKey, activeCached, activeState: configured ? (states[stateKey] ?? IDLE) : IDLE, categories, runActive, clearActive, clearAll, onSavePrefix, onResetPrefix };
}
export function AiSummariesPage(props: AiSummariesPageProps) {
  const h = useAiHubState(props);
  return (
    <section className="ty-ais-wrap" lang={props.language} aria-label={translate("ai.title", props.language)} data-ai-hub="two-pane" data-cache-rev={h.rev}>
      <style>{HUB_CSS}</style>
      <header className="ty-ais-head" data-ai-hub-header="true"><div><h2 className="ty-ais-title">{translate("ai.title", props.language)}</h2><p className="ty-ais-sub">{translate("ui.aiHubDesc", props.language)}</p></div><div className="ty-ais-actions"><span className={h.configured ? "ty-ais-badge ty-ais-ok" : "ty-ais-badge"}>{h.configured ? `${h.meta.label}${h.modelId ? ` · ${h.modelId}` : ""}` : translate("ui.aiNotConfiguredShort", props.language)}</span><button type="button" className="ty-touch-target ty-ais-btn" onClick={h.clearAll}>{translate("ai.clearCache", props.language)}</button><button type="button" data-action="open-byok-settings" className="ty-touch-target ty-ais-btn ty-ais-btn-pri" onClick={props.onOpenSettings}>{translate("ai.openByokSettings", props.language)}</button></div></header>
      {h.notice ? <p className="ty-ais-note" role="status">{h.notice}</p> : null}
      <div className="ty-ais-panes" data-ai-two-pane="true">
        <AiSummarySidebar categories={h.categories} activeKey={h.activeKey} language={props.language} onSelect={(k) => { h.setActiveKey(k); h.setNotice(""); }} />
        <AiSummaryDetailPane categoryKey={h.activeMod.prefixKey} title={translate(`ai.modules.${h.activeMod.id}`, props.language)} scopeNote={translate(`ai.hub.scope.${h.activeMod.prefixKey}`, props.language)} language={props.language} depth={h.depth} configured={h.configured} providerLabel={h.meta.label} modelId={h.modelId} savedPrefix={h.activePrefix} cacheKey={h.activeCacheKey} evaluationDateIso={props.cursorDateIso} payloadPreviewJson={buildCleanJsonPayload(buildPayloadInput(props), props.cursorDateIso, props.language)} state={h.activeState} cachedEntry={h.activeCached} onDepthChange={h.setDepth} onSavePrefix={h.onSavePrefix} onResetPrefix={h.onResetPrefix} onGenerate={() => { void h.runActive(); }} onClear={h.clearActive} />
      </div>
    </section>
  );
}
