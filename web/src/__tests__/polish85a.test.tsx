/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  LLM_PROVIDERS,
  generateLlmInsight,
  isProviderConfigured,
  resolveEndpointUrl,
  validateLlmConfig,
} from "../ai/llmClient";
import {
  buildAiSummaryCacheKey,
  clearAiSummaryCache,
  readCachedAiSummary,
  writeCachedAiSummary,
  type SessionStorageLike,
} from "../ai/aiSummaryCache";
import { AiInsightCard } from "../components/ai/AiInsightCard";
import {
  hydrateJyotishPrompt,
  serializeJyotishContextJson,
} from "../prompts/masterJyotishPrompt";
import {
  clearByokConfig,
  getMaskedByokConfig,
  maskApiKey,
  saveByokConfig,
  type StorageLike,
} from "../storage/localPrefs";
import { LOCAL_STORAGE_KEYS } from "../types/storage";
import type { ChartOutput } from "../types/contracts";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import llmSrc from "../ai/llmClient.ts?raw";
import cacheSrc from "../ai/aiSummaryCache.ts?raw";
import promptSrc from "../prompts/masterJyotishPrompt.ts?raw";
import prefsSrc from "../storage/localPrefs.ts?raw";
import cardSrc from "../components/ai/AiInsightCard.tsx?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";

function createMemoryStorage(): StorageLike & SessionStorageLike {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-85a-1",
  input: {
    clientId: "cl-85a",
    birthDateIso: "1992-07-15",
    birthTimeLocal: "06:30:00",
    timezoneOffsetMinutes: 330,
    latitudeDeg: 13.0827,
    longitudeDeg: 80.2707,
    placeLabel: "Chennai",
    birthTimeApproximate: false,
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "Sripati",
    backend: "Moshier",
    language: "en",
  },
  badge: {
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "Sripati",
    backend: "Moshier",
    ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)",
    computedAtIso: "2026-12-29T00:00:00Z",
    birthTimeApproximate: false,
  },
  julianDayUt: 2448818.5,
  ayanamshaDeg: 23.75,
  ascendantDeg: 95.25,
  grahas: [
    { graha: "Sun", longitudeDeg: 88.4, signIndex: 2, degreeInSign: 28.4, nakshatraIndex: 6, pada: 3, houseNumber: 12, speedDegPerDay: 0.95, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 278.5, signIndex: 9, degreeInSign: 8.5, nakshatraIndex: 20, pada: 4, houseNumber: 7, speedDegPerDay: 13.0, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 29.0, signIndex: 0, degreeInSign: 29.0, nakshatraIndex: 2, pada: 1, houseNumber: 10, speedDegPerDay: 0.61, isRetrograde: false, isCombust: false },
    { graha: "Mercury", longitudeDeg: 102.0, signIndex: 3, degreeInSign: 12.0, nakshatraIndex: 7, pada: 3, houseNumber: 1, speedDegPerDay: 1.35, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 139.0, signIndex: 4, degreeInSign: 19.0, nakshatraIndex: 10, pada: 2, houseNumber: 2, speedDegPerDay: 0.16, isRetrograde: false, isCombust: false },
    { graha: "Venus", longitudeDeg: 99.0, signIndex: 3, degreeInSign: 9.0, nakshatraIndex: 7, pada: 2, houseNumber: 1, speedDegPerDay: 1.22, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 292.0, signIndex: 9, degreeInSign: 22.0, nakshatraIndex: 21, pada: 4, houseNumber: 7, speedDegPerDay: -0.04, isRetrograde: true, isCombust: false },
    { graha: "Rahu", longitudeDeg: 246.0, signIndex: 8, degreeInSign: 6.0, nakshatraIndex: 18, pada: 2, houseNumber: 6, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Ketu", longitudeDeg: 66.0, signIndex: 2, degreeInSign: 6.0, nakshatraIndex: 5, pada: 4, houseNumber: 12, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({
    houseNumber: idx + 1,
    longitudeDeg: (idx * 30 + 90) % 360,
    signIndex: (idx + 3) % 12,
  })),
  vargas: [],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [],
};

