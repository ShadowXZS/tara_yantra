/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import singleChartSrc from "../components/SingleChartView.tsx?raw";
import southSrc from "../components/SouthIndianChart.tsx?raw";
import northSrc from "../components/NorthIndianChart.tsx?raw";
import inspectorSrc from "../components/HouseInspector.tsx?raw";
import milanPageSrc from "../pages/MilanPage.tsx?raw";
import kutumbaPageSrc from "../pages/KutumbaPage.tsx?raw";
import numerologyPageSrc from "../pages/NumerologyPage.tsx?raw";
import prashnaSrc from "../workbenches/PrashnaAndRectifyBench.tsx?raw";
import sidebarSrc from "../components/SidebarNav.tsx?raw";
import onboardingSrc from "../components/OnboardingForm.tsx?raw";
import appSrc from "../App.tsx?raw";
import locationsSrc from "../data/locations.ts?raw";
import { HouseInspector, resolveKpSubLord } from "../components/HouseInspector";
import { resolveHistoricalOffsetMinutes, searchCityLocations } from "../data/locations";
import { KutumbaPage } from "../pages/KutumbaPage";
import { MilanPage, type MilanCandidate } from "../pages/MilanPage";
import { NumerologyPage } from "../pages/NumerologyPage";
import { PrashnaAndRectifyBench } from "../workbenches/PrashnaAndRectifyBench";
import { IMMEDIATE_RELATIONS, type ChartOutput } from "../types/contracts";

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-ux-1",
  input: {
    clientId: "primary-client", birthDateIso: "1992-05-14", birthTimeLocal: "06:30:00",
    timezoneOffsetMinutes: 330, latitudeDeg: 12.9716, longitudeDeg: 77.5946,
    placeLabel: "Bengaluru", birthTimeApproximate: false, ayanamsha: "Lahiri",
    nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier", language: "en",
  },
  badge: {
    ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier",
    ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)", computedAtIso: "2026-12-29T00:00:00Z", birthTimeApproximate: false,
  },
  julianDayUt: 2448756.5, ayanamshaDeg: 23.75, ascendantDeg: 44.5,
  grahas: [
    { graha: "Sun", longitudeDeg: 30.1, signIndex: 1, degreeInSign: 0.1, nakshatraIndex: 2, pada: 2, houseNumber: 1, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 185.0, signIndex: 6, degreeInSign: 5.0, nakshatraIndex: 13, pada: 4, houseNumber: 6, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 132.2, signIndex: 4, degreeInSign: 12.2, nakshatraIndex: 10, pada: 1, houseNumber: 4, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Saturn", longitudeDeg: 294.5, signIndex: 9, degreeInSign: 24.5, nakshatraIndex: 22, pada: 1, houseNumber: 10, speedDegPerDay: -0.02, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({ houseNumber: idx + 1, longitudeDeg: (idx * 30 + 30) % 360, signIndex: (idx + 1) % 12 })),
  vargas: [], sandhiAlerts: [], nodeMotionFlags: [], remedyGuardrails: [],
};

const PRIMARY_CAND: MilanCandidate = {
  id: "primary", name: "Primary Native", gender: "Male", birthDateIso: "1992-05-14",
  birthTimeLocal: "06:30:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330, moonSignIndex: 6, moonNakshatraIndex: 13, moonPada: 4, marsHouse: 1,
};

describe("Live UX Architecture & Historical Timezone Resolver", () => {
  it("resolves city autocomplete and historical Indian timezone offsets", () => {
    const matches = searchCityLocations("Bengaluru", 5);
    expect(matches.length).toBeGreaterThan(0);
    const blr = matches[0]!;
    const resolved = resolveHistoricalOffsetMinutes(blr, "1992-05-14", "06:30:00");
    expect(resolved.offsetMinutes).toBe(330);
  });

  it("populates House 4 Inspector with sign, Bhavadhipati, SAV bindus, and incoming Drishti", () => {
    expect(resolveKpSubLord(132.2)).toBeTruthy();
    const html = renderToStaticMarkup(
      <HouseInspector
        chart={SAMPLE_CHART} language="en" selectedHouseNumber={4} selectedGraha="Jupiter"
        activeTab="summary" sheetDetent="half" onSelectHouse={vi.fn()} onSelectGraha={vi.fn()}
        onTabChange={vi.fn()} onDetentChange={vi.fn()} savBindus={{ 4: 31 }}
      />,
    );
    expect(html).toContain("House 4");
    expect(html).toContain("Bhavadhipati: Sun");
    expect(html).toContain("31");
    expect(html).toContain("Jupiter");
  });

  it("renders KutumbaPage (6 roles), MilanPage, NumerologyPage, and PrashnaAndRectifyBench cleanly", () => {
    const kutumbaHtml = renderToStaticMarkup(
      <KutumbaPage
        members={[{
          memberId: "m1", name: "Parent One", role: "Father", birthDateIso: "1964-04-12",
          tobUnknown: true, birthTimeLocal: "", placeLabel: "Mysuru",
          latitudeDeg: 12.2958, longitudeDeg: 76.6394, timezoneOffsetMinutes: 330,
          fallbackNakshatra: "Rohini", fallbackRashi: "Taurus",
        }]}
        edges={[]} cursorDateIso="2026-12-29" playback="PAUSED" stepUnit="day"
        onAddMember={vi.fn()} onDeleteMember={vi.fn()} onCursorChange={vi.fn()}
        onStep={vi.fn()} onUnitChange={vi.fn()} onTogglePlayback={vi.fn()} onJumpBoundary={vi.fn()}
      />,
    );
    for (const rel of IMMEDIATE_RELATIONS) expect(kutumbaHtml).toContain(`<option value="${rel}"`);
    expect(kutumbaHtml).toContain("Rohini");

    const milanHtml = renderToStaticMarkup(<MilanPage primary={PRIMARY_CAND} language="en" />);
    expect(milanHtml).toContain("Marriage Match (Vivaha Milan)");

    const numHtml = renderToStaticMarkup(
      <NumerologyPage fullName="Primary Native" gender="Male" birthDateIso="1992-05-14" cursorDateIso="2026-12-29" familyMembers={[]} language="en" />,
    );
    expect(numHtml).toContain("Numerology");

    const prashnaHtml = renderToStaticMarkup(
      <PrashnaAndRectifyBench
        horaryScheme="Kp249" horarySeed={108} queryHouse={7} significatorFilter="all"
        arudhaSignLabel="Pisces" applyingAspect="Itthasala" rpFlags={[]}
        rectifyScanMs={null} rectifyOffsetSec={0} candidates={[]} selectedGraha="Saturn"
        remedyClass="Yogakaraka" housesRuled={[9, 10]} requestedRemedyKind="Daana"
        onHoraryChange={vi.fn()} onFilterChange={vi.fn()} onNudge={vi.fn()}
        onRunBacktest={vi.fn()} onRemedyChange={vi.fn()}
      />,
    );
    expect(prashnaHtml).toContain("1-Click Prashna");
  });

  it("enforces LOC ceilings across all active UI and helper files", () => {
    const uiFiles: ReadonlyArray<readonly [string, string]> = [
      ["SidebarNav.tsx", sidebarSrc], ["OnboardingForm.tsx", onboardingSrc],
      ["SingleChartView.tsx", singleChartSrc], ["SouthIndianChart.tsx", southSrc],
      ["NorthIndianChart.tsx", northSrc], ["HouseInspector.tsx", inspectorSrc],
      ["MilanPage.tsx", milanPageSrc], ["KutumbaPage.tsx", kutumbaPageSrc],
      ["NumerologyPage.tsx", numerologyPageSrc], ["PrashnaAndRectifyBench.tsx", prashnaSrc],
      ["App.tsx", appSrc],
    ];
    for (const [name, src] of uiFiles) {
      expect(src.trimEnd().split("\n").length, `${name} exceeds 150 LOC`).toBeLessThanOrEqual(150);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
    expect(locationsSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(250);
  });
});
