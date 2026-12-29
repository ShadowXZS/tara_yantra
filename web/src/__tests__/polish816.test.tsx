/// <reference types="vite/client" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { initSync } from "../wasm/pkg/jyotish_core";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import {
  AI_PROMPT_PREFIXES,
  buildCleanJsonPayload,
  buildPrefixedPrompt,
  getAiPromptPrefix,
  stripDraftMonologue,
  type AiPromptModuleKey,
} from "../ai-prompt-prefixes";
import { readCachedAiSummary, type SessionStorageLike } from "../ai/aiSummaryCache";
import {
  BATCH_SUMMARY_MODULES,
  buildBatchCacheKeyInput,
  buildBatchModulePrompt,
  runBatchAiSummaries,
} from "../ai/batchSummaryRunner";
import { generateLlmInsight } from "../ai/llmClient";
import { AiInsightCard, buildDefaultInsightPrompt } from "../components/ai/AiInsightCard";
import { HouseholdKundaliStrip } from "../components/kutumba/HouseholdKundaliStrip";
import { HouseMeshInspector } from "../components/kutumba/HouseMeshInspector";
import { KutumbaPage } from "../pages/KutumbaPage";
import {
  computeMemberChart,
  createConsultationStore,
  createInitialConsultationState,
  deriveHouseMesh,
  deriveMemberKundalis,
  getActiveExportFallback,
  setActiveConsultationState,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import { saveByokConfig, type StorageLike } from "../storage/localPrefs";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import type { ChartOutput, Language } from "../types/contracts";

const WASM_PATH = resolve(process.cwd(), "src/wasm/pkg/jyotish_core_bg.wasm");
initSync({ module: readFileSync(WASM_PATH) });

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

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

const mkMember = (id: string, role: KutumbaMemberRecord["role"], name: string, dob: string, tob = "08:30:00", tobUnknown = false, nak = "Rohini", rashi = "Taurus"): KutumbaMemberRecord => ({
  memberId: id, name, role, birthDateIso: dob, tobUnknown,
  birthTimeLocal: tobUnknown ? "" : tob, placeLabel: "Bengaluru",
  latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
  fallbackNakshatra: nak, fallbackRashi: rashi,
});

const MEMBERS: readonly KutumbaMemberRecord[] = [
  mkMember("f1", "Father", "RameshHidden", "1962-03-10", "06:15:00", false),
  mkMember("m1", "Mother", "LakshmiHidden", "1964-02-12", "", true, "Magha", "Leo"),
  mkMember("w1", "Wife", "PriyaHidden", "1992-08-04", "10:45:00", false),
  mkMember("so1", "Son", "AaravHidden", "2018-06-14", "14:20:00", false),
  mkMember("da1", "Daughter", "DiyaHidden", "2021-01-22", "09:10:00", false),
  mkMember("si1", "Sister", "KavyaHidden", "1996-08-24", "07:05:00", false),
];

const CLIENT_PROFILE = {
  fullName: "RandomHidden",
  gender: "Male" as const,
  birthDateIso: "1990-05-15",
  birthTimeLocal: "08:30:00",
  birthTimeApproximate: false,
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  tzRuleNote: "",
  locationSource: "offline" as const,
};

const setupActiveStore = () => {
  const store = createConsultationStore(createInitialConsultationState("2026-12-29"), null);
  store.dispatch({ type: "COMPLETE_ONBOARDING", profile: CLIENT_PROFILE });
  const chart = computeMemberChart({ ...mkMember("primary", "Father", "RandomHidden", "1990-05-15", "08:30:00", false) }, "en", "Lahiri");
  if (chart) {
    store.dispatch({ type: "CHART_START", progress: "Computing chart", startedAtMs: 0 });
    store.dispatch({ type: "CHART_SUCCESS", data: chart, completedAtMs: 1 });
  }
  for (const m of MEMBERS) store.addMember(m);
  return { store, chart: chart as ChartOutput };
};

describe("Phase 8.16 ai-prompt-prefixes & name-free structured JSON payload", () => {
  it("exports all 6 dedicated prefix files with DOB (DD/MM/YYYY), zero personal names, locale lock & final-summary-only rules", () => {
    const expectedModules: readonly AiPromptModuleKey[] = [
      "kundali-chart", "marriage-match", "family-reading", "numerology", "panchang-muhurta", "vault-export",
    ];
    for (const id of expectedModules) {
      expect(AI_PROMPT_PREFIXES[id].length).toBeGreaterThan(40);
      expect(getAiPromptPrefix(id)).toBe(AI_PROMPT_PREFIXES[id]);
    }

    const { chart } = setupActiveStore();
    const input = {
      client: CLIENT_PROFILE, chart, kutumbaMembers: MEMBERS,
      milanMatches: [{ candidateId: "c1", candidateName: "MeeraHidden", name: "MeeraHidden", ashtakootaScore: 29 }],
      activeDate: "2026-12-29", language: "en" as const,
    };

    const cleanJson = buildCleanJsonPayload(input, "2026-12-29", "en");
    expect(cleanJson).toContain("15/05/1990");
    for (const secretName of ["RandomHidden", "RameshHidden", "LakshmiHidden", "PriyaHidden", "MeeraHidden", "KavyaHidden"]) {
      expect(cleanJson).not.toContain(secretName);
    }

    for (const lang of ["en", "kn", "hi"] as readonly Language[]) {
      const prompt = buildPrefixedPrompt("kundali-chart", input, "2026-12-29", lang);
      expect(prompt).toContain("15/05/1990");
      expect(prompt).toContain("ONLY the final formatted summary");
      expect(prompt).not.toContain("RandomHidden");
      expect(prompt).not.toContain("Date of Birth: Unavailable");
      if (lang === "kn") expect(prompt).toContain("Kannada");
      if (lang === "hi") expect(prompt).toContain("Devanagari");
    }

    setActiveConsultationState(null);
  });

  it("strips Draft 1/2 internal monologue & sends default final-summary-only systemInstruction in llmClient", async () => {
    const rawMonologue = "Draft 1 (Internal Monologue): Think about Lagna.\nDraft 2 (More formal): Refine wording.\nFinal Summary:\nTaurus Lagna brings grounded focus and steady progress.";
    const cleaned = stripDraftMonologue(rawMonologue);
    expect(cleaned).toBe("Taurus Lagna brings grounded focus and steady progress.");
    expect(cleaned).not.toContain("Draft 1");
    expect(cleaned).not.toContain("Internal Monologue");

    let capturedBody = "";
    const fetchFn = vi.fn<typeof fetch>(async (_url, init) => {
      capturedBody = typeof init?.body === "string" ? init.body : "";
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: rawMonologue }] } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });
    const res = await generateLlmInsight({
      config: { provider: "gemini", apiKey: "AIzaTestClean1234", model: "test-model", storage: null },
      userPrompt: "Provide summary.",
    }, fetchFn);
    expect(capturedBody).toContain("systemInstruction");
    expect(capturedBody).toContain("final formatted summary");
    expect(res.status).toBe("SUCCESS");
    if (res.status === "SUCCESS") {
      expect(res.data.content).toBe("Taurus Lagna brings grounded focus and steady progress.");
      expect(res.data.content).not.toContain("Draft 1");
    }
  });

  it("uses active client DOB in AiInsightCard prompt instead of 'Date of Birth: Unavailable'", () => {
    const { store } = setupActiveStore();
    expect(store.getState().activeClient.birthDateIso).toBe("1990-05-15");
    const prompt = buildDefaultInsightPrompt({ title: "Kundali & Chart", language: "en" });
    expect(prompt).toContain("15/05/1990");
    expect(prompt).not.toContain("Date of Birth: Unavailable");
    expect(prompt).not.toContain("RandomHidden");
    const html = renderToStaticMarkup(
      createElement(AiInsightCard, { language: "en", state: { status: "IDLE" }, configured: true, onOpenSettings: vi.fn() }),
    );
    expect(html).toContain("Update AI Summary");
    setActiveConsultationState(null);
  });
});

