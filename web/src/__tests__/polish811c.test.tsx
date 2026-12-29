/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import { AiInsightCard, buildDefaultInsightPrompt, runAiSummaryRequest } from "../components/ai/AiInsightCard";
import { buildExportBundle, type ExportBundleInput } from "../prompts/buildExportBundle";
import {
  hydrateJyotishPrompt,
  hydrateVerifiedJyotishPrompt,
  serializeJyotishContextJson,
} from "../prompts/masterJyotishPrompt";
import { PrintReportSheet } from "../print/PrintReportSheet";
import { buildDossierSections, buildPdfDocument, chartToPdfLines, hasConfiguredAiSummary } from "../print/pdfExport";
import { saveByokConfig, type StorageLike } from "../storage/localPrefs";
import { PrashnaAndRectifyBench, evaluateRemedyGuardrail } from "../workbenches/PrashnaAndRectifyBench";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import type { ChartOutput, Language } from "../types/contracts";
import cardSrc from "../components/ai/AiInsightCard.tsx?raw";
import bundleSrc from "../prompts/buildExportBundle.ts?raw";
import promptSrc from "../prompts/masterJyotishPrompt.ts?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";
import prashnaSrc from "../workbenches/PrashnaAndRectifyBench.tsx?raw";
import sheetSrc from "../print/PrintReportSheet.tsx?raw";
import pdfSrc from "../print/pdfExport.ts?raw";

const memStorage = (): StorageLike => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-811c",
  input: {
    clientId: "Priya Secret Name",
    birthDateIso: "1993-09-18",
    birthTimeLocal: "07:20:00",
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
  julianDayUt: 2449248.5, ayanamshaDeg: 23.77, ascendantDeg: 155.0,
  grahas: [
    { graha: "Sun", longitudeDeg: 151.5, signIndex: 5, degreeInSign: 1.5, nakshatraIndex: 11, pada: 2, houseNumber: 1, speedDegPerDay: 0.97, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 196.0, signIndex: 6, degreeInSign: 16.0, nakshatraIndex: 14, pada: 3, houseNumber: 2, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 185.0, signIndex: 6, degreeInSign: 5.0, nakshatraIndex: 13, pada: 4, houseNumber: 2, speedDegPerDay: 0.62, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 302.0, signIndex: 10, degreeInSign: 2.0, nakshatraIndex: 22, pada: 3, houseNumber: 6, speedDegPerDay: -0.04, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({ houseNumber: idx + 1, longitudeDeg: (idx * 30 + 150) % 360, signIndex: (idx + 5) % 12 })),
  vargas: [],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [
    { graha: "Saturn", classification: "FunctionalMalefic", housesRuled: [5, 6], notes: "rules dusthana house (6th/8th/12th)" },
    { graha: "Rahu", classification: "FunctionalMalefic", housesRuled: [], notes: "shadow node: pacification only; never strengthen with Ratna" },
  ],
};

const FULL_CLIENT_INPUT: ExportBundleInput = {
  client: {
    fullName: "Priya Secret Name",
    gender: "Female",
    birthDateIso: "1993-09-18",
    birthTimeLocal: "07:20:00",
    timezoneOffsetMinutes: 330,
    placeLabel: "Bengaluru",
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    birthTimeApproximate: false,
  },
  chart: SAMPLE_CHART,
  kutumbaMembers: [{
    memberId: "km-1", name: "Ramesh Hidden Father", role: "Father",
    birthDateIso: "1964-02-12", tobUnknown: false, birthTimeLocal: "06:15:00",
    placeLabel: "Mysuru", latitudeDeg: 12.2958, longitudeDeg: 76.6394,
    fallbackNakshatra: "Dhanishta", fallbackRashi: "Aquarius",
  }],
  milanMatches: [{ candidateId: "c1", candidateName: "Vikram Hidden Match", name: "Vikram Hidden Match", ashtakootaScore: 29 }],
  activeDate: "2026-12-29",
  language: "en",
};

const LETTERHEAD = {
  clinicName: "Clinic", titleQualifications: "", phoneWhatsapp: "", addressCity: "Bengaluru",
  emblem: "om" as const, logoPath: "/logo.svg" as const, updatedAtIso: "",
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

describe("Phase 8.11c AiInsightCard execution & 503/429 error reporting", () => {
  it("runs real summary generation via built-in runner with retries & fallback on HTTP 503 without masking as unconfigured", async () => {
    const storage = memStorage();
    saveByokConfig({
      enabled: true, persistLocally: true, isValidated: true,
      provider: "gemini", providerLabel: "Gemini",
      endpoint: "https://generativelanguage.googleapis.com/v1beta",
      discoveredModel: "model-busy", discoveredModels: ["model-busy", "model-ok"],
      apiKey: "AIzaPhase811cKey1234",
    }, storage);

    const calledModels: string[] = [];
    const fetchFn = vi.fn<typeof fetch>(async (url) => {
      const m = /models\/([^:]+):generateContent/.exec(String(url));
      const model = m?.[1] ?? "unknown";
      calledModels.push(model);
      if (model === "model-busy") {
        return new Response(JSON.stringify({ error: { code: 503, message: "High demand" } }), { status: 503 });
      }
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "Virgo Lagna emphasizes steady analysis." }] } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const res = await runAiSummaryRequest({
      storage, language: "en", title: "Kundali & Chart", chart: SAMPLE_CHART,
      fetchFn, delayFn: async () => undefined, randomFn: () => 0.5,
    });
    expect(res.status).toBe("SUCCESS");
    if (res.status === "SUCCESS") {
      expect(res.data.modelId).toBe("model-ok");
      expect(res.data.content).toContain("Virgo Lagna");
    }
    expect(calledModels).toContain("model-busy");
    expect(calledModels).toContain("model-ok");

    const prompt = buildDefaultInsightPrompt({ title: "Kundali & Chart", language: "en", chart: SAMPLE_CHART });
    expect(prompt).toContain("18/09/1993");
    expect(prompt.toLowerCase()).not.toContain("priya");
    expect(prompt.toLowerCase()).not.toContain("secret name");

    // Exhausted 503 must never masquerade as API key not configured
    const all503 = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ error: { code: 503, message: "Temporary high demand" } }), { status: 503 }));
    const errRes = await runAiSummaryRequest({
      storage, language: "en", title: "Kundali & Chart", chart: SAMPLE_CHART,
      fetchFn: all503, delayFn: async () => undefined, randomFn: () => 0.5,
    });
    expect(errRes.status).toBe("FAILURE");
    const errHtml = renderToStaticMarkup(
      createElement(AiInsightCard, { storage, language: "en", state: errRes, onOpenSettings: vi.fn() }),
    );
    expect(errHtml).toContain("503");
    expect(errHtml).toContain("Update AI Summary");
    expect(errHtml.toLowerCase()).not.toContain("api key not configured");
  });
});

