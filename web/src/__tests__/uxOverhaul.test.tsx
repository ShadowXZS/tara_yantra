/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import chromeSrc from "../components/ConsultationChrome.tsx?raw";
import birthBarSrc from "../components/BirthInputBar.tsx?raw";
import singleChartSrc from "../components/SingleChartView.tsx?raw";
import southSrc from "../components/SouthIndianChart.tsx?raw";
import northSrc from "../components/NorthIndianChart.tsx?raw";
import inspectorSrc from "../components/HouseInspector.tsx?raw";
import milanPageSrc from "../pages/MilanPage.tsx?raw";
import kutumbaPageSrc from "../pages/KutumbaPage.tsx?raw";
import numerologySrc from "../workbenches/NumerologyAndKutumbaBench.tsx?raw";
import prashnaSrc from "../workbenches/PrashnaAndRectifyBench.tsx?raw";
import appSrc from "../App.tsx?raw";
import locationsSrc from "../data/locations.ts?raw";
import arrowStoreSrc from "../storage/multiChartArrowStore.ts?raw";
import { App } from "../App";
import { BirthInputBar, applyCityToProfile, type ConsultationProfile } from "../components/BirthInputBar";
import { ConsultationChrome } from "../components/ConsultationChrome";
import { HouseInspector, resolveKpSubLord } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import {
  findCityByLabel,
  resolveHistoricalOffsetMinutes,
  searchCityLocations,
} from "../data/locations";
import { KutumbaPage } from "../pages/KutumbaPage";
import { MilanPage } from "../pages/MilanPage";
import { createConsultationStore, createInitialConsultationState } from "../state/consultationStore";
import { MultiChartArrowStore, parseCsvCharts } from "../storage/multiChartArrowStore";
import { IMMEDIATE_RELATIONS, type ChartOutput } from "../types/contracts";
import {
  NumerologyAndKutumbaBench,
  computeKua,
  computeLiveNumerology,
} from "../workbenches/NumerologyAndKutumbaBench";
import { PrashnaAndRectifyBench } from "../workbenches/PrashnaAndRectifyBench";

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-ux-1",
  input: {
    clientId: "arjun",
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
    computedAtIso: "2026-12-29T00:00:00Z",
    birthTimeApproximate: false,
  },
  julianDayUt: 2448756.5,
  ayanamshaDeg: 23.75,
  ascendantDeg: 44.5, // Taurus lagna -> House 4 = Leo
  grahas: [
    { graha: "Sun", longitudeDeg: 30.1, signIndex: 1, degreeInSign: 0.1, nakshatraIndex: 2, pada: 2, houseNumber: 1, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 132.2, signIndex: 4, degreeInSign: 12.2, nakshatraIndex: 9, pada: 4, houseNumber: 4, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Saturn", longitudeDeg: 294.5, signIndex: 9, degreeInSign: 24.5, nakshatraIndex: 22, pada: 1, houseNumber: 10, speedDegPerDay: -0.02, isRetrograde: true, isCombust: false },
    { graha: "Moon", longitudeDeg: 185.0, signIndex: 6, degreeInSign: 5.0, nakshatraIndex: 13, pada: 4, houseNumber: 6, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 358.2, signIndex: 11, degreeInSign: 28.2, nakshatraIndex: 26, pada: 4, houseNumber: 12, speedDegPerDay: 0.72, isRetrograde: false, isCombust: false },
    { graha: "Venus", longitudeDeg: 33.4, signIndex: 1, degreeInSign: 3.4, nakshatraIndex: 2, pada: 3, houseNumber: 1, speedDegPerDay: 1.22, isRetrograde: false, isCombust: true },
    { graha: "Mercury", longitudeDeg: 29.0, signIndex: 0, degreeInSign: 29.0, nakshatraIndex: 2, pada: 1, houseNumber: 12, speedDegPerDay: 1.5, isRetrograde: false, isCombust: false },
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
  nodeMotionFlags: [{ graha: "Rahu", speedDegPerDay: 0.04, isDirect: true, mode: "TrueNode" }],
  remedyGuardrails: [{ graha: "Saturn", classification: "Yogakaraka", housesRuled: [9, 10], notes: "Primary benefic" }],
};

const BASE_PROFILE: ConsultationProfile = {
  fullName: "Arjun Rao",
  gender: "Male",
  birthDateIso: "1992-05-14",
  birthTimeLocal: "06:30:00",
  birthTimeApproximate: false,
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  tzRuleNote: "UTC+05:30 · Asia/Kolkata Standard Time",
};

function countMaxFunctionLines(source: string): number {
  const lines = source.split("\n");
  let maxLen = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (!/^(?:export\s+)?function\s+\w+/.test(line.trim())) continue;
    let depth = 0;
    let started = false;
    for (let j = i; j < lines.length; j += 1) {
      const cur = lines[j] ?? "";
      for (const ch of cur) {
        if (ch === "{") { depth += 1; started = true; }
        if (ch === "}") depth -= 1;
      }
      if (started && depth === 0) {
        maxLen = Math.max(maxLen, j - i + 1);
        break;
      }
    }
  }
  return maxLen;
}

