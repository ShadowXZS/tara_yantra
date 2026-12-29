/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import hiDict from "../i18n/hi.json";
import knDict from "../i18n/kn.json";
import { flattenTranslationKeys } from "../i18n/i18n";
import { HouseInspector } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import houseInspectorSrc from "../components/HouseInspector.tsx?raw";
import houseTabContentSrc from "../components/inspector/HouseTabContent.tsx?raw";
import singleChartSrc from "../components/SingleChartView.tsx?raw";
import type { ChartOutput, DecadeTimelineSpan } from "../types/contracts";

const CHART_86D: ChartOutput = {
  chartId: "ch-p86d",
  input: {
    clientId: "c-86d",
    birthDateIso: "1992-05-14",
    birthTimeLocal: "06:30:00",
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
  julianDayUt: 2448756.5,
  ayanamshaDeg: 23.75,
  ascendantDeg: 44.5,
  grahas: [
    { graha: "Sun", longitudeDeg: 10.0, signIndex: 0, degreeInSign: 10.0, nakshatraIndex: 0, pada: 4, houseNumber: 12, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 45.0, signIndex: 1, degreeInSign: 15.0, nakshatraIndex: 3, pada: 2, houseNumber: 1, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 122.0, signIndex: 4, degreeInSign: 2.0, nakshatraIndex: 9, pada: 1, houseNumber: 4, speedDegPerDay: 0.68, isRetrograde: false, isCombust: false },
    { graha: "Mercury", longitudeDeg: 15.0, signIndex: 0, degreeInSign: 15.0, nakshatraIndex: 1, pada: 1, houseNumber: 12, speedDegPerDay: 1.4, isRetrograde: false, isCombust: true },
    { graha: "Jupiter", longitudeDeg: 132.2, signIndex: 4, degreeInSign: 12.2, nakshatraIndex: 10, pada: 1, houseNumber: 4, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Venus", longitudeDeg: 340.0, signIndex: 11, degreeInSign: 10.0, nakshatraIndex: 25, pada: 3, houseNumber: 11, speedDegPerDay: 1.2, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 294.5, signIndex: 9, degreeInSign: 24.5, nakshatraIndex: 22, pada: 1, houseNumber: 9, speedDegPerDay: -0.02, isRetrograde: true, isCombust: false },
    { graha: "Rahu", longitudeDeg: 249.0, signIndex: 8, degreeInSign: 9.0, nakshatraIndex: 18, pada: 3, houseNumber: 8, speedDegPerDay: 0.04, isRetrograde: false, isCombust: false },
    { graha: "Ketu", longitudeDeg: 69.0, signIndex: 2, degreeInSign: 9.0, nakshatraIndex: 5, pada: 1, houseNumber: 2, speedDegPerDay: 0.04, isRetrograde: false, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({
    houseNumber: idx + 1,
    longitudeDeg: (idx * 30 + 30) % 360,
    signIndex: (idx + 1) % 12,
  })),
  vargas: [],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [],
};

const DECADE_SPAN: DecadeTimelineSpan = {
  anchorIsoDate: "2026-12-29",
  anchorDisplayDate: "29/12/2026",
  endIsoDate: "2036-12-29",
  endDisplayDate: "29/12/2036",
  cappedAtMax: false,
  stepLabels: ["Day", "Week", "Month", "Year"],
  grahaKeywords: [{ graha: "Jupiter", keywords: "Wisdom, Dharma, Growth" }],
  events: [
    {
      kind: "TransitShift",
      isoDate: "2027-06-03",
      displayDate: "03/06/2027",
      label: "Saturn Enters Aries",
      graha: "Saturn",
      signIndex: 0,
    },
  ],
};

function renderInsp(house: number, tab: "summary" | "planets" | "dasha" | "transits", extra?: Record<string, unknown>) {
  return renderToStaticMarkup(
    <HouseInspector
      chart={CHART_86D}
      language="en"
      selectedHouseNumber={house}
      selectedGraha={null}
      activeTab={tab}
      sheetDetent="half"
      cursorDateIso="2027-06-15"
      onSelectHouse={vi.fn()}
      onSelectGraha={vi.fn()}
      onTabChange={vi.fn()}
      onDetentChange={vi.fn()}
      {...extra}
    />,
  );
}

describe("Phase 8.6d UI polish, Note relabeling & 10-year timeline sync", () => {
  it("removes both Expand details buttons from chart header and House Inspector header", () => {
    const chartHtml = renderToStaticMarkup(
      <SingleChartView
        chart={CHART_86D}
        language="en"
        layout="south"
        selectedHouseNumber={4}
        decadeTimeline={DECADE_SPAN}
        onLayoutChange={vi.fn()}
        onSelectHouse={vi.fn()}
      />,
    );
    expect(chartHtml).not.toContain("Expand details");
    expect(chartHtml).not.toContain("Collapse details");
    expect(chartHtml).toContain("29/12/2026");
    expect(chartHtml).toContain("29/12/2036");

    const inspHtml = renderInsp(4, "summary");
    expect(inspHtml).not.toContain("Expand details");
    expect(inspHtml).not.toContain("Collapse details");
  });

  it("relabels Plain-language prefixes to Note across UI and i18n bundles", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    expect(enDict.inspector.note).toBe("Note");
    expect(enDict.print.plainNotes).toBe("Note");

    for (const tab of ["planets", "dasha", "transits"] as const) {
      const html = renderInsp(4, tab);
      expect(html).not.toContain("Plain-language");
      expect(html).toContain("Note");
    }

    const emptyHtml = renderInsp(3, "planets");
    expect(emptyHtml).not.toContain("Plain-language");
    expect(emptyHtml).toContain("Note:");
  });

  it("scopes Planets tab strictly to selected house and shows clean empty state with lord and aspects", () => {
    const occupied = renderInsp(4, "planets");
    const occPanel = occupied.slice(occupied.indexOf('role="tabpanel"'));
    expect(occPanel).toContain("Mars");
    expect(occPanel).toContain("Jupiter");
    expect(occPanel).toContain("Wisdom, Dharma, Growth");
    for (const other of ["Sun", "Moon", "Mercury", "Venus", "Saturn", "Rahu", "Ketu"]) {
      expect(occPanel).not.toContain(`<strong>${other} `);
    }

    const empty = renderInsp(3, "planets");
    const emptyPanel = empty.slice(empty.indexOf('role="tabpanel"'));
    expect(emptyPanel).toContain("No natal planets placed in House 3");
    expect(emptyPanel).toContain("Bhavadhipati: Moon");
    expect(emptyPanel).toContain("Saturn (H9) casts 7th Drishti");
  });

  it("keeps Dasha and Transits populated offline with DD/MM/YYYY dates and Summary wired to AiInsightCard", () => {
    const dashaHtml = renderInsp(4, "dasha");
    expect(dashaHtml).toContain("Birth Balance");
    expect(dashaHtml).toContain("Mahadasha (MD)");
    expect(dashaHtml).toMatch(/\d{2}\/\d{2}\/\d{4}\s+to\s+\d{2}\/\d{2}\/\d{4}/);
    expect(dashaHtml).not.toMatch(/\d{4}-\d{2}-\d{2}/);

    const transitsHtml = renderInsp(4, "transits");
    expect(transitsHtml).toContain("Sade Sati");
    expect(transitsHtml).toContain("SAV Bindus");
    expect(transitsHtml).toContain("15/06/2027");
    expect(transitsHtml).not.toContain("2027-06-15");

    const summaryHtml = renderInsp(4, "summary", { onOpenAiSettings: vi.fn() });
    expect(summaryHtml).toContain("AI Summaries");
    expect(summaryHtml).toContain('data-action="open-byok-settings"');
    expect(summaryHtml).toContain("Open API Key Settings");
  });

  it("enforces <= 150 LOC ceiling and zero Plain-language or Expand details strings in target UI files", () => {
    for (const [name, src] of [
      ["SingleChartView.tsx", singleChartSrc],
      ["HouseInspector.tsx", houseInspectorSrc],
      ["HouseTabContent.tsx", houseTabContentSrc],
    ] as const) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} exceeds 150 LOC (${lines})`).toBeLessThanOrEqual(150);
      expect(src).not.toContain("Expand details");
      expect(src).not.toContain("Plain-language");
    }
  });
});
