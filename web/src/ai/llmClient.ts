/** Opt-in model-agnostic multi-provider LLM client (`gemini | openai | anthropic | openrouter | ollama`). Zero telemetry. */
import type { Language } from "../types/contracts";
import type { ByokError, ByokRequestState } from "../types/state";

export type LlmProviderId = "gemini" | "openai" | "anthropic" | "openrouter" | "ollama";
export type LlmModelMode = "auto" | "manual";
export interface LlmProviderMeta {
  readonly id: LlmProviderId; readonly label: string; readonly defaultModel: string;
  readonly defaultEndpoint: string; readonly requiresApiKey: boolean;
}
export const LLM_PROVIDERS: Record<LlmProviderId, LlmProviderMeta> = {
  gemini: { id: "gemini", label: "Gemini", defaultModel: "gemini-2.0-flash", defaultEndpoint: "https://generativelanguage.googleapis.com/v1beta", requiresApiKey: true },
  openai: { id: "openai", label: "OpenAI", defaultModel: "gpt-4o-mini", defaultEndpoint: "https://api.openai.com/v1", requiresApiKey: true },
  anthropic: { id: "anthropic", label: "Anthropic (Claude)", defaultModel: "claude-3-5-sonnet-latest", defaultEndpoint: "https://api.anthropic.com/v1", requiresApiKey: true },
  openrouter: { id: "openrouter", label: "OpenRouter / Compatible", defaultModel: "openai/gpt-4o-mini", defaultEndpoint: "https://openrouter.ai/api/v1", requiresApiKey: true },
  ollama: { id: "ollama", label: "Ollama (Local)", defaultModel: "llama3.1:8b", defaultEndpoint: "http://localhost:11434", requiresApiKey: false },
};
export interface LlmClientConfig {
  readonly provider: LlmProviderId; readonly modelMode?: LlmModelMode; readonly model?: string;
  readonly endpointUrl?: string; readonly apiKey?: string; readonly timeoutMs?: number; readonly maxTokens?: number;
}
export interface DiscoveredModelsResult {
  readonly provider: LlmProviderId; readonly models: readonly string[];
  readonly selectedModel: string; readonly source: "discovered" | "fallback";
}
export interface LlmGenerateRequest {
  readonly config: LlmClientConfig; readonly systemPrompt?: string; readonly userPrompt: string;
  readonly requestId?: string; readonly language?: Language; readonly signal?: AbortSignal;
}

const DEFAULT_TIMEOUT_MS = 20_000; const DEFAULT_MAX_TOKENS = 1_200; const HARD_MAX_TOKENS = 4_096;
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const NOT_CONFIGURED_HINT = "Update your API key or LLM/Ollama endpoint in BYOK settings.";
const EXCLUDED_MODEL_RE = /(embed|whisper|tts|dall-e|audio|realtime|moderation|image)/i;
const OPENAI_CHAT_RE = /^(gpt-|o1|o3|o4|chatgpt-)/i;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const fail = (code: ByokError["code"], message: string, recoveryHint: string): ByokRequestState => ({
  status: "FAILURE", error: { code, message }, recoveryHint, failedAtMs: Date.now(),
});
const resolveModel = (config: LlmClientConfig): string => (config.model ?? "").trim() || LLM_PROVIDERS[config.provider].defaultModel;
const clampTokens = (value?: number): number =>
  typeof value !== "number" || !Number.isFinite(value) || value < 1 ? DEFAULT_MAX_TOKENS : Math.min(Math.trunc(value), HARD_MAX_TOKENS);
const fallbackModels = (provider: LlmProviderId): DiscoveredModelsResult => {
  const def = LLM_PROVIDERS[provider].defaultModel;
  return { provider, models: [def], selectedModel: def, source: "fallback" };
};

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
      return id.trim() ? [id.trim()] : [];
    });
  }
  if (!Array.isArray(payload["data"])) return [];
  return payload["data"].flatMap((m) => {
    const id = isRecord(m) && typeof m["id"] === "string" ? m["id"].trim() : "";
    if (!id || EXCLUDED_MODEL_RE.test(id)) return [];
    return provider === "openai" && !OPENAI_CHAT_RE.test(id) ? [] : [id];
  });
}

