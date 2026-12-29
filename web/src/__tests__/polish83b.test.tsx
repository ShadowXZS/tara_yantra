/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import inspectorSrc from "../components/HouseInspector.tsx?raw";
import singleChartSrc from "../components/SingleChartView.tsx?raw";
import southSrc from "../components/SouthIndianChart.tsx?raw";
import northSrc from "../components/NorthIndianChart.tsx?raw";
import { HouseInspector } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import { SouthIndianChart } from "../components/SouthIndianChart";
import { NorthIndianChart } from "../components/NorthIndianChart";
import type { ChartOutput } from "../types/contracts";

// Full 9-graha chart: Taurus lagna (44.5°), House 4 = Leo (signIndex 4).
// Jupiter in Leo (12.2°), Saturn Retrograde in Capricorn (24.5°), Venus Exalted in Pisces (10.0°),
// Sun in Aries (10.0° Exalted), Moon in Taurus (15.0° Exalted, Rohini Pada 2, Vargottama!).
const FULL_CHART: ChartOutput = {
  chartId: "ch-p83b-1",
  input: {
    clientId: "c-83b",
    birthDateIso: "1992-05-14",
    birthTimeLocal: "06:30:00",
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
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "Sripati",
    backend: "Moshier",
    ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)",
    computedAtIso: "2027-06-15T00:00:00Z",
    birthTimeApproximate: false,
  },
  julianDayUt: 2448756.5,
  ayanamshaDeg: 23.75,
  ascendantDeg: 44.5, // Taurus (signIndex 1)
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

describe("Phase 8.3b HouseInspector: House selection & Dasha tab (MD/AD/PD + birth balance)", () => {
  it("updates HouseInspector for House 4 with sign, lord, occupying planets, badges, and Drishti", () => {
    const html = renderToStaticMarkup(
      <HouseInspector
        chart={FULL_CHART}
        language="en"
        selectedHouseNumber={4}
        selectedGraha={null}
        activeTab="summary"
        sheetDetent="half"
        onSelectHouse={vi.fn()}
        onSelectGraha={vi.fn()}
        onTabChange={vi.fn()}
        onDetentChange={vi.fn()}
      />,
    );
    expect(html).toContain("House 4");
    expect(html).toContain("Leo / Simha");
    expect(html).toContain("Bhavadhipati: Sun");
    expect(html).toContain("Jupiter");
    expect(html).toContain("KP Sub:");
    expect(html).toContain("Drishti");
    expect(html).toContain("ty-numeric");
    expect(html).toContain("ty-touch-target");
  });

  it("renders active MD / AD / PD periods with start/end dates and natal Moon birth balance in Dasha tab", () => {
    const html = renderToStaticMarkup(
      <HouseInspector
        chart={FULL_CHART}
        language="en"
        selectedHouseNumber={4}
        selectedGraha={null}
        activeTab="dasha"
        sheetDetent="half"
        cursorDateIso="2027-06-15"
        onSelectHouse={vi.fn()}
        onSelectGraha={vi.fn()}
        onTabChange={vi.fn()}
        onDetentChange={vi.fn()}
      />,
    );
    expect(html).toContain("Mahadasha (MD)");
    expect(html).toContain("Antardasha (AD)");
    expect(html).toContain("Pratyantardasha (PD)");
    expect(html).toContain("Birth Balance");
    expect(html).toContain("Rohini");
    expect(html).toMatch(/\d{4}-\d{2}-\d{2}\s*(?:–|to)\s*\d{4}-\d{2}-\d{2}/);
    expect(html).not.toContain("—");
  });

  it("shows Vakra, Uchcha, Asta, and Vargottama badges in Planets tab", () => {
    const html = renderToStaticMarkup(
      <HouseInspector
        chart={FULL_CHART}
        language="en"
        selectedHouseNumber={1}
        selectedGraha="Moon"
        activeTab="planets"
        sheetDetent="half"
        onSelectHouse={vi.fn()}
        onSelectGraha={vi.fn()}
        onTabChange={vi.fn()}
        onDetentChange={vi.fn()}
      />,
    );
    expect(html).toContain("Uchcha");
    expect(html).toContain("Vargottama");
    expect(html).toContain("Vakra");
    expect(html).toContain("Asta");
    expect(html).toContain("KP Sub:");
    expect(html).toContain("Drishti:");
  });
});

