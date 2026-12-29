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
  buildPrefixedPrompt,
  composeModulePromptPrefix,
  type AiPromptModuleKey,
} from "../ai-prompt-prefixes";
import { KUNDALI_CHART_PREFIX } from "../ai-prompt-prefixes/kundali-chart";
import { MARRIAGE_MATCH_PREFIX } from "../ai-prompt-prefixes/marriage-match";
import { FAMILY_READING_PREFIX } from "../ai-prompt-prefixes/family-reading";
import { NUMEROLOGY_PREFIX } from "../ai-prompt-prefixes/numerology";
import { PANCHANG_MUHURTA_PREFIX } from "../ai-prompt-prefixes/panchang-muhurta";
import { VAULT_EXPORT_PREFIX } from "../ai-prompt-prefixes/vault-export";
import {
  buildAiSummaryCacheKey,
  hashCustomPrefix,
  readCachedAiSummary,
  writeCachedAiSummary,
  type ChartBirthSignature,
  type SessionStorageLike,
} from "../ai/aiSummaryCache";
import { AiInsightCard, buildDefaultInsightPrompt } from "../components/ai/AiInsightCard";
import { AiSummariesPage, buildModuleCacheKeyInput, executeModuleGeneration, AI_SUMMARY_MODULES } from "../pages/AiSummariesPage";
import {
  CUSTOM_PREFIX_STORAGE_KEY,
  clearCustomPromptPrefix,
  computeMemberChart,
  createConsultationStore,
  createInitialConsultationState,
  loadCustomPromptPrefixes,
  saveCustomPromptPrefix,
  setActiveConsultationState,
} from "../state/consultationStore";
import type { StorageLike } from "../storage/localPrefs";
import type { ChartOutput, Language } from "../types/contracts";

import idxSrc from "../ai-prompt-prefixes/index.ts?raw";
import kundaliSrc from "../ai-prompt-prefixes/kundali-chart.ts?raw";
import marriageSrc from "../ai-prompt-prefixes/marriage-match.ts?raw";
import familySrc from "../ai-prompt-prefixes/family-reading.ts?raw";
import numerologySrc from "../ai-prompt-prefixes/numerology.ts?raw";
import panchangSrc from "../ai-prompt-prefixes/panchang-muhurta.ts?raw";
import vaultSrc from "../ai-prompt-prefixes/vault-export.ts?raw";
import cacheSrc from "../ai/aiSummaryCache.ts?raw";
import storeSrc from "../state/consultationStore.ts?raw";
import cardSrc from "../components/ai/AiInsightCard.tsx?raw";
import pageSrc from "../pages/AiSummariesPage.tsx?raw";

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

const LIVE_CHART: ChartOutput = computeMemberChart({
  memberId: "p-ph4", name: "VikramHidden", role: "Father",
  birthDateIso: "1993-11-08", tobUnknown: false, birthTimeLocal: "07:20:00",
  placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330, fallbackNakshatra: "Ashwini", fallbackRashi: "Aries",
}, "en", "Lahiri") as ChartOutput;

const CLIENT_PROFILE = {
  fullName: "VikramHidden", gender: "Male" as const,
  birthDateIso: "1993-11-08", birthTimeLocal: "07:20:00", birthTimeApproximate: false,
  placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330, tzRuleNote: "", locationSource: "offline" as const,
};

const SIG_A: ChartBirthSignature = { birthDateIso: "1993-11-08", birthTimeLocal: "07:20:00", latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330 };
const SIG_B: ChartBirthSignature = { birthDateIso: "1990-02-14", birthTimeLocal: "18:05:00", latitudeDeg: 13.0827, longitudeDeg: 80.2707, timezoneOffsetMinutes: 330 };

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

