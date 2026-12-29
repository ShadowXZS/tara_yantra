/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import houseInspectorSrc from "../components/HouseInspector.tsx?raw";
import houseTabContentSrc from "../components/inspector/HouseTabContent.tsx?raw";
import singleChartSrc from "../components/SingleChartView.tsx?raw";
import { HouseInspector } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import type { ChartOutput } from "../types/contracts";

// Taurus lagna (44.5 deg):
// House 1 (Taurus) = Moon
// House 2 (Gemini) = Ketu
// House 3 (Cancer) = EMPTY (Lord: Moon in H1; aspected by Saturn from H9? No: H9->H3 is 7th, Mars H4->H11/H10/H7, Jupiter H4->H8/H10/H12)
// House 4 (Leo) = Mars, Jupiter
// House 5 (Virgo) = EMPTY
// House 9 (Capricorn) = Saturn
// House 11 (Pisces) = Venus
// House 12 (Aries) = Sun, Mercury
// House 8 (Sagittarius) = Rahu
const CHART_85B: ChartOutput = {
  chartId: "ch-p85b",
  input: {
    clientId: "c-85b",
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
    computedAtIso: "2027-06-15T00:00:00Z",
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
  sandhiAlerts: [{ graha: "Mars", boundaryKind: "Rashi", degreeInSign: 2.0, orbDegrees: 2.0, severity: "Warning" }],
  nodeMotionFlags: [
    { graha: "Rahu", speedDegPerDay: 0.04, isDirect: true, mode: "TrueNode" },
    { graha: "Ketu", speedDegPerDay: 0.04, isDirect: true, mode: "TrueNode" },
  ],
  remedyGuardrails: [
    { graha: "Saturn", classification: "Yogakaraka", housesRuled: [9, 10], notes: "Primary benefic for Taurus lagna." },
  ],
};

function renderInspector(house: number, tab: "summary" | "planets" | "dasha" | "transits", extra?: Record<string, unknown>) {
  return renderToStaticMarkup(
    <HouseInspector
      chart={CHART_85B}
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

describe("Phase 8.5b HouseInspector house-scoped Planets tab", () => {
  it("lists only Moon when House 1 is selected and excludes planets in Houses 2-12", () => {
    const html = renderInspector(1, "planets");
    const panelStart = html.indexOf('role="tabpanel"');
    const panelHtml = html.slice(panelStart);
    expect(panelHtml).toContain("Moon");
    expect(panelHtml).toContain("H1");
    expect(panelHtml).toContain("Plain-language");
    for (const other of ["Sun", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"]) {
      expect(panelHtml).not.toContain(`<strong>${other} `);
    }
  });

  it("shows occupied House 4 with only Mars and Jupiter", () => {
    const html = renderInspector(4, "planets");
    const panelHtml = html.slice(html.indexOf('role="tabpanel"'));
    expect(panelHtml).toContain("Mars");
    expect(panelHtml).toContain("Jupiter");
    for (const other of ["Sun", "Moon", "Mercury", "Venus", "Saturn", "Rahu", "Ketu"]) {
      expect(panelHtml).not.toContain(`<strong>${other} `);
    }
  });

  it("shows exact empty-house message with house lord and incoming aspects for House 3", () => {
    const html = renderInspector(3, "planets");
    const panelHtml = html.slice(html.indexOf('role="tabpanel"'));
    expect(panelHtml).toContain("No natal planets placed in House 3");
    expect(panelHtml).toContain("Bhavadhipati: Moon");
    expect(panelHtml).toContain("Saturn (H9) casts 7th Drishti");
    expect(panelHtml).toContain("Plain-language");
  });

  it("shows exact empty-house message for House 5 with Mercury lord and incoming aspects note", () => {
    const html = renderInspector(5, "planets");
    const panelHtml = html.slice(html.indexOf('role="tabpanel"'));
    expect(panelHtml).toContain("No natal planets placed in House 5");
    expect(panelHtml).toContain("Bhavadhipati: Mercury");
    expect(panelHtml).toContain("Incoming Aspects");
  });
});

describe("Phase 8.5b Offline-first Dasha, Transits & Summary AiInsightCard", () => {
  it("populates Dasha offline with MD/AD/PD/SD/PrD, birth balance, transition dates, house link, and plain-language note", () => {
    const html = renderInspector(4, "dasha");
    expect(html).toContain("Birth Balance");
    expect(html).toContain("Mahadasha (MD)");
    expect(html).toContain("Antardasha (AD)");
    expect(html).toContain("Pratyantardasha (PD)");
    expect(html).toContain("Sookshma (SD)");
    expect(html).toContain("Prana (PrD)");
    expect(html).toContain("House Link");
    expect(html).toContain("Plain-language");
    expect(html).toMatch(/\d{4}-\d{2}-\d{2}\s+to\s+\d{4}-\d{2}-\d{2}/);
    expect(html).not.toContain("—");
  });

  it("populates Transits offline with Gochara, Sade Sati, Ashtakavarga/Kakshya, incoming aspects, and plain-language note", () => {
    const html = renderInspector(4, "transits");
    expect(html).toContain("Sade Sati");
    expect(html).toContain("Rising");
    expect(html).toContain("SAV Bindus");
    expect(html).toContain("BAV");
    expect(html).toContain("Kakshya");
    expect(html).toContain("Gochara");
    expect(html).toContain("Incoming Aspects on House 4");
    expect(html).toContain("Plain-language");
    expect(html).not.toContain("Open BYOK Settings");
  });

  it("renders AiInsightCard inside the Summary tab without blocking offline house data", () => {
    const unconfigured = renderInspector(4, "summary");
    expect(unconfigured).toContain("Leo / Simha");
    expect(unconfigured).toContain("Bhavadhipati: Sun");
    expect(unconfigured).toContain("AI Insights");
    expect(unconfigured).toContain("Open BYOK Settings");

    const configured = renderInspector(4, "summary", {
      aiConfigured: true,
      aiProviderLabel: "Ollama",
      aiModelId: "qwen2.5:7b",
      aiState: { status: "IDLE" },
      onGenerateAi: vi.fn(),
    });
    expect(configured).toContain("Ollama");
    expect(configured).toContain("qwen2.5:7b");
    expect(configured).toContain("Generate AI Insight");
  });
});

describe("Phase 8.5b SingleChartView alignment & Expand details classical + plain-language effects", () => {
  it("toggles clear classical house-lord/karaka mechanics and plain-language planet-in-house effects", () => {
    const collapsed = renderToStaticMarkup(
      <SingleChartView
        chart={CHART_85B}
        language="en"
        layout="south"
        selectedHouseNumber={4}
        clientName="Asha Rao"
        detailsExpanded={false}
        onLayoutChange={vi.fn()}
        onSelectHouse={vi.fn()}
      />,
    );
    expect(collapsed).toContain("Expand details");
    expect(collapsed).not.toContain('data-chart-details="open"');
    expect(collapsed).toContain("ty-scv-summary");
    expect(collapsed).toContain("Taurus");
    expect(collapsed).toContain("Rohini");

    const expanded = renderToStaticMarkup(
      <SingleChartView
        chart={CHART_85B}
        language="en"
        layout="south"
        selectedHouseNumber={4}
        clientName="Asha Rao"
        detailsExpanded
        onLayoutChange={vi.fn()}
        onSelectHouse={vi.fn()}
      />,
    );
    expect(expanded).toContain("Collapse details");
    expect(expanded).toContain('data-chart-details="open"');
    expect(expanded).toContain("Classical");
    expect(expanded).toContain("Plain-language");
    expect(expanded).toContain("Karaka:");
    expect(expanded).toContain("Lord:");
    expect(expanded).toContain("Wisdom, dharma, growth");
    expect(expanded).toContain("Jupiter in H4");
    expect(expanded).toContain("Moon in H1");
    expect(expanded).toContain("Home, peace, property");
  });

  it("enforces aligned layout hooks, tabular-nums, touch targets, <= 150 LOC, and zero raw hex colors", () => {
    const files: ReadonlyArray<readonly [string, string]> = [
      ["SingleChartView.tsx", singleChartSrc],
      ["HouseInspector.tsx", houseInspectorSrc],
      ["HouseTabContent.tsx", houseTabContentSrc],
    ];
    for (const [name, src] of files) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} exceeds 150 LOC (${lines})`).toBeLessThanOrEqual(150);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} contains banned hype word`).not.toMatch(/\b(?:seamlessly|revolutionary|next-gen|game-changer|delve|synergy)\b/i);
    }
    expect(singleChartSrc).toContain("ty-numeric");
    expect(singleChartSrc).toContain("ty-touch-target");
    expect(houseInspectorSrc).toContain("ty-numeric");
    expect(houseInspectorSrc).toContain("ty-touch-target");
    expect(houseInspectorSrc).not.toContain("top:var(--size-header-height)");
  });
});
