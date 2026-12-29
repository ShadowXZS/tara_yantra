/// <reference types="vite/client" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import mainSrc from "./../main.tsx?raw";
const motionCss = readFileSync(resolve(process.cwd(), "src/styles/motion.css"), "utf8");
import onboardingSrc from "./../components/OnboardingForm.tsx?raw";
import sidebarSrc from "./../components/SidebarNav.tsx?raw";
import southSrc from "./../components/SouthIndianChart.tsx?raw";
import northSrc from "./../components/NorthIndianChart.tsx?raw";
import singleChartSrc from "./../components/SingleChartView.tsx?raw";
import inspectorSrc from "./../components/HouseInspector.tsx?raw";
import { OnboardingForm, activeProfileToChartInput } from "../components/OnboardingForm";
import { SIDEBAR_PAGES, SidebarNav } from "../components/SidebarNav";
import { SouthIndianChart } from "../components/SouthIndianChart";
import { NorthIndianChart } from "../components/NorthIndianChart";
import { SingleChartView } from "../components/SingleChartView";
import { HouseInspector } from "../components/HouseInspector";
import { createBlankClientProfile, type ActiveClientProfile } from "../state/consultationStore";
import { to24HourTime } from "../utils/timeFormat";
import type { ChartOutput } from "../types/contracts";

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-p84b-1",
  input: {
    clientId: "kavya-menon",
    birthDateIso: "1994-03-22",
    birthTimeLocal: "21:30:00",
    timezoneOffsetMinutes: 330,
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    placeLabel: "Bengaluru, Karnataka",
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
    computedAtIso: "2026-12-29T02:15:00Z",
    birthTimeApproximate: false,
  },
  julianDayUt: 2449434.1667,
  ayanamshaDeg: 23.78,
  ascendantDeg: 44.5, // Taurus (signIndex 1)
  grahas: [
    { graha: "Sun", longitudeDeg: 30.2, signIndex: 1, degreeInSign: 0.2, nakshatraIndex: 2, pada: 2, houseNumber: 1, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Venus", longitudeDeg: 33.4, signIndex: 1, degreeInSign: 3.4, nakshatraIndex: 2, pada: 3, houseNumber: 1, speedDegPerDay: 1.2, isRetrograde: false, isCombust: true },
    { graha: "Moon", longitudeDeg: 185.0, signIndex: 6, degreeInSign: 5.0, nakshatraIndex: 13, pada: 4, houseNumber: 6, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 132.2, signIndex: 4, degreeInSign: 12.2, nakshatraIndex: 10, pada: 1, houseNumber: 4, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Saturn", longitudeDeg: 294.5, signIndex: 9, degreeInSign: 24.5, nakshatraIndex: 22, pada: 1, houseNumber: 9, speedDegPerDay: -0.02, isRetrograde: true, isCombust: false },
    { graha: "Mars", longitudeDeg: 358.2, signIndex: 11, degreeInSign: 28.2, nakshatraIndex: 26, pada: 4, houseNumber: 11, speedDegPerDay: 0.72, isRetrograde: false, isCombust: false },
    { graha: "Mercury", longitudeDeg: 165.0, signIndex: 5, degreeInSign: 15.0, nakshatraIndex: 12, pada: 2, houseNumber: 5, speedDegPerDay: 1.4, isRetrograde: false, isCombust: false },
    { graha: "Rahu", longitudeDeg: 249.0, signIndex: 8, degreeInSign: 9.0, nakshatraIndex: 18, pada: 3, houseNumber: 8, speedDegPerDay: 0.04, isRetrograde: false, isCombust: false },
    { graha: "Ketu", longitudeDeg: 69.0, signIndex: 2, degreeInSign: 9.0, nakshatraIndex: 5, pada: 1, houseNumber: 2, speedDegPerDay: 0.04, isRetrograde: false, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({
    houseNumber: idx + 1,
    longitudeDeg: (idx * 30 + 30) % 360,
    signIndex: (idx + 1) % 12,
  })),
  vargas: [],
  sandhiAlerts: [{ graha: "Mars", boundaryKind: "Gandanta", degreeInSign: 28.2, orbDegrees: 1.8, severity: "Warning" }],
  nodeMotionFlags: [
    { graha: "Rahu", speedDegPerDay: 0.04, isDirect: true, mode: "TrueNode" },
    { graha: "Ketu", speedDegPerDay: 0.04, isDirect: true, mode: "TrueNode" },
  ],
  remedyGuardrails: [],
};

describe("Phase 8.4b OnboardingForm: HH:MM:SS + AM/PM toggle & location badge", () => {
  it("renders segmented HH:MM:SS inputs with explicit AM/PM toggle and zero hardcoded PII on fresh load", () => {
    const html = renderToStaticMarkup(
      <OnboardingForm
        profile={createBlankClientProfile()}
        language="en"
        onChange={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    expect(html).not.toContain('type="time"');
    expect(html).toContain("ob-tob-hh");
    expect(html).toContain("ob-tob-mm");
    expect(html).toContain("ob-tob-ss");
    expect(html).toContain(">AM<");
    expect(html).toContain(">PM<");
    expect(html).toContain('aria-label="AM or PM"');
    expect(html).toContain("ty-touch-target");
    expect(html).toContain("ty-numeric");
    expect(html).not.toContain("Arjun Rao");
    expect(html).not.toContain("Kavya");
  });

  it("converts 09:30:00 PM deterministically to 21:30:00 without truncating seconds", () => {
    const pm24 = to24HourTime("09", "30", "00", "PM");
    expect(pm24).toBe("21:30:00");
    const profile: ActiveClientProfile = {
      ...createBlankClientProfile(),
      fullName: "Kavya Menon",
      gender: "Female",
      birthDateIso: "1994-03-22",
      birthTimeLocal: pm24,
      placeLabel: "Bengaluru, Karnataka",
      latitudeDeg: 12.9716,
      longitudeDeg: 77.5946,
      locationSource: "online",
    };
    const chartInput = activeProfileToChartInput(profile, "en");
    expect(chartInput.birthTimeLocal).toBe("21:30:00");

    const html = renderToStaticMarkup(
      <OnboardingForm profile={profile} language="en" onChange={vi.fn()} onSubmit={vi.fn()} />,
    );
    expect(html).toContain('value="09"');
    expect(html).toContain('value="30"');
    expect(html).toContain('value="00"');
    expect(html).toContain('data-time-24h="21:30:00"');
    expect(html).toContain("Online");
  });

  it("displays Offline and Manual source badges cleanly", () => {
    const offlineProfile: ActiveClientProfile = { ...createBlankClientProfile(), locationSource: "offline" };
    const manualProfile: ActiveClientProfile = { ...createBlankClientProfile(), locationSource: "manual" };
    const offlineHtml = renderToStaticMarkup(
      <OnboardingForm profile={offlineProfile} language="en" onChange={vi.fn()} onSubmit={vi.fn()} />,
    );
    const manualHtml = renderToStaticMarkup(
      <OnboardingForm profile={manualProfile} language="en" onChange={vi.fn()} onSubmit={vi.fn()} />,
    );
    expect(offlineHtml).toContain("Offline");
    expect(manualHtml).toContain("Manual");
  });
});

describe("Phase 8.4b SidebarNav: zero Reduce motion button across all pages", () => {
  it("omits Reduce motion and Resume motion controls on every sidebar route", () => {
    for (const page of SIDEBAR_PAGES) {
      const html = renderToStaticMarkup(
        <SidebarNav
          activePage={page.id}
          language="en"
          reduceMotion="no-preference"
          clientName="Kavya Menon"
          onNavigatePage={vi.fn()}
          onReduceMotionChange={vi.fn()}
          onEditClient={vi.fn()}
        />,
      );
      expect(html).not.toContain("Reduce motion");
      expect(html).not.toContain("Resume motion");
      expect(html).toContain("Kavya Menon");
    }
    expect(sidebarSrc).not.toContain("Reduce motion");
    expect(sidebarSrc).not.toContain("Resume motion");
  });
});

describe("Phase 8.4b Charts: crisp edge lighting & South Indian center emblem card", () => {
  it("uses edge-light beam & pulse classes with zero diffuse radial glow in both chart styles", () => {
    const southHtml = renderToStaticMarkup(
      <SouthIndianChart chart={SAMPLE_CHART} language="en" selectedHouseNumber={1} onSelectHouse={vi.fn()} />,
    );
    const northHtml = renderToStaticMarkup(
      <NorthIndianChart chart={SAMPLE_CHART} language="en" selectedHouseNumber={1} onSelectHouse={vi.fn()} />,
    );

    for (const html of [southHtml, northHtml]) {
      expect(html).toContain("ty-edge-beam");
      expect(html).toContain("ty-edge-pulse");
      expect(html).toContain("ty-edge-pulse-warn");
      expect(html).toContain("ty-edge-pulse-exalt");
      expect(html).toContain("ty-edge-pulse-node");
      expect(html).not.toContain("radialGradient");
      expect(html).not.toContain("ty-orb-aura");
      expect(html).not.toContain("feGaussianBlur");
      expect(html).toContain("±5°");
    }
  });

  it("renders South Indian center emblem card with Client Name, Lagna sign, Moon sign, and Nakshatra + Pada", () => {
    const html = renderToStaticMarkup(
      <SouthIndianChart
        chart={SAMPLE_CHART}
        language="en"
        selectedHouseNumber={1}
        clientName="Kavya Menon"
        onSelectHouse={vi.fn()}
      />,
    );
    expect(html).toContain('data-center-emblem="true"');
    expect(html).toContain('href="/logo.svg"');
    expect(html).toContain("Kavya Menon");
    expect(html).toContain("Lagna");
    expect(html).toContain("Taurus");
    expect(html).toContain("Moon");
    expect(html).toContain("Libra");
    expect(html).toContain("Chitra");
    expect(html).toContain("Pada 4");
  });
});

describe("Phase 8.4b motion.css, SingleChartView & HouseInspector transitions", () => {
  it("defines GPU-composited motion rules with reduced-motion and print disables and imports in main.tsx", () => {
    expect(mainSrc).toContain("./styles/motion.css");
    const lines = motionCss.trimEnd().split("\n").length;
    expect(lines).toBeLessThanOrEqual(180);
    expect(motionCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(motionCss).toContain("ty-edge-beam");
    expect(motionCss).toContain("ty-edge-pulse");
    expect(motionCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(motionCss).toContain("@media print");
    expect(motionCss).toContain("animation: none !important");
    const keyframeBlocks = motionCss.match(/@keyframes\s+[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g) ?? [];
    expect(keyframeBlocks.length).toBeGreaterThanOrEqual(5);
    for (const block of keyframeBlocks) {
      expect(block).not.toMatch(/(?<![a-z-])(?:width|height|top|left|font-size)\s*:/);
    }
  });

  it("applies smooth transition classes across SingleChartView and HouseInspector tabs", () => {
    const scvHtml = renderToStaticMarkup(
      <SingleChartView
        chart={SAMPLE_CHART}
        language="en"
        layout="south"
        selectedHouseNumber={1}
        clientName="Kavya Menon"
        detailsExpanded
        onLayoutChange={vi.fn()}
        onSelectHouse={vi.fn()}
      />,
    );
    expect(scvHtml).toContain("ty-expand-panel");
    expect(scvHtml).toContain("Kavya Menon");

    const inspHtml = renderToStaticMarkup(
      <HouseInspector
        chart={SAMPLE_CHART}
        language="en"
        selectedHouseNumber={1}
        selectedGraha={null}
        activeTab="summary"
        sheetDetent="half"
        onSelectHouse={vi.fn()}
        onSelectGraha={vi.fn()}
        onTabChange={vi.fn()}
        onDetentChange={vi.fn()}
      />,
    );
    expect(inspHtml).toContain("ty-tab-panel");
    expect(inspHtml).toContain("ty-card-lift");
    expect(inspHtml).toContain("ty-tab-indicator");
  });
});

describe("Phase 8.4b Static Invariants: LOC ceiling & zero raw hex colors", () => {
  it("keeps all touched UI components <= 150 LOC with zero raw hex colors", () => {
    const files: ReadonlyArray<readonly [string, string]> = [
      ["OnboardingForm.tsx", onboardingSrc],
      ["SidebarNav.tsx", sidebarSrc],
      ["SouthIndianChart.tsx", southSrc],
      ["NorthIndianChart.tsx", northSrc],
      ["SingleChartView.tsx", singleChartSrc],
      ["HouseInspector.tsx", inspectorSrc],
    ];
    for (const [name, src] of files) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} exceeds 150 LOC (${lines})`).toBeLessThanOrEqual(150);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });
});
