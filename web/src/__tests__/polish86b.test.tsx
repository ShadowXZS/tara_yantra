/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import llmSrc from "../ai/llmClient.ts?raw";
import cardSrc from "../components/ai/AiInsightCard.tsx?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";
import appSrc from "../App.tsx?raw";
import {
  discoverAvailableModels,
  generateLlmInsight,
  resolveBestModel,
  validateLlmConfig,
} from "../ai/llmClient";
import { AiInsightCard } from "../components/ai/AiInsightCard";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import { App } from "../App";
import { createInitialConsultationState } from "../state/consultationStore";

describe("Phase 8.6b Model-Agnostic LLM Client Auto-Resolution", () => {
  it("resolves best available model dynamically for Gemini, OpenAI, Anthropic, OpenRouter, and Ollama", async () => {
    const geminiFetch = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toContain("/models");
      expect(String(url)).not.toContain("gem-secret");
      return new Response(
        JSON.stringify({
          models: [
            { name: "models/embedding-001", supportedGenerationMethods: ["embedContent"] },
            { name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] },
            { name: "models/gemini-1.5-pro", supportedGenerationMethods: ["generateContent"] },
          ],
        }),
        { status: 200 },
      );
    });
    const gemDisc = await discoverAvailableModels(
      { provider: "gemini", apiKey: "gem-secret", modelMode: "auto" },
      geminiFetch,
    );
    expect(gemDisc.source).toBe("discovered");
    expect(gemDisc.selectedModel).toBe("gemini-2.5-flash");
    expect(gemDisc.models).not.toContain("embedding-001");

    const openaiFetch = vi.fn<typeof fetch>(async () =>
      new Response(
        JSON.stringify({
          data: [
            { id: "text-embedding-3-small" },
            { id: "gpt-4.1-mini" },
            { id: "gpt-4o" },
          ],
        }),
        { status: 200 },
      ),
    );
    const oaDisc = await discoverAvailableModels(
      { provider: "openai", apiKey: "sk-openai-1234", modelMode: "auto" },
      openaiFetch,
    );
    expect(oaDisc.source).toBe("discovered");
    expect(oaDisc.models).not.toContain("text-embedding-3-small");
    expect(oaDisc.selectedModel).toBe("gpt-4.1-mini");

    const anthropicFetch = vi.fn<typeof fetch>(async (_url, init) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("x-api-key")).toBe("sk-ant-1234");
      return new Response(
        JSON.stringify({ data: [{ id: "claude-sonnet-4-20250514" }, { id: "claude-3-5-haiku-latest" }] }),
        { status: 200 },
      );
    });
    const anDisc = await discoverAvailableModels(
      { provider: "anthropic", apiKey: "sk-ant-1234", modelMode: "auto" },
      anthropicFetch,
    );
    expect(anDisc.source).toBe("discovered");
    expect(anDisc.selectedModel).toBe("claude-sonnet-4-20250514");

    const openRouterFetch = vi.fn<typeof fetch>(async () =>
      new Response(
        JSON.stringify({ data: [{ id: "meta-llama/llama-3.3-70b-instruct" }, { id: "openai/gpt-4o-mini" }] }),
        { status: 200 },
      ),
    );
    const orDisc = await discoverAvailableModels(
      { provider: "openrouter", apiKey: "or-1234", modelMode: "auto" },
      openRouterFetch,
    );
    expect(orDisc.source).toBe("discovered");
    expect(orDisc.selectedModel).toBe("meta-llama/llama-3.3-70b-instruct");

    const ollamaFetch = vi.fn<typeof fetch>(async (url) => {
      expect(String(url)).toBe("http://localhost:11434/api/tags");
      return new Response(
        JSON.stringify({ models: [{ name: "qwen2.5:7b" }, { name: "llama3.2:3b" }] }),
        { status: 200 },
      );
    });
    const olDisc = await discoverAvailableModels(
      { provider: "ollama", endpointUrl: "http://localhost:11434", modelMode: "auto" },
      ollamaFetch,
    );
    expect(olDisc.source).toBe("discovered");
    expect(olDisc.selectedModel).toBe("qwen2.5:7b");
    expect(olDisc.models).toEqual(["qwen2.5:7b", "llama3.2:3b"]);
  });

  it("respects manual model override when modelMode is manual and falls back gracefully on discovery failure", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response("fail", { status: 500 }));
    const manual = await resolveBestModel(
      { provider: "openai", apiKey: "sk-1234", modelMode: "manual", model: "my-custom-model" },
      fetchMock,
    );
    expect(manual).toBe("my-custom-model");
    expect(fetchMock).not.toHaveBeenCalled();

    const fallback = await resolveBestModel(
      { provider: "gemini", apiKey: "gem-1234", modelMode: "auto" },
      fetchMock,
    );
    expect(fallback).toBe("");

    const autoChatFetch = vi.fn<typeof fetch>(async (url, init) => {
      if (String(url).endsWith("/api/tags")) {
        return new Response(JSON.stringify({ models: [{ name: "mistral:7b" }] }), { status: 200 });
      }
      const parsed = JSON.parse(String(init?.body ?? "{}")) as { model?: string };
      expect(parsed.model).toBe("mistral:7b");
      return new Response(JSON.stringify({ message: { content: "Auto-selected mistral reply." } }), { status: 200 });
    });
    const gen = await generateLlmInsight(
      { config: { provider: "ollama", endpointUrl: "http://localhost:11434", modelMode: "auto" }, userPrompt: "Test" },
      autoChatFetch,
    );
    expect(gen.status).toBe("SUCCESS");
    if (gen.status === "SUCCESS") {
      expect(gen.data.modelId).toBe("mistral:7b");
      expect(gen.data.content).toBe("Auto-selected mistral reply.");
    }

    const val = await validateLlmConfig(
      { provider: "ollama", endpointUrl: "http://localhost:11434", modelMode: "auto" },
      autoChatFetch,
    );
    expect(val.status).toBe("SUCCESS");
    if (val.status === "SUCCESS") {
      expect(val.data.modelId).toBe("mistral:7b");
    }
  });
});

describe("Phase 8.6b AiInsightCard blue Update AI Summary button & localization", () => {
  it("renders blue primary Update AI Summary button when configured across IDLE, SUCCESS, and FAILURE in en/kn/hi", () => {
    const enIdle = renderToStaticMarkup(
      <AiInsightCard configured={true} language="en" state={{ status: "IDLE" }} onGenerate={vi.fn()} onRefresh={vi.fn()} onOpenSettings={vi.fn()} />,
    );
    expect(enIdle).toContain("Update AI Summary");
    expect(enIdle).toContain('data-action="update-ai-summary"');
    expect(enIdle).toContain("ty-ai-btn-primary");
    expect(enIdle).toContain("ty-touch-target");

    const enSuccess = renderToStaticMarkup(
      <AiInsightCard
        configured={true}
        language="en"
        state={{
          status: "SUCCESS",
          data: { requestId: "r1", language: "en", modelId: "gemini-2.5-flash", content: "Clear transit.", receivedAtIso: "2026-12-29T10:00:00Z" },
          completedAtMs: 1,
        }}
        onRefresh={vi.fn()}
        onOpenSettings={vi.fn()}
      />,
    );
    expect(enSuccess).toContain("Update AI Summary");
    expect(enSuccess).toContain("ty-ai-btn-primary");

    const knHtml = renderToStaticMarkup(
      <AiInsightCard configured={true} language="kn" state={{ status: "IDLE" }} onGenerate={vi.fn()} onOpenSettings={vi.fn()} />,
    );
    expect(knHtml).toContain("ಎಐ ಸಾರಾಂಶ ನವೀಕರಿಸಿ");

    const hiHtml = renderToStaticMarkup(
      <AiInsightCard configured={true} language="hi" state={{ status: "IDLE" }} onGenerate={vi.fn()} onOpenSettings={vi.fn()} />,
    );
    expect(hiHtml).toContain("एआई सारांश अपडेट करें");
  });

  it("renders localized missing-key CTA using onOpenByokSettings when unconfigured", () => {
    const cb = vi.fn();
    const enHtml = renderToStaticMarkup(
      <AiInsightCard configured={false} language="en" state={{ status: "IDLE" }} onOpenSettings={vi.fn()} onOpenByokSettings={cb} />,
    );
    expect(enHtml).toContain("Open API Key Settings");
    expect(enHtml).not.toContain("Update AI Summary");

    const knHtml = renderToStaticMarkup(
      <AiInsightCard configured={false} language="kn" state={{ status: "IDLE" }} onOpenSettings={vi.fn()} />,
    );
    expect(knHtml).toContain("ಕೀಲಿ ಸೆಟ್ಟಿಂಗ್‌ಗಳನ್ನು ತೆರೆಯಿರಿ");

    const hiHtml = renderToStaticMarkup(
      <AiInsightCard configured={false} language="hi" state={{ status: "IDLE" }} onOpenSettings={vi.fn()} />,
    );
    expect(hiHtml).toContain("कुंजी सेटिंग्स खोलें");
  });
});

