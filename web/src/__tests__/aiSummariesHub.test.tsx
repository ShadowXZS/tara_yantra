/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { buildCleanJsonPayload, type AiPromptModuleKey } from "../ai-prompt-prefixes";
import {
  buildAiSummaryCacheKey,
  hashCustomPrefix,
  writeCachedAiSummary,
  type SessionStorageLike,
} from "../ai/aiSummaryCache";
import { AiSummaryDetailPane } from "../components/ai/AiSummaryDetailPane";
import { AiSummarySidebar } from "../components/ai/AiSummarySidebar";
import { KutumbaInsights } from "../components/kutumba/KutumbaInsights";
import { CompatibilityDossier } from "../components/milan/CompatibilityDossier";
import enJson from "../i18n/en.json";
import hiJson from "../i18n/hi.json";
import knJson from "../i18n/kn.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import { AI_SUMMARY_MODULES, AiSummariesPage, buildModuleCacheKeyInput, executeModuleGeneration } from "../pages/AiSummariesPage";
import { KutumbaPage } from "../pages/KutumbaPage";
import { MilanPage, scoreMilanCandidate, type MilanCandidate } from "../pages/MilanPage";
import { NumerologyPage } from "../pages/NumerologyPage";
import {
  clearCustomPromptPrefix,
  createInitialConsultationState,
  saveCustomPromptPrefix,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import type { StorageLike } from "../storage/localPrefs";
import type { ChartOutput, Language } from "../types/contracts";
import { MilanAndMuhurtaBench } from "../workbenches/MilanAndMuhurtaBench";
import { PrashnaAndRectifyBench } from "../workbenches/PrashnaAndRectifyBench";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import detailSrc from "../components/ai/AiSummaryDetailPane.tsx?raw";
import sidebarSrc from "../components/ai/AiSummarySidebar.tsx?raw";
import pageSrc from "../pages/AiSummariesPage.tsx?raw";
import dossierSrc from "../components/milan/CompatibilityDossier.tsx?raw";
import milanSrc from "../pages/MilanPage.tsx?raw";
import insightsSrc from "../components/kutumba/KutumbaInsights.tsx?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";

function makeMemStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}
function makeSession(): SessionStorageLike {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}
function maxFnLines(src: string): number {
  const lines = src.split("\n");
  let best = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^(?:export\s+)?(?:async\s+)?function\s+\w+/.test(lines[i]?.trim() ?? "")) continue;
    let depth = 0; let seen = false;
    for (let j = i; j < lines.length; j += 1) {
      for (const ch of lines[j] ?? "") {
        if (ch === "{") { depth += 1; seen = true; }
        else if (ch === "}") depth -= 1;
      }
      if (seen && depth <= 0) { best = Math.max(best, j - i + 1); break; }
    }
  }
  return best;
}

const SIX_PREFIX_KEYS: readonly AiPromptModuleKey[] = [
  "kundali-chart", "marriage-match", "family-reading", "numerology", "panchang-muhurta", "vault-export",
];
const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-hub-1",
  input: {
    clientId: "cl-hub", birthDateIso: "1992-07-15", birthTimeLocal: "06:30:00",
    timezoneOffsetMinutes: 330, latitudeDeg: 12.9716, longitudeDeg: 77.5946,
    placeLabel: "Bengaluru", birthTimeApproximate: false, ayanamsha: "Lahiri",
    nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier", language: "en",
  },
  badge: {
    ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "Sripati",
    backend: "Moshier", ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)",
    computedAtIso: "2026-12-29T00:00:00Z", birthTimeApproximate: false,
  },
  julianDayUt: 2448818.5, ayanamshaDeg: 23.75, ascendantDeg: 95.25,
  grahas: [
    { graha: "Sun", longitudeDeg: 88.4, signIndex: 2, degreeInSign: 28.4, nakshatraIndex: 6, pada: 3, houseNumber: 12, speedDegPerDay: 0.95, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 278.5, signIndex: 9, degreeInSign: 8.5, nakshatraIndex: 20, pada: 4, houseNumber: 7, speedDegPerDay: 13.0, isRetrograde: false, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({ houseNumber: idx + 1, longitudeDeg: (idx * 30 + 90) % 360, signIndex: (idx + 3) % 12 })),
  vargas: [], sandhiAlerts: [], nodeMotionFlags: [], remedyGuardrails: [],
};
const BASE_CLIENT = {
  ...createInitialConsultationState("2026-12-29").activeClient,
  fullName: "SecretPersonName", gender: "Male" as const, birthDateIso: "1992-07-15",
  birthTimeLocal: "06:30:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
};
const PRIMARY_MILAN: MilanCandidate = {
  id: "primary", name: "SecretPersonName", gender: "Male", birthDateIso: "1992-07-15",
  birthTimeLocal: "06:30:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330, moonSignIndex: 9, moonNakshatraIndex: 20, moonPada: 4, marsHouse: 10,
};
const CANDIDATE_MILAN: MilanCandidate = {
  id: "cand-1", name: "Ananya", gender: "Female", birthDateIso: "1994-03-10",
  birthTimeLocal: "08:00:00", placeLabel: "Mysuru", latitudeDeg: 12.2958, longitudeDeg: 76.6394,
  timezoneOffsetMinutes: 330, moonSignIndex: 1, moonNakshatraIndex: 3, moonPada: 2, marsHouse: 5,
};
const MEMBER: KutumbaMemberRecord = {
  memberId: "f1", name: "Ramesh", role: "Father", birthDateIso: "1964-02-12", tobUnknown: false,
  birthTimeLocal: "07:00:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330, fallbackNakshatra: "Dhanishta", fallbackRashi: "Aquarius",
};

