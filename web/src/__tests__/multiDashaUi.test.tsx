/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import {
  DASHA_SYSTEM_CATALOG,
  clearDashaCache,
  computeMultiDashaOnDemand,
  findActiveDashaPeriod,
  formatDashaDateRange,
  getDashaCategoryLabel,
  getDashaLevelLabel,
  getDashaSystemLabel,
} from "../utils/dashaSystems";
import { SingleChartView } from "../components/SingleChartView";
import { HouseInspector } from "../components/HouseInspector";
import {
  consultationReducer,
  createInitialConsultationState,
} from "../state/consultationStore";
import { hydrateJyotishPrompt } from "../prompts/masterJyotishPrompt";
import { buildReportPdfFile, chartToPdfLines } from "../print/pdfExport";
import type { ChartOutput, Language, MultiDashaSystemId } from "../types/contracts";
import singleChartSrc from "../components/SingleChartView.tsx?raw";
import houseInspectorSrc from "../components/HouseInspector.tsx?raw";
import dashaSystemsSrc from "../utils/dashaSystems.ts?raw";

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const ISO_DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/;

const CHART: ChartOutput = {
  chartId: "ch-md-ui",
  input: {
    clientId: "c-md-ui",
    birthDateIso: "1996-07-04",
    birthTimeLocal: "08:30:00",
    timezoneOffsetMinutes: 330,
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    placeLabel: "Bengaluru",
    birthTimeApproximate: false,
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "WholeSign",
    backend: "Moshier",
    language: "en",
  },
  badge: {
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "WholeSign",
    backend: "Moshier",
    ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)",
    computedAtIso: "2026-12-29T00:00:00Z",
    birthTimeApproximate: false,
  },
  julianDayUt: 2450268.64583,
  ayanamshaDeg: 23.81,
  ascendantDeg: 125.0,
  grahas: [
    { graha: "Sun", longitudeDeg: 78.0, signIndex: 2, degreeInSign: 18.0, nakshatraIndex: 5, pada: 4, houseNumber: 11, speedDegPerDay: 0.95, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 318.0, signIndex: 10, degreeInSign: 18.0, nakshatraIndex: 23, pada: 4, houseNumber: 7, speedDegPerDay: 13.5, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 52.0, signIndex: 1, degreeInSign: 22.0, nakshatraIndex: 3, pada: 4, houseNumber: 10, speedDegPerDay: 0.72, isRetrograde: false, isCombust: false },
    { graha: "Mercury", longitudeDeg: 70.0, signIndex: 2, degreeInSign: 10.0, nakshatraIndex: 5, pada: 2, houseNumber: 11, speedDegPerDay: 1.3, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 256.0, signIndex: 8, degreeInSign: 16.0, nakshatraIndex: 19, pada: 1, houseNumber: 5, speedDegPerDay: -0.1, isRetrograde: true, isCombust: false },
    { graha: "Venus", longitudeDeg: 47.0, signIndex: 1, degreeInSign: 17.0, nakshatraIndex: 3, pada: 3, houseNumber: 10, speedDegPerDay: 0.5, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 343.0, signIndex: 11, degreeInSign: 13.0, nakshatraIndex: 25, pada: 3, houseNumber: 8, speedDegPerDay: 0.02, isRetrograde: false, isCombust: false },
    { graha: "Rahu", longitudeDeg: 170.0, signIndex: 5, degreeInSign: 20.0, nakshatraIndex: 12, pada: 4, houseNumber: 2, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Ketu", longitudeDeg: 350.0, signIndex: 11, degreeInSign: 20.0, nakshatraIndex: 26, pada: 2, houseNumber: 8, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, i) => ({
    houseNumber: i + 1,
    longitudeDeg: (120 + i * 30) % 360,
    signIndex: (4 + i) % 12,
  })),
  vargas: [],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [],
};

function maxFnLines(src: string): number {
  const lines = src.split("\n");
  let best = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^(?:export\s+)?(?:async\s+)?function\s+\w+/.test(lines[i]?.trim() ?? "")) continue;
    let depth = 0;
    let seen = false;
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

