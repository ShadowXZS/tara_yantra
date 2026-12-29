/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  HIGH_DEMAND_ERROR_KEY,
  discoverAvailableModels,
  generateLlmInsight,
  resolveByokErrorKey,
  validateLlmConfig,
} from "../ai/llmClient";
import { AiInsightCard } from "../components/ai/AiInsightCard";
import { translate } from "../i18n/i18n";
import {
  getActiveByokConfig,
  getMaskedByokConfig,
  isByokConfigured,
  saveByokConfig,
  type StorageLike,
} from "../storage/localPrefs";
import { LOCAL_STORAGE_KEYS } from "../types/storage";
import prefsSrc from "../storage/localPrefs.ts?raw";
import llmSrc from "../ai/llmClient.ts?raw";
import cardSrc from "../components/ai/AiInsightCard.tsx?raw";

function makeMemoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v); },
    removeItem: (k) => { data.delete(k); },
  };
}

const jsonRes = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const err503 = (msg = "This model is currently experiencing high demand."): Response =>
  jsonRes({ error: { code: 503, status: "UNAVAILABLE", message: msg } }, 503);

const err429 = (msg = "Quota exceeded."): Response =>
  jsonRes({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: msg } }, 429);

const geminiOk = (text: string): Response =>
  jsonRes({ candidates: [{ content: { parts: [{ text }] } }] }, 200);

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Phase 8.10 ordered discoveredModels persistence", () => {
  it("persists full ordered discoveredModels from /v1beta/models, /v1/models, and /api/tags alongside discoveredModel", async () => {
    const gemStorage = makeMemoryStorage();
    const gemFetch = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toContain("/v1beta/models");
      return jsonRes({
        models: [
          { name: "models/embedding-001", supportedGenerationMethods: ["embedContent"] },
          { name: "models/model-alpha", supportedGenerationMethods: ["generateContent"] },
          { name: "models/model-beta", supportedGenerationMethods: ["generateContent"] },
          { name: "models/model-gamma", supportedGenerationMethods: ["generateContent"] },
        ],
      });
    });

    const gemDisc = await discoverAvailableModels({ provider: "gemini", apiKey: "AIzaKey1234", storage: gemStorage }, gemFetch);
    expect(gemDisc.models).toEqual(["model-alpha", "model-beta", "model-gamma"]);
    expect(getActiveByokConfig(gemStorage).discoveredModels).toEqual(["model-alpha", "model-beta", "model-gamma"]);
    expect(getActiveByokConfig(gemStorage).discoveredModel).toBe("model-alpha");

    const oaStorage = makeMemoryStorage();
    const oaFetch = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toContain("/v1/models");
      return jsonRes({ data: [{ id: "text-embedding-3-small" }, { id: "chat-one" }, { id: "chat-two" }] });
    });
    const oaVal = await validateLlmConfig({ provider: "openai", apiKey: "sk-12345678", storage: oaStorage }, oaFetch);
    expect(oaVal.status).toBe("SUCCESS");
    expect(getMaskedByokConfig(oaStorage).discoveredModels).toEqual(["chat-one", "chat-two"]);

    // Subsequent saveByokConfig omitting discoveredModels preserves same-provider ordered list.
    saveByokConfig(
      { enabled: true, provider: "openai", apiKey: "sk-12345678", discoveredModel: "chat-one", isValidated: true, persistLocally: true },
      oaStorage,
    );
    expect(getActiveByokConfig(oaStorage).discoveredModels).toEqual(["chat-one", "chat-two"]);
    const raw = JSON.parse(oaStorage.getItem(LOCAL_STORAGE_KEYS.byokConfig) ?? "{}") as { discoveredModels?: string[]; discoveredModel?: string };
    expect(raw.discoveredModels).toEqual(["chat-one", "chat-two"]);
    expect(raw.discoveredModel).toBe("chat-one");

    const olStorage = makeMemoryStorage();
    const olFetch = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toContain("/api/tags");
      return jsonRes({ models: [{ name: "local-a:7b" }, { name: "local-b:3b" }] });
    });
    const olDisc = await discoverAvailableModels({ provider: "ollama", endpointUrl: "http://localhost:11434", storage: olStorage }, olFetch);
    expect(olDisc.models).toEqual(["local-a:7b", "local-b:3b"]);
    expect(getActiveByokConfig(olStorage).discoveredModels).toEqual(["local-a:7b", "local-b:3b"]);
  });
});