describe("Phase 4: Exact default summary structure across all 6 prefix modules", () => {
  it("encodes exact per-module default summary contracts and keeps zero personal names", () => {
    expect(KUNDALI_CHART_PREFIX).toMatch(/current state/i);
    expect(KUNDALI_CHART_PREFIX).toMatch(/major turning points/i);
    expect(KUNDALI_CHART_PREFIX).toMatch(/what to expect/i);
    expect(KUNDALI_CHART_PREFIX).toContain("lagnaSign");
    expect(KUNDALI_CHART_PREFIX).toContain("moonNakshatra");

    expect(MARRIAGE_MATCH_PREFIX).toMatch(/what to expect from this partner/i);
    expect(MARRIAGE_MATCH_PREFIX).toMatch(/steps to keep the partner happy/i);
    expect(MARRIAGE_MATCH_PREFIX).toMatch(/things they like and prefer/i);
    expect(MARRIAGE_MATCH_PREFIX).toMatch(/challenges they will face/i);
    expect(MARRIAGE_MATCH_PREFIX).toMatch(/workarounds if any exist/i);

    expect(FAMILY_READING_PREFIX).toMatch(/current challenges with family dynamics/i);
    expect(FAMILY_READING_PREFIX).toMatch(/workarounds/i);
    expect(FAMILY_READING_PREFIX).toMatch(/remedies/i);
    expect(FAMILY_READING_PREFIX).toContain("Title Case");

    expect(NUMEROLOGY_PREFIX).toMatch(/detailed explanation of numerological data/i);
    expect(NUMEROLOGY_PREFIX).toContain("Mulank");
    expect(NUMEROLOGY_PREFIX).toContain("Bhagyank");
    expect(NUMEROLOGY_PREFIX).toContain("Kua");
    expect(NUMEROLOGY_PREFIX).toMatch(/Lo Shu/i);

    expect(PANCHANG_MUHURTA_PREFIX).toMatch(/why this is a good day/i);
    expect(PANCHANG_MUHURTA_PREFIX).toContain("Panchang");
    expect(PANCHANG_MUHURTA_PREFIX).toContain("Muhurta");

    expect(VAULT_EXPORT_PREFIX).toMatch(/detailed explanation/i);
    expect(VAULT_EXPORT_PREFIX).toMatch(/remedy if any available/i);
    expect(VAULT_EXPORT_PREFIX).toMatch(/word of caution/i);
    expect(VAULT_EXPORT_PREFIX).toMatch(/what to expect in the upcoming days/i);
    expect(VAULT_EXPORT_PREFIX).toMatch(/full comprehension of the current state/i);

    const keys: readonly AiPromptModuleKey[] = [
      "kundali-chart", "marriage-match", "family-reading", "numerology", "panchang-muhurta", "vault-export",
    ];
    for (const k of keys) {
      expect(AI_PROMPT_PREFIXES[k]).toMatch(/never mention, invent, or guess personal names/i);
    }
  });

  it("composes base module prefix, saved Personal Prompt, DD/MM/YYYY name-free JSON, and strict language lock", () => {
    const personal = "Highlight career pivots in short bullet points without jargon.";
    const composed = composeModulePromptPrefix("kundali-chart", personal);
    expect(composed).toContain(KUNDALI_CHART_PREFIX);
    expect(composed).toContain("Personal Prompt");
    expect(composed).toContain(personal);
    expect(composeModulePromptPrefix("kundali-chart", "   ")).toBe(KUNDALI_CHART_PREFIX);

    const input = { client: CLIENT_PROFILE, chart: LIVE_CHART, activeDate: "2026-12-29", language: "en" as const };
    for (const lang of ["en", "kn", "hi"] as readonly Language[]) {
      const prompt = buildPrefixedPrompt("kundali-chart", input, "2026-12-29", lang, "Kundali & Chart", personal);
      expect(prompt).toContain(personal);
      expect(prompt).toContain("08/11/1993");
      expect(prompt).toContain("ONLY the final formatted summary");
      expect(prompt).not.toContain("VikramHidden");
      expect(prompt).not.toContain("Vikram");
      if (lang === "kn") expect(prompt).toContain("Kannada");
      if (lang === "hi") expect(prompt).toContain("Devanagari");
    }
  });
});

