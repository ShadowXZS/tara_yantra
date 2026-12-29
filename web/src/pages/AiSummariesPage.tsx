/** Dedicated AI Summaries hub presenting 5 separate module AiInsightCards with Custom Prefix overrides & cache-hash sync. */
import { useState, useSyncExternalStore } from "react";
import { buildPrefixedPrompt, type AiPromptModuleKey } from "../ai-prompt-prefixes";
import { clearAiSummaryCache, readCachedAiSummary, writeCachedAiSummary, type AiSummaryCacheEntry, type AiSummaryCacheKeyInput, type ChartBirthSignature, type SessionStorageLike } from "../ai/aiSummaryCache";
import { LLM_PROVIDERS, generateLlmInsight, type LlmProviderId } from "../ai/llmClient";
import { AiInsightCard } from "../components/ai/AiInsightCard";
import { translate } from "../i18n/i18n";
import { getAiSummaryCacheRevision, getCustomPrefixRevision, loadCustomPromptPrefixes, notifyAiSummaryCacheUpdated, subscribeAiSummaryCache, subscribeCustomPrefixes, type ActiveClientProfile, type KutumbaMemberRecord } from "../state/consultationStore";
import { getActiveByokConfig, getByokRevision, isByokConfigured, subscribeByokConfig, type StorageLike } from "../storage/localPrefs";
import type { ChartOutput, Language } from "../types/contracts";
import type { ByokRequestState } from "../types/state";

export type AiSummaryModuleId = "kundali" | "milan" | "kutumba" | "numerology" | "panchang";
export interface AiSummaryModuleMeta { readonly id: AiSummaryModuleId; readonly title: string; readonly scopeNote: string; }
export const AI_SUMMARY_MODULES: readonly AiSummaryModuleMeta[] = [
  { id: "kundali", title: "Kundali & Chart", scopeNote: "Lagna, planets, houses, active Vimshottari Dasha, and SAV strength." },
  { id: "milan", title: "Marriage Match (Vivaha Milan)", scopeNote: "Ashtakoota, Dashakoota, Rajju/Vedha, Kuja Dosha, and Dasha Sandhi." },
  { id: "kutumba", title: "Family Reading (Kutumba)", scopeNote: "Immediate family links, Sade Sati overlaps, and household rhythms." },
  { id: "numerology", title: "Numerology", scopeNote: "Mulank, Bhagyank, Master Numbers, Kua, Lo Shu planes, and Personal Year." },
  { id: "panchang", title: "Panchang & Muhurta", scopeNote: "Daily five limbs, Kala windows, Tarabala/Chandrabala, and Muhurta slips." },
] as const;

export interface AiModuleContext {
  readonly primaryId: string; readonly clientName: string; readonly birthDateIso: string;
  readonly placeLabel: string; readonly kutumbaCount: number; readonly cursorDateIso: string;
  readonly customPrefix?: string; readonly provider: string; readonly model: string;
}
export interface AiSummariesPageProps {
  readonly activeClient: ActiveClientProfile; readonly chart?: ChartOutput | null;
  readonly cursorDateIso: string; readonly language: Language;
  readonly kutumbaMembers: readonly KutumbaMemberRecord[];
  readonly storage?: StorageLike | null; readonly sessionStorage?: SessionStorageLike | null;
  readonly aiConfigured?: boolean; readonly aiProvider?: LlmProviderId; readonly aiModelId?: string;
  readonly apiKey?: string; readonly endpointUrl?: string; readonly onOpenSettings: () => void;
  readonly onGenerateModule?: (mod: AiSummaryModuleId, prompt: string) => Promise<ByokRequestState>;
}

const HUB_CSS = `
.ty-ais-wrap{display:grid;gap:var(--space-4);min-width:0;font-family:var(--font-sans);color:var(--color-text-primary)}
.ty-ais-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-3);background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding-block:var(--space-4);padding-inline:var(--space-4)}
.ty-ais-title{margin:0;font-size:var(--text-h1);font-weight:700;line-height:var(--leading-tight);color:var(--color-text-primary)}
.ty-ais-sub{margin:0;font-size:var(--text-body-sm);color:var(--color-text-muted);overflow-wrap:anywhere}
.ty-ais-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-4)}
@media (min-width:768px){.ty-ais-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.ty-ais-span{grid-column:1 / -1}}
.ty-ais-block{display:grid;gap:var(--space-2);min-width:0}
.ty-ais-meta{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}
.ty-ais-note{margin:0;font-size:var(--text-caption);color:var(--color-text-muted);overflow-wrap:anywhere}
.ty-ais-badge{display:inline-flex;align-items:center;padding-block:var(--space-1);padding-inline:var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-warning-text);color:var(--color-warning-text);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}
.ty-ais-ok{border-color:var(--color-success-text);color:var(--color-success-text)}
.ty-ais-btn{display:inline-flex;align-items:center;justify-content:center;padding-block:0;padding-inline:var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer}
.ty-ais-btn:hover{border-color:var(--color-border-accent)}
.ty-ais-actions{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
`;