describe("Phase 8.1 Header & Clean Multi-Page Chrome", () => {
  it("renders prominent Tara Yantra title next to /logo.svg with Drik Ganita badge completely removed", () => {
    const html = renderToStaticMarkup(
      <ConsultationChrome
        ayanamsha="Lahiri"
        language="en"
        reduceMotion="no-preference"
        activePage="chart"
        onNavigatePage={vi.fn()}
        onReduceMotionChange={vi.fn()}
      />,
    );
    expect(html).toContain('<img src="/logo.svg"');
    expect(html).toContain("Tara Yantra");
    expect(html).not.toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
    expect(html).not.toContain("Drik Ganita");
    for (const label of ["Chart", "Vivaha Milan", "Kutumba", "Panchang &amp; Muhurta", "Numerology", "Prashna &amp; Rectify", "Vault &amp; Print"]) {
      expect(html).toContain(label);
    }
  });
});

describe("BirthInputBar, Location Suggestions & Historical TZ/War-Time Resolver", () => {
  it("auto-populates lat/lon and historical Indian War Time (+390) while keeping inputs editable", () => {
    const blr = findCityByLabel("Bengaluru");
    expect(blr).toBeDefined();
    expect(searchCityLocations("mys")[0]?.name).toBe("Mysuru");

    const war = resolveHistoricalOffsetMinutes(blr!, "1943-06-15", "10:00:00");
    expect(war.offsetMinutes).toBe(390);
    expect(war.historicalRule).toContain("Indian War Time");

    const modern = resolveHistoricalOffsetMinutes(blr!, "1992-05-14", "06:30:00");
    expect(modern.offsetMinutes).toBe(330);

    const updated = applyCityToProfile({ ...BASE_PROFILE, birthDateIso: "1943-06-15" }, blr!);
    expect(updated.latitudeDeg).toBe(12.9716);
    expect(updated.longitudeDeg).toBe(77.5946);
    expect(updated.timezoneOffsetMinutes).toBe(390);

    const barHtml = renderToStaticMarkup(
      <BirthInputBar profile={updated} language="en" onProfileChange={vi.fn()} onSubmit={vi.fn()} />,
    );
    expect(barHtml).toContain('aria-label="Full name"');
    expect(barHtml).toContain('aria-label="Gender"');
    expect(barHtml).toContain('aria-label="Latitude"');
    expect(barHtml).toContain('aria-label="Longitude"');
    expect(barHtml).toContain("Indian War Time");
  });
});

describe("Single Active Chart & House 4 -> Inspector Population", () => {
  it("renders exactly one active chart (South or North) with zero inline metadata strings", () => {
    const southHtml = renderToStaticMarkup(
      <SingleChartView chart={SAMPLE_CHART} language="en" layout="south" selectedHouseNumber={4} onLayoutChange={vi.fn()} onSelectHouse={vi.fn()} />,
    );
    expect(southHtml).toContain('data-active-layout="south"');
    expect(southHtml.match(/role="grid"/g)?.length).toBe(1);
    expect(southHtml).not.toContain("Drik Ganita · Sripati");
    expect(southHtml).not.toContain("±5° Orb · ⇆ Chalit · D Direct");
    expect(southHtml).toContain('data-house="4"');

    const northHtml = renderToStaticMarkup(
      <SingleChartView chart={SAMPLE_CHART} language="en" layout="north" selectedHouseNumber={4} onLayoutChange={vi.fn()} onSelectHouse={vi.fn()} />,
    );
    expect(northHtml).toContain('data-active-layout="north"');
    expect(northHtml.match(/role="grid"/g)?.length).toBe(1);
    expect(northHtml).toContain('data-house="4"');
  });

  it("populates House 4 with sign, Bhavadhipati, SAV bindus, planets w/ Nak/Pada/KP Sub, Drishti, transit flags & Kutumba overlays", () => {
    expect(resolveKpSubLord(132.2)).toBeTruthy();
    const html = renderToStaticMarkup(
      <HouseInspector
        chart={SAMPLE_CHART}
        language="en"
        selectedHouseNumber={4}
        selectedGraha="Jupiter"
        activeTab="summary"
        sheetDetent="half"
        onSelectHouse={vi.fn()}
        onSelectGraha={vi.fn()}
        onTabChange={vi.fn()}
        onDetentChange={vi.fn()}
        savBindus={{ 4: 31 }}
        transitFlags={["SadeSati"]}
        activeDashaLabel="Jupiter – Saturn"
        familyMarkers={[{ relation: "Father", graha: "Jupiter", signIndex: 4 }]}
      />,
    );
    expect(html).toContain("House 4");
    expect(html).toContain("Leo / Simha");
    expect(html).toContain("Bhavadhipati: Sun");
    expect(html).toContain("SAV Bindus: 31");
    expect(html).toContain("Jupiter");
    expect(html).toContain("Magha Pada 4");
    expect(html).toContain("KP Sub:");
    expect(html).toContain("Saturn (H10) casts 7th Drishti");
    expect(html).toContain("Sade Sati");
    expect(html).toContain("Jupiter – Saturn");
    expect(html).toContain("Father: Jupiter");
  });
});

