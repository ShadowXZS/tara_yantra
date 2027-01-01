/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { generateLlmInsight, discoverAvailableModels, validateLlmConfig } from "../ai/llmClient";
import { AiInsightCard } from "../components/ai/AiInsightCard";
import { AiSummariesPage, AI_SUMMARY_MODULES, executeModuleGeneration } from "../pages/AiSummariesPage";
import {
  createConsultationStore,
  createInitialConsultationState,
  hydrateConsultationPreferences,
} from "../state/consultationStore";
import {
  clearByokConfig,
  getActiveByokConfig,
  getMaskedByokConfig,
  isByokConfigured,
  saveByokConfig,
  subscribeByokConfig,
  type StorageLike,
} from "../storage/localPrefs";
import { LOCAL_STORAGE_KEYS } from "../types/storage";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import prefsSrc from "../storage/localPrefs.ts?raw";
import llmSrc from "../ai/llmClient.ts?raw";
import cardSrc from "../components/ai/AiInsightCard.tsx?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";
import aiPageSrc from "../pages/AiSummariesPage.tsx?raw";
import storeSrc from "../state/consultationStore.ts?raw";
import appSrc from "../App.tsx?raw";

function makeMemoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v); },
    removeItem: (k) => { data.delete(k); },
  };
}