describe("Phase 8.3b HouseInspector: Transits tab (Gochara, aspects, Sade Sati, Ashtakavarga)", () => {
  it("renders live Gochara transits, incoming aspects, Sade Sati phase, and SAV/BAV/Kakshya for House 4", () => {
    const html = renderToStaticMarkup(
      <HouseInspector
        chart={FULL_CHART}
        language="en"
        selectedHouseNumber={4}
        selectedGraha={null}
        activeTab="transits"
        sheetDetent="half"
        cursorDateIso="2027-06-15"
        onSelectHouse={vi.fn()}
        onSelectGraha={vi.fn()}
        onTabChange={vi.fn()}
        onDetentChange={vi.fn()}
      />,
    );
    // On 2027-06-15, Saturn is in Aries (12th from natal Moon in Taurus -> Sade Sati Rising!)
    expect(html).toContain("Sade Sati");
    expect(html).toContain("Rising");
    expect(html).toContain("Gochara");
    expect(html).toContain("SAV");
    expect(html).toContain("BAV");
    expect(html).toContain("Kakshya");
    expect(html).toContain("House 4");
    expect(html).toContain("Aspects");
    // Jupiter in Cancer (2027-06-15) or Leo; verify exact transit summary renders without placeholder dashes
    expect(html).not.toContain("SAV Bindus: N/A");
  });

  it("changes Ashtakavarga and Gochara target readout when another house (1-12) is selected", () => {
    const h1 = renderToStaticMarkup(
      <HouseInspector
        chart={FULL_CHART}
        language="en"
        selectedHouseNumber={1}
        selectedGraha={null}
        activeTab="transits"
        sheetDetent="half"
        cursorDateIso="2027-06-15"
        onSelectHouse={vi.fn()}
        onSelectGraha={vi.fn()}
        onTabChange={vi.fn()}
        onDetentChange={vi.fn()}
      />,
    );
    const h12 = renderToStaticMarkup(
      <HouseInspector
        chart={FULL_CHART}
        language="en"
        selectedHouseNumber={12}
        selectedGraha={null}
        activeTab="transits"
        sheetDetent="half"
        cursorDateIso="2027-06-15"
        onSelectHouse={vi.fn()}
        onSelectGraha={vi.fn()}
        onTabChange={vi.fn()}
        onDetentChange={vi.fn()}
      />,
    );
    expect(h1).toContain("Taurus");
    expect(h12).toContain("Aries");
    expect(h12).toContain("Saturn");
  });
});

describe("Phase 8.3b SingleChartView: Expand/Collapse details, clean charts & embedded timeline", () => {
  it("visibly expands rich house & planet details (degree, Nakshatra, KP Sub-Lord, badges, meaning, Drishti)", () => {
    const collapsed = renderToStaticMarkup(
      <SingleChartView
        chart={FULL_CHART}
        language="en"
        layout="south"
        selectedHouseNumber={4}
        detailsExpanded={false}
        onLayoutChange={vi.fn()}
        onSelectHouse={vi.fn()}
      />,
    );
    const expanded = renderToStaticMarkup(
      <SingleChartView
        chart={FULL_CHART}
        language="en"
        layout="north"
        selectedHouseNumber={4}
        detailsExpanded
        onLayoutChange={vi.fn()}
        onSelectHouse={vi.fn()}
      />,
    );
    expect(collapsed).toContain("Expand details");
    expect(collapsed).not.toContain('data-chart-details="open"');
    expect(expanded).toContain("Collapse details");
    expect(expanded).toContain('data-chart-details="open"');
    expect(expanded).toContain("KP Sub:");
    expect(expanded).toContain("Rohini");
    expect(expanded).toContain("Uchcha");
    expect(expanded).toContain("Vargottama");
    expect(expanded).toContain("Vakra");
    expect(expanded).toContain("Asta");
    expect(expanded).toContain("Drishti");
    expect(expanded).toContain("Wisdom, dharma, growth");
  });

  it("embeds GocharaDashaTimeline inside SingleChartView when timeline props are supplied", () => {
    const html = renderToStaticMarkup(
      <SingleChartView
        chart={FULL_CHART}
        language="en"
        layout="south"
        selectedHouseNumber={4}
        onLayoutChange={vi.fn()}
        onSelectHouse={vi.fn()}
        timeline={{
          cursorDateIso: "2027-06-15",
          playback: "PAUSED",
          stepUnit: "month",
          birthDateIso: "1992-05-14",
          moonLongitudeDeg: 45.0,
          onCursorChange: vi.fn(),
          onStep: vi.fn(),
          onUnitChange: vi.fn(),
          onTogglePlayback: vi.fn(),
          onJumpBoundary: vi.fn(),
        }}
      />,
    );
    expect(html).toContain("Gochara &amp; Dasha Timeline");
    expect(html).toContain("Next Saturn Shift");
  });

  it("keeps South and North Indian chart cells clean with zero inline metadata strings and clickable houses 1-12", () => {
    const southHtml = renderToStaticMarkup(
      <SouthIndianChart chart={FULL_CHART} language="en" selectedHouseNumber={4} onSelectHouse={vi.fn()} />,
    );
    const northHtml = renderToStaticMarkup(
      <NorthIndianChart chart={FULL_CHART} language="en" selectedHouseNumber={4} onSelectHouse={vi.fn()} />,
    );
    for (const html of [southHtml, northHtml]) {
      expect(html).not.toContain("Drik Ganita");
      expect(html).not.toContain("Sripati");
      expect(html).not.toContain("±5° Orb");
      expect(html).not.toContain("Wisdom, dharma, growth");
      for (let h = 1; h <= 12; h += 1) {
        expect(html).toContain(`data-house="${h}"`);
      }
      expect(html).toContain('role="button"');
    }
  });
});

describe("Phase 8.3b Static Invariants: <= 150 LOC & zero raw hex colors", () => {
  it("enforces <= 150 LOC and zero raw hex colors on all 4 target UI components", () => {
    const files: ReadonlyArray<readonly [string, string]> = [
      ["HouseInspector.tsx", inspectorSrc],
      ["SingleChartView.tsx", singleChartSrc],
      ["SouthIndianChart.tsx", southSrc],
      ["NorthIndianChart.tsx", northSrc],
    ];
    for (const [name, src] of files) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} exceeds 150 LOC (${lines})`).toBeLessThanOrEqual(150);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });
});
