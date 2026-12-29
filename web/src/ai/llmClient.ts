/** Opt-in "whatever the API allows" multi-provider LLM client. Zero hardcoded model lists, zero telemetry. */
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
  readonly discoveredModel?: string; readonly endpointUrl?: string; readonly apiKey?: string;
  readonly timeoutMs?: number; readonly maxTokens?: number;
}
export interface DiscoveredModelsResult {
  readonly provider: LlmProviderId; readonly models: readonly string[];
  readonly selectedModel: string; readonly source: "discovered" | "fallback";
}
export interface LlmGenerateRequest {
  readonly config: LlmClientConfig; readonly systemPrompt?: string; readonly userPrompt: string;
  readonly requestId?: string; readonly language?: Language; readonly signal?: AbortSignal;
}

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_TOKENS = 1_200;
const HARD_MAX_TOKENS = 4_096;
const MAX_ERROR_LEN = 240;
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const NOT_CONFIGURED_HINT = "Update your API key or LLM/Ollama endpoint in BYOK settings.";
const EXCLUDED_MODEL_RE = /(embed|whisper|tts|dall-e|audio|realtime|moderation|image|transcrib|rerank)/i;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const fail = (code: ByokError["code"], message: string, recoveryHint: string): ByokRequestState => ({
  status: "FAILURE", error: { code, message }, recoveryHint, failedAtMs: Date.now(),
});
const redactSecret = (text: string, secret?: string): string => {
  const key = (secret ?? "").trim();
  const clean = key.length >= 4 ? text.split(key).join("[redacted]") : text;
  return clean.replace(/\s+/g, " ").trim().slice(0, MAX_ERROR_LEN);
};
const clampTokens = (value?: number): number =>
  typeof value !== "number" || !Number.isFinite(value) || value < 1 ? DEFAULT_MAX_TOKENS : Math.min(Math.trunc(value), HARD_MAX_TOKENS);
const emptyDiscovery = (provider: LlmProviderId): DiscoveredModelsResult => ({
  provider, models: [], selectedModel: "", source: "fallback",
});

