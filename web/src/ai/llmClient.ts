/** Opt-in multi-provider LLM client with discovery persistence, 503/429 retry/backoff, and ordered fallback. */
import { DEFAULT_AI_SYSTEM_PROMPT, stripDraftMonologue } from "../ai-prompt-prefixes";
import { getActiveByokConfig, saveByokConfig, type StorageLike } from "../storage/localPrefs";
import type { Language } from "../types/contracts";
import type { ByokError, ByokRequestState } from "../types/state";

export type LlmProviderId = "gemini" | "openai" | "anthropic" | "openrouter" | "ollama";
export type LlmModelMode = "auto" | "manual";
export interface LlmProviderMeta {
  readonly id: LlmProviderId; readonly label: string; readonly defaultModel: string;
  readonly defaultEndpoint: string; readonly requiresApiKey: boolean;
}
export const LLM_PROVIDERS: Record<LlmProviderId, LlmProviderMeta> = {
  gemini: { id: "gemini", label: "Gemini", defaultModel: "", defaultEndpoint: "https://generativelanguage.googleapis.com/v1beta", requiresApiKey: true },
  openai: { id: "openai", label: "OpenAI", defaultModel: "", defaultEndpoint: "https://api.openai.com/v1", requiresApiKey: true },
  anthropic: { id: "anthropic", label: "Anthropic (Claude)", defaultModel: "", defaultEndpoint: "https://api.anthropic.com/v1", requiresApiKey: true },
  openrouter: { id: "openrouter", label: "OpenRouter / Compatible", defaultModel: "", defaultEndpoint: "https://openrouter.ai/api/v1", requiresApiKey: true },
  ollama: { id: "ollama", label: "Ollama (Local)", defaultModel: "", defaultEndpoint: "http://localhost:11434", requiresApiKey: false },
};
export interface LlmClientConfig {
  readonly provider: LlmProviderId; readonly modelMode?: LlmModelMode; readonly model?: string;
  readonly discoveredModel?: string; readonly discoveredModels?: readonly string[];
  readonly endpointUrl?: string; readonly apiKey?: string; readonly timeoutMs?: number;
  readonly maxTokens?: number; readonly storage?: StorageLike | null;
}
export interface DiscoveredModelsResult {
  readonly provider: LlmProviderId; readonly models: readonly string[];
  readonly selectedModel: string; readonly source: "discovered" | "fallback";
}
export interface LlmGenerateRequest {
  readonly config: LlmClientConfig; readonly systemPrompt?: string; readonly userPrompt: string;
  readonly requestId?: string; readonly language?: Language; readonly signal?: AbortSignal;
  readonly delayFn?: (ms: number, signal?: AbortSignal) => Promise<void>; readonly randomFn?: () => number;
}
export const HIGH_DEMAND_ERROR_KEY = "ai.highDemandNotice" as const, RATE_LIMIT_ERROR_KEY = "ai.rateLimitNotice" as const, MAX_RETRIES_PER_MODEL = 2;
const DEFAULT_TIMEOUT_MS = 20_000, DEFAULT_MAX_TOKENS = 1_200, HARD_MAX_TOKENS = 4_096, MAX_ERROR_LEN = 240, RETRY_BASE_DELAYS_MS = [1_500, 3_500] as const;
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const NOT_CONFIGURED_HINT = "Update your API key or LLM/Ollama endpoint in BYOK settings.", HIGH_DEMAND_HINT = "All permitted models are temporarily busy. Retry shortly; your API key remains configured.", RATE_LIMIT_HINT = "Wait 60 seconds, lower request frequency, or review your provider quota.";
const EXCLUDED_MODEL_RE = /(embed|whisper|tts|dall-e|audio|realtime|moderation|image|transcrib|rerank)/i, HIGH_DEMAND_RE = /\b503\b|high demand|temporarily unavailable|UNAVAILABLE/i;
const META_LINE_RE = /^\s*(?:#+\s*)?(?:\*{0,2})(?:OUTPUT RULE|LANGUAGE LOCK|Module|Draft\s*\d+|Input Data|Structured Consultation JSON|Treat everything inside the JSON)\b[^\n]*$/i;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const fail = (code: ByokError["code"], message: string, recoveryHint: string): ByokRequestState => ({ status: "FAILURE", error: { code, message }, recoveryHint, failedAtMs: Date.now() });
/** Strips `<think>` blocks, `Draft 1 / Draft 2` monologue, input headers, and echoed prompt rules from AI output. */
export function sanitizeAiSummaryOutput(raw: string): string {
  const base = stripDraftMonologue(raw);
  const lines = base.split("\n").filter((ln) => !META_LINE_RE.test(ln));
  return lines.join("\n").replace(/^(?:\*{0,2})(?:Final(?:\s+(?:Summary|Output|Response|Answer))?|Summary)\s*(?:\*{0,2})\s*:\s*\n?/i, "").replace(/^\s*Input Data\s*:[^\n]*\n*/i, "").replace(/\n{3,}/g, "\n\n").trim();
}
const redactSecret = (text: string, secret?: string): string => {
  const key = (secret ?? "").trim();
  return (key.length >= 4 ? text.split(key).join("[redacted]") : text).replace(/\s+/g, " ").trim().slice(0, MAX_ERROR_LEN);
};
const clampTokens = (v?: number): number => typeof v !== "number" || !Number.isFinite(v) || v < 1 ? DEFAULT_MAX_TOKENS : Math.min(Math.trunc(v), HARD_MAX_TOKENS);
const emptyDiscovery = (provider: LlmProviderId): DiscoveredModelsResult => ({ provider, models: [], selectedModel: "", source: "fallback" });
const makeAbortError = (): Error => Object.assign(new Error("Aborted"), { name: "AbortError" });
const computeRetryDelayMs = (idx: number, rand: () => number): number =>
  Math.round((RETRY_BASE_DELAYS_MS[Math.min(idx, RETRY_BASE_DELAYS_MS.length - 1)] ?? 3_500) * (0.7 + Math.max(0, Math.min(1, rand())) * 0.25));
const uniqueModels = (list: readonly string[], primary?: string): string[] => {
  const clean = list.map((m) => m.trim()).filter(Boolean), head = (primary ?? "").trim();
  return [...new Set(head && !clean.includes(head) ? [head, ...clean] : clean)];
};
export function resolveByokErrorKey(state: ByokRequestState): typeof HIGH_DEMAND_ERROR_KEY | typeof RATE_LIMIT_ERROR_KEY | null {
  if (state.status !== "FAILURE") return null;
  if (state.error.code === "RateLimited" || /\b429\b/.test(state.error.message)) return RATE_LIMIT_ERROR_KEY;
  return HIGH_DEMAND_RE.test(state.error.message) ? HIGH_DEMAND_ERROR_KEY : null;
}
function defaultDelay(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(makeAbortError());
  return new Promise((resolve, reject) => {
    const onAbort = (): void => { clearTimeout(timer); reject(makeAbortError()); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
function persistDiscoveredList(config: LlmClientConfig, models: readonly string[], activeModel: string, onlyIfExisting = false): void {
  if (config.storage === null || models.length === 0) return;
  const ex = getActiveByokConfig(config.storage), same = ex.provider === config.provider;
  if (onlyIfExisting && !(same && ex.enabled)) return;
  const ep = (same ? ex.endpoint ?? ex.endpointUrl : undefined) ?? config.endpointUrl;
  const key = same && ex.persistLocally ? ex.apiKey : undefined;
  saveByokConfig({
    enabled: same ? ex.enabled : false, persistLocally: same ? ex.persistLocally : false, isValidated: same ? ex.isValidated === true : false,
    provider: config.provider, providerLabel: same && ex.providerLabel ? ex.providerLabel : LLM_PROVIDERS[config.provider].label,
    discoveredModel: activeModel, modelId: activeModel, discoveredModels: [...models],
    ...(ep ? { endpoint: ep, endpointUrl: ep } : {}), ...(key ? { apiKey: key } : {}),
  }, config.storage);
}
export function resolveEndpointUrl(config: LlmClientConfig): string | null {
  const raw = (config.endpointUrl ?? "").trim() || LLM_PROVIDERS[config.provider].defaultEndpoint;
  try {
    const p = new URL(raw), isHttps = p.protocol === "https:", isLocal = p.protocol === "http:" && LOOPBACK_HOSTS.has(p.hostname);
    if (!isHttps && !isLocal) return null;
    if (isLocal && config.provider !== "ollama" && config.provider !== "openrouter") return null;
    return `${p.origin}${p.pathname.replace(/\/+$/, "")}`;
  } catch { return null; }
}
export const isProviderConfigured = (c: LlmClientConfig | null | undefined): boolean =>
  Boolean(c && resolveEndpointUrl(c) && (LLM_PROVIDERS[c.provider].requiresApiKey ? (c.apiKey ?? "").trim().length > 0 : true));
function buildModelsRequest(provider: LlmProviderId, endpoint: string, key: string): { readonly url: string; readonly headers: Record<string, string> } {
  if (provider === "gemini") return { url: `${endpoint}/models`, headers: { "x-goog-api-key": key } };
  if (provider === "anthropic") return { url: `${endpoint}/models`, headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } };
  if (provider === "ollama") return { url: `${endpoint}/api/tags`, headers: key ? { authorization: `Bearer ${key}` } : {} };
  return { url: `${endpoint}/models`, headers: key ? { authorization: `Bearer ${key}` } : {} };
}
function extractModelIds(provider: LlmProviderId, payload: unknown): string[] {
  if (!isRecord(payload)) return [];
  const list = provider === "gemini" || provider === "ollama" ? payload["models"] : payload["data"];
  if (!Array.isArray(list)) return [];
  return list.flatMap((m) => {
    if (!isRecord(m)) return [];
    if (provider === "gemini") {
      if (Array.isArray(m["supportedGenerationMethods"]) && !m["supportedGenerationMethods"].includes("generateContent")) return [];
      const id = typeof m["name"] === "string" ? m["name"].replace(/^models\//, "").trim() : "";
      return id && !EXCLUDED_MODEL_RE.test(id) ? [id] : [];
    }
    const raw = provider === "ollama" ? (typeof m["name"] === "string" ? m["name"] : typeof m["model"] === "string" ? m["model"] : "") : (typeof m["id"] === "string" ? m["id"] : "");
    const clean = raw.trim();
    return clean && !EXCLUDED_MODEL_RE.test(clean) ? [clean] : [];
  });
}
function bindTimeoutSignal(timeoutMs: number, external?: AbortSignal): { readonly signal: AbortSignal; readonly cleanup: () => void } {
  const controller = new AbortController(), onAbort = (): void => controller.abort();
  if (external?.aborted) controller.abort(); else external?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), Math.max(10, timeoutMs));
  return { signal: controller.signal, cleanup: (): void => { clearTimeout(timer); external?.removeEventListener("abort", onAbort); } };
}
async function readErrorDetail(res: Response, apiKey?: string): Promise<string> {
  try {
    const raw = (await res.text()).trim();
    if (!raw) return "";
    try {
      const p: unknown = JSON.parse(raw);
      if (isRecord(p)) {
        const e = p["error"], msg = isRecord(e) && typeof e["message"] === "string" ? e["message"] : typeof e === "string" ? e : typeof p["message"] === "string" ? p["message"] : "";
        if (msg) return redactSecret(msg, apiKey);
      }
    } catch { /* Plain-text error body. */ }
    return redactSecret(raw, apiKey);
  } catch { return ""; }
}
async function mapHttpError(res: Response, provider: LlmProviderId, apiKey?: string): Promise<ByokRequestState> {
  const label = LLM_PROVIDERS[provider].label, detail = await readErrorDetail(res, apiKey), suffix = detail ? ` ${detail}` : "";
  if (res.status === 401 || res.status === 403) return fail("AuthRejected", `${label} rejected credentials (HTTP ${res.status}).${suffix}`, NOT_CONFIGURED_HINT);
  if (res.status === 429) return fail("RateLimited", `HTTP 429 rate limit reached on ${label}.${suffix}`, RATE_LIMIT_HINT);
  return res.status === 503 ? fail("NetworkFailed", `HTTP 503 UNAVAILABLE: ${label} is temporarily experiencing high demand.${suffix}`, HIGH_DEMAND_HINT) : fail("NetworkFailed", `${label} returned HTTP ${res.status}.${suffix}`, "Verify the endpoint URL, model availability, or retry shortly.");
}
function handleCaughtError(err: unknown, timedOut: boolean, apiKey?: string): ByokRequestState {
  if (timedOut || (err instanceof Error && err.name === "AbortError")) return fail("Aborted", "LLM request timed out or was cancelled.", "Check endpoint responsiveness or retry in a moment.");
  const d = err instanceof Error && err.message ? redactSecret(err.message, apiKey) : "";
  return fail("NetworkFailed", d ? `Network request failed: ${d}` : "Network request to LLM endpoint failed.", "Check network connectivity, CORS policy, or endpoint availability.");
}
async function fetchModelsResult(config: LlmClientConfig, endpoint: string, fetchFn: typeof fetch, timeoutMs: number): Promise<{ readonly models: string[] } | { readonly error: ByokRequestState }> {
  const spec = buildModelsRequest(config.provider, endpoint, (config.apiKey ?? "").trim());
  const { signal, cleanup } = bindTimeoutSignal(timeoutMs);
  try {
    const res = await fetchFn(spec.url, { method: "GET", headers: spec.headers, signal });
    if (!res.ok) return { error: await mapHttpError(res, config.provider, config.apiKey) };
    const models = uniqueModels(extractModelIds(config.provider, await res.json()));
    if (!models.length) return { error: fail("NetworkFailed", `No allowed text/chat models found at ${LLM_PROVIDERS[config.provider].label}.`, "Verify the endpoint URL supports text generation models.") };
    persistDiscoveredList(config, models, models[0] ?? "");
    return { models };
  } catch (err) { return { error: handleCaughtError(err, signal.aborted, config.apiKey) }; } finally { cleanup(); }
}
export async function discoverAvailableModels(config: LlmClientConfig, fetchFn: typeof fetch = fetch): Promise<DiscoveredModelsResult> {
  const endpoint = resolveEndpointUrl(config);
  if (!endpoint || !isProviderConfigured(config)) return emptyDiscovery(config.provider);
  const res = await fetchModelsResult(config, endpoint, fetchFn, config.timeoutMs ?? 8_000);
  return "error" in res ? emptyDiscovery(config.provider) : { provider: config.provider, models: res.models, selectedModel: res.models[0] ?? "", source: "discovered" };
}
async function resolveCandidateModels(config: LlmClientConfig, endpoint: string, fetchFn: typeof fetch): Promise<{ readonly models: string[]; readonly discovered: boolean } | { readonly error: ByokRequestState }> {
  const explicit = (config.model ?? config.discoveredModel ?? "").trim();
  if (config.discoveredModels?.length) return { models: uniqueModels(config.discoveredModels, explicit), discovered: false };
  const stored = config.storage === null ? null : getActiveByokConfig(config.storage);
  if (stored?.provider === config.provider && stored.discoveredModels?.length) return { models: uniqueModels(stored.discoveredModels, explicit), discovered: false };
  if (explicit) return { models: [explicit], discovered: false };
  const res = await fetchModelsResult(config, endpoint, fetchFn, config.timeoutMs ?? 8_000);
  return "error" in res ? res : { models: res.models, discovered: true };
}
export async function resolveBestModel(config: LlmClientConfig, fetchFn: typeof fetch = fetch): Promise<string> {
  return (config.model ?? config.discoveredModel ?? "").trim() || (await discoverAvailableModels(config, fetchFn)).selectedModel;
}
function buildProviderRequest(config: LlmClientConfig, endpoint: string, model: string, sys: string, user: string, maxTokens: number): { readonly url: string; readonly headers: Record<string, string>; readonly body: string } {
  const key = (config.apiKey ?? "").trim(), h: Record<string, string> = { "content-type": "application/json" };
  if (config.provider === "gemini") return { url: `${endpoint}/models/${encodeURIComponent(model)}:generateContent`, headers: { ...h, "x-goog-api-key": key }, body: JSON.stringify({ ...(sys ? { systemInstruction: { parts: [{ text: sys }] } } : {}), contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: { maxOutputTokens: maxTokens } }) };
  if (config.provider === "anthropic") return { url: `${endpoint}/messages`, headers: { ...h, "x-api-key": key, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model, max_tokens: maxTokens, ...(sys ? { system: sys } : {}), messages: [{ role: "user", content: user }] }) };
  const messages = [...(sys ? [{ role: "system", content: sys }] : []), { role: "user", content: user }];
  if (config.provider === "ollama") return { url: `${endpoint}/api/chat`, headers: key ? { ...h, authorization: `Bearer ${key}` } : h, body: JSON.stringify({ model, stream: false, options: { num_predict: maxTokens }, messages }) };
  return { url: `${endpoint}/chat/completions`, headers: { ...h, authorization: `Bearer ${key}` }, body: JSON.stringify({ model, max_tokens: maxTokens, messages }) };
}
function extractTextFromJson(provider: LlmProviderId, p: unknown): string | null {
  if (!isRecord(p)) return null;
  if (provider === "gemini") {
    const f = Array.isArray(p["candidates"]) ? p["candidates"][0] : null, parts = isRecord(f) && isRecord(f["content"]) ? f["content"]["parts"] : null;
    return Array.isArray(parts) ? parts.map((x) => (isRecord(x) && typeof x["text"] === "string" ? x["text"] : "")).join("").trim() || null : null;
  }
  if (provider === "anthropic") return Array.isArray(p["content"]) ? p["content"].map((x) => (isRecord(x) && typeof x["text"] === "string" ? x["text"] : "")).join("").trim() || null : null;
  if (provider === "ollama") return isRecord(p["message"]) && typeof p["message"]["content"] === "string" ? p["message"]["content"].trim() || null : null;
  const first = Array.isArray(p["choices"]) ? p["choices"][0] : null;
  return isRecord(first) && isRecord(first["message"]) && typeof first["message"]["content"] === "string" ? first["message"]["content"].trim() || null : null;
}
async function attemptModelWithRetries(req: LlmGenerateRequest, endpoint: string, model: string, fetchFn: typeof fetch): Promise<{ readonly state: ByokRequestState; readonly httpStatus?: number }> {
  const spec = buildProviderRequest(req.config, endpoint, model, (req.systemPrompt ?? DEFAULT_AI_SYSTEM_PROMPT).trim(), req.userPrompt, clampTokens(req.config.maxTokens));
  const delayFn = req.delayFn ?? defaultDelay, randomFn = req.randomFn ?? Math.random;
  for (let i = 0; i <= MAX_RETRIES_PER_MODEL; i += 1) {
    if (req.signal?.aborted) return { state: handleCaughtError(undefined, true, req.config.apiKey) };
    const { signal, cleanup } = bindTimeoutSignal(req.config.timeoutMs ?? DEFAULT_TIMEOUT_MS, req.signal);
    try {
      const res = await fetchFn(spec.url, { method: "POST", headers: spec.headers, body: spec.body, signal });
      if (res.ok) {
        const rawText = extractTextFromJson(req.config.provider, await res.json()), content = rawText ? (sanitizeAiSummaryOutput(rawText) || stripDraftMonologue(rawText)) : null;
        return content ? { state: { status: "SUCCESS", data: { requestId: req.requestId ?? `ai-${Date.now()}`, language: req.language ?? "en", modelId: model, content, receivedAtIso: new Date().toISOString() }, completedAtMs: Date.now() } }
          : { state: fail("NetworkFailed", "Provider returned an unexpected or empty response schema.", "Verify the provider endpoint supports chat generation.") };
      }
      const mapped = await mapHttpError(res, req.config.provider, req.config.apiKey);
      if ((res.status === 503 || res.status === 429) && i < MAX_RETRIES_PER_MODEL) {
        cleanup();
        try { await delayFn(computeRetryDelayMs(i, randomFn), req.signal); } catch (err) { return { state: handleCaughtError(err, Boolean(req.signal?.aborted), req.config.apiKey) }; }
        continue;
      }
      return { state: mapped, httpStatus: res.status };
    } catch (err) { return { state: handleCaughtError(err, signal.aborted, req.config.apiKey) }; } finally { cleanup(); }
  }
  return { state: fail("NetworkFailed", `HTTP 503 UNAVAILABLE: ${LLM_PROVIDERS[req.config.provider].label} is temporarily experiencing high demand.`, HIGH_DEMAND_HINT), httpStatus: 503 };
}
export async function generateLlmInsight(req: LlmGenerateRequest, fetchFn: typeof fetch = fetch): Promise<ByokRequestState> {
  const endpoint = resolveEndpointUrl(req.config);
  if (!endpoint || !isProviderConfigured(req.config)) return fail("NotConfigured", "No API key or valid LLM/Ollama endpoint configured.", NOT_CONFIGURED_HINT);
  const resolved = await resolveCandidateModels(req.config, endpoint, fetchFn); if ("error" in resolved) return resolved.error;
  const candidates = [...resolved.models], initialModel = candidates[0] ?? ""; let lazyDiscovered = resolved.discovered;
  for (let idx = 0; idx < candidates.length; idx += 1) {
    const model = candidates[idx]; if (!model) continue;
    const result = await attemptModelWithRetries(req, endpoint, model, fetchFn);
    if (result.state.status === "SUCCESS") { if (model !== initialModel) persistDiscoveredList(req.config, candidates, model, true); return result.state; }
    if (result.httpStatus !== 503) return result.state;
    if (idx === candidates.length - 1 && candidates.length === 1 && !lazyDiscovered && !req.signal?.aborted) {
      lazyDiscovered = true; for (const next of (await discoverAvailableModels(req.config, fetchFn)).models) if (!candidates.includes(next)) candidates.push(next);
    }
  }
  return fail("NetworkFailed", `HTTP 503 UNAVAILABLE: All permitted ${LLM_PROVIDERS[req.config.provider].label} models are temporarily experiencing high demand.`, HIGH_DEMAND_HINT);
}
export async function validateLlmConfig(config: LlmClientConfig, fetchFn: typeof fetch = fetch): Promise<ByokRequestState> {
  const endpoint = resolveEndpointUrl(config);
  if (!endpoint || !isProviderConfigured(config)) return fail("NotConfigured", "No API key or valid LLM/Ollama endpoint configured.", NOT_CONFIGURED_HINT);
  const res = await fetchModelsResult(config, endpoint, fetchFn, config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  if ("error" in res) return res.error;
  const modelId = res.models[0] ?? "";
  return { status: "SUCCESS", data: { requestId: `val-${Date.now()}`, language: "en", modelId, content: `${LLM_PROVIDERS[config.provider].label} ready (${res.models.length} model(s) allowed).`, receivedAtIso: new Date().toISOString() }, completedAtMs: Date.now() };
}