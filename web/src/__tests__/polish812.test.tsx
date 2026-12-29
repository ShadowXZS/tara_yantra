/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import { readCachedAiSummary, type SessionStorageLike } from "../ai/aiSummaryCache";
import {
  BATCH_MODULE_PREFIXES,
  BATCH_SUMMARY_MODULES,
  buildBatchCacheKeyInput,
  buildBatchModulePrompt,
  createInitialBatchState,
  runBatchAiSummaries,
  type BatchRunState,
} from "../ai/batchSummaryRunner";
import { AiSummariesPage } from "../pages/AiSummariesPage";
import { PrintReportSheet } from "../print/PrintReportSheet";
import {
  createInitialConsultationState,
  getAiSummaryCacheRevision,
  subscribeAiSummaryCache,
} from "../state/consultationStore";
import { saveByokConfig, type StorageLike } from "../storage/localPrefs";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import type { ChartOutput, Language } from "../types/contracts";
import type { ExportBundleInput } from "../prompts/buildExportBundle";
import batchSrc from "../ai/batchSummaryRunner.ts?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";
import aiPageSrc from "../pages/AiSummariesPage.tsx?raw";
import storeSrc from "../state/consultationStore.ts?raw";

const memLocal = (): StorageLike => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};
const memSession = (): SessionStorageLike => {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    key: (i) => Array.from(m.keys())[i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
};

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-812",
  input: {
    clientId: "Aarav Secret Person",
    birthDateIso: "1994-05-21",
    birthTimeLocal: "08:15:00",
    timezoneOffsetMinutes: 330,
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    placeLabel: "Bengaluru",
    birthTimeApproximate: false,
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "Sripati",
    backend: "Moshier",
    language: "en",
  },
  badge: {
    ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier",
    ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)", computedAtIso: "2026-12-29T00:00:00Z", birthTimeApproximate: false,
  },
  julianDayUt: 2449494.5, ayanamshaDeg: 23.78, ascendantDeg: 72.5,
  grahas: [
    { graha: "Sun", longitudeDeg: 36.2, signIndex: 1, degreeInSign: 6.2, nakshatraIndex: 2, pada: 3, houseNumber: 12, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 164.0, signIndex: 5, degreeInSign: 14.0, nakshatraIndex: 12, pada: 2, houseNumber: 4, speedDegPerDay: 13.0, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 192.0, signIndex: 6, degreeInSign: 12.0, nakshatraIndex: 14, pada: 2, houseNumber: 5, speedDegPerDay: 0.12, isRetrograde: false, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({ houseNumber: idx + 1, longitudeDeg: (idx * 30 + 60) % 360, signIndex: (idx + 2) % 12 })),
  vargas: [], sandhiAlerts: [], nodeMotionFlags: [], remedyGuardrails: [],
};

const FULL_INPUT: ExportBundleInput = {
  client: {
    fullName: "Aarav Secret Person",
    gender: "Male",
    birthDateIso: "1994-05-21",
    birthTimeLocal: "08:15:00",
    timezoneOffsetMinutes: 330,
    placeLabel: "Bengaluru",
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    birthTimeApproximate: false,
  },
  chart: SAMPLE_CHART,
  kutumbaMembers: [{
    memberId: "km-1", name: "Suresh Hidden Father", role: "Father",
    birthDateIso: "1962-03-11", tobUnknown: false, birthTimeLocal: "06:00:00",
    placeLabel: "Mysuru", latitudeDeg: 12.2958, longitudeDeg: 76.6394,
    fallbackNakshatra: "Rohini", fallbackRashi: "Taurus",
  }],
  milanMatches: [{ candidateId: "c1", candidateName: "Meera Hidden Match", name: "Meera Hidden Match", ashtakootaScore: 28 }],
  activeDate: "2026-12-29",
  language: "en",
};

const LETTERHEAD = {
  clinicName: "Clinic", titleQualifications: "", phoneWhatsapp: "", addressCity: "Bengaluru",
  emblem: "om" as const, logoPath: "/logo.svg" as const, updatedAtIso: "",
};

const configureKey = (storage: StorageLike, models: readonly string[] = ["model-primary", "model-fallback"]): void => {
  saveByokConfig({
    enabled: true, persistLocally: true, isValidated: true,
    provider: "gemini", providerLabel: "Gemini",
    endpoint: "https://generativelanguage.googleapis.com/v1beta",
    discoveredModel: models[0] ?? "model-primary",
    discoveredModels: [...models],
    apiKey: "AIzaSecretBatchKey9876",
  }, storage);
};

function maxFnLines(src: string): number {
  const lines = src.split("\n");
  let max = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^\s*(export\s+)?(async\s+)?function\s+\w+/.test(lines[i] ?? "")) continue;
    let depth = 0; let started = false; let j = i;
    for (; j < lines.length; j += 1) {
      for (const ch of lines[j] ?? "") {
        if (ch === "{") { depth += 1; started = true; }
        if (ch === "}") depth -= 1;
      }
      if (started && depth === 0) break;
    }
    max = Math.max(max, j - i + 1);
    i = j;
  }
  return max;
}

describe("Phase 8.12 Batch AI summary sequential runner", () => {
  it("runs all 6 modules strictly sequentially with zero overlap, emits status transitions, strips names, and writes cache", async () => {
    const local = memLocal();
    const session = memSession();
    configureKey(local);

    let inFlight = 0;
    let maxInFlight = 0;
    const seenPrompts: string[] = [];
    const seenTransitions: Array<readonly string[]> = [];
    let cacheNotifies = 0;
    const unsub = subscribeAiSummaryCache(() => { cacheNotifies += 1; });

    const fetchFn = vi.fn<typeof fetch>(async (_url, init) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      const body = typeof init?.body === "string" ? init.body : "";
      seenPrompts.push(body);
      await Promise.resolve();
      const idx = seenPrompts.length;
      inFlight -= 1;
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: `Summary #${idx} for module.` }] } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const revBefore = getAiSummaryCacheRevision();
    const finalState = await runBatchAiSummaries({
      clientJson: FULL_INPUT,
      activeDate: "2026-12-29",
      language: "en",
      storage: local,
      sessionStorage: session,
      fetchFn,
      delayFn: async () => undefined,
      randomFn: () => 0.5,
      onProgress: (st) => {
        seenTransitions.push(st.items.map((it) => `${it.moduleId}:${it.status}`));
      },
    });
    unsub();

    expect(BATCH_SUMMARY_MODULES).toEqual([
      "kundali-chart",
      "marriage-match",
      "family-reading",
      "numerology",
      "panchang-muhurta",
      "vault-export",
    ]);
    expect(finalState.status).toBe("SUCCESS");
    expect(maxInFlight).toBe(1);
    expect(seenPrompts).toHaveLength(6);
    expect(cacheNotifies).toBe(6);
    expect(getAiSummaryCacheRevision()).toBe(revBefore + 6);

    // Every module has a prefix constant and zero personal names leak into prompts
    for (let i = 0; i < BATCH_SUMMARY_MODULES.length; i += 1) {
      const modId = BATCH_SUMMARY_MODULES[i]!;
      expect(BATCH_MODULE_PREFIXES[modId].length).toBeGreaterThan(20);
      const body = seenPrompts[i]!;
      for (const forbidden of ["Aarav Secret Person", "Aarav", "Suresh Hidden Father", "Suresh", "Meera Hidden Match", "Meera", "AIzaSecretBatchKey9876"]) {
        expect(body).not.toContain(forbidden);
      }
      expect(body).toContain("1994-05-21");
      expect(finalState.items[i]?.status).toBe("Done");

      const keyInput = buildBatchCacheKeyInput(modId, FULL_INPUT, "2026-12-29", "en", "gemini", "model-primary");
      const cached = readCachedAiSummary(keyInput, session);
      expect(cached?.content).toBe(`Summary #${i + 1} for module.`);
    }

    // Verify Queued -> Generating -> Done ordering
    expect(seenTransitions[0]?.every((s) => s.endsWith(":Queued"))).toBe(true);
    expect(seenTransitions.some((snap) => snap.includes("kundali-chart:Generating"))).toBe(true);
    expect(seenTransitions.some((snap) => snap.includes("vault-export:Generating"))).toBe(true);
    expect(seenTransitions[seenTransitions.length - 1]?.every((s) => s.endsWith(":Done"))).toBe(true);
  });

  it("marks modules missing prerequisites as Skipped without aborting remaining modules", async () => {
    const local = memLocal();
    const session = memSession();
    configureKey(local);

    const minimalInput: ExportBundleInput = {
      client: {
        birthDateIso: "1994-05-21",
        birthTimeLocal: "08:15:00",
        timezoneOffsetMinutes: 330,
        placeLabel: "Bengaluru",
        latitudeDeg: 12.9716,
        longitudeDeg: 77.5946,
      },
      activeDate: "2026-12-29",
      language: "en",
    };

    const fetchFn = vi.fn<typeof fetch>(async () =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "Ready summary." }] } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const res = await runBatchAiSummaries({
      clientJson: minimalInput,
      activeDate: "2026-12-29",
      language: "en",
      storage: local,
      sessionStorage: session,
      fetchFn,
      delayFn: async () => undefined,
      randomFn: () => 0.5,
    });

    expect(res.status).toBe("SUCCESS");
    const byId = Object.fromEntries(res.items.map((it) => [it.moduleId, it.status]));
    expect(byId["kundali-chart"]).toBe("Skipped");
    expect(byId["marriage-match"]).toBe("Skipped");
    expect(byId["family-reading"]).toBe("Skipped");
    expect(byId["numerology"]).toBe("Done");
    expect(byId["panchang-muhurta"]).toBe("Done");
    expect(byId["vault-export"]).toBe("Done");
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it("applies 503 retry + fallback and surfaces genuine Error without masking as unconfigured", async () => {
    const local = memLocal();
    const session = memSession();
    configureKey(local, ["busy-model", "ok-model"]);

    const fetchFn = vi.fn<typeof fetch>(async (url) => {
      const m = /models\/([^:]+):generateContent/.exec(String(url));
      const model = m?.[1] ?? "";
      if (model === "busy-model") {
        return new Response(JSON.stringify({ error: { code: 503, message: "High demand" } }), { status: 503 });
      }
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "Fallback succeeded." }] } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const okRes = await runBatchAiSummaries({
      clientJson: { ...(FULL_INPUT.client ? { client: FULL_INPUT.client } : {}), chart: SAMPLE_CHART, activeDate: "2026-12-29" },
      activeDate: "2026-12-29",
      language: "en",
      storage: local,
      sessionStorage: session,
      fetchFn,
      delayFn: async () => undefined,
      randomFn: () => 0.5,
    });
    expect(okRes.status).toBe("SUCCESS");
    expect(okRes.items.find((x) => x.moduleId === "kundali-chart")?.status).toBe("Done");
    expect(okRes.items.find((x) => x.moduleId === "kundali-chart")?.modelId).toBe("ok-model");

    // Exhausted 429 records real Error status without pretending key is unconfigured
    const errFetch = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ error: { code: 429, message: "Quota exceeded" } }), { status: 429 }),
    );
    const errRes = await runBatchAiSummaries({
      clientJson: { ...(FULL_INPUT.client ? { client: FULL_INPUT.client } : {}), chart: SAMPLE_CHART, activeDate: "2026-12-29" },
      activeDate: "2026-12-29",
      language: "en",
      storage: local,
      sessionStorage: session,
      fetchFn: errFetch,
      delayFn: async () => undefined,
      randomFn: () => 0.5,
    });
    const kundaliErr = errRes.items.find((x) => x.moduleId === "kundali-chart");
    expect(kundaliErr?.status).toBe("Error");
    expect(kundaliErr?.message).toContain("429");
    expect((kundaliErr?.message ?? "").toLowerCase()).not.toContain("not configured");
  });

  it("refuses to call fetch when unconfigured and locks prompts to active locale", async () => {
    const empty = memLocal();
    const fetchFn = vi.fn<typeof fetch>();
    const res = await runBatchAiSummaries({
      clientJson: FULL_INPUT, activeDate: "2026-12-29", language: "kn", storage: empty, fetchFn,
    });
    expect(res.status).toBe("FAILURE");
    expect(fetchFn).not.toHaveBeenCalled();

    const knPrompt = buildBatchModulePrompt("kundali-chart", FULL_INPUT, "2026-12-29", "kn");
    expect(knPrompt).toContain("Kannada");
    expect(knPrompt).not.toContain("Aarav");

    const hiPrompt = buildBatchModulePrompt("numerology", FULL_INPUT, "2026-12-29", "hi");
    expect(hiPrompt).toContain("Devanagari");
    expect(hiPrompt).not.toContain("Aarav");
  });

  it("propagates batch Done cache entries immediately to AiSummariesPage and PrintReportSheet", async () => {
    const local = memLocal();
    const session = memSession();
    configureKey(local, ["gemini-live"]);
    const fetchFn = vi.fn<typeof fetch>(async () =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "Live batch Kundali briefing." }] } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    await runBatchAiSummaries({
      clientJson: FULL_INPUT, activeDate: "2026-12-29", language: "en",
      storage: local, sessionStorage: session, fetchFn, delayFn: async () => undefined, randomFn: () => 0.5,
    });

    const base = createInitialConsultationState("2026-12-29");
    const activeClient = {
      ...base.activeClient,
      fullName: "Aarav Secret Person",
      gender: "Male" as const,
      birthDateIso: "1994-05-21",
      birthTimeLocal: "08:15:00",
      placeLabel: "Bengaluru",
      latitudeDeg: 12.9716,
      longitudeDeg: 77.5946,
      timezoneOffsetMinutes: 330,
    };
    const hubHtml = renderToStaticMarkup(
      createElement(AiSummariesPage, {
        activeClient, chart: SAMPLE_CHART, cursorDateIso: "2026-12-29",
        language: "en", kutumbaMembers: FULL_INPUT.kutumbaMembers ?? [],
        storage: local, sessionStorage: session, aiConfigured: true,
        aiProvider: "gemini", aiModelId: "gemini-live", onOpenSettings: vi.fn(),
      }),
    );
    expect(hubHtml).toContain("Live batch Kundali briefing.");

    const cached = readCachedAiSummary(
      buildBatchCacheKeyInput("kundali-chart", FULL_INPUT, "2026-12-29", "en", "gemini", "gemini-live"),
      session,
    );
    const pdfHtml = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "single_kundali", language: "en", title: "Kundali",
        letterhead: LETTERHEAD, showLetterhead: false,
        verificationUrl: "https://tarayantra.local", chart: SAMPLE_CHART,
        aiConfigured: true, aiSummary: cached?.content ?? null,
      }),
    );
    expect(pdfHtml).toContain("Live batch Kundali briefing.");
  });
});

describe("Phase 8.12 VaultAndByokPanel UI, i18n parity & LOC ceilings", () => {
  it("disables Generate All AI Summaries with localized prompt when unconfigured and renders all status labels", () => {
    for (const lang of ["en", "kn", "hi"] as readonly Language[]) {
      const uncfgHtml = renderToStaticMarkup(
        createElement(VaultAndByokPanel, {
          clients: [], searchQuery: "", offlineSummary: "Ready",
          byokProvider: "Gemini", byokMaskedKey: "", byokState: { status: "IDLE" },
          language: lang, onSearchChange: vi.fn(), onSaveClient: vi.fn(),
          onResolveDuplicate: vi.fn(), onSaveSnapshot: vi.fn(), onRestoreSnapshot: vi.fn(),
          onExportFile: vi.fn(), onImportFile: vi.fn(), onCopyPrompt: vi.fn(),
          onSaveByok: vi.fn(), onClearByok: vi.fn(),
        }),
      );
      expect(uncfgHtml).toContain('data-action="generate-all-ai-summaries"');
      expect(uncfgHtml).toContain("disabled");
      expect(uncfgHtml).toContain(translate("ai.generateAllSummaries", lang));
      expect(uncfgHtml).toContain(translate("ai.updateKeyToGenerateAll", lang));
    }

    const batchState: BatchRunState = {
      ...createInitialBatchState(),
      status: "PROCESSING",
      currentModuleId: "marriage-match",
      items: [
        { moduleId: "kundali-chart", status: "Done" },
        { moduleId: "marriage-match", status: "Generating" },
        { moduleId: "family-reading", status: "Skipped" },
        { moduleId: "numerology", status: "Error", message: "HTTP 429" },
        { moduleId: "panchang-muhurta", status: "Queued" },
        { moduleId: "vault-export", status: "Queued" },
      ],
    };
    const cfgHtml = renderToStaticMarkup(
      createElement(VaultAndByokPanel, {
        clients: [], searchQuery: "", offlineSummary: "Ready",
        byokProvider: "Gemini", byokMaskedKey: "••••9876",
        byokState: { status: "IDLE" }, language: "en",
        aiConfigured: true, batchState,
        onSearchChange: vi.fn(), onSaveClient: vi.fn(), onResolveDuplicate: vi.fn(),
        onSaveSnapshot: vi.fn(), onRestoreSnapshot: vi.fn(), onExportFile: vi.fn(),
        onImportFile: vi.fn(), onCopyPrompt: vi.fn(), onSaveByok: vi.fn(), onClearByok: vi.fn(),
      }),
    );
    expect(cfgHtml).toContain("ty-vp-btn-primary");
    for (const label of ["Queued", "Generating", "Done", "Skipped", "Error"]) {
      expect(cfgHtml).toContain(label);
    }
  });

  it("maintains 100% EN/KN/HI key parity and obeys LOC/function/hex/type-escape ceilings", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);

    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["batchSummaryRunner.ts", batchSrc, 220],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
      ["AiSummariesPage.tsx", aiPageSrc, 150],
      ["consultationStore.ts", storeSrc, 250],
    ];
    for (const [name, src, maxLoc] of checks) {
      expect(src.trimEnd().split("\n").length, `${name} exceeded ${maxLoc} LOC`).toBeLessThanOrEqual(maxLoc);
      expect(maxFnLines(src), `${name} function exceeded 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name} contains raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
    expect(batchSrc).not.toMatch(/Promise\.all/);
  });
});