describe("AI Summaries Hub two-pane architecture", () => {
  it("renders all 6 prompt prefix categories in sidebar, two-pane desktop grid, and mobile scrollable pill strip", () => {
    expect(AI_SUMMARY_MODULES.map((m) => m.prefixKey)).toEqual(SIX_PREFIX_KEYS);
    const html = renderToStaticMarkup(createElement(AiSummariesPage, {
      activeClient: BASE_CLIENT, chart: SAMPLE_CHART, cursorDateIso: "2026-12-29",
      language: "en", kutumbaMembers: [MEMBER], aiConfigured: true, storage: makeMemStorage(),
      sessionStorage: makeSession(), onOpenSettings: vi.fn(),
    }));
    expect(html).toContain('data-ai-hub="two-pane"');
    expect(html).toContain("minmax(240px,260px) minmax(0,1fr)");
    expect(html).toContain('data-mobile-pill-scroll="true"');
    expect(html).toContain("overflow-x:auto");
    expect(html).toContain("ty-touch-target");
    for (const key of SIX_PREFIX_KEYS) expect(html).toContain(`data-ai-category-tab="${key}"`);
    expect(html).toContain('data-ai-detail-pane="kundali-chart"');
    expect(html).toContain('data-depth-option="concise"');
    expect(html).toContain('data-depth-option="detailed"');
    expect(html).toContain('data-action="hub-generate"');
    expect(html).toContain('data-action="hub-copy"');
    expect(html).toContain('data-action="hub-clear"');
    expect(html).toContain('data-custom-prefix="kundali-chart"');
    expect(html).toContain('data-action="save-custom-prefix"');
    expect(html).toContain('data-action="reset-custom-prefix"');
  });

  it("renders exactly ONE Open API Key Settings button in AI Summaries top header and zero inside sidebar or detail pane", () => {
    const html = renderToStaticMarkup(createElement(AiSummariesPage, {
      activeClient: BASE_CLIENT, chart: SAMPLE_CHART, cursorDateIso: "2026-12-29",
      language: "en", kutumbaMembers: [], aiConfigured: false, storage: makeMemStorage(),
      sessionStorage: makeSession(), onOpenSettings: vi.fn(),
    }));
    expect(html.match(/Open API Key Settings/g) ?? []).toHaveLength(1);
    expect(html.match(/data-action="open-byok-settings"/g) ?? []).toHaveLength(1);

    const sidebarHtml = renderToStaticMarkup(createElement(AiSummarySidebar, {
      categories: SIX_PREFIX_KEYS.map((key) => ({ key, labelKey: `ai.batchModules.${key}`, status: "ready" as const, hasCustomPrefix: false })),
      activeKey: "kundali-chart", language: "en", onSelect: vi.fn(),
    }));
    const detailHtml = renderToStaticMarkup(createElement(AiSummaryDetailPane, {
      categoryKey: "numerology", title: "Numerology", scopeNote: "Scope", language: "en",
      depth: "concise", configured: false, providerLabel: "Gemini", modelId: "",
      savedPrefix: "", cacheKey: "k1", evaluationDateIso: "2026-12-29", payloadPreviewJson: "{}",
      state: { status: "IDLE" }, cachedEntry: null, onDepthChange: vi.fn(),
      onSavePrefix: vi.fn(), onResetPrefix: vi.fn(), onGenerate: vi.fn(), onClear: vi.fn(),
    }));
    expect(sidebarHtml).not.toContain("Open API Key Settings");
    expect(detailHtml).not.toContain("Open API Key Settings");
    expect(detailHtml).not.toContain("open-byok-settings");
  });

  it("supports initialCategory switching to all 6 categories, depth toggle cache isolation, and Regenerate when cached", () => {
    const session = makeSession();
    const storage = makeMemStorage();
    const baseCtx = { primaryId: "ch-hub-1", clientName: "SecretPersonName", birthDateIso: "1992-07-15", placeLabel: "Bengaluru", kutumbaCount: 0, cursorDateIso: "2026-12-29", provider: "gemini", model: "gemma-4" };
    const kConcise = buildAiSummaryCacheKey(buildModuleCacheKeyInput("vault", { ...baseCtx, depth: "concise" }));
    const kDetailed = buildAiSummaryCacheKey(buildModuleCacheKeyInput("vault", { ...baseCtx, depth: "detailed" }));
    expect(kConcise).not.toBe(kDetailed);

    writeCachedAiSummary({ ...buildModuleCacheKeyInput("vault", { ...baseCtx, depth: "detailed" }), chartSignature: { birthDateIso: "1992-07-15", birthTimeLocal: "06:30:00", latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330, ayanamsha: "Lahiri", lagnaSignIndex: 3, moonSignIndex: 9, moonNakshatraIndex: 20, moonPada: 4, tobUnknown: false }, language: "en" }, "Detailed executive summary.", session);
    const html = renderToStaticMarkup(createElement(AiSummariesPage, {
      activeClient: BASE_CLIENT, chart: SAMPLE_CHART, cursorDateIso: "2026-12-29",
      language: "en", kutumbaMembers: [], aiConfigured: true, aiProvider: "gemini", aiModelId: "gemma-4",
      initialCategory: "vault-export", initialDepth: "detailed", storage, sessionStorage: session, onOpenSettings: vi.fn(),
    }));
    expect(html).toContain('data-ai-detail-pane="vault-export"');
    expect(html).toContain('data-ai-depth="detailed"');
    expect(html).toContain("Detailed executive summary.");
    expect(html).toContain(">Regenerate</button>");
  });

  it("invalidates cache hash on Custom Prefix Save and restores default hash on Reset / Clear", async () => {
    const storage = makeMemStorage();
    const baseKeyInput = { module: "kundali", itemId: "concise", primaryId: "ch-hub-1", secondaryId: "Bengaluru", scoreOrDate: "2026-12-29", provider: "gemini", model: "gemma-4" };
    const defaultHash = hashCustomPrefix("");
    expect(defaultHash).toBe("default");
    const keyDefault = buildAiSummaryCacheKey(baseKeyInput);

    saveCustomPromptPrefix("kundali-chart", "Emphasize career houses 10 and 6.", storage);
    const keyCustom = buildAiSummaryCacheKey({ ...baseKeyInput, customPrefix: "Emphasize career houses 10 and 6." });
    expect(keyCustom).not.toBe(keyDefault);
    expect(hashCustomPrefix("Emphasize career houses 10 and 6.")).not.toBe("default");

    let capturedPrompt = "";
    const mod = AI_SUMMARY_MODULES[0]!;
    await executeModuleGeneration(mod, {
      activeClient: BASE_CLIENT, chart: SAMPLE_CHART, cursorDateIso: "2026-12-29",
      language: "en", kutumbaMembers: [], aiConfigured: true, storage, onOpenSettings: vi.fn(),
      onGenerateModule: async (_m, prompt) => { capturedPrompt = prompt; return { status: "SUCCESS", data: { requestId: "r1", language: "en", modelId: "m1", content: "ok", receivedAtIso: "2026-12-29T00:00:00Z" }, completedAtMs: 1 }; },
    }, "gemini", "m1", "https://example.invalid", undefined, "detailed");
    expect(capturedPrompt).toContain("Emphasize career houses 10 and 6.");
    expect(capturedPrompt).toContain("Depth: Detailed");
    expect(capturedPrompt).not.toContain("SecretPersonName");
    expect(capturedPrompt).toContain("15/07/1992");
    expect(capturedPrompt).toContain("29/12/2026");

    clearCustomPromptPrefix("kundali-chart", storage);
    expect(buildAiSummaryCacheKey(baseKeyInput)).toBe(keyDefault);
  });

  it("keeps payload JSON strictly name-free with DD/MM/YYYY dates and enforces en/kn/hi language lock", () => {
    const json = buildCleanJsonPayload({ client: BASE_CLIENT, chart: SAMPLE_CHART, activeDate: "2026-12-29", language: "en" }, "2026-12-29", "en");
    expect(json).not.toContain("SecretPersonName");
    expect(json).toContain("15/07/1992");
    expect(json).toContain("29/12/2026");

    const enKeys = flattenTranslationKeys(enJson).sort();
    const knKeys = flattenTranslationKeys(knJson).sort();
    const hiKeys = flattenTranslationKeys(hiJson).sort();
    expect(knKeys).toEqual(enKeys);
    expect(hiKeys).toEqual(enKeys);

    for (const lang of ["kn", "hi"] as const satisfies readonly Language[]) {
      const html = renderToStaticMarkup(createElement(AiSummariesPage, {
        activeClient: BASE_CLIENT, chart: SAMPLE_CHART, cursorDateIso: "2026-12-29",
        language: lang, kutumbaMembers: [], aiConfigured: false, storage: makeMemStorage(),
        sessionStorage: makeSession(), onOpenSettings: vi.fn(),
      }));
      expect(html).toContain(`lang="${lang}"`);
      expect(html).not.toContain("Open API Key Settings");
      expect(html).toContain(translate("ai.openByokSettings", lang));
      expect(html).toContain(translate("ai.hub.depthConcise", lang));
      expect(html).toContain(translate("ai.hub.depthDetailed", lang));
      expect(html).toContain(translate("ai.hub.copy", lang));
      expect(html).toContain(translate("ai.hub.clear", lang));
    }
  });
});

