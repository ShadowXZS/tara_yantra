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
import { KUNDALI_CHART_PREFIX } from "../ai-prompt-prefixes/kundali-chart";
import { buildAiSummaryCacheKey, buildChartBirthSignature, type SessionStorageLike } from "../ai/aiSummaryCache";
import { generateLlmInsight, sanitizeAiSummaryOutput } from "../ai/llmClient";
import { AiInsightCard, buildDefaultInsightPrompt } from "../components/ai/AiInsightCard";
import { HouseInspector } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import { buildExportBundle, type ExportBundleInput } from "../prompts/buildExportBundle";
import { hydrateVerifiedJyotishPrompt, serializeJyotishContextJson } from "../prompts/masterJyotishPrompt";
import { computeMemberChart, setActiveConsultationState } from "../state/consultationStore";
import type { ChartOutput, Language } from "../types/contracts";

import singleChartSrc from "../components/SingleChartView.tsx?raw";
import houseInspectorSrc from "../components/HouseInspector.tsx?raw";
import aiInsightCardSrc from "../components/ai/AiInsightCard.tsx?raw";
import kundaliPrefixSrc from "../ai-prompt-prefixes/kundali-chart.ts?raw";
import masterPromptSrc from "../prompts/masterJyotishPrompt.ts?raw";
import exportBundleSrc from "../prompts/buildExportBundle.ts?raw";
import llmClientSrc from "../ai/llmClient.ts?raw";
import cacheSrc from "../ai/aiSummaryCache.ts?raw";

const WASM_PATH = resolve(process.cwd(), "src/wasm/pkg/jyotish_core_bg.wasm");
initSync({ module: readFileSync(WASM_PATH) });

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

const LIVE_CHART: ChartOutput = computeMemberChart({
  memberId: "p-live",
  name: "SiddharthHidden",
  role: "Father",
  birthDateIso: "1991-08-23",
  tobUnknown: false,
  birthTimeLocal: "06:45:00",
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Ashwini",
  fallbackRashi: "Aries",
}, "en", "Lahiri") as ChartOutput;

const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha",
  "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
] as const;

const FULL_INPUT: ExportBundleInput = {
  client: {
    fullName: "SiddharthHidden",
    gender: "Male",
    birthDateIso: "1991-08-23",
    birthTimeLocal: "06:45:00",
    birthTimeApproximate: false,
    placeLabel: "Bengaluru",
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    timezoneOffsetMinutes: 330,
    tzRuleNote: "",
    locationSource: "offline",
  },
  chart: LIVE_CHART,
  activeDate: "2026-12-29",
  language: "en",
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

describe("Phase 3: Dedicated AI Summary pill & uncluttered HouseInspector", () => {
  it("surfaces a dedicated >=44px AI Summary pill on SingleChartView closed by default and toggles the personal summary panel", () => {
    const closedHtml = renderToStaticMarkup(
      createElement(SingleChartView, {
        chart: LIVE_CHART,
        language: "en",
        layout: "south",
        selectedHouseNumber: 1,
        transitDateIso: "2026-12-29",
        onLayoutChange: vi.fn(),
        onSelectHouse: vi.fn(),
      }),
    );
    expect(closedHtml).toContain('data-pill="ai-summary"');
    expect(closedHtml).toContain("ty-touch-target");
    expect(closedHtml).toContain('aria-expanded="false"');
    expect(closedHtml).toContain("AI Summary");
    expect(closedHtml).not.toContain('data-ai-summary-panel="open"');

    const openHtml = renderToStaticMarkup(
      createElement(SingleChartView, {
        chart: LIVE_CHART,
        language: "en",
        layout: "south",
        selectedHouseNumber: 1,
        transitDateIso: "2026-12-29",
        aiSummaryOpen: true,
        aiConfigured: true,
        aiProviderLabel: "Gemini",
        aiModelId: "model-live",
        onLayoutChange: vi.fn(),
        onSelectHouse: vi.fn(),
      }),
    );
    expect(openHtml).toContain('aria-expanded="true"');
    expect(openHtml).toContain('data-ai-summary-panel="open"');
    expect(openHtml).toContain("Update AI Summary");
  });

  it("keeps HouseInspector tabs and house buttons uncluttered with hidden inline AI card and a header AI Summary pill", () => {
    const inspHtml = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: LIVE_CHART,
        language: "en",
        selectedHouseNumber: 4,
        selectedGraha: null,
        activeTab: "summary",
        sheetDetent: "half",
        cursorDateIso: "2026-12-29",
        onSelectHouse: vi.fn(),
        onSelectGraha: vi.fn(),
        onTabChange: vi.fn(),
        onDetentChange: vi.fn(),
      }),
    );
    expect(inspHtml).toContain('data-ai-inline="hidden"');
    expect(inspHtml).toContain('data-pill="house-ai-summary"');
    expect(inspHtml).toContain("display:none");
    expect(inspHtml).toContain("Summary");
    expect(inspHtml).toContain("Planets");
    expect(inspHtml).toContain("Dasha");
    expect(inspHtml).toContain("Transits");
  });
});