describe("Phase 4: Custom Prefix persistence & deterministic cache-key hashing", () => {
  it("persists Save and Reset/Clear per summary type in localStorage and store actions", () => {
    const local = memLocal();
    const store = createConsultationStore(createInitialConsultationState("2026-12-29"), local);

    store.dispatch({ type: "SET_CUSTOM_PROMPT_PREFIX", moduleId: "kundali-chart", text: "  Keep it warm and concise.  " });
    store.dispatch({ type: "SET_CUSTOM_PROMPT_PREFIX", moduleId: "numerology", text: "Focus on Lo Shu planes." });
    expect(store.getState().customPromptPrefixes["kundali-chart"]).toBe("Keep it warm and concise.");
    expect(store.getState().customPromptPrefixes["numerology"]).toBe("Focus on Lo Shu planes.");
    expect(local.getItem(CUSTOM_PREFIX_STORAGE_KEY)).toBeTruthy();

    const loaded = loadCustomPromptPrefixes(local);
    expect(loaded["kundali-chart"]).toBe("Keep it warm and concise.");
    expect(loaded["numerology"]).toBe("Focus on Lo Shu planes.");

    store.dispatch({ type: "CLEAR_CUSTOM_PROMPT_PREFIX", moduleId: "kundali-chart" });
    expect(store.getState().customPromptPrefixes["kundali-chart"]).toBeUndefined();
    expect(loadCustomPromptPrefixes(local)["kundali-chart"]).toBeUndefined();
    expect(loadCustomPromptPrefixes(local)["numerology"]).toBe("Focus on Lo Shu planes.");

    saveCustomPromptPrefix("marriage-match", "Focus on communication habits.", local);
    expect(loadCustomPromptPrefixes(local)["marriage-match"]).toBe("Focus on communication habits.");
    clearCustomPromptPrefix("marriage-match", local);
    expect(loadCustomPromptPrefixes(local)["marriage-match"]).toBeUndefined();
  });

  it("isolates cache keys by custom prefix hash without cross-person, cross-language, or PII bleed", () => {
    const hDefault = hashCustomPrefix("");
    const hSpaces = hashCustomPrefix("   ");
    const hOne = hashCustomPrefix("Personal Prompt Alpha SecretName");
    const hTwo = hashCustomPrefix("Personal Prompt Beta");
    expect(hDefault).toBe(hSpaces);
    expect(hOne).not.toBe(hDefault);
    expect(hOne).not.toBe(hTwo);
    expect(hOne).not.toContain("Alpha");
    expect(hOne).not.toContain("SecretName");

    const base = {
      module: "kundali", primaryId: "VikramHidden", chartSignature: SIG_A,
      scoreOrDate: "2026-12-29", language: "en" as const, provider: "gemini", model: "model-live",
    };
    const kDefault = buildAiSummaryCacheKey(base);
    const kCustom = buildAiSummaryCacheKey({ ...base, customPrefix: "Tone: direct bullets." });
    const kOtherPerson = buildAiSummaryCacheKey({ ...base, chartSignature: SIG_B, customPrefix: "Tone: direct bullets." });
    const kOtherLang = buildAiSummaryCacheKey({ ...base, language: "kn", customPrefix: "Tone: direct bullets." });
    expect(kCustom).not.toBe(kDefault);
    expect(kCustom).not.toBe(kOtherPerson);
    expect(kCustom).not.toBe(kOtherLang);
    expect(kCustom).not.toContain("direct");
    expect(kCustom).not.toContain("vikram");

    const session = memSession();
    writeCachedAiSummary(base, "Default cached summary.", session);
    writeCachedAiSummary({ ...base, customPrefix: "Tone: direct bullets." }, "Custom cached summary.", session);
    expect(readCachedAiSummary(base, session)?.content).toBe("Default cached summary.");
    expect(readCachedAiSummary({ ...base, customPrefix: "Tone: direct bullets." }, session)?.content).toBe("Custom cached summary.");
    expect(readCachedAiSummary({ ...base, chartSignature: SIG_B, customPrefix: "Tone: direct bullets." }, session)).toBeNull();
    expect(readCachedAiSummary({ ...base, language: "hi", customPrefix: "Tone: direct bullets." }, session)).toBeNull();

    // Resetting custom prefix back to empty cleanly resolves the default cache entry
    expect(readCachedAiSummary({ ...base, customPrefix: "" }, session)?.content).toBe("Default cached summary.");
  });

  it("injects saved custom personal prompt into AiInsightCard and AiSummariesPage generation", async () => {
    const local = memLocal();
    const session = memSession();
    saveCustomPromptPrefix("kundali-chart", "Use crisp executive bullet points.", local);
    saveCustomPromptPrefix("numerology", "Expand on Master Numbers.", local);

    const store = createConsultationStore(createInitialConsultationState("2026-12-29"), local);
    store.dispatch({ type: "COMPLETE_ONBOARDING", profile: CLIENT_PROFILE });
    store.dispatch({ type: "CHART_START", progress: "x", startedAtMs: 0 });
    store.dispatch({ type: "CHART_SUCCESS", data: LIVE_CHART, completedAtMs: 1 });

    const cardPrompt = buildDefaultInsightPrompt({ title: "Kundali & Chart", language: "en", storage: local });
    expect(cardPrompt).toContain("Use crisp executive bullet points.");
    expect(cardPrompt).not.toContain("VikramHidden");

    const captured: string[] = [];
    const pageProps = {
      activeClient: CLIENT_PROFILE, chart: LIVE_CHART, cursorDateIso: "2026-12-29",
      language: "en" as const, kutumbaMembers: [], storage: local, sessionStorage: session,
      aiConfigured: true, onOpenSettings: vi.fn(),
      onGenerateModule: async (_mod: typeof AI_SUMMARY_MODULES[number]["id"], prompt: string) => {
        captured.push(prompt);
        return { status: "SUCCESS" as const, data: { requestId: "r1", language: "en" as const, modelId: "m1", content: "Ok", receivedAtMs: 1, receivedAtIso: "2026-12-29T00:00:00Z" }, completedAtMs: 1 };
      },
    };
    await executeModuleGeneration(AI_SUMMARY_MODULES[0]!, pageProps, "gemini", "m1", "https://generativelanguage.googleapis.com/v1beta");
    expect(captured[0]).toContain("Use crisp executive bullet points.");
    expect(captured[0]).not.toContain("VikramHidden");

    const kWith = buildModuleCacheKeyInput("kundali", {
      primaryId: LIVE_CHART.chartId, clientName: "VikramHidden", birthDateIso: "1993-11-08",
      placeLabel: "Bengaluru", kutumbaCount: 0, cursorDateIso: "2026-12-29",
      customPrefix: "Use crisp executive bullet points.", provider: "gemini", model: "m1",
    });
    const kWithout = buildModuleCacheKeyInput("kundali", {
      primaryId: LIVE_CHART.chartId, clientName: "VikramHidden", birthDateIso: "1993-11-08",
      placeLabel: "Bengaluru", kutumbaCount: 0, cursorDateIso: "2026-12-29",
      provider: "gemini", model: "m1",
    });
    expect(buildAiSummaryCacheKey(kWith)).not.toBe(buildAiSummaryCacheKey(kWithout));
    setActiveConsultationState(null);
  });
});