describe("Phase 8.16 Kutumba real WASM Natal/Gochara charts & House Mesh", () => {
  it("computes real Natal and Gochara charts for TOB-known members without false TOB Unknown badges", () => {
    const { store, chart: clientChart } = setupActiveStore();
    const pageHtml = renderToStaticMarkup(
      createElement(KutumbaPage, {
        store, members: MEMBERS, edges: [], cursorDateIso: "2026-12-29",
        playback: "PAUSED", stepUnit: "day", language: "en",
        onAddMember: vi.fn(), onDeleteMember: vi.fn(), onCursorChange: vi.fn(),
        onStep: vi.fn(), onUnitChange: vi.fn(), onTogglePlayback: vi.fn(), onJumpBoundary: vi.fn(),
      }),
    );
    // Real charts exist -> never show fallback message when TOB is known
    expect(pageHtml).not.toContain("Full South/North chart appears once the birth chart is computed for this member.");
    // Mother is genuinely TOB Unknown, so badge still appears once for her
    expect(pageHtml).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    // Father, Wife, Son, Daughter, Sister have real computed Lagna badges
    expect(pageHtml).toContain("Lagna:");
    expect(pageHtml).toContain("House Mesh Co-Relation");
    expect(pageHtml).toContain("Client → Member");
    expect(pageHtml).toContain("Member → Client");

    // Expand Wife chart directly in HouseholdKundaliStrip (without passing memberChartsById)
    const computedCharts: Record<string, ChartOutput> = {};
    for (const m of MEMBERS) {
      const c = computeMemberChart(m, "en", "Lahiri");
      if (c) computedCharts[m.memberId] = c;
    }
    expect(Object.keys(computedCharts).sort()).toEqual(["da1", "f1", "si1", "so1", "w1"]);
    expect(computedCharts["m1"]).toBeUndefined();

    const kundalis = deriveMemberKundalis(MEMBERS, computedCharts, "2026-12-29");
    const stripNatal = renderToStaticMarkup(
      createElement(HouseholdKundaliStrip, {
        clientName: "RandomHidden", clientBirthDateIso: "1990-05-15", clientChart,
        memberKundalis: kundalis, defaultExpandedId: "w1", chartMode: "natal",
        cursorDateIso: "2026-12-29", language: "en",
      }),
    );
    expect(stripNatal).toContain("<svg");
    expect(stripNatal).toContain("<table");
    expect(stripNatal).not.toContain("Full South/North chart appears once the birth chart is computed for this member.");

    const stripGochara = renderToStaticMarkup(
      createElement(HouseholdKundaliStrip, {
        clientName: "RandomHidden", clientBirthDateIso: "1990-05-15", clientChart,
        memberKundalis: kundalis, defaultExpandedId: "w1", chartMode: "gochara",
        cursorDateIso: "2026-12-29", language: "en",
      }),
    );
    expect(stripGochara).toContain('data-chart-mode="gochara"');
    expect(stripGochara).toContain("<svg");
    expect(stripGochara).toContain("29/12/2026");

    const meshPairs = deriveHouseMesh(
      { ...mkMember("primary", "Father", "RandomHidden", "1990-05-15", "08:30:00", false) },
      MEMBERS, "2026-12-29", clientChart, computedCharts,
    );
    const wifePair = meshPairs.find((p) => p.memberId === "w1");
    expect(wifePair?.clientLagnaKnown).toBe(true);
    expect(wifePair?.memberLagnaKnown).toBe(true);
    expect(wifePair?.clientToMemberMoonHouse).not.toBeNull();
    expect(wifePair?.memberToClientMoonHouse).not.toBeNull();
    const momPair = meshPairs.find((p) => p.memberId === "m1");
    expect(momPair?.memberLagnaKnown).toBe(false);
    expect(momPair?.clientToMemberMoonHouse).toBeNull();

    const meshHtml = renderToStaticMarkup(createElement(HouseMeshInspector, { pairs: meshPairs, selectedMemberId: "w1", language: "en" }));
    expect(meshHtml).toContain("Cause");
    expect(meshHtml).toContain("Effect");
    setActiveConsultationState(null);
  });
});

