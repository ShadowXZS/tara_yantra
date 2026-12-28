/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import southSource from "../SouthIndianChart.tsx?raw";
import northSource from "../NorthIndianChart.tsx?raw";
import inspectorSource from "../HouseInspector.tsx?raw";
import chromeSource from "../ConsultationChrome.tsx?raw";
import { SouthIndianChart } from "../SouthIndianChart";
import { NorthIndianChart } from "../NorthIndianChart";
import { HouseInspector } from "../HouseInspector";
import { ConsultationChrome } from "../ConsultationChrome";
import type { ChartOutput, ImmediateRelation, GrahaId } from "../../types/contracts";
import type { StorageLike } from "../../storage/localPrefs";

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-test-1",
  input: {
    clientId: "c-1",
    birthDateIso: "1992-05-14",
    birthTimeLocal: "06:30",
    timezoneOffsetMinutes: 330,
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    placeLabel: "Bengaluru",
    birthTimeApproximate: true,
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
    ephemerisVersion: "moshier-0.4.1",
    computedAtIso: "2026-12-28T10:00:00Z",
    birthTimeApproximate: true,
  },
  julianDayUt: 2448756.5,
  ayanamshaDeg: 23.75,
  ascendantDeg: 44.5, // Taurus (signIndex 1)
  grahas: [
    { graha: "Sun", longitudeDeg: 30.1, signIndex: 1, degreeInSign: 0.1, nakshatraIndex: 2, pada: 2, houseNumber: 1, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Venus", longitudeDeg: 33.4, signIndex: 1, degreeInSign: 3.4, nakshatraIndex: 2, pada: 3, houseNumber: 1, speedDegPerDay: 1.22, isRetrograde: false, isCombust: true },
    { graha: "Jupiter", longitudeDeg: 132.2, signIndex: 4, degreeInSign: 12.2, nakshatraIndex: 10, pada: 1, houseNumber: 4, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Saturn", longitudeDeg: 294.5, signIndex: 9, degreeInSign: 24.5, nakshatraIndex: 22, pada: 1, houseNumber: 10, speedDegPerDay: -0.02, isRetrograde: true, isCombust: false },
    { graha: "Mars", longitudeDeg: 358.2, signIndex: 11, degreeInSign: 28.2, nakshatraIndex: 26, pada: 4, houseNumber: 12, speedDegPerDay: 0.72, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 185.0, signIndex: 6, degreeInSign: 5.0, nakshatraIndex: 13, pada: 4, houseNumber: 6, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Rahu", longitudeDeg: 249.0, signIndex: 8, degreeInSign: 9.0, nakshatraIndex: 18, pada: 3, houseNumber: 8, speedDegPerDay: 0.04, isRetrograde: false, isCombust: false },
    { graha: "Ketu", longitudeDeg: 69.0, signIndex: 2, degreeInSign: 9.0, nakshatraIndex: 5, pada: 1, houseNumber: 2, speedDegPerDay: 0.04, isRetrograde: false, isCombust: false },
    { graha: "Mercury", longitudeDeg: 29.0, signIndex: 0, degreeInSign: 29.0, nakshatraIndex: 2, pada: 1, houseNumber: 1, speedDegPerDay: 1.5, isRetrograde: false, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({
    houseNumber: idx + 1,
    longitudeDeg: (idx * 30 + 30) % 360,
    signIndex: (idx + 1) % 12,
  })),
  vargas: [],
  sandhiAlerts: [
    { graha: "Mars", boundaryKind: "Gandanta", degreeInSign: 28.2, orbDegrees: 1.8, severity: "Warning" },
  ],
  nodeMotionFlags: [
    { graha: "Rahu", speedDegPerDay: 0.04, isDirect: true, mode: "TrueNode" },
    { graha: "Ketu", speedDegPerDay: 0.04, isDirect: true, mode: "TrueNode" },
  ],
  remedyGuardrails: [
    { graha: "Saturn", classification: "Yogakaraka", housesRuled: [9, 10], notes: "Primary functional benefic for Taurus lagna." },
  ],
};

const FAMILY_MARKERS: ReadonlyArray<{ relation: ImmediateRelation; graha: GrahaId; signIndex: number }> = [
  { relation: "Father", graha: "Jupiter", signIndex: 4 },
  { relation: "Mother", graha: "Sun", signIndex: 1 },
  { relation: "Wife", graha: "Venus", signIndex: 1 },
  { relation: "Son", graha: "Mars", signIndex: 11 },
  { relation: "Daughter", graha: "Moon", signIndex: 6 },
];

function createMemoryStorage(seed: Record<string, string> = {}): StorageLike {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

describe("SouthIndianChart and NorthIndianChart", () => {
  it("renders trilingual Ascendant glyphs (Asc / ಲ / ल) and keeps cells compact", () => {
    const enSouth = renderToStaticMarkup(
      <SouthIndianChart chart={SAMPLE_CHART} language="en" selectedHouseNumber={1} onSelectHouse={vi.fn()} familyMarkers={FAMILY_MARKERS} />,
    );
    const knSouth = renderToStaticMarkup(
      <SouthIndianChart chart={SAMPLE_CHART} language="kn" selectedHouseNumber={1} onSelectHouse={vi.fn()} />,
    );
    const enNorth = renderToStaticMarkup(
      <NorthIndianChart chart={SAMPLE_CHART} language="en" selectedHouseNumber={1} onSelectHouse={vi.fn()} familyMarkers={FAMILY_MARKERS} />,
    );
    const hiNorth = renderToStaticMarkup(
      <NorthIndianChart chart={SAMPLE_CHART} language="hi" selectedHouseNumber={1} onSelectHouse={vi.fn()} familyMarkers={FAMILY_MARKERS} />,
    );

    expect(enSouth).toContain(">Asc<");
    expect(knSouth).toContain(">ಲ<");
    expect(hiNorth).toContain(">ल<");
    expect(enSouth).toContain("F:Ju");
    expect(enSouth).toContain("M:Su");
    expect(enSouth).toContain("W:Ve");
    expect(enSouth).toContain("So:Ma");
    expect(enSouth).toContain("Da:Mo");
    expect(enNorth).toContain("F:Ju");
    expect(hiNorth).toContain("मा:सू");
    expect(enSouth).not.toContain("Primary functional benefic");
    expect(hiNorth).not.toContain("Primary functional benefic");
  });

  it("highlights ±5° tight conjunction glow, Chalit Shift, Sandhi, and direct node cues with text labels", () => {
    const southHtml = renderToStaticMarkup(
      <SouthIndianChart chart={SAMPLE_CHART} language="en" selectedHouseNumber={1} onSelectHouse={vi.fn()} />,
    );
    const northHtml = renderToStaticMarkup(
      <NorthIndianChart chart={SAMPLE_CHART} language="en" selectedHouseNumber={1} onSelectHouse={vi.fn()} />,
    );

    for (const html of [southHtml, northHtml]) {
      expect(html).toContain('data-conjunction="true"');
      expect(html).toContain("±5°");
      expect(html).toContain("radialGradient");
      expect(html).toContain('data-chalit-shift="true"');
      expect(html).toContain("⇆");
      expect(html).toContain('data-sandhi="true"');
      expect(html).toContain("Ra D");
      expect(html).toContain("Ju R");
      expect(html).not.toContain("feGaussianBlur");
      expect(html).toContain('role="button"');
    }
  });

  it("halts looping cues when motionReduced is true while keeping explicit text labels", () => {
    const reduced = renderToStaticMarkup(
      <SouthIndianChart chart={SAMPLE_CHART} language="en" selectedHouseNumber={1} onSelectHouse={vi.fn()} motionReduced />,
    );
    expect(reduced).toContain('data-motion="reduce"');
    expect(reduced).toContain("±5°");
    expect(reduced).toContain("⇆");
    expect(reduced).toContain("Ra D");
  });
});

describe("HouseInspector responsive layout & deep details", () => {
  it("routes Drishti, SAV bindus, Remedy guardrails, tabular-nums, and transit labels into inspector", () => {
    const html = renderToStaticMarkup(
      <HouseInspector
        chart={SAMPLE_CHART}
        language="en"
        selectedHouseNumber={10}
        selectedGraha="Saturn"
        activeTab="summary"
        sheetDetent="half"
        onSelectHouse={vi.fn()}
        onSelectGraha={vi.fn()}
        onTabChange={vi.fn()}
        onDetentChange={vi.fn()}
        savBindus={{ 10: 34 }}
        drishtiNotes={["Saturn aspects House 12, House 4, House 7"]}
        transitFlags={["SadeSati", "AshtamaShani"]}
      />,
    );

    expect(html).toContain("House 10");
    expect(html).toContain("ty-numeric");
    expect(html).toContain("34");
    expect(html).toContain("Saturn aspects House 12, House 4, House 7");
    expect(html).toContain("Yogakaraka");
    expect(html).toContain("Primary functional benefic for Taurus lagna.");
    expect(html).toContain("Sade Sati");
    expect(html).toContain("Ashtama Shani");
    expect(html).toContain('var(--size-inspector-rail)');
    expect(html).toContain("max-width: 767px");
    expect(html).toContain("ty-touch-target");
    expect(html).toContain('role="tablist"');
  });

  it("renders expanded mobile sheet as accessible dialog and keeps house 1-12 navigation", () => {
    const html = renderToStaticMarkup(
      <HouseInspector
        chart={SAMPLE_CHART}
        language="en"
        selectedHouseNumber={1}
        selectedGraha={null}
        activeTab="planets"
        sheetDetent="full"
        viewportMode="mobile"
        onSelectHouse={vi.fn()}
        onSelectGraha={vi.fn()}
        onTabChange={vi.fn()}
        onDetentChange={vi.fn()}
      />,
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('data-detent="full"');
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("Collapse details");
    expect(html).toContain("Gandanta");
  });
});

describe("ConsultationChrome single-source logo, motion toggle, and print/reduced-motion safety", () => {
  it("renders /logo.svg without duplicate inline SVG logos and shows Drik Ganita badge", () => {
    const storage = createMemoryStorage();
    const html = renderToStaticMarkup(
      <ConsultationChrome
        ayanamsha="Lahiri"
        language="en"
        reduceMotion="reduce"
        birthTimeApproximate
        onReduceMotionChange={vi.fn()}
        storage={storage}
      />,
    );

    expect(html).toContain('<img src="/logo.svg"');
    expect(html).not.toContain("<svg");
    expect(html).toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
    expect(html).toContain("Approximate birth time");
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("ty-touch-target");
    expect(html).toContain("prefers-reduced-motion: reduce");
    expect(html).toContain("@media print");
  });

  it("keeps all component files <= 150 LOC and free of raw hex colors or fetch/analytics calls", () => {
    const sources: ReadonlyArray<readonly [string, string]> = [
      ["SouthIndianChart.tsx", southSource],
      ["NorthIndianChart.tsx", northSource],
      ["HouseInspector.tsx", inspectorSource],
      ["ConsultationChrome.tsx", chromeSource],
    ];
    for (const [file, content] of sources) {
      const lines = content.split("\n").length;
      expect(lines, `${file} exceeds 150 LOC (${lines})`).toBeLessThanOrEqual(150);
      expect(content, `${file} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(content, `${file} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(content, `${file} contains blur filter`).not.toMatch(/feGaussianBlur|blur\(/);
    }
  });
});