describe("Phase 4: Clean Custom Prefix UI, EN/KN/HI isolation & LOC ceilings", () => {
  it("renders Custom Prefix textarea, Save, and Reset / Clear buttons with >=44px touch targets and zero builder clutter", () => {
    const local = memLocal();
    saveCustomPromptPrefix("kundali-chart", "Focus on career timing.", local);

    const cardHtml = renderToStaticMarkup(
      createElement(AiInsightCard, {
        moduleId: "kundali-chart", language: "en", configured: true,
        storage: local, state: { status: "IDLE" }, onOpenSettings: vi.fn(),
      }),
    );
    expect(cardHtml).toContain('data-custom-prefix="kundali-chart"');
    expect(cardHtml).toContain("<textarea");
    expect(cardHtml).toContain("Focus on career timing.");
    expect(cardHtml).toContain("Custom Prefix");
    expect(cardHtml).toContain("Save");
    expect(cardHtml).toContain("Reset / Clear");
    expect(cardHtml).toContain("ty-touch-target");

    const pageHtml = renderToStaticMarkup(
      createElement(AiSummariesPage, {
        activeClient: CLIENT_PROFILE, chart: LIVE_CHART, cursorDateIso: "2026-12-29",
        language: "en", kutumbaMembers: [], storage: local, aiConfigured: true, onOpenSettings: vi.fn(),
      }),
    );
    expect(pageHtml).toContain('data-custom-prefix="kundali-chart"');
    expect(pageHtml).toContain('data-custom-prefix="marriage-match"');
    expect(pageHtml).toContain('data-custom-prefix="family-reading"');
    expect(pageHtml).toContain('data-custom-prefix="numerology"');
    expect(pageHtml).toContain('data-custom-prefix="panchang-muhurta"');
  });

  it("enforces 100% EN/KN/HI key parity, zero Latin leaks, and strict script isolation on Custom Prefix controls", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    for (const lang of ["kn", "hi"] as readonly Language[]) {
      for (const key of enKeys) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
      }
    }
    const knCard = renderToStaticMarkup(createElement(AiInsightCard, { moduleId: "kundali-chart", language: "kn", configured: true, state: { status: "IDLE" }, onOpenSettings: vi.fn() }));
    const hiCard = renderToStaticMarkup(createElement(AiInsightCard, { moduleId: "kundali-chart", language: "hi", configured: true, state: { status: "IDLE" }, onOpenSettings: vi.fn() }));
    expect(knCard).toMatch(KANNADA_RE);
    expect(hiCard).toMatch(DEVANAGARI_RE);
    expect(knCard).not.toContain("Custom Prefix");
    expect(hiCard).not.toContain("Custom Prefix");
    expect(knCard).not.toContain("Reset / Clear");
    expect(hiCard).not.toContain("Reset / Clear");
  });

  it("enforces strict LOC ceilings, <= 40 LOC functions, zero raw hex, and zero type escapes", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["ai-prompt-prefixes/index.ts", idxSrc, 120],
      ["kundali-chart.ts", kundaliSrc, 120],
      ["marriage-match.ts", marriageSrc, 120],
      ["family-reading.ts", familySrc, 120],
      ["numerology.ts", numerologySrc, 120],
      ["panchang-muhurta.ts", panchangSrc, 120],
      ["vault-export.ts", vaultSrc, 120],
      ["aiSummaryCache.ts", cacheSrc, 160],
      ["consultationStore.ts", storeSrc, 250],
      ["AiInsightCard.tsx", cardSrc, 150],
      ["AiSummariesPage.tsx", pageSrc, 150],
    ];
    for (const [name, src, maxLoc] of checks) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} has ${lines} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(maxFnLines(src), `${name} has function > 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name} contains raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains type escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