function pickBestModel(provider: LlmProviderId, models: readonly string[]): string {
  const def = LLM_PROVIDERS[provider].defaultModel;
  if (models.length === 0) return def;
  const prefs: Record<LlmProviderId, readonly RegExp[]> = {
    gemini: [/gemini-2\.5-flash/i, /gemini-2\.5-pro/i, /gemini-2\.0-flash/i, /gemini-1\.5-flash/i, /gemini/i],
    openai: [/^gpt-4\.1-mini/i, /^gpt-4o-mini/i, /^gpt-4\.1/i, /^gpt-4o/i, /^o4-mini/i, /^o3/i],
    anthropic: [/claude-sonnet-4/i, /claude-3-7-sonnet/i, /claude-3-5-sonnet/i, /sonnet/i, /haiku/i],
    openrouter: [new RegExp(def.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), /flash|mini|sonnet/i],
    ollama: [],
  };
  for (const re of prefs[provider]) {
    const match = models.find((m) => re.test(m));
    if (match) return match;
  }
  return models[0] ?? def;
}

function bindTimeoutSignal(timeoutMs: number, external?: AbortSignal): { readonly signal: AbortSignal; readonly cleanup: () => void } {
  const controller = new AbortController();
  const onExternalAbort = (): void => controller.abort();
  if (external?.aborted) controller.abort();
  else external?.addEventListener("abort", onExternalAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), Math.max(10, timeoutMs));
  return { signal: controller.signal, cleanup: (): void => { clearTimeout(timer); external?.removeEventListener("abort", onExternalAbort); } };
}

/** Dynamically discovers available chat models for the configured provider or Ollama local endpoint. */
export async function discoverAvailableModels(config: LlmClientConfig, fetchFn: typeof fetch = fetch): Promise<DiscoveredModelsResult> {
  const endpoint = resolveEndpointUrl(config);
  if (!endpoint || !isProviderConfigured(config)) return fallbackModels(config.provider);
  const spec = buildModelsRequest(config.provider, endpoint, (config.apiKey ?? "").trim());
  const { signal, cleanup } = bindTimeoutSignal(config.timeoutMs ?? 8_000);
  try {
    const res = await fetchFn(spec.url, { method: "GET", headers: spec.headers, signal });
    if (!res.ok) return fallbackModels(config.provider);
    const models = [...new Set(extractModelIds(config.provider, await res.json()))];
    if (models.length === 0) return fallbackModels(config.provider);
    return { provider: config.provider, models, selectedModel: pickBestModel(config.provider, models), source: "discovered" };
  } catch { return fallbackModels(config.provider); }
  finally { cleanup(); }
}

/** Resolves manual override when `modelMode === "manual"`, otherwise discovers best available model. */
export async function resolveBestModel(config: LlmClientConfig, fetchFn: typeof fetch = fetch): Promise<string> {
  const manual = (config.model ?? "").trim();
  if (config.modelMode === "manual" && manual) return manual;
  return (await discoverAvailableModels(config, fetchFn)).selectedModel;
}

function buildProviderRequest(
  config: LlmClientConfig, endpoint: string, model: string, systemPrompt: string, userPrompt: string, maxTokens: number,
): { readonly url: string; readonly headers: Record<string, string>; readonly body: string } {
  const key = (config.apiKey ?? "").trim();
  const baseHeaders: Record<string, string> = { "content-type": "application/json" };
  if (config.provider === "gemini") return { url: `${endpoint}/models/${encodeURIComponent(model)}:generateContent`, headers: { ...baseHeaders, "x-goog-api-key": key }, body: JSON.stringify({ ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}), contents: [{ role: "user", parts: [{ text: userPrompt }] }], generationConfig: { maxOutputTokens: maxTokens } }) };
  if (config.provider === "anthropic") return { url: `${endpoint}/messages`, headers: { ...baseHeaders, "x-api-key": key, "anthropic-version": "2023-06-01" }, body: JSON.stringify({ model, max_tokens: maxTokens, ...(systemPrompt ? { system: systemPrompt } : {}), messages: [{ role: "user", content: userPrompt }] }) };
  const messages = [...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []), { role: "user", content: userPrompt }];
  if (config.provider === "ollama") return { url: `${endpoint}/api/chat`, headers: key ? { ...baseHeaders, authorization: `Bearer ${key}` } : baseHeaders, body: JSON.stringify({ model, stream: false, options: { num_predict: maxTokens }, messages }) };
  return { url: `${endpoint}/chat/completions`, headers: { ...baseHeaders, authorization: `Bearer ${key}` }, body: JSON.stringify({ model, max_tokens: maxTokens, messages }) };
}

function extractTextFromJson(provider: LlmProviderId, payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  if (provider === "gemini") { const f = Array.isArray(payload["candidates"]) ? payload["candidates"][0] : null; const parts = isRecord(f) && isRecord(f["content"]) ? f["content"]["parts"] : null; return Array.isArray(parts) ? parts.map((p) => (isRecord(p) && typeof p["text"] === "string" ? p["text"] : "")).join("").trim() || null : null; }
  if (provider === "anthropic") { const b = payload["content"]; return Array.isArray(b) ? b.map((x) => (isRecord(x) && typeof x["text"] === "string" ? x["text"] : "")).join("").trim() || null : null; }
  if (provider === "ollama") { const m = payload["message"]; return isRecord(m) && typeof m["content"] === "string" ? m["content"].trim() || null : null; }
  const first = Array.isArray(payload["choices"]) ? payload["choices"][0] : null; const msg = isRecord(first) ? first["message"] : null;
  return isRecord(msg) && typeof msg["content"] === "string" ? msg["content"].trim() || null : null;
}