describe("Sub-pages remove inline AI controls while preserving non-AI actions", () => {
  const assertNoInlineAi = (name: string, html: string): void => {
    expect(html, `${name} should not contain AiInsightCard`).not.toContain("ty-ai-card");
    expect(html, `${name} should not contain update-ai-summary`).not.toContain('data-action="update-ai-summary"');
    expect(html, `${name} should not contain generate-all-ai-summaries`).not.toContain('data-action="generate-all-ai-summaries"');
    expect(html, `${name} should not contain inline custom prefix`).not.toContain("data-custom-prefix=");
    expect(html, `${name} should not contain Open API Key Settings button`).not.toContain('data-action="open-byok-settings"');
    expect(html, `${name} should not contain Open API Key Settings text`).not.toContain("Open API Key Settings");
  };

  it("removes inline AI buttons, prefix cards, and API key buttons from Marriage Match while keeping Copy JSON", () => {
    const match = scoreMilanCandidate(PRIMARY_MILAN, CANDIDATE_MILAN);
    const milanHtml = renderToStaticMarkup(createElement(MilanPage, {
      primary: PRIMARY_MILAN, initialCandidates: [CANDIDATE_MILAN], initialInspectId: CANDIDATE_MILAN.id,
      language: "en", aiConfigured: true, onOpenAiSettings: vi.fn(),
    }));
    const dossierHtml = renderToStaticMarkup(createElement(CompatibilityDossier, {
      match, language: "en", onClose: vi.fn(),
    }));
    assertNoInlineAi("MilanPage", milanHtml);
    assertNoInlineAi("CompatibilityDossier", dossierHtml);
    expect(milanHtml).toContain("Copy JSON");
  });

  it("removes inline AI buttons, prefix cards, and API key buttons from Family Reading", () => {
    const kutumbaHtml = renderToStaticMarkup(createElement(KutumbaPage, {
      members: [MEMBER], edges: [], cursorDateIso: "2026-12-29", playback: "PAUSED",
      stepUnit: "month", birthDateIso: "1992-07-15", primaryName: "SecretPersonName",
      onAddMember: vi.fn(), onDeleteMember: vi.fn(), onCursorChange: vi.fn(),
      onStep: vi.fn(), onUnitChange: vi.fn(), onTogglePlayback: vi.fn(), onJumpBoundary: vi.fn(),
    }));
    const insightsHtml = renderToStaticMarkup(createElement(KutumbaInsights, {
      members: [MEMBER], cursorDateIso: "2026-12-29", language: "en",
    }));
    assertNoInlineAi("KutumbaPage", kutumbaHtml);
    assertNoInlineAi("KutumbaInsights", insightsHtml);
  });

  it("confirms zero inline AI controls on Numerology, Panchang & Muhurta, Prashna & Rectify, and Vault & Export (keeps Copy JSON + Prompt)", () => {
    const numHtml = renderToStaticMarkup(createElement(NumerologyPage, {
      fullName: "SecretPersonName", gender: "Male", birthDateIso: "1992-07-15",
      cursorDateIso: "2026-12-29", familyMembers: [MEMBER], language: "en",
    }));
    const panchangHtml = renderToStaticMarkup(createElement(MilanAndMuhurtaBench, {
      language: "en", pair: null, batchRankings: [], muhurtaEvent: "GrihaPravesh",
      allowRikta: false, slots: [], metrics: null, markers: [], anchorDateIso: "2026-12-29",
      onEventChange: vi.fn(), onToggleRikta: vi.fn(), onSelectCandidate: vi.fn(),
    }));
    const prashnaHtml = renderToStaticMarkup(createElement(PrashnaAndRectifyBench, {
      language: "en", horaryScheme: "Kp249", horarySeed: 108, queryHouse: 7,
      significatorFilter: "all", arudhaSignLabel: "Pisces", applyingAspect: "Itthasala",
      rpFlags: [], rectifyScanMs: null, rectifyOffsetSec: 0, candidates: [],
      selectedGraha: "Saturn", remedyClass: "Yogakaraka", housesRuled: [9, 10],
      requestedRemedyKind: "Daana", onHoraryChange: vi.fn(), onFilterChange: vi.fn(),
      onNudge: vi.fn(), onRunBacktest: vi.fn(), onRemedyChange: vi.fn(),
    }));
    const vaultHtml = renderToStaticMarkup(createElement(VaultAndByokPanel, {
      clients: [], searchQuery: "", offlineSummary: "Offline ready", byokProvider: "Gemini",
      byokMaskedKey: "", byokState: { status: "IDLE" }, onSearchChange: vi.fn(),
      onSaveClient: vi.fn(), onResolveDuplicate: vi.fn(), onSaveSnapshot: vi.fn(),
      onRestoreSnapshot: vi.fn(), onExportFile: vi.fn(), onImportFile: vi.fn(),
      onCopyPrompt: vi.fn(), onSaveByok: vi.fn(), onClearByok: vi.fn(),
    }));
    assertNoInlineAi("NumerologyPage", numHtml);
    assertNoInlineAi("MilanAndMuhurtaBench", panchangHtml);
    assertNoInlineAi("PrashnaAndRectifyBench", prashnaHtml);
    assertNoInlineAi("VaultAndByokPanel", vaultHtml);
    expect(vaultHtml).toContain("Copy JSON + Prompt");
    expect(vaultHtml).toContain('id="byok-settings-panel"');
  });

  it("enforces strict LOC and function length ceilings", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["AiSummarySidebar.tsx", sidebarSrc, 130],
      ["AiSummaryDetailPane.tsx", detailSrc, 150],
      ["AiSummariesPage.tsx", pageSrc, 140],
      ["CompatibilityDossier.tsx", dossierSrc, 150],
      ["MilanPage.tsx", milanSrc, 150],
      ["KutumbaInsights.tsx", insightsSrc, 150],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
    ];
    for (const [name, src, maxLoc] of checks) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} has ${lines} LOC (cap ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(maxFnLines(src), `${name} has function > 40 LOC`).toBeLessThanOrEqual(40);
    }
  });
});