/** Validates HTTPS endpoints globally and loopback HTTP endpoints for local Ollama/proxies. */
export function resolveEndpointUrl(config: LlmClientConfig): string | null {
  const raw = (config.endpointUrl ?? "").trim() || LLM_PROVIDERS[config.provider].defaultEndpoint;
  try {
    const parsed = new URL(raw);
    const isHttps = parsed.protocol === "https:";
    const isLocalHttp = parsed.protocol === "http:" && LOOPBACK_HOSTS.has(parsed.hostname);
    if (!isHttps && !isLocalHttp) return null;
    if (isLocalHttp && config.provider !== "ollama" && config.provider !== "openrouter") return null;
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch { return null; }
}
/** Checks whether the selected provider has enough config to execute an opt-in request. */
export function isProviderConfigured(config: LlmClientConfig | null | undefined): boolean {
  if (!config || !resolveEndpointUrl(config)) return false;
  return LLM_PROVIDERS[config.provider].requiresApiKey ? (config.apiKey ?? "").trim().length > 0 : true;
}
function buildModelsRequest(provider: LlmProviderId, endpoint: string, key: string): { readonly url: string; readonly headers: Record<string, string> } {
  if (provider === "gemini") return { url: `${endpoint}/models`, headers: { "x-goog-api-key": key } };
  if (provider === "anthropic") return { url: `${endpoint}/models`, headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } };
  if (provider === "ollama") return { url: `${endpoint}/api/tags`, headers: key ? { authorization: `Bearer ${key}` } : {} };
  return { url: `${endpoint}/models`, headers: key ? { authorization: `Bearer ${key}` } : {} };
}
function extractModelIds(provider: LlmProviderId, payload: unknown): string[] {
  if (!isRecord(payload)) return [];
  if (provider === "gemini" && Array.isArray(payload["models"])) {
    return payload["models"].flatMap((m) => {
      if (!isRecord(m) || typeof m["name"] !== "string") return [];
      const methods = m["supportedGenerationMethods"];
      if (Array.isArray(methods) && !methods.includes("generateContent")) return [];
      const id = m["name"].replace(/^models\//, "").trim();
      return id && !EXCLUDED_MODEL_RE.test(id) ? [id] : [];
    });
  }
  if (provider === "ollama" && Array.isArray(payload["models"])) {
    return payload["models"].flatMap((m) => {
      const id = isRecord(m) ? (typeof m["name"] === "string" ? m["name"] : typeof m["model"] === "string" ? m["model"] : "") : "";
      const clean = id.trim();
      return clean && !EXCLUDED_MODEL_RE.test(clean) ? [clean] : [];
    });
  }
  if (!Array.isArray(payload["data"])) return [];
  return payload["data"].flatMap((m) => {
    const id = isRecord(m) && typeof m["id"] === "string" ? m["id"].trim() : "";
    return id && !EXCLUDED_MODEL_RE.test(id) ? [id] : [];
  });
}
function bindTimeoutSignal(timeoutMs: number, external?: AbortSignal): { readonly signal: AbortSignal; readonly cleanup: () => void } {
  const controller = new AbortController();
  const onExternalAbort = (): void => controller.abort();
  if (external?.aborted) controller.abort();
  else external?.addEventListener("abort", onExternalAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), Math.max(10, timeoutMs));
  return { signal: controller.signal, cleanup: (): void => { clearTimeout(timer); external?.removeEventListener("abort", onExternalAbort); } };
}
async function readErrorDetail(res: Response, apiKey?: string): Promise<string> {
  try {
    const raw = (await res.text()).trim();
    if (!raw) return "";
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed)) {
        const err = parsed["error"];
        const msg = isRecord(err) && typeof err["message"] === "string" ? err["message"]
          : typeof err === "string" ? err : typeof parsed["message"] === "string" ? parsed["message"] : "";
        if (msg) return redactSecret(msg, apiKey);
      }
    } catch { /* Plain-text error body. */ }
    return redactSecret(raw, apiKey);
  } catch { return ""; }
}
async function mapHttpError(res: Response, provider: LlmProviderId, apiKey?: string): Promise<ByokRequestState> {
  const label = LLM_PROVIDERS[provider].label;
  const detail = await readErrorDetail(res, apiKey);
  const suffix = detail ? ` ${detail}` : "";
  if (res.status === 401 || res.status === 403) return fail("AuthRejected", `${label} rejected credentials (HTTP ${res.status}).${suffix}`, NOT_CONFIGURED_HINT);
  if (res.status === 429) return fail("RateLimited", `HTTP 429 rate limit reached on ${label}.${suffix}`, "Wait 60 seconds, lower request frequency, or review your provider quota.");
  return fail("NetworkFailed", `${label} returned HTTP ${res.status}.${suffix}`, "Verify the endpoint URL, model availability, or retry shortly.");
}
function handleCaughtError(err: unknown, timedOut: boolean, apiKey?: string): ByokRequestState {
  if (timedOut || (err instanceof Error && err.name === "AbortError")) {
    return fail("Aborted", "LLM request timed out or was cancelled.", "Check endpoint responsiveness or retry in a moment.");
  }
  const detail = err instanceof Error && err.message ? redactSecret(err.message, apiKey) : "";
  return fail("NetworkFailed", detail ? `Network request failed: ${detail}` : "Network request to LLM endpoint failed.", "Check network connectivity, CORS policy, or endpoint availability.");
}
/** Queries `/v1beta/models`, `/v1/models`, or `/api/tags` and returns whatever text/chat model the API allows. */
export async function discoverAvailableModels(config: LlmClientConfig, fetchFn: typeof fetch = fetch): Promise<DiscoveredModelsResult> {
  const endpoint = resolveEndpointUrl(config);
  if (!endpoint || !isProviderConfigured(config)) return emptyDiscovery(config.provider);
  const spec = buildModelsRequest(config.provider, endpoint, (config.apiKey ?? "").trim());
  const { signal, cleanup } = bindTimeoutSignal(config.timeoutMs ?? 8_000);
  try {
    const res = await fetchFn(spec.url, { method: "GET", headers: spec.headers, signal });
    if (!res.ok) return emptyDiscovery(config.provider);
    const models = [...new Set(extractModelIds(config.provider, await res.json()))];
    return models.length === 0 ? emptyDiscovery(config.provider) : { provider: config.provider, models, selectedModel: models[0] ?? "", source: "discovered" };
  } catch { return emptyDiscovery(config.provider); }
  finally { cleanup(); }
}
async function resolveModelOrError(config: LlmClientConfig, endpoint: string, fetchFn: typeof fetch): Promise<{ readonly model: string } | { readonly error: ByokRequestState }> {
  const explicit = (config.model ?? config.discoveredModel ?? "").trim();
  if (explicit) return { model: explicit };
  const spec = buildModelsRequest(config.provider, endpoint, (config.apiKey ?? "").trim());
  const { signal, cleanup } = bindTimeoutSignal(config.timeoutMs ?? 8_000);
  try {
    const res = await fetchFn(spec.url, { method: "GET", headers: spec.headers, signal });
    if (!res.ok) return { error: await mapHttpError(res, config.provider, config.apiKey) };
    const model = [...new Set(extractModelIds(config.provider, await res.json()))][0] ?? "";
    return model ? { model } : { error: fail("NetworkFailed", `No text/chat model returned by ${LLM_PROVIDERS[config.provider].label}.`, "Verify the endpoint URL or re-validate your BYOK settings.") };
  } catch (err) { return { error: handleCaughtError(err, signal.aborted, config.apiKey) }; }
  finally { cleanup(); }
}
/** Resolves an allowed model dynamically from explicit/discovered config or the provider's listing endpoint. */
export async function resolveBestModel(config: LlmClientConfig, fetchFn: typeof fetch = fetch): Promise<string> {
  const explicit = (config.model ?? config.discoveredModel ?? "").trim();
  return explicit || (await discoverAvailableModels(config, fetchFn)).selectedModel;
}
function buildProviderRequest(
  config: LlmClientConfig, endpoint: string, model: string, systemPrompt: string, userPrompt: string, maxTokens: number,
): { readonly url: string; readonly headers: Record<string, string>; readonly body: string } {
  const key = (config.apiKey ?? "").trim();
  const baseHeaders: Record<string, string> = { "content-type": "application/json" };
  if (config.provider === "gemini") {
    return {
      url: `${endpoint}/models/${encodeURIComponent(model)}:generateContent`,
      headers: { ...baseHeaders, "x-goog-api-key": key },
      body: JSON.stringify({ ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}), contents: [{ role: "user", parts: [{ text: userPrompt }] }], generationConfig: { maxOutputTokens: maxTokens } }),
    };
  }
  if (config.provider === "anthropic") {
    return { url: `${endpoint}/messages`, headers: { ...baseHeaders, "x-api-key": key, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model, max_tokens: maxTokens, ...(systemPrompt ? { system: systemPrompt } : {}), messages: [{ role: "user", content: userPrompt }] }) };
  }
  const messages = [...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []), { role: "user", content: userPrompt }];
  if (config.provider === "ollama") {
    return { url: `${endpoint}/api/chat`, headers: key ? { ...baseHeaders, authorization: `Bearer ${key}` } : baseHeaders, body: JSON.stringify({ model, stream: false, options: { num_predict: maxTokens }, messages }) };
  }
  return { url: `${endpoint}/chat/completions`, headers: { ...baseHeaders, authorization: `Bearer ${key}` }, body: JSON.stringify({ model, max_tokens: maxTokens, messages }) };
}
function extractTextFromJson(provider: LlmProviderId, payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  if (provider === "gemini") {
    const f = Array.isArray(payload["candidates"]) ? payload["candidates"][0] : null;
    const parts = isRecord(f) && isRecord(f["content"]) ? f["content"]["parts"] : null;
    return Array.isArray(parts) ? parts.map((p) => (isRecord(p) && typeof p["text"] === "string" ? p["text"] : "")).join("").trim() || null : null;
  }
  if (provider === "anthropic") {
    const b = payload["content"];
    return Array.isArray(b) ? b.map((x) => (isRecord(x) && typeof x["text"] === "string" ? x["text"] : "")).join("").trim() || null : null;
  }
  if (provider === "ollama") {
    const m = payload["message"];
    return isRecord(m) && typeof m["content"] === "string" ? m["content"].trim() || null : null;
  }
  const first = Array.isArray(payload["choices"]) ? payload["choices"][0] : null;
  const msg = isRecord(first) ? first["message"] : null;
  return isRecord(msg) && typeof msg["content"] === "string" ? msg["content"].trim() || null : null;
}
/** Sends an opt-in generation request using the discovered model directly and reporting real API/network errors. */
export async function generateLlmInsight(req: LlmGenerateRequest, fetchFn: typeof fetch = fetch): Promise<ByokRequestState> {
  const endpoint = resolveEndpointUrl(req.config);
  if (!endpoint || !isProviderConfigured(req.config)) {
    return fail("NotConfigured", "No API key or valid LLM/Ollama endpoint configured.", NOT_CONFIGURED_HINT);
  }
  const resolved = await resolveModelOrError(req.config, endpoint, fetchFn);
  if ("error" in resolved) return resolved.error;
  const spec = buildProviderRequest(req.config, endpoint, resolved.model, (req.systemPrompt ?? "").trim(), req.userPrompt, clampTokens(req.config.maxTokens));
  const { signal, cleanup } = bindTimeoutSignal(req.config.timeoutMs ?? DEFAULT_TIMEOUT_MS, req.signal);
  try {
    const res = await fetchFn(spec.url, { method: "POST", headers: spec.headers, body: spec.body, signal });
    if (!res.ok) return await mapHttpError(res, req.config.provider, req.config.apiKey);
    const content = extractTextFromJson(req.config.provider, await res.json());
    if (!content) return fail("NetworkFailed", "Provider returned an unexpected or empty response schema.", "Verify the provider endpoint supports chat generation.");
    return { status: "SUCCESS", data: { requestId: req.requestId ?? `ai-${Date.now()}`, language: req.language ?? "en", modelId: resolved.model, content, receivedAtIso: new Date().toISOString() }, completedAtMs: Date.now() };
  } catch (err) { return handleCaughtError(err, signal.aborted, req.config.apiKey); }
  finally { cleanup(); }
}
/** Validates credentials by querying `/v1beta/models`, `/v1/models`, or `/api/tags` and selecting an allowed model. */
export async function validateLlmConfig(config: LlmClientConfig, fetchFn: typeof fetch = fetch): Promise<ByokRequestState> {
  const endpoint = resolveEndpointUrl(config);
  if (!endpoint || !isProviderConfigured(config)) {
    return fail("NotConfigured", "No API key or valid LLM/Ollama endpoint configured.", NOT_CONFIGURED_HINT);
  }
  const spec = buildModelsRequest(config.provider, endpoint, (config.apiKey ?? "").trim());
  const { signal, cleanup } = bindTimeoutSignal(config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetchFn(spec.url, { method: "GET", headers: spec.headers, signal });
    if (!res.ok) return await mapHttpError(res, config.provider, config.apiKey);
    const models = [...new Set(extractModelIds(config.provider, await res.json()))];
    const modelId = models[0];
    if (!modelId) return fail("NetworkFailed", `No allowed text/chat models found at ${LLM_PROVIDERS[config.provider].label}.`, "Verify the endpoint URL supports text generation models.");
    return { status: "SUCCESS", data: { requestId: `val-${Date.now()}`, language: "en", modelId, content: `${LLM_PROVIDERS[config.provider].label} ready (${models.length} model(s) allowed).`, receivedAtIso: new Date().toISOString() }, completedAtMs: Date.now() };
  } catch (err) { return handleCaughtError(err, signal.aborted, config.apiKey); }
  finally { cleanup(); }
}