describe("Phase 8.16 Vault Generate All AI Summaries client data resolution", () => {
  it("resolves active client & computed chart when VaultAndByokPanel lacks explicit clientJson and never falsely skips", async () => {
    const { store } = setupActiveStore();
    const fallback = getActiveExportFallback();
    expect(fallback).not.toBeNull();
    expect(fallback?.chart).toBeTruthy();
    expect(Array.isArray(fallback?.["kutumbaMembers"]) ? fallback["kutumbaMembers"].length : 0).toBe(6);

    const local = memLocal();
    const session = memSession();
    saveByokConfig({
      enabled: true, persistLocally: true, isValidated: true,
      provider: "gemini", providerLabel: "Gemini",
      endpoint: "https://generativelanguage.googleapis.com/v1beta",
      discoveredModel: "model-live", discoveredModels: ["model-live"], apiKey: "AIzaBatch816Key",
    }, local);

    const fetchFn = vi.fn<typeof fetch>(async () =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "Verified final summary." }] } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const res = await runBatchAiSummaries({
      clientJson: null, activeDate: "2026-12-29", language: "en",
      storage: local, sessionStorage: session, fetchFn, delayFn: async () => undefined, randomFn: () => 0.5,
    });
    expect(res.status).toBe("SUCCESS");
    for (const it of res.items) {
      expect(it.message ?? "").not.toContain("Client data not available");
    }
    const byId = Object.fromEntries(res.items.map((it) => [it.moduleId, it.status]));
    expect(byId["kundali-chart"]).toBe("Done");
    expect(byId["family-reading"]).toBe("Done");
    expect(byId["numerology"]).toBe("Done");
    expect(byId["panchang-muhurta"]).toBe("Done");
    expect(byId["vault-export"]).toBe("Done");

    const promptCheck = buildBatchModulePrompt("kundali-chart", fallback, "2026-12-29", "en");
    expect(promptCheck).toContain("15/05/1990");
    expect(promptCheck).not.toContain("RandomHidden");
    expect(promptCheck).not.toContain("Date of Birth: Unavailable");

    const cached = readCachedAiSummary(buildBatchCacheKeyInput("kundali-chart", fallback, "2026-12-29", "en", "gemini", "model-live"), session);
    expect(cached?.content).toBe("Verified final summary.");

    const vaultHtml = renderToStaticMarkup(
      createElement(VaultAndByokPanel, {
        clients: [], searchQuery: "", offlineSummary: "Ready",
        byokProvider: "Gemini", byokMaskedKey: "••••Key", byokState: { status: "IDLE" },
        aiConfigured: true, storage: local, sessionStorage: session, language: "en",
        onSearchChange: vi.fn(), onSaveClient: vi.fn(), onResolveDuplicate: vi.fn(),
        onSaveSnapshot: vi.fn(), onRestoreSnapshot: vi.fn(), onExportFile: vi.fn(),
        onImportFile: vi.fn(), onCopyPrompt: vi.fn(), onSaveByok: vi.fn(), onClearByok: vi.fn(),
      }),
    );
    expect(vaultHtml).toContain("Generate All AI Summaries");
    expect(vaultHtml).not.toContain("RandomHidden");
    expect(store.getState().kutumbaMembers).toHaveLength(6);
    expect(BATCH_SUMMARY_MODULES).toHaveLength(6);
    setActiveConsultationState(null);
  });

  it("maintains 100% EN/KN/HI key parity and zero Latin leaks", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    for (const lang of ["kn", "hi"] as const) {
      for (const key of enKeys) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
      }
    }
    const knCard = renderToStaticMarkup(createElement(AiInsightCard, { language: "kn", configured: true, state: { status: "IDLE" }, onOpenSettings: vi.fn() }));
    const hiCard = renderToStaticMarkup(createElement(AiInsightCard, { language: "hi", configured: true, state: { status: "IDLE" }, onOpenSettings: vi.fn() }));
    expect(knCard).toMatch(KANNADA_RE);
    expect(hiCard).toMatch(DEVANAGARI_RE);
  });
});