describe("Phase 3: Exact live chart JSON in prompts with zero contradictions or names", () => {
  it("serializes DD/MM/YYYY DOB, birth coords, Lagna sign/deg, Moon sign, Nakshatra/Pada, graha details, Dasha & Gochara", () => {
    const res = buildExportBundle(FULL_INPUT, "2026-12-29", "en");
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const ascIdx = Math.floor((((LIVE_CHART.ascendantDeg % 360) + 360) % 360) / 30);
    const ascDeg = Number((((LIVE_CHART.ascendantDeg % 360) + 360) % 360) % 30);
    const moon = LIVE_CHART.grahas.find((g) => g.graha === "Moon")!;

    expect(res.bundle.client.dobDisplay).toBe("23/08/1991");
    expect(res.bundle.chart).not.toBeNull();
    expect(res.bundle.chart?.lagnaSignIndex).toBe(ascIdx);
    expect(res.bundle.chart?.lagnaSign).toBe(RASHIS[ascIdx]);
    expect(res.bundle.chart?.lagnaDegreeInSign).toBeCloseTo(ascDeg, 1);
    expect(res.bundle.chart?.moonSignIndex).toBe(moon.signIndex);
    expect(res.bundle.chart?.moonSign).toBe(RASHIS[moon.signIndex]);
    expect(res.bundle.chart?.moonNakshatra).toBe(NAKSHATRAS[moon.nakshatraIndex]);
    expect(res.bundle.chart?.moonPada).toBe(moon.pada);

    for (const g of LIVE_CHART.grahas) {
      const ser = res.bundle.chart?.longitudes.find((x) => x.graha === g.graha);
      expect(ser?.sign).toBe(RASHIS[g.signIndex]);
      expect(ser?.nakshatra).toBe(NAKSHATRAS[g.nakshatraIndex]);
      expect(ser?.houseNumber).toBe(g.houseNumber);
      expect(ser?.isRetrograde).toBe(g.isRetrograde);
    }

    expect(res.bundle.dashas["md"]).toBeTruthy();
    expect(res.bundle.dashas["ad"]).toBeTruthy();
    expect(res.bundle.dashas["pd"]).toBeTruthy();
    expect(res.bundle.transits["cursorDateDisplay"]).toBe("29/12/2026");
    expect(Array.isArray(res.bundle.transits["gochara"])).toBe(true);
    expect((res.bundle.transits["gochara"] as unknown[]).length).toBe(9);
  });

  it("omits all personal names from hydrated prompts, serialized prompt JSON, AiInsightCard prompts & cache keys", () => {
    const verified = hydrateVerifiedJyotishPrompt(FULL_INPUT, "2026-12-29", "en");
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;

    const jsonOnly = serializeJyotishContextJson(FULL_INPUT, "2026-12-29", "en");
    const aiPrompt = buildDefaultInsightPrompt({
      title: "Kundali & Chart",
      language: "en",
      chart: LIVE_CHART,
      birthDateIso: "1991-08-23",
      cursorDateIso: "2026-12-29",
    });

    const ascIdx = Math.floor((((LIVE_CHART.ascendantDeg % 360) + 360) % 360) / 30);
    const moon = LIVE_CHART.grahas.find((g) => g.graha === "Moon")!;

    for (const payload of [verified.prompt, jsonOnly, aiPrompt]) {
      expect(payload).not.toContain("SiddharthHidden");
      expect(payload).not.toContain("Siddharth");
      expect(payload).toContain("23/08/1991");
      expect(payload).toContain(RASHIS[ascIdx]);
      expect(payload).toContain(RASHIS[moon.signIndex]);
      expect(payload).toContain(NAKSHATRAS[moon.nakshatraIndex]);
      expect(payload).toContain("gochara");
    }

    expect(KUNDALI_CHART_PREFIX).toContain("lagnaSign");
    expect(KUNDALI_CHART_PREFIX).toContain("moonNakshatra");

    const sig = buildChartBirthSignature(LIVE_CHART);
    expect(sig.lagnaSignIndex).toBe(ascIdx);
    expect(sig.moonSignIndex).toBe(moon.signIndex);
    expect(sig.moonNakshatraIndex).toBe(moon.nakshatraIndex);
    expect(sig.moonPada).toBe(moon.pada);
    const key = buildAiSummaryCacheKey({
      module: "kundali",
      primaryId: "SiddharthHidden",
      chartSignature: sig,
      scoreOrDate: "2026-12-29",
      language: "en",
      provider: "gemini",
      model: "model-live",
    });
    expect(key).not.toContain("siddharth");
    setActiveConsultationState(null);
  });
});