describe("Phase 8.11c Zero name leakage in prompts", () => {
  it("strips person/client/family/match names from hydrated prompts and serialized prompt JSON while keeping DOB + chart data", () => {
    const verified = hydrateVerifiedJyotishPrompt(FULL_CLIENT_INPUT, "2026-12-29", "en");
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;

    for (const forbidden of ["Priya Secret Name", "Priya", "Ramesh Hidden Father", "Ramesh", "Vikram Hidden Match", "Vikram", "clientId"]) {
      expect(verified.prompt).not.toContain(forbidden);
    }
    expect(verified.prompt).toContain("1993-09-18 07:20:00");
    expect(verified.prompt).toContain("18/09/1993");
    expect(verified.prompt).toContain("Bengaluru");
    expect(verified.prompt).toContain("savAndYogas");

    const promptText = hydrateJyotishPrompt(FULL_CLIENT_INPUT, "2026-12-29", "kn");
    expect(promptText).not.toContain("Priya");
    expect(promptText).not.toContain("Ramesh");
    expect(promptText).not.toContain("Vikram");

    const jsonOnly = serializeJyotishContextJson(FULL_CLIENT_INPUT, "2026-12-29", "en");
    expect(jsonOnly).not.toContain("Priya");
    expect(jsonOnly).not.toContain("Ramesh");
    expect(jsonOnly).not.toContain("Vikram");
    expect(jsonOnly).toContain("1993-09-18");
  });
});

describe("Phase 8.11c Copy JSON + Prompt normalization", () => {
  it("normalizes alternate/nested client & chart fields and DD/MM/YYYY DOB without incomplete-export errors", () => {
    const altInput: ExportBundleInput = {
      activeClient: {
        dob: "18/09/1993",
        tob: "07:20:00",
        place: "Bengaluru",
        lat: "12.9716",
        lon: "77.5946",
        tzOffset: 330,
      },
      chart: SAMPLE_CHART,
      language: "en",
    };
    const res = buildExportBundle(altInput, "2026-12-29", "en");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.bundle.client.birthDateIso).toBe("1993-09-18");
    expect(res.bundle.client.birthTimeLocal).toBe("07:20:00");
    expect(res.bundle.client.placeLabel).toBe("Bengaluru");
    expect(res.bundle.client.latitudeDeg).toBe(12.9716);
    expect(res.bundle.client.longitudeDeg).toBe(77.5946);

    const chartOnlyRes = buildExportBundle({ chart: SAMPLE_CHART }, "2026-12-29", "en");
    expect(chartOnlyRes.ok).toBe(true);

    const vaultHtml = renderToStaticMarkup(
      createElement(VaultAndByokPanel, {
        clients: [], searchQuery: "", offlineSummary: "Ready", byokProvider: "Gemini",
        byokMaskedKey: "", byokState: { status: "IDLE" }, clientJson: altInput,
        activeDate: "2026-12-29", language: "en",
        onSearchChange: vi.fn(), onSaveClient: vi.fn(), onResolveDuplicate: vi.fn(),
        onSaveSnapshot: vi.fn(), onRestoreSnapshot: vi.fn(), onExportFile: vi.fn(),
        onImportFile: vi.fn(), onCopyPrompt: vi.fn(), onSaveByok: vi.fn(), onClearByok: vi.fn(),
      }),
    );
    expect(vaultHtml).toContain("Copy JSON + Prompt");
    expect(vaultHtml).not.toContain("Cannot copy incomplete export");
    expect(vaultHtml).not.toContain("Priya Secret Name");
  });
});