function mapHttpError(status: number, provider: LlmProviderId): ByokRequestState {
  const label = LLM_PROVIDERS[provider].label;
  if (status === 401 || status === 403) return fail("AuthRejected", `${label} rejected credentials (HTTP ${status}).`, NOT_CONFIGURED_HINT);
  if (status === 429) return fail("RateLimited", `HTTP 429 rate limit reached on ${label}.`, "Wait 60 seconds, lower request frequency, or review your provider quota.");
  return fail("NetworkFailed", `${label} returned HTTP ${status}.`, "Verify the endpoint URL, model name, and provider availability.");
}

function handleCaughtError(err: unknown, timedOut: boolean): ByokRequestState {
  if (timedOut || (err instanceof Error && err.name === "AbortError")) {
    return fail("Aborted", "LLM request timed out or was cancelled.", "Check endpoint responsiveness or retry in a moment.");
  }
  return fail("NetworkFailed", "Network request to LLM endpoint failed.", NOT_CONFIGURED_HINT);
}

/** Sends an opt-in generation request with strict runtime validation, model-agnostic auto-resolution, and timeout handling. */
export async function generateLlmInsight(req: LlmGenerateRequest, fetchFn: typeof fetch = fetch): Promise<ByokRequestState> {
  const endpoint = resolveEndpointUrl(req.config);
  if (!endpoint || !isProviderConfigured(req.config)) {
    return fail("NotConfigured", "No API key or valid LLM/Ollama endpoint configured.", NOT_CONFIGURED_HINT);
  }
  const model = req.config.modelMode === "auto" ? await resolveBestModel(req.config, fetchFn) : resolveModel(req.config);
  const spec = buildProviderRequest(req.config, endpoint, model, (req.systemPrompt ?? "").trim(), req.userPrompt, clampTokens(req.config.maxTokens));
  const { signal, cleanup } = bindTimeoutSignal(req.config.timeoutMs ?? DEFAULT_TIMEOUT_MS, req.signal);
  try {
    const res = await fetchFn(spec.url, { method: "POST", headers: spec.headers, body: spec.body, signal });
    if (!res.ok) return mapHttpError(res.status, req.config.provider);
    const content = extractTextFromJson(req.config.provider, await res.json());
    if (!content) return fail("NetworkFailed", "Provider returned an unexpected or empty response schema.", "Verify the selected model supports chat generation.");
    return {
      status: "SUCCESS",
      data: { requestId: req.requestId ?? `ai-${Date.now()}`, language: req.language ?? "en", modelId: model, content, receivedAtIso: new Date().toISOString() },
      completedAtMs: Date.now(),
    };
  } catch (err) {
    return handleCaughtError(err, signal.aborted);
  } finally { cleanup(); }
}

/** Validates configured provider credentials or Ollama endpoint reachability and auto-detects models. */
export async function validateLlmConfig(config: LlmClientConfig, fetchFn: typeof fetch = fetch): Promise<ByokRequestState> {
  if (config.provider !== "ollama") {
    return generateLlmInsight({ config: { ...config, maxTokens: 16 }, userPrompt: "Respond with OK." }, fetchFn);
  }
  const endpoint = resolveEndpointUrl(config);
  if (!endpoint) return fail("NotConfigured", "Invalid Ollama endpoint URL.", NOT_CONFIGURED_HINT);
  const key = (config.apiKey ?? "").trim();
  const { signal, cleanup } = bindTimeoutSignal(config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetchFn(`${endpoint}/api/tags`, { method: "GET", headers: key ? { authorization: `Bearer ${key}` } : {}, signal });
    if (!res.ok) return mapHttpError(res.status, "ollama");
    const models = extractModelIds("ollama", await res.json());
    const modelId = config.modelMode === "auto" && models.length > 0 ? pickBestModel("ollama", models) : resolveModel(config);
    return {
      status: "SUCCESS",
      data: { requestId: `val-${Date.now()}`, language: "en", modelId, content: `Ollama reachable (${models.length} model(s) listed).`, receivedAtIso: new Date().toISOString() },
      completedAtMs: Date.now(),
    };
  } catch (err) {
    return handleCaughtError(err, signal.aborted);
  } finally { cleanup(); }
}