describe("Live Name & Gender Numerology + Raw Formula Removal", () => {
  it("computes Chaldean, Pythagorean, Kua (gender-aware), clashes, and Lo Shu planes live", () => {
    const male = computeLiveNumerology("Arjun Rao", "Male", "1992-05-14");
    const female = computeLiveNumerology("Meera Rao", "Female", "1992-05-14");
    expect(male).not.toBeNull();
    expect(female).not.toBeNull();
    expect(male!.chaldeanScore).not.toBe(female!.chaldeanScore);
    expect(male!.kua).not.toBe(female!.kua);
    expect(computeKua(1992, "Male")).toBe(8);
    expect(computeKua(1992, "Female")).toBe(7);

    const benchHtml = renderToStaticMarkup(
      <NumerologyAndKutumbaBench
        fullName="Arjun Rao"
        gender="Male"
        birthDateIso="1992-05-14"
        numerology={null}
        members={[]}
        edges={[]}
        matrix={[]}
        heatmap={[]}
        saturnStatuses={[]}
        cursorDateIso="2026-12-29"
        onCursorChange={vi.fn()}
        onJumpBoundary={vi.fn()}
        onSelectMatrixEdge={vi.fn()}
        onAddMemberRole={vi.fn()}
      />,
    );
    expect(benchHtml).toContain(`Chaldean ${male!.chaldeanScore}`);
    expect(benchHtml).toContain(`Pythagorean ${male!.pythagoreanScore}`);
    expect(benchHtml).toContain(`Kua ${male!.kua} (Male)`);
  });

  it("removes raw formula strings like 108 % 12 = 0 from Prashna UI copy", () => {
    const html = renderToStaticMarkup(
      <PrashnaAndRectifyBench
        horaryScheme="Kp249"
        horarySeed={108}
        queryHouse={7}
        significatorFilter="all"
        arudhaSignLabel="Pisces"
        applyingAspect="Cast locally on device."
        rpFlags={[]}
        rectifyScanMs={null}
        rectifyOffsetSec={0}
        candidates={[]}
        selectedGraha="Saturn"
        remedyClass="Yogakaraka"
        housesRuled={[9, 10]}
        requestedRemedyKind="Daana"
        onHoraryChange={vi.fn()}
        onFilterChange={vi.fn()}
        onNudge={vi.fn()}
        onRunBacktest={vi.fn()}
        onRemedyChange={vi.fn()}
      />,
    );
    expect(html).not.toContain("108 % 12 = 0");
    expect(html).toContain("Arudha Sign: Pisces");
  });
});