describe("Phase 8.10 HTTP 503/429 retry with exponential backoff + jitter", () => {
  it("retries transient HTTP 503 up to 2 times with ~1.5s / ~3.5s jittered backoff using fake timers", async () => {
    vi.useFakeTimers();
    let calls = 0;
    const fetchFn = vi.fn<typeof fetch>(async () => {
      calls += 1;
      if (calls <= 2) return err503();
      return geminiOk("Recovered on third attempt.");
    });

    const promise = generateLlmInsight(
      {
        config: { provider: "gemini", apiKey: "AIzaRetry503", discoveredModel: "model-alpha", discoveredModels: ["model-alpha", "model-beta"] },
        userPrompt: "Summarize chart",
        randomFn: () => 0.5,
      },
      fetchFn,
    );

    await vi.advanceTimersByTimeAsync(1_000);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(300);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2_500);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(500);
    const res = await promise;
    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(res.status).toBe("SUCCESS");
    if (res.status === "SUCCESS") {
      expect(res.data.content).toBe("Recovered on third attempt.");
      expect(res.data.modelId).toBe("model-alpha");
    }
  });

  it("retries transient HTTP 429 up to 2 times with jittered backoff and succeeds when quota clears", async () => {
    const delays: number[] = [];
    let calls = 0;
    const fetchFn = vi.fn<typeof fetch>(async () => {
      calls += 1;
      return calls === 1 ? err429() : geminiOk("Cleared after 429 retry.");
    });

    const res = await generateLlmInsight(
      {
        config: { provider: "gemini", apiKey: "AIzaRetry429", discoveredModel: "model-alpha", discoveredModels: ["model-alpha"] },
        userPrompt: "Summarize",
        delayFn: async (ms) => { delays.push(ms); },
        randomFn: () => 0.25,
      },
      fetchFn,
    );

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(delays).toHaveLength(1);
    expect(delays[0]).toBeGreaterThanOrEqual(1000);
    expect(delays[0]).toBeLessThanOrEqual(1800);
    expect(res.status).toBe("SUCCESS");
  });

  it("stops retrying HTTP 429 after 2 retries (3 attempts total) and returns RateLimited without switching models", async () => {
    const delays: number[] = [];
    const fetchFn = vi.fn<typeof fetch>(async () => err429("Rate limit hit"));

    const res = await generateLlmInsight(
      {
        config: { provider: "gemini", apiKey: "AIzaLimit429", discoveredModel: "model-alpha", discoveredModels: ["model-alpha", "model-beta"] },
        userPrompt: "Summarize",
        delayFn: async (ms) => { delays.push(ms); },
        randomFn: () => 0.5,
      },
      fetchFn,
    );

    expect(fetchFn).toHaveBeenCalledTimes(3);
    expect(delays).toHaveLength(2);
    expect(res.status).toBe("FAILURE");
    if (res.status === "FAILURE") {
      expect(res.error.code).toBe("RateLimited");
      expect(res.error.message).toContain("429");
      expect(resolveByokErrorKey(res)).toBe("ai.rateLimitNotice");
    }
  });
});