describe("Phase 8.5a Master prompt hydration & serialized JSON payload", () => {
  it("hydrates all tokens plus serialized Chart/Dasha/House/Transit/Numerology/Kutumba JSON with zero {{ leftover", () => {
    const payload = {
      chart: SAMPLE_CHART,
      dasha: { mahadasha: "Saturn", antardasha: "Venus", pratyantardasha: "Moon" },
      houses: { lordships: { 1: "Moon", 10: "Mars" } },
      transits: { saturnSign: "Pisces", jupiterSign: "Gemini" },
      numerology: { mulank: 6, bhagyank: 4, kua: 8 },
      kutumba: { memberCount: 3, sharedRole: "Mother" },
      currentLocation: "Hyderabad, IN",
      activeGemstone: "None",
      apiKey: "sk-must-never-appear-1234",
    };

    const jsonBlock = serializeJyotishContextJson(payload);
    expect(jsonBlock).toContain("mahadasha");
    expect(jsonBlock).toContain("saturnSign");
    expect(jsonBlock).toContain("mulank");
    expect(jsonBlock).toContain("kutumba");
    expect(jsonBlock).not.toContain("sk-must-never-appear-1234");
    expect(jsonBlock).not.toContain("apiKey");

    const hydrated = hydrateJyotishPrompt(payload, "2026-12-29");
    expect(hydrated).not.toContain("{{");
    expect(hydrated).toContain("1992-07-15 06:30:00");
    expect(hydrated).toContain("Chennai");
    expect(hydrated).toContain("Hyderabad, IN");
    expect(hydrated).toContain("Serialized Consultation Context");
    expect(hydrated).toContain("ch-85a-1");
    expect(hydrated).toContain("Saturn");
    expect(hydrated).not.toContain("sk-must-never-appear-1234");
  });
});

describe("Phase 8.5a Multi-provider BYOK storage & masking", () => {
  it("stores and masks all 5 providers including Ollama local endpoint with blank API key", () => {
    const storage = createMemoryStorage();
    expect(maskApiKey("sk-abcde1234")).toBe("••••1234");

    saveByokConfig(
      {
        enabled: true,
        provider: "anthropic",
        modelId: "claude-3-5-sonnet-latest",
        endpointUrl: "https://api.anthropic.com/v1",
        apiKey: "sk-ant-secret-9876",
        persistLocally: true,
      },
      storage,
    );
    const anth = getMaskedByokConfig(storage);
    expect(anth.provider).toBe("anthropic");
    expect(anth.modelId).toBe("claude-3-5-sonnet-latest");
    expect(anth.endpointUrl).toBe("https://api.anthropic.com/v1");
    expect(anth.keyHint).toBe("••••9876");
    expect("apiKey" in anth).toBe(false);

    saveByokConfig(
      {
        enabled: true,
        provider: "ollama",
        modelId: "llama3.1:8b",
        endpointUrl: "http://localhost:11434",
        apiKey: "",
        persistLocally: true,
      },
      storage,
    );
    const ollama = getMaskedByokConfig(storage);
    expect(ollama.provider).toBe("ollama");
    expect(ollama.endpointUrl).toBe("http://localhost:11434");
    expect(ollama.modelId).toBe("llama3.1:8b");
    expect(ollama.hasKey).toBe(false);

    saveByokConfig(
      {
        enabled: true,
        provider: "openrouter",
        endpointUrl: "http://evil.example.com/v1",
        apiKey: "or-key-5555",
        persistLocally: false,
      },
      storage,
    );
    const openRouter = getMaskedByokConfig(storage);
    expect(openRouter.provider).toBe("openrouter");
    expect(openRouter.endpointUrl).toBeUndefined();
    expect(storage.getItem(LOCAL_STORAGE_KEYS.byokConfig) ?? "").not.toContain("or-key-5555");

    clearByokConfig(storage);
    expect(getMaskedByokConfig(storage).enabled).toBe(false);
  });
});