describe("Phase 8.6b VaultAndByokPanel & App openByokSettings wiring", () => {
  it("renders #byok-settings-panel anchor with minimal Provider + Endpoint + API Key + Validate & Save + Clear Key", () => {
    const html = renderToStaticMarkup(
      <VaultAndByokPanel
        clients={[]}
        searchQuery=""
        offlineSummary="Local rule summary."
        byokProvider="Ollama"
        byokModelMode="auto"
        byokEndpointUrl="http://localhost:11434"
        byokMaskedKey="sk-live-secret-9876"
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
    expect(html).toContain('id="byok-settings-panel"');
    expect(html).toContain("Validate &amp; Save");
    expect(html).toContain("Clear Key");
    expect(html).toContain("http://localhost:11434");
    expect(html).toContain("••••9876");
    expect(html).not.toContain("sk-live-secret-9876");
  });

  it("wires openByokSettings in App.tsx across pages and renders #byok-settings-panel on vault page", () => {
    expect(appSrc).toContain("openByokSettings");
    expect(appSrc).toContain("byok-settings-panel");
    expect(appSrc).toContain("onOpenAiSettings={openByokSettings}");
    expect(appSrc).toContain("onOpenSettings={openByokSettings}");

    const vaultHtml = renderToStaticMarkup(
      <App initialState={createInitialConsultationState("2026-12-29")} initialPage="vault" />,
    );
    expect(vaultHtml).toContain('id="byok-settings-panel"');

    const aiHubHtml = renderToStaticMarkup(
      <App
        initialState={{
          ...createInitialConsultationState("2026-12-29"),
          byokMasked: { enabled: true, provider: "ollama", providerLabel: "Ollama", endpointUrl: "http://localhost:11434", hasKey: false, persistLocally: false },
        }}
        initialPage="ai_summaries"
      />,
    );
    expect(aiHubHtml).toContain('data-ai-hub="two-pane"');
    expect(aiHubHtml).toContain('data-action="hub-generate"');
    expect(aiHubHtml).toContain("Ollama");
  });

  it("enforces strict LOC ceilings, zero raw hex, zero type escapes, and zero competing booleans", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["llmClient.ts", llmSrc, 250],
      ["AiInsightCard.tsx", cardSrc, 150],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
      ["App.tsx", appSrc, 150],
    ];
    for (const [name, src, maxLoc] of checks) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} has ${lines} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} uses type escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
      expect(src, `${name} uses competing booleans`).not.toMatch(/\b(isLoading|isError|isReady|isSuccess|hasFailed)\b/);
    }
  });
});