describe("Phase 8.10 automatic model fallback & localized high-demand errors", () => {
  it("falls back from model A to model B on persistent 503 and updates active working model in storage", async () => {
    const storage = makeMemoryStorage();
    saveByokConfig(
      {
        enabled: true,
        provider: "gemini",
        providerLabel: "Gemini",
        endpoint: "https://generativelanguage.googleapis.com/v1beta",
        apiKey: "AIzaFallback1234",
        discoveredModel: "model-alpha",
        discoveredModels: ["model-alpha", "model-beta", "model-gamma"],
        isValidated: true,
        persistLocally: true,
      },
      storage,
    );

    const hitModels: string[] = [];
    const delays: number[] = [];
    const fetchFn = vi.fn<typeof fetch>(async (url) => {
      const target = String(url);
      if (target.includes("model-alpha")) { hitModels.push("model-alpha"); return err503(); }
      if (target.includes("model-beta")) { hitModels.push("model-beta"); return geminiOk("Success from fallback model."); }
      throw new Error(`Unexpected URL: ${target}`);
    });

    const res = await generateLlmInsight(
      {
        config: { provider: "gemini", apiKey: "AIzaFallback1234", storage },
        userPrompt: "Summarize chart",
        delayFn: async (ms) => { delays.push(ms); },
        randomFn: () => 0.5,
      },
      fetchFn,
    );

    expect(hitModels).toEqual(["model-alpha", "model-alpha", "model-alpha", "model-beta"]);
    expect(delays).toHaveLength(2);
    expect(res.status).toBe("SUCCESS");
    if (res.status === "SUCCESS") {
      expect(res.data.modelId).toBe("model-beta");
      expect(res.data.content).toBe("Success from fallback model.");
    }
    const updated = getActiveByokConfig(storage);
    expect(updated.discoveredModel).toBe("model-beta");
    expect(updated.discoveredModels).toEqual(["model-alpha", "model-beta", "model-gamma"]);
    expect(updated.apiKey).toBe("AIzaFallback1234");
  });

  it("returns localized high-demand error when all models exhaust on 503 and preserves configured state", async () => {
    const storage = makeMemoryStorage();
    saveByokConfig(
      {
        enabled: true,
        provider: "gemini",
        providerLabel: "Gemini",
        apiKey: "AIzaExhausted99",
        discoveredModel: "model-alpha",
        discoveredModels: ["model-alpha", "model-beta"],
        isValidated: true,
        persistLocally: true,
      },
      storage,
    );

    const fetchFn = vi.fn<typeof fetch>(async () => err503("This model is currently experiencing high demand"));
    const res = await generateLlmInsight(
      {
        config: { provider: "gemini", apiKey: "AIzaExhausted99", storage },
        userPrompt: "Summarize chart",
        delayFn: async () => {},
        randomFn: () => 0.5,
      },
      fetchFn,
    );

    expect(fetchFn).toHaveBeenCalledTimes(6);
    expect(res.status).toBe("FAILURE");
    expect(isByokConfigured(getActiveByokConfig(storage))).toBe(true);
    expect(resolveByokErrorKey(res)).toBe(HIGH_DEMAND_ERROR_KEY);
    if (res.status === "FAILURE") {
      expect(res.error.message).toContain("503");
      expect(res.error.message.toLowerCase()).not.toContain("not configured");
      expect(res.error.message).not.toContain("AIzaExhausted99");
    }

    for (const lang of ["en", "kn", "hi"] as const) {
      const html = renderToStaticMarkup(
        createElement(AiInsightCard, {
          storage,
          language: lang,
          state: res,
          onOpenSettings: vi.fn(),
          onGenerate: vi.fn(),
        }),
      );
      expect(html).toContain(translate(HIGH_DEMAND_ERROR_KEY, lang));
      expect(html).toContain(translate("ai.updateSummary", lang));
      expect(html).not.toContain(translate("ai.unconfiguredBody", lang));
      expect(html).not.toContain(translate("ai.apiKeyNotConfigured", lang));
    }
  });

  it("cancels pending retry backoff immediately when AbortSignal fires", async () => {
    const controller = new AbortController();
    const fetchFn = vi.fn<typeof fetch>(async () => err503());
    const promise = generateLlmInsight(
      {
        config: { provider: "gemini", apiKey: "AIzaAbort1234", discoveredModel: "model-alpha", discoveredModels: ["model-alpha", "model-beta"] },
        userPrompt: "Summarize",
        signal: controller.signal,
      },
      fetchFn,
    );
    await new Promise((r) => setTimeout(r, 20));
    controller.abort();
    const res = await promise;
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(res.status).toBe("FAILURE");
    if (res.status === "FAILURE") {
      expect(res.error.code).toBe("Aborted");
    }
  });

  it("stays within strict LOC ceilings across modified production modules", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["localPrefs.ts", prefsSrc, 250],
      ["llmClient.ts", llmSrc, 250],
      ["AiInsightCard.tsx", cardSrc, 150],
    ];
    for (const [name, src, maxLoc] of checks) {
      expect(src.trimEnd().split("\n").length, `${name} exceeded ${maxLoc} LOC`).toBeLessThanOrEqual(maxLoc);
    }
  });
});