const IDLE: ByokRequestState = { status: "IDLE" };
const PREFIX_KEY_MAP: Readonly<Record<AiSummaryModuleId, AiPromptModuleKey>> = { kundali: "kundali-chart", milan: "marriage-match", kutumba: "family-reading", numerology: "numerology", panchang: "panchang-muhurta" };
export function buildModuleCacheKeyInput(mod: AiSummaryModuleId, ctx: AiModuleContext): AiSummaryCacheKeyInput {
  const sec: Record<AiSummaryModuleId, string> = { kundali: ctx.placeLabel || "natal", milan: "match", kutumba: `members-${ctx.kutumbaCount}`, numerology: ctx.birthDateIso || "dob", panchang: ctx.placeLabel || "daily" };
  const cp = ctx.customPrefix?.trim();
  return { module: mod, primaryId: ctx.primaryId || ctx.clientName || "primary", secondaryId: sec[mod], scoreOrDate: ctx.cursorDateIso, ...(cp ? { customPrefix: cp } : {}), provider: ctx.provider, model: ctx.model };
}
const buildContext = (p: AiSummariesPageProps, provider: LlmProviderId, model: string): AiModuleContext => ({
  primaryId: p.chart?.chartId || p.activeClient.fullName || "primary", clientName: p.activeClient.fullName || "Client",
  birthDateIso: p.activeClient.birthDateIso || "", placeLabel: p.activeClient.placeLabel || "",
  kutumbaCount: p.kutumbaMembers.length, cursorDateIso: p.cursorDateIso, provider, model,
});
const buildModulePrompt = (mod: AiSummaryModuleMeta, p: AiSummariesPageProps): string => {
  const key = PREFIX_KEY_MAP[mod.id];
  const saved = loadCustomPromptPrefixes(p.storage)[key];
  const ctx = { chart: p.chart ?? null, client: p.activeClient, kutumbaMembers: p.kutumbaMembers, language: p.language, activeDate: p.cursorDateIso };
  return buildPrefixedPrompt(key, ctx, p.cursorDateIso, p.language, `${mod.title} — ${mod.scopeNote}`, saved);
};
function ModuleBlock(p: {
  readonly mod: AiSummaryModuleMeta; readonly lang: Language; readonly spanFull: boolean; readonly configured: boolean;
  readonly storage?: StorageLike | null | undefined; readonly providerLabel: string; readonly modelId: string;
  readonly state: ByokRequestState; readonly cached: AiSummaryCacheEntry | null; readonly onGenerate: () => void; readonly onOpenSettings: () => void;
}) {
  const title = translate(`ai.modules.${p.mod.id}`, p.lang);
  return (
    <div className={p.spanFull ? "ty-ais-block ty-ais-span" : "ty-ais-block"} data-ai-module={p.mod.id} data-ai-cache-key={p.cached?.key ?? ""}>
      <div className="ty-ais-meta">
        {p.lang === "en" ? <p className="ty-ais-note">{p.mod.scopeNote}</p> : <span />}
        {!p.configured && !p.cached ? <span className="ty-ais-badge">{translate("ui.aiNotConfiguredShort", p.lang)}</span> : null}
      </div>
      <AiInsightCard moduleId={PREFIX_KEY_MAP[p.mod.id]} title={title} language={p.lang} {...(p.storage !== undefined ? { storage: p.storage } : {})} configured={p.configured} providerLabel={p.providerLabel} modelId={p.modelId} state={p.state} cachedEntry={p.cached} onGenerate={p.onGenerate} onRefresh={p.onGenerate} onOpenSettings={p.onOpenSettings} />
    </div>
  );
}
export async function executeModuleGeneration(
  mod: AiSummaryModuleMeta, props: AiSummariesPageProps, provider: LlmProviderId, modelId: string, endpointUrl: string, fetchFn?: typeof fetch,
): Promise<ByokRequestState> {
  const prompt = buildModulePrompt(mod, props);
  if (props.onGenerateModule) return props.onGenerateModule(mod.id, prompt);
  const byok = getActiveByokConfig(props.storage);
  const activeKey = (props.apiKey ?? byok.apiKey ?? "").trim();
  const activeEndpoint = (endpointUrl || props.endpointUrl || byok.endpoint || byok.endpointUrl || LLM_PROVIDERS[provider].defaultEndpoint).trim();
  const activeModel = (modelId || byok.discoveredModel || byok.modelId || "").trim();
  if (!activeKey && provider !== "ollama") {
    return { status: "FAILURE", error: { code: "NotConfigured", message: "API key not configured for this session." }, recoveryHint: "Open BYOK Settings to enter your key or switch to local Ollama.", failedAtMs: Date.now() };
  }
  return generateLlmInsight(
    { config: { provider, ...(activeModel ? { model: activeModel, discoveredModel: activeModel } : {}), endpointUrl: activeEndpoint, ...(activeKey ? { apiKey: activeKey } : {}) }, userPrompt: prompt, language: props.language },
    fetchFn,
  );
}
const buildChartSig = (p: AiSummariesPageProps): ChartBirthSignature => ({
  birthDateIso: p.activeClient.birthDateIso || p.chart?.input.birthDateIso || "", birthTimeLocal: p.activeClient.birthTimeLocal || p.chart?.input.birthTimeLocal || "",
  latitudeDeg: p.activeClient.latitudeDeg ?? p.chart?.input.latitudeDeg ?? null, longitudeDeg: p.activeClient.longitudeDeg ?? p.chart?.input.longitudeDeg ?? null,
  timezoneOffsetMinutes: p.activeClient.timezoneOffsetMinutes ?? p.chart?.input.timezoneOffsetMinutes ?? 330, ayanamsha: p.chart?.badge.ayanamsha ?? p.chart?.input.ayanamsha ?? "Lahiri",
  tobUnknown: p.activeClient.birthTimeApproximate || Boolean(p.chart?.input.birthTimeApproximate),
});
const readModuleCache = (modId: AiSummaryModuleId, ctx: AiModuleContext, props: AiSummariesPageProps, customPrefix?: string): AiSummaryCacheEntry | null => {
  const base = buildModuleCacheKeyInput(modId, { ...ctx, ...(customPrefix ? { customPrefix } : {}) });
  return readCachedAiSummary(base, props.sessionStorage) ?? readCachedAiSummary({ ...base, chartSignature: buildChartSig(props), language: props.language }, props.sessionStorage);
};
export function AiSummariesPage(props: AiSummariesPageProps) {
  useSyncExternalStore(subscribeByokConfig, getByokRevision, getByokRevision);
  const sharedCacheRev = useSyncExternalStore(subscribeAiSummaryCache, getAiSummaryCacheRevision, getAiSummaryCacheRevision);
  const prefixRev = useSyncExternalStore(subscribeCustomPrefixes, getCustomPrefixRevision, getCustomPrefixRevision);
  const byok = getActiveByokConfig(props.storage), customPrefixes = loadCustomPromptPrefixes(props.storage);
  const provider: LlmProviderId = props.aiProvider ?? byok.provider ?? "gemini", meta = LLM_PROVIDERS[provider];
  const modelId = props.aiModelId ?? byok.discoveredModel ?? byok.modelId ?? meta.defaultModel;
  const endpointUrl = props.endpointUrl ?? byok.endpoint ?? byok.endpointUrl ?? meta.defaultEndpoint;
  const configured = props.aiConfigured ?? isByokConfigured(byok), ctx = buildContext(props, provider, modelId);
  const [states, setStates] = useState<Partial<Record<AiSummaryModuleId, ByokRequestState>>>({});
  const [cacheRev, setCacheRev] = useState(0); const [notice, setNotice] = useState("");
  const runModule = async (mod: AiSummaryModuleMeta): Promise<void> => {
    setStates((prev) => ({ ...prev, [mod.id]: { status: "PROCESSING", progress: "Generating…", startedAtMs: Date.now() } }));
    const res = await executeModuleGeneration(mod, props, provider, modelId, endpointUrl);
    if (res.status === "SUCCESS") { const cp = customPrefixes[PREFIX_KEY_MAP[mod.id]]; writeCachedAiSummary(buildModuleCacheKeyInput(mod.id, { ...ctx, ...(cp ? { customPrefix: cp } : {}) }), res.data.content, props.sessionStorage); notifyAiSummaryCacheUpdated(); setCacheRev((v) => v + 1); }
    setStates((prev) => ({ ...prev, [mod.id]: res }));
  };
  const clearCache = (): void => { setStates({}); notifyAiSummaryCacheUpdated(); setCacheRev((v) => v + 1); setNotice(translate("ui.cacheCleared", props.language, { count: clearAiSummaryCache(props.sessionStorage) })); };
  return (
    <section className="ty-ais-wrap" lang={props.language} aria-label={translate("ai.title", props.language)} data-cache-rev={cacheRev + sharedCacheRev + prefixRev}>
      <style>{HUB_CSS}</style>
      <header className="ty-ais-head"><div><h2 className="ty-ais-title">{translate("ai.title", props.language)}</h2><p className="ty-ais-sub">{translate("ui.aiHubDesc", props.language)}</p></div><div className="ty-ais-actions"><span className={configured ? "ty-ais-badge ty-ais-ok" : "ty-ais-badge"}>{configured ? `${meta.label}${modelId ? ` · ${modelId}` : ""}` : translate("ui.aiNotConfiguredShort", props.language)}</span><button type="button" className="ty-touch-target ty-ais-btn" onClick={clearCache}>{translate("ai.clearCache", props.language)}</button><button type="button" className="ty-touch-target ty-ais-btn" onClick={props.onOpenSettings}>{translate("ai.byokSettings", props.language)}</button></div></header>
      {notice ? <p className="ty-ais-note" role="status">{notice}</p> : null}
      <div className="ty-ais-grid">{AI_SUMMARY_MODULES.map((mod, idx) => <ModuleBlock key={mod.id} mod={mod} lang={props.language} spanFull={idx === 4} configured={configured} storage={props.storage} providerLabel={meta.label} modelId={modelId} state={configured ? (states[mod.id] ?? IDLE) : IDLE} cached={readModuleCache(mod.id, ctx, props, customPrefixes[PREFIX_KEY_MAP[mod.id]])} onGenerate={() => { void runModule(mod); }} onOpenSettings={props.onOpenSettings} />)}</div>
    </section>
  );
}