describe("Phase 8.5a LLM Client routing, Ollama, timeouts & 429 handling", () => {
  it("supports all 5 providers and treats unconfigured states as explicit FAILURE", async () => {
    expect(Object.keys(LLM_PROVIDERS).sort()).toEqual([
      "anthropic",
      "gemini",
      "ollama",
      "openai",
      "openrouter",
    ]);
    expect(isProviderConfigured({ provider: "gemini", apiKey: "" })).toBe(false);
    expect(isProviderConfigured({ provider: "ollama", endpointUrl: "http://localhost:11434" })).toBe(true);
    expect(resolveEndpointUrl({ provider: "ollama", endpointUrl: "http://localhost:11434" })).toBe("http://localhost:11434");
    expect(resolveEndpointUrl({ provider: "openai", endpointUrl: "http://remote.example.com/v1" })).toBeNull();

    const fetchMock = vi.fn<typeof fetch>();
    const res = await generateLlmInsight(
      { config: { provider: "openai", apiKey: "" }, userPrompt: "Hello" },
      fetchMock,
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.status).toBe("FAILURE");
    if (res.status === "FAILURE") {
      expect(res.error.code).toBe("NotConfigured");
    }
  });

  it("calls Ollama locally without requiring an API key and validates response schema", async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/tags")) {
        return new Response(JSON.stringify({ models: [{ name: "llama3.1:8b" }] }), { status: 200 });
      }
      return new Response(JSON.stringify({ message: { content: "Steady Saturn transit." } }), { status: 200 });
    });

    const health = await validateLlmConfig(
      { provider: "ollama", endpointUrl: "http://localhost:11434", model: "llama3.1:8b" },
      fetchMock,
    );
    expect(health.status).toBe("SUCCESS");

    const gen = await generateLlmInsight(
      { config: { provider: "ollama", endpointUrl: "http://localhost:11434", model: "llama3.1:8b" }, userPrompt: "Summarize" },
      fetchMock,
    );
    expect(gen.status).toBe("SUCCESS");
    if (gen.status === "SUCCESS") {
      expect(gen.data.content).toBe("Steady Saturn transit.");
    }
  });

  it("handles Gemini header auth, Anthropic headers, HTTP 429, and abort timeout cleanly", async () => {
    const geminiFetch = vi.fn<typeof fetch>(async (url, init) => {
      expect(String(url)).not.toContain("AIzaSecret9999");
      const headers = new Headers(init?.headers);
      expect(headers.get("x-goog-api-key")).toBe("AIzaSecret9999");
      if (String(url).endsWith("/models")) {
        return new Response(JSON.stringify({ models: [{ name: "models/test-gen", supportedGenerationMethods: ["generateContent"] }] }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "Gemini insight." }] } }] }),
        { status: 200 },
      );
    });
    const gemRes = await generateLlmInsight(
      { config: { provider: "gemini", apiKey: "AIzaSecret9999" }, userPrompt: "Hi" },
      geminiFetch,
    );
    expect(gemRes.status).toBe("SUCCESS");

    const rateFetch = vi.fn<typeof fetch>(async (url) => {
      if (String(url).endsWith("/models")) return new Response(JSON.stringify({ data: [{ id: "test-chat" }] }), { status: 200 });
      return new Response("Too many requests", { status: 429 });
    });
    const rateRes = await generateLlmInsight(
      { config: { provider: "openai", apiKey: "sk-test-1234" }, userPrompt: "Hi" },
      rateFetch,
    );
    expect(rateRes.status).toBe("FAILURE");
    if (rateRes.status === "FAILURE") {
      expect(rateRes.error.code).toBe("RateLimited");
      expect(rateRes.error.message).toContain("429");
      expect(rateRes.error.message).not.toContain("sk-test-1234");
    }

    const abortFetch = vi.fn<typeof fetch>(
      async (url, init) => {
        if (String(url).endsWith("/models")) return new Response(JSON.stringify({ data: [{ id: "test-claude" }] }), { status: 200 });
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        });
      },
    );
    const timeoutRes = await generateLlmInsight(
      { config: { provider: "anthropic", apiKey: "sk-ant-1234", timeoutMs: 15 }, userPrompt: "Hi" },
      abortFetch,
    );
    expect(timeoutRes.status).toBe("FAILURE");
    if (timeoutRes.status === "FAILURE") {
      expect(timeoutRes.error.code).toBe("Aborted");
    }
  });
});