function makeGeminiModelsResponse(ids: readonly string[]) {
  return new Response(
    JSON.stringify({
      models: ids.map((id) => ({
        name: `models/${id}`,
        supportedGenerationMethods: ["generateContent"],
      })),
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

describe("Phase 8.9 BYOK canonical persistence & gemma-4-* discovery", () => {
  it("discovers gemma-4 / gemma-4-* models from Gemini /v1beta/models without rejecting them", async () => {
    const fetchFn = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toContain("/v1beta/models");
      return makeGeminiModelsResponse(["gemma-4-27b-it", "gemma-4"]);
    });

    const disc = await discoverAvailableModels(
      { provider: "gemini", apiKey: "AIzaFreeTierKey9876" },
      fetchFn,
    );
    expect(disc.source).toBe("discovered");
    expect(disc.models).toEqual(["gemma-4-27b-it", "gemma-4"]);
    expect(disc.selectedModel).toBe("gemma-4-27b-it");

    const val = await validateLlmConfig(
      { provider: "gemini", apiKey: "AIzaFreeTierKey9876" },
      fetchFn,
    );
    expect(val.status).toBe("SUCCESS");
    if (val.status === "SUCCESS") {
      expect(val.data.modelId).toBe("gemma-4-27b-it");
    }
  });

  it("persists provider, endpoint, apiKey, discoveredModel, isValidated and keeps getMaskedByokConfig masked", () => {
    const storage = makeMemoryStorage();
    const events: string[] = [];
    const unsubscribe = subscribeByokConfig(() => { events.push("changed"); });

    saveByokConfig(
      {
        enabled: true,
        provider: "gemini",
        providerLabel: "Gemini",
        endpoint: "https://generativelanguage.googleapis.com/v1beta",
        discoveredModel: "gemma-4-27b-it",
        isValidated: true,
        apiKey: "AIzaFreeTierKey9876",
        persistLocally: true,
      },
      storage,
    );

    const active = getActiveByokConfig(storage);
    expect(active.provider).toBe("gemini");
    expect(active.endpoint).toBe("https://generativelanguage.googleapis.com/v1beta");
    expect(active.discoveredModel).toBe("gemma-4-27b-it");
    expect(active.modelId).toBe("gemma-4-27b-it");
    expect(active.isValidated).toBe(true);
    expect(active.apiKey).toBe("AIzaFreeTierKey9876");
    expect(active.keyHint).toBe("••••9876");
    expect(isByokConfigured(active)).toBe(true);

    const masked = getMaskedByokConfig(storage);
    expect(masked.keyHint).toBe("••••9876");
    expect(masked.discoveredModel).toBe("gemma-4-27b-it");
    expect(masked.isValidated).toBe(true);
    expect("apiKey" in masked).toBe(false);

    const raw = storage.getItem(LOCAL_STORAGE_KEYS.byokConfig) ?? "";
    expect(raw).toContain("gemma-4-27b-it");
    expect(events.length).toBeGreaterThanOrEqual(1);

    clearByokConfig(storage);
    expect(isByokConfigured(getActiveByokConfig(storage))).toBe(false);
    expect(getActiveByokConfig(storage).apiKey).toBeUndefined();
    expect(getActiveByokConfig(storage).isValidated).toBe(false);
    expect(events.length).toBeGreaterThanOrEqual(2);
    unsubscribe();
  });

  it("survives route navigation to AI Summaries and simulated page reload via shared store", () => {
    const storage = makeMemoryStorage();
    saveByokConfig(
      {
        enabled: true,
        provider: "gemini",
        providerLabel: "Gemini",
        endpoint: "https://generativelanguage.googleapis.com/v1beta",
        discoveredModel: "gemma-4-12b-it",
        isValidated: true,
        apiKey: "AIzaReloadKey4321",
        persistLocally: true,
      },
      storage,
    );

    // Simulate navigating inside an existing store & a fresh page reload hydrating from localStorage.
    const reloadedStore = createConsultationStore(createInitialConsultationState("2026-12-29"), storage);
    reloadedStore.dispatch({ type: "HYDRATE_PREFS", prefs: hydrateConsultationPreferences(storage) });

    const aiHubHtml = renderToStaticMarkup(
      <App store={reloadedStore} storage={storage} initialPage="ai_summaries" />,
    );
    expect(aiHubHtml).toContain('data-ai-hub="two-pane"');
    expect(aiHubHtml).toContain('data-action="hub-generate"');
    expect(aiHubHtml).toContain("gemma-4-12b-it");
    expect(aiHubHtml).not.toContain("API key not configured");
    expect(aiHubHtml).not.toContain("AIzaReloadKey4321");

    // Vault view also shows masked key & no raw secret leakage.
    const vaultHtml = renderToStaticMarkup(
      <App store={reloadedStore} storage={storage} initialPage="vault" />,
    );
    expect(vaultHtml).toContain("••••4321");
    expect(vaultHtml).not.toContain("AIzaReloadKey4321");

    // Clear Key flips all AI Summaries blocks back to unconfigured immediately.
    clearByokConfig(storage);
    reloadedStore.dispatch({ type: "CLEAR_BYOK" });
    const afterClearHtml = renderToStaticMarkup(
      <App store={reloadedStore} storage={storage} initialPage="ai_summaries" />,
    );
    expect(afterClearHtml).toContain("API key not configured");
    expect(afterClearHtml).toMatch(/data-action="hub-generate"[^>]*disabled=""/);
  });
});

describe("Phase 8.9 Update AI Summary pass-through & strict error separation", () => {
  it("sends discoveredModel gemma-4-* directly without re-discovery when generating a module summary", async () => {
    const storage = makeMemoryStorage();
    saveByokConfig(
      {
        enabled: true,
        provider: "gemini",
        providerLabel: "Gemini",
        endpoint: "https://generativelanguage.googleapis.com/v1beta",
        discoveredModel: "gemma-4-27b-it",
        isValidated: true,
        apiKey: "AIzaDirectKey1234",
        persistLocally: true,
      },
      storage,
    );

    const fetchFn = vi.fn<typeof fetch>(async (url, init) => {
      const target = String(url);
      expect(target).toContain("/models/gemma-4-27b-it:generateContent");
      expect(target).not.toContain("AIzaDirectKey1234");
      expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("AIzaDirectKey1234");
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "Strong Jupiter influence in House 9." }] } }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const active = getActiveByokConfig(storage);
    const res = await executeModuleGeneration(
      AI_SUMMARY_MODULES[0]!,
      {
        activeClient: createInitialConsultationState("2026-12-29").activeClient,
        cursorDateIso: "2026-12-29",
        language: "en",
        kutumbaMembers: [],
        storage,
        onOpenSettings: vi.fn(),
      },
      active.provider ?? "gemini",
      active.discoveredModel ?? "",
      active.endpoint ?? "",
      fetchFn,
    );

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(res.status).toBe("SUCCESS");
    if (res.status === "SUCCESS") {
      expect(res.data.modelId).toBe("gemma-4-27b-it");
      expect(res.data.content).toBe("Strong Jupiter influence in House 9.");
    }
  });

  it("surfaces HTTP 429 API error message verbatim and never falls back to unconfigured-key text", async () => {
    const fetch429 = vi.fn<typeof fetch>(async () =>
      new Response(
        JSON.stringify({
          error: { code: 429, message: "Quota exceeded for metric: generate_content_free_tier_requests" },
        }),
        { status: 429, headers: { "content-type": "application/json" } },
      ),
    );

    const res = await generateLlmInsight(
      {
        config: {
          provider: "gemini",
          discoveredModel: "gemma-4-27b-it",
          apiKey: "AIzaQuotaKey5678",
        },
        userPrompt: "Summarize Kundali",
      },
      fetch429,
    );

    expect(res.status).toBe("FAILURE");
    if (res.status === "FAILURE") {
      expect(res.error.code).toBe("RateLimited");
      expect(res.error.message).toContain("429");
      expect(res.error.message).toContain("Quota exceeded for metric");
      expect(res.error.message.toLowerCase()).not.toContain("not configured");
      expect(res.error.message).not.toContain("AIzaQuotaKey5678");
    }

    const cardHtml = renderToStaticMarkup(
      <AiInsightCard
        configured
        language="en"
        providerLabel="Gemini"
        modelId="gemma-4-27b-it"
        state={res}
        onOpenSettings={vi.fn()}
        onGenerate={vi.fn()}
      />,
    );
    expect(cardHtml).toContain("Quota exceeded for metric");
    expect(cardHtml).toContain("Update AI Summary");
    expect(cardHtml.toLowerCase()).not.toContain("api key not configured for this session");
  });

  it("surfaces real network error messages verbatim and redacts secrets", async () => {
    const fetchNetErr = vi.fn<typeof fetch>(async () => {
      throw new TypeError("Failed to fetch for key AIzaSecretLeak9999");
    });

    const res = await generateLlmInsight(
      {
        config: {
          provider: "gemini",
          discoveredModel: "gemma-4",
          apiKey: "AIzaSecretLeak9999",
        },
        userPrompt: "Hi",
      },
      fetchNetErr,
    );
    expect(res.status).toBe("FAILURE");
    if (res.status === "FAILURE") {
      expect(res.error.code).toBe("NetworkFailed");
      expect(res.error.message).toContain("Failed to fetch");
      expect(res.error.message).not.toContain("AIzaSecretLeak9999");
      expect(res.error.message.toLowerCase()).not.toContain("not configured");
      expect(res.recoveryHint.toLowerCase()).not.toContain("update your api key");
    }
  });

  it("shows unconfigured-key message strictly when no key/endpoint is configured", async () => {
    const emptyStorage = makeMemoryStorage();
    const res = await executeModuleGeneration(
      AI_SUMMARY_MODULES[0]!,
      {
        activeClient: createInitialConsultationState("2026-12-29").activeClient,
        cursorDateIso: "2026-12-29",
        language: "en",
        kutumbaMembers: [],
        storage: emptyStorage,
        onOpenSettings: vi.fn(),
      },
      "gemini",
      "",
      "https://generativelanguage.googleapis.com/v1beta",
    );
    expect(res.status).toBe("FAILURE");
    if (res.status === "FAILURE") {
      expect(res.error.code).toBe("NotConfigured");
    }

    const html = renderToStaticMarkup(
      <AiSummariesPage
        activeClient={createInitialConsultationState("2026-12-29").activeClient}
        cursorDateIso="2026-12-29"
        language="en"
        kutumbaMembers={[]}
        storage={emptyStorage}
        onOpenSettings={vi.fn()}
      />,
    );
    expect(html).toContain("API key not configured");
    expect(html).not.toContain("Update AI Summary");
  });

  it("renders VaultAndByokPanel with active masked key and no manual model picker", () => {
    const html = renderToStaticMarkup(
      <VaultAndByokPanel
        clients={[]}
        searchQuery=""
        offlineSummary="Ready"
        byokProvider="Gemini"
        byokModelId="gemma-4-27b-it"
        byokMaskedKey="••••9876"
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
    expect(html).toContain("••••9876");
    expect(html).toContain("Validate &amp; Save");
    expect(html).toContain("Clear Key");
  });

  it("enforces strict LOC ceilings and zero type-escape/boolean-flag violations", () => {
    const files: ReadonlyArray<readonly [string, string, number]> = [
      ["localPrefs.ts", prefsSrc, 250],
      ["llmClient.ts", llmSrc, 250],
      ["AiInsightCard.tsx", cardSrc, 150],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
      ["AiSummariesPage.tsx", aiPageSrc, 150],
      ["consultationStore.ts", storeSrc, 250],
      ["App.tsx", appSrc, 150],
    ];
    for (const [name, src, maxLoc] of files) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} has ${lines} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} contains type escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
      expect(src, `${name} uses competing booleans`).not.toMatch(/\b(isLoading|isError|isReady|isSuccess|hasFailed)\b/);
    }
  });
});