describe("Multi-system Dasha engine catalog, i18n & UI selector", () => {
  it("lists all 19 Dasha systems grouped across 3 categories", () => {
    expect(DASHA_SYSTEM_CATALOG).toHaveLength(19);
    const counts = {
      Nakshatra: DASHA_SYSTEM_CATALOG.filter((s) => s.category === "Nakshatra").length,
      RashiJaimini: DASHA_SYSTEM_CATALOG.filter((s) => s.category === "RashiJaimini").length,
      KalachakraSpecial: DASHA_SYSTEM_CATALOG.filter((s) => s.category === "KalachakraSpecial").length,
    };
    expect(counts).toEqual({ Nakshatra: 9, RashiJaimini: 8, KalachakraSpecial: 2 });
  });

  it("enforces 100% EN/KN/HI key parity and strict script isolation for Dasha labels", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);

    for (const lang of ["kn", "hi"] as const) {
      for (const key of enKeys.filter((k) => k.startsWith("dasha."))) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
      }
    }
    for (const item of DASHA_SYSTEM_CATALOG) {
      expect(getDashaSystemLabel(item.id, "en").length).toBeGreaterThan(0);
      expect(getDashaSystemLabel(item.id, "kn")).toMatch(KANNADA_RE);
      expect(getDashaSystemLabel(item.id, "hi")).toMatch(DEVANAGARI_RE);
      expect(getDashaCategoryLabel(item.category, "kn")).toMatch(KANNADA_RE);
      expect(getDashaCategoryLabel(item.category, "hi")).toMatch(DEVANAGARI_RE);
    }
    expect(getDashaLevelLabel("Mahadasha", "kn")).toMatch(KANNADA_RE);
    expect(getDashaLevelLabel("Antardasha", "hi")).toMatch(DEVANAGARI_RE);
  });

  it("stores activeDashaSystem in consultationStore defaulting to Vimshottari", () => {
    const init = createInitialConsultationState("2026-12-29");
    expect(init.activeDashaSystem).toBe("Vimshottari");
    const next = consultationReducer(init, { type: "SET_DASHA_SYSTEM", system: "Kalachakra" });
    expect(next.activeDashaSystem).toBe("Kalachakra");
  });

  it("formats DD/MM/YYYY ranges, finds active periods, and handles on-demand invocation cleanly", () => {
    clearDashaCache();
    expect(
      formatDashaDateRange({ startIso: "2024-01-15", endIso: "2030-07-04" }),
    ).toBe("15/01/2024 – 04/07/2030");

    const samplePeriods = [
      {
        system: "Ashtottari" as MultiDashaSystemId,
        category: "Nakshatra" as const,
        level: "Mahadasha" as const,
        label: "Sun",
        identifier: "Sun",
        lord: "Sun" as const,
        startJd: 2450268.5,
        endJd: 2452460.0,
        durationDays: 2191.5,
        startIso: "1996-07-04",
        endIso: "2002-07-04",
        startDisplay: "04/07/1996",
        endDisplay: "04/07/2002",
        subPeriods: [],
      },
      {
        system: "Ashtottari" as MultiDashaSystemId,
        category: "Nakshatra" as const,
        level: "Mahadasha" as const,
        label: "Moon",
        identifier: "Moon",
        lord: "Moon" as const,
        startJd: 2452460.0,
        endJd: 2457938.75,
        durationDays: 5478.75,
        startIso: "2002-07-04",
        endIso: "2017-07-04",
        startDisplay: "04/07/2002",
        endDisplay: "04/07/2017",
        subPeriods: [],
      },
    ];
    expect(findActiveDashaPeriod(samplePeriods, "2010-05-01")?.identifier).toBe("Moon");
    expect(findActiveDashaPeriod(samplePeriods, "1990-01-01")).toBeNull();

    // Without invoking initial WASM on load, calling with an injected invoker runs once & caches
    const invoker = vi.fn(() => ({
      meta: {
        system: "Chara" as const,
        category: "RashiJaimini" as const,
        cycleYears: 96,
        maxDepth: 3,
        startingIdentifier: "Sign-4",
      },
      mahadashas: samplePeriods,
      active: {
        targetIso: "2010-05-01",
        targetDisplay: "01/05/2010",
        targetJd: 2455317.5,
        mahadasha: samplePeriods[1]!,
      },
    }));
    const first = computeMultiDashaOnDemand("Chara", CHART, "2010-05-01", 3, invoker);
    const second = computeMultiDashaOnDemand("Chara", CHART, "2010-05-01", 3, invoker);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(invoker).toHaveBeenCalledTimes(1);
  });

  it("renders >=44px tabular-nums Dasha selector in SingleChartView and HouseInspector with strict locale isolation", () => {
    for (const lang of ["en", "kn", "hi"] as readonly Language[]) {
      const scvHtml = renderToStaticMarkup(
        <SingleChartView
          chart={CHART}
          language={lang}
          layout="south"
          selectedHouseNumber={1}
          transitDateIso="2026-12-29"
          activeDashaSystem="Kalachakra"
          onDashaSystemChange={vi.fn()}
          onLayoutChange={vi.fn()}
          onSelectHouse={vi.fn()}
        />,
      );
      const inspHtml = renderToStaticMarkup(
        <HouseInspector
          chart={CHART}
          language={lang}
          selectedHouseNumber={1}
          selectedGraha={null}
          activeTab="dasha"
          sheetDetent="half"
          cursorDateIso="2026-12-29"
          activeDashaSystem="Ashtottari"
          onDashaSystemChange={vi.fn()}
          onSelectHouse={vi.fn()}
          onSelectGraha={vi.fn()}
          onTabChange={vi.fn()}
          onDetentChange={vi.fn()}
        />,
      );

      for (const html of [scvHtml, inspHtml]) {
        expect(html).toContain('data-dasha-selector="true"');
        expect(html).toContain("ty-touch-target");
        expect(html).toContain("ty-numeric");
        expect(html).toContain("29/12/2026");
        expect(html).not.toMatch(ISO_DATE_RE);
      }
      expect(scvHtml).toContain(getDashaSystemLabel("Kalachakra", lang));
      expect(inspHtml).toContain(getDashaSystemLabel("Ashtottari", lang));
      if (lang === "kn") {
        expect(scvHtml).toMatch(KANNADA_RE);
        expect(scvHtml).not.toContain("Dasha System");
        expect(inspHtml).not.toContain("Dasha System");
      }
      if (lang === "hi") {
        expect(scvHtml).toMatch(DEVANAGARI_RE);
        expect(scvHtml).not.toContain("Dasha System");
        expect(inspHtml).not.toContain("Dasha System");
      }
    }
  });

  it("keeps zero personal names in hydrated AI prompts and exported PDFs", async () => {
    const personalName = "ZorblaxSecretName";
    const hydrated = hydrateJyotishPrompt(
      {
        client: {
          fullName: personalName,
          birthDateIso: "1996-07-04",
          birthTimeLocal: "08:30:00",
          placeLabel: "Bengaluru",
          latitudeDeg: 12.9716,
          longitudeDeg: 77.5946,
          timezoneOffsetMinutes: 330,
        },
        chart: CHART,
      },
      "2026-12-29",
      "en",
    );
    expect(hydrated).not.toContain(personalName);

    const pdf = buildReportPdfFile({
      title: "Clinic Kundali",
      subtitle: "Single Chart",
      language: "en",
      preset: "single_kundali",
      lines: chartToPdfLines(CHART, "", "en", null, "single_kundali", false),
      chart: CHART,
    });
    const text = new TextDecoder().decode(await pdf.arrayBuffer());
    expect(text).not.toContain(personalName);
  });

  it("respects LOC ceilings (<= 150 UI, <= 250 utils, <= 40 LOC per function)", () => {
    expect(singleChartSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(150);
    expect(houseInspectorSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(150);
    expect(dashaSystemsSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(250);
    expect(maxFnLines(singleChartSrc)).toBeLessThanOrEqual(40);
    expect(maxFnLines(houseInspectorSrc)).toBeLessThanOrEqual(40);
    expect(maxFnLines(dashaSystemsSrc)).toBeLessThanOrEqual(40);
  });
});