describe("Phase 3: Meta-text sanitization & strict EN/KN/HI isolation", () => {
  it("strips raw prompt rules, Draft 1/Draft 2 headers, think tags & input headers from model and cached output", async () => {
    const dirty = [
      "<think>Checking house 1 lord...</think>",
      "OUTPUT RULE: Return ONLY the final formatted summary.",
      "LANGUAGE LOCK: Reply strictly in clear English.",
      "Module: Kundali & Chart.",
      "Draft 1 (Quick check): Maybe Leo Lagna?",
      "Draft 2 (Refined): Better wording.",
      "Final Summary:",
      "Input Data: DOB 23/08/1991",
      "Your rising sign supports steady leadership and disciplined growth.",
    ].join("\n");

    const clean = sanitizeAiSummaryOutput(dirty);
    expect(clean).toBe("Your rising sign supports steady leadership and disciplined growth.");
    for (const bad of ["<think>", "OUTPUT RULE:", "LANGUAGE LOCK:", "Module:", "Draft 1", "Draft 2", "Input Data:"]) {
      expect(clean).not.toContain(bad);
    }

    const fetchFn = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: dirty }] } }] }), { status: 200 }),
    );
    const res = await generateLlmInsight({
      config: { provider: "gemini", apiKey: "AIzaPhase3Key", model: "model-live", storage: null },
      userPrompt: "Summarize.",
      language: "en",
    }, fetchFn);
    expect(res.status).toBe("SUCCESS");
    if (res.status === "SUCCESS") {
      expect(res.data.content).toBe("Your rising sign supports steady leadership and disciplined growth.");
    }

    const cardHtml = renderToStaticMarkup(
      createElement(AiInsightCard, {
        language: "en",
        configured: true,
        state: {
          status: "SUCCESS",
          data: { requestId: "r1", language: "en", modelId: "model-live", content: dirty, receivedAtIso: "2026-12-29T10:00:00Z" },
          completedAtMs: 1,
        },
        onOpenSettings: vi.fn(),
      }),
    );
    expect(cardHtml).toContain("Your rising sign supports steady leadership");
    expect(cardHtml).not.toContain("Draft 1");
    expect(cardHtml).not.toContain("OUTPUT RULE:");
    expect(cardHtml).not.toContain("LANGUAGE LOCK:");
    expect(memSession().length).toBe(0);
  });

  it("enforces 100% EN/KN/HI key parity, zero Latin leaks, and strict script isolation on AI Summary pill", () => {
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

    const knView = renderToStaticMarkup(createElement(SingleChartView, { chart: LIVE_CHART, language: "kn", layout: "south", selectedHouseNumber: 1, onLayoutChange: vi.fn(), onSelectHouse: vi.fn() }));
    const hiView = renderToStaticMarkup(createElement(SingleChartView, { chart: LIVE_CHART, language: "hi", layout: "south", selectedHouseNumber: 1, onLayoutChange: vi.fn(), onSelectHouse: vi.fn() }));
    expect(knView).toMatch(KANNADA_RE);
    expect(hiView).toMatch(DEVANAGARI_RE);
    expect(knView).not.toContain("AI Summary");
    expect(hiView).not.toContain("AI Summary");
  });

  it("enforces LOC ceilings, <= 40 LOC functions, zero raw hex, and zero type escapes across modified modules", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["SingleChartView.tsx", singleChartSrc, 150],
      ["HouseInspector.tsx", houseInspectorSrc, 150],
      ["AiInsightCard.tsx", aiInsightCardSrc, 150],
      ["kundali-chart.ts", kundaliPrefixSrc, 120],
      ["masterJyotishPrompt.ts", masterPromptSrc, 200],
      ["buildExportBundle.ts", exportBundleSrc, 200],
      ["llmClient.ts", llmClientSrc, 250],
      ["aiSummaryCache.ts", cacheSrc, 250],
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