describe("KutumbaPage & DuckDB/Arrow Multi-Chart Store", () => {
  it("caps Kutumba roles to 5 values, removes Add Role / Optional alternate note clutter, and supports Nakshatra/Rashi fallback", () => {
    const html = renderToStaticMarkup(
      <KutumbaPage
        members={[
          { memberId: "m1", name: "Ramesh", role: "Father", birthDateIso: "1964-02-10", tobUnknown: true, birthTimeLocal: "07:00:00", placeLabel: "Mysuru", latitudeDeg: 12.2958, longitudeDeg: 76.6394, fallbackNakshatra: "Shravana", fallbackRashi: "Capricorn" },
          { memberId: "m2", name: "Arjun", role: "Son", birthDateIso: "1992-05-14", tobUnknown: false, birthTimeLocal: "06:30:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946, fallbackNakshatra: "Swati", fallbackRashi: "Libra" },
        ]}
        edges={[]}
        cursorDateIso="2026-12-29"
        onAddMember={vi.fn()}
        onCursorChange={vi.fn()}
        onJumpBoundary={vi.fn()}
      />,
    );
    for (const rel of IMMEDIATE_RELATIONS) expect(html).toContain(`<option value="${rel}"`);
    expect(html).not.toContain("Optional alternate note");
    expect(html).not.toContain(">Add Role<");
    expect(html).toContain("Nakshatra &amp; Rashi fallback");
    expect(html).toContain("Ramesh (Father) ↔ Arjun (Son)");
    expect(html).toContain("Shravana · Capricorn");
  });

  it("stores, filters, materializes Apache Arrow Table, and batch-compares offline in MultiChartArrowStore", () => {
    const store = new MultiChartArrowStore();
    store.addChart({
      id: "primary", name: "Arjun", gender: "Male", birthDateIso: "1992-05-14", birthTimeLocal: "06:30:00",
      placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
      moonSignIndex: 6, moonNakshatraIndex: 13, moonPada: 4, marsHouse: 12,
    });
    const parsed = parseCsvCharts("Name,Gender,DOB,Place\nMeera,Female,1994-03-11,Mysuru\nAnanya,Female,1995-07-22,Bengaluru");
    expect(store.importBatch(parsed)).toBe(2);
    const table = store.toArrowTable();
    expect(table.numRows).toBe(3);
    expect(store.getEngineStatus().zeroBackend).toBe(true);
    expect(store.queryCharts({ place: "mysuru" })).toHaveLength(1);
    const ranked = store.compareAgainstPrimary("primary");
    expect(ranked).toHaveLength(2);
    expect(ranked[0]?.rank).toBe(1);

    const milanHtml = renderToStaticMarkup(<MilanPage store={store} primaryId="primary" primaryName="Arjun" />);
    expect(milanHtml).toContain("apache-arrow-columnar");
    expect(milanHtml).toContain("3 rows");
    expect(milanHtml).toContain("Meera");
  });

  it("routes cleanly across App pages without Phase 0.0 stub", () => {
    const store = createConsultationStore(createInitialConsultationState("2026-12-29"));
    store.dispatch({ type: "CHART_START", progress: "compute", startedAtMs: 1 });
    store.dispatch({ type: "CHART_SUCCESS", data: SAMPLE_CHART, completedAtMs: 2 });
    const html = renderToStaticMarkup(<App initialState={store.getState()} initialPage="chart" />);
    expect(html).not.toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
    expect(html).toContain('data-active-layout="south"');
    expect(html).toContain("House 1");
  });
});

describe("Phase 8.1 LOC Ceilings, Token Compliance & Zero-Backend Audit", () => {
  it("enforces <= 150 LOC UI / <= 250 LOC data & storage, <= 40 LOC functions, zero raw hex/fetch/any", () => {
    const uiFiles: ReadonlyArray<readonly [string, string]> = [
      ["ConsultationChrome.tsx", chromeSrc],
      ["BirthInputBar.tsx", birthBarSrc],
      ["SingleChartView.tsx", singleChartSrc],
      ["SouthIndianChart.tsx", southSrc],
      ["NorthIndianChart.tsx", northSrc],
      ["HouseInspector.tsx", inspectorSrc],
      ["MilanPage.tsx", milanPageSrc],
      ["KutumbaPage.tsx", kutumbaPageSrc],
      ["NumerologyAndKutumbaBench.tsx", numerologySrc],
      ["PrashnaAndRectifyBench.tsx", prashnaSrc],
      ["App.tsx", appSrc],
    ];
    for (const [name, src] of uiFiles) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name} exceeds 150 LOC (${loc})`).toBeLessThanOrEqual(150);
      expect(countMaxFunctionLines(src), `${name} has function > 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name} raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} fetch`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} any`).not.toMatch(/:\s*any\b|\bas\s+any\b|@ts-ignore/);
    }
    for (const [name, src] of [["locations.ts", locationsSrc], ["multiChartArrowStore.ts", arrowStoreSrc]] as const) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name} exceeds 250 LOC (${loc})`).toBeLessThanOrEqual(250);
      expect(countMaxFunctionLines(src), `${name} has function > 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name} fetch`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} any`).not.toMatch(/:\s*any\b|\bas\s+any\b|@ts-ignore/);
    }
  });
});