describe("Phase 8.5a Deterministic session cache", () => {
  it("computes deterministic cache keys, returns hits/misses, and clears only AI summary keys", () => {
    const storage = createMemoryStorage();
    storage.setItem("unrelated.key", "keep-me");
    const keyInput = {
      module: "milan",
      primaryId: "cl-1",
      secondaryId: "cl-2",
      scoreOrDate: "28.5/36",
      provider: "ollama",
      model: "llama3.1:8b",
    };

    const keyA = buildAiSummaryCacheKey(keyInput);
    const keyB = buildAiSummaryCacheKey({ ...keyInput, module: " MILAN ", provider: "OLLAMA" });
    expect(keyA).toBe(keyB);
    expect(readCachedAiSummary(keyInput, storage)).toBeNull();

    writeCachedAiSummary(keyInput, "High harmony with Nadi Parihara.", storage);
    const hit = readCachedAiSummary(keyInput, storage);
    expect(hit?.content).toBe("High harmony with Nadi Parihara.");
    expect(hit?.model).toBe("llama3.1:8b");

    const miss = readCachedAiSummary({ ...keyInput, scoreOrDate: "2026-12-30" }, storage);
    expect(miss).toBeNull();

    const removed = clearAiSummaryCache(storage);
    expect(removed).toBe(1);
    expect(storage.getItem("unrelated.key")).toBe("keep-me");
  });
});

describe("Phase 8.5a AiInsightCard & VaultAndByokPanel UI", () => {
  it("renders a clear API-key / Ollama endpoint CTA when unconfigured and displays insights when configured", () => {
    const unconfHtml = renderToStaticMarkup(
      <AiInsightCard
        configured={false}
        state={{ status: "IDLE" }}
        onOpenSettings={vi.fn()}
      />,
    );
    expect(unconfHtml.toLowerCase()).toContain("api key");
    expect(unconfHtml).toContain("Open API Key Settings");

    const okHtml = renderToStaticMarkup(
      <AiInsightCard
        configured={true}
        providerLabel="Ollama"
        modelId="llama3.1:8b"
        state={{
          status: "SUCCESS",
          data: {
            requestId: "req-1",
            language: "en",
            modelId: "llama3.1:8b",
            content: "Favorable Jupiter transit across the 11th house.",
            receivedAtIso: "2026-12-29T00:00:00Z",
          },
          completedAtMs: 100,
        }}
        onOpenSettings={vi.fn()}
      />,
    );
    expect(okHtml).toContain("Favorable Jupiter transit across the 11th house.");
    expect(okHtml).toContain("llama3.1:8b");
  });

  it("renders all 5 providers including Ollama and OpenRouter in VaultAndByokPanel with masked key", () => {
    const html = renderToStaticMarkup(
      <VaultAndByokPanel
        clients={[]}
        searchQuery=""
        offlineSummary="Local summary ready."
        byokProvider="Ollama"
        byokEndpointUrl="http://localhost:11434"
        byokModelId="llama3.1:8b"
        byokMaskedKey="sk-live-secret-1234"
        byokState={{ status: "IDLE" }}
        onSearchChange={vi.fn()}
        onSaveClient={vi.fn()}
        onResolveDuplicate={vi.fn()}
        onSaveSnapshot={vi.fn()}
        onRestoreSnapshot={vi.fn()}
        onExportFile={vi.fn()}
        onImportFile={vi.fn()}
        onCopyPrompt={vi.fn()}
        onSaveByok={vi.fn()}
        onClearByok={vi.fn()}
      />,
    );
    expect(html).toContain("Gemini");
    expect(html).toContain("OpenAI");
    expect(html).toContain("Anthropic");
    expect(html).toContain("OpenRouter");
    expect(html).toContain("Ollama");
    expect(html).toContain("http://localhost:11434");
    expect(html).toContain("••••1234");
    expect(html).not.toContain("sk-live-secret-1234");
    expect(html).toContain("Validate &amp; Save");
    expect(html).toContain("Clear Key");
  });

  it("enforces strict LOC ceilings and zero type-escape/boolean-flag violations", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["llmClient.ts", llmSrc, 250],
      ["aiSummaryCache.ts", cacheSrc, 160],
      ["masterJyotishPrompt.ts", promptSrc, 250],
      ["localPrefs.ts", prefsSrc, 250],
      ["AiInsightCard.tsx", cardSrc, 150],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
    ];
    for (const [name, src, maxLoc] of checks) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} has ${lines} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} uses type escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
      expect(src, `${name} uses competing booleans`).not.toMatch(/\b(isLoading|isError|isReady|isSuccess|hasFailed)\b/);
    }
  });
});