describe("Phase 8.11c PDF omission & Remedy Guardrail grammar across EN/KN/HI", () => {
  it("omits AI Summary completely in PDFs when unconfigured or when error text is passed", () => {
    expect(hasConfiguredAiSummary("API key not configured.", true)).toBe(false);
    expect(hasConfiguredAiSummary("   ", true)).toBe(false);
    expect(hasConfiguredAiSummary("Valid insight.", false)).toBe(false);
    expect(hasConfiguredAiSummary("Valid insight.", true)).toBe(true);

    const html = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "single_kundali", language: "en", title: "Kundali", letterhead: LETTERHEAD,
        showLetterhead: false, verificationUrl: "https://tarayantra.local",
        chart: SAMPLE_CHART, aiConfigured: false, aiSummary: "API key not configured.",
      }),
    );
    expect(html).not.toContain('data-section="pdf-ai-summary"');
    expect(html).not.toContain("API key not configured");

    const lines = chartToPdfLines(SAMPLE_CHART, "", "en", "API key not configured.", "single_kundali", false);
    expect(lines.some((l) => /api key not configured|ai summary:/i.test(l))).toBe(false);
    const pdfText = new TextDecoder().decode(
      buildPdfDocument({ title: "Kundali", subtitle: "Report", language: "en", lines, aiConfigured: false, aiSummary: null }),
    );
    expect(pdfText).not.toContain("API key not configured");
  });

  it("formats Remedy Guardrail grammar, capitalization, and punctuation cleanly in EN, KN, and HI", () => {
    const enDossier = buildDossierSections(SAMPLE_CHART, "en");
    expect(enDossier.remedyNote).toContain("Functional Malefic");
    expect(enDossier.remedyNote).not.toContain("FunctionalMalefic");
    expect(enDossier.remedyNote).toContain("Dusthana");
    expect(enDossier.remedyNote).toContain("Shadow node: Pacification only");
    expect(enDossier.remedyNote.endsWith(".")).toBe(true);

    const knDossier = buildDossierSections(SAMPLE_CHART, "kn");
    expect(knDossier.remedyNote).toContain("ಪಾಪ ಕಾರಕ");
    expect(knDossier.remedyNote).not.toContain("FunctionalMalefic");
    expect(knDossier.remedyNote).not.toMatch(/[A-Za-z]{4,}/);

    const hiDossier = buildDossierSections(SAMPLE_CHART, "hi");
    expect(hiDossier.remedyNote).toContain("पाप कारक");
    expect(hiDossier.remedyNote).not.toContain("FunctionalMalefic");
    expect(hiDossier.remedyNote).not.toMatch(/[A-Za-z]{4,}/);

    expect(evaluateRemedyGuardrail("Mars", "Maraka", [2, 7], "StrengtheningRatna").guidance).toContain("Strengthening is blocked");
    for (const lang of ["en", "kn", "hi"] as readonly Language[]) {
      const bench = renderToStaticMarkup(
        createElement(PrashnaAndRectifyBench, {
          language: lang, horaryScheme: "Kp249", horarySeed: 108, queryHouse: 7, significatorFilter: "all",
          arudhaSignLabel: "Pisces", applyingAspect: "Itthasala", rpFlags: [], rectifyScanMs: null,
          rectifyOffsetSec: 0, candidates: [], selectedGraha: "Mars", remedyClass: "FunctionalMalefic",
          housesRuled: [2, 7], requestedRemedyKind: "StrengtheningRatna",
          onHoraryChange: vi.fn(), onFilterChange: vi.fn(), onNudge: vi.fn(),
          onRunBacktest: vi.fn(), onRemedyChange: vi.fn(),
        }),
      );
      expect(bench).not.toContain("FunctionalMalefic");
      expect(bench).not.toContain("2,7");
      expect(bench).toContain(translate("remedy.advisoryLabel", lang));
    }

    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    expect(enDict.ui.pdfRemedyDefault).toContain("Dusthana");
    expect(knDict.ui.pdfRemedyDefault).not.toContain("/");
    expect(hiDict.ui.pdfRemedyDefault).not.toContain("/");
  });
});

describe("Phase 8.11c LOC ceilings & hygiene", () => {
  it("enforces strict LOC limits, function caps, zero raw hex, and zero type escapes", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["AiInsightCard.tsx", cardSrc, 150],
      ["buildExportBundle.ts", bundleSrc, 200],
      ["masterJyotishPrompt.ts", promptSrc, 200],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
      ["PrashnaAndRectifyBench.tsx", prashnaSrc, 150],
      ["PrintReportSheet.tsx", sheetSrc, 150],
      ["pdfExport.ts", pdfSrc, 250],
    ];
    for (const [name, src, maxLoc] of checks) {
      expect(src.trimEnd().split("\n").length, `${name} exceeded ${maxLoc} LOC`).toBeLessThanOrEqual(maxLoc);
      expect(maxFnLines(src), `${name} function exceeded 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name} contains raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
