/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import houseInspectorSrc from "../components/HouseInspector.tsx?raw";
import singleChartSrc from "../components/SingleChartView.tsx?raw";
import mainSrc from "../main.tsx?raw";
import consultationStoreSrc from "../state/consultationStore.ts?raw";
import dashaSystemsSrc from "../utils/dashaSystems.ts?raw";
import dateFormatSrc from "../utils/dateFormat.ts?raw";
import muhurtaWindowSrc from "../utils/muhurtaWindow.ts?raw";
import { HouseInspector } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import {
  createConsultationStore,
  createInitialConsultationState,
} from "../state/consultationStore";
import type { ChartOutput } from "../types/contracts";
import {
  MAX_TIMELINE_ISO_DATE,
  MIN_TIMELINE_ISO_DATE,
  clampTimelineIsoDate,
  formatDDMMYYYY,
  formatLocalIsoDate,
  getLocalTodayIso,
} from "../utils/dateFormat";

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-822a",
  input: {
    clientId: "primary", birthDateIso: "1992-07-15", birthTimeLocal: "08:30:00",
    timezoneOffsetMinutes: 330, latitudeDeg: 12.9716, longitudeDeg: 77.5946,
    placeLabel: "Bengaluru", birthTimeApproximate: false, ayanamsha: "Lahiri",
    nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier", language: "en",
  },
  badge: {
    ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier",
    ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)", computedAtIso: "2026-12-30T02:52:00Z", birthTimeApproximate: false,
  },
  julianDayUt: 2448818.625, ayanamshaDeg: 23.75, ascendantDeg: 132.5,
  grahas: [
    { graha: "Sun", longitudeDeg: 88.2, signIndex: 2, degreeInSign: 28.2, nakshatraIndex: 6, pada: 3, houseNumber: 11, speedDegPerDay: 0.95, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 274.4, signIndex: 9, degreeInSign: 4.4, nakshatraIndex: 20, pada: 3, houseNumber: 6, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 35.1, signIndex: 1, degreeInSign: 5.1, nakshatraIndex: 2, pada: 3, houseNumber: 10, speedDegPerDay: 0.7, isRetrograde: false, isCombust: false },
    { graha: "Mercury", longitudeDeg: 104.5, signIndex: 3, degreeInSign: 14.5, nakshatraIndex: 7, pada: 4, houseNumber: 12, speedDegPerDay: -0.4, isRetrograde: true, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 139.2, signIndex: 4, degreeInSign: 19.2, nakshatraIndex: 10, pada: 2, houseNumber: 1, speedDegPerDay: 0.16, isRetrograde: false, isCombust: false },
    { graha: "Venus", longitudeDeg: 95.8, signIndex: 3, degreeInSign: 5.8, nakshatraIndex: 7, pada: 1, houseNumber: 12, speedDegPerDay: 1.2, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 292.7, signIndex: 9, degreeInSign: 22.7, nakshatraIndex: 21, pada: 4, houseNumber: 6, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Rahu", longitudeDeg: 245.1, signIndex: 8, degreeInSign: 5.1, nakshatraIndex: 18, pada: 2, houseNumber: 5, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Ketu", longitudeDeg: 65.1, signIndex: 2, degreeInSign: 5.1, nakshatraIndex: 4, pada: 4, houseNumber: 11, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, i) => ({
    houseNumber: i + 1, longitudeDeg: (120 + i * 30) % 360, signIndex: (4 + i) % 12,
  })),
  vargas: [], sandhiAlerts: [], nodeMotionFlags: [], remedyGuardrails: [],
};

function makeLocalDateDouble(year: number, month1: number, day: number, utcIso: string): Date {
  const real = new Date(utcIso);
  vi.spyOn(real, "getFullYear").mockReturnValue(year);
  vi.spyOn(real, "getMonth").mockReturnValue(month1 - 1);
  vi.spyOn(real, "getDate").mockReturnValue(day);
  return real;
}

function makeTimelineProps(cursorDateIso: string, onCursorChange = vi.fn()) {
  return {
    cursorDateIso, playback: "PAUSED" as const, stepUnit: "day" as const, language: "en" as const,
    birthDateIso: SAMPLE_CHART.input.birthDateIso, moonLongitudeDeg: 274.4,
    onCursorChange, onStep: vi.fn(), onUnitChange: vi.fn(), onTogglePlayback: vi.fn(), onJumpBoundary: vi.fn(),
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("dateFormat local calendar resolution & horizon clamping", () => {
  it.each([
    { label: "IST early morning before UTC midnight", y: 2026, m: 12, d: 30, utc: "2026-12-29T19:00:00.000Z", expected: "2026-12-30" },
    { label: "EST late evening after UTC midnight", y: 2026, m: 12, d: 30, utc: "2026-12-31T04:45:00.000Z", expected: "2026-12-30" },
    { label: "single-digit month and day zero-padded", y: 2027, m: 1, d: 5, utc: "2027-01-04T20:00:00.000Z", expected: "2027-01-05" },
  ])("formatLocalIsoDate($label) -> uses local fields without UTC shift", ({ y, m, d, utc, expected }) => {
    expect(formatLocalIsoDate(makeLocalDateDouble(y, m, d, utc))).toBe(expected);
  });

  it("getLocalTodayIso(invalid Date) -> falls back to MIN_TIMELINE_ISO_DATE", () => {
    expect(getLocalTodayIso(MAX_TIMELINE_ISO_DATE, MIN_TIMELINE_ISO_DATE, new Date("invalid"))).toBe(MIN_TIMELINE_ISO_DATE);
  });

  it.each([
    { label: "before horizon", input: "2025-12-31", expected: MIN_TIMELINE_ISO_DATE },
    { label: "at min horizon", input: "2026-01-01", expected: "2026-01-01" },
    { label: "inside horizon", input: "2031-04-15", expected: "2031-04-15" },
    { label: "at max horizon", input: "2040-12-31", expected: MAX_TIMELINE_ISO_DATE },
    { label: "after horizon", input: "2041-01-01", expected: MAX_TIMELINE_ISO_DATE },
    { label: "invalid string", input: "not-a-date", expected: MIN_TIMELINE_ISO_DATE },
    { label: "impossible leap day", input: "2027-02-29", expected: MIN_TIMELINE_ISO_DATE },
  ])("clampTimelineIsoDate($label) -> $expected", ({ input, expected }) => {
    expect(clampTimelineIsoDate(input)).toBe(expected);
  });

  it.each([
    { label: "in-range local day", systemIso: "2026-12-30T12:00:00", maxIso: MAX_TIMELINE_ISO_DATE, expected: "2026-12-30" },
    { label: "past MAX_TIMELINE_ISO_DATE", systemIso: "2045-06-15T12:00:00", maxIso: MAX_TIMELINE_ISO_DATE, expected: MAX_TIMELINE_ISO_DATE },
    { label: "before MIN_TIMELINE_ISO_DATE", systemIso: "2025-11-20T12:00:00", maxIso: MAX_TIMELINE_ISO_DATE, expected: MIN_TIMELINE_ISO_DATE },
    { label: "custom max ceiling", systemIso: "2030-08-10T12:00:00", maxIso: "2030-06-30", expected: "2030-06-30" },
  ])("getLocalTodayIso under fake clock ($label) -> $expected", ({ systemIso, maxIso, expected }) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(systemIso));
    expect(getLocalTodayIso(maxIso)).toBe(expected);
  });
});

describe("Dynamic local today initialization & user edit persistence", () => {
  it("createInitialConsultationState() -> initializes timeTravel and muhurtaWindow to local today", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 30, 8, 22, 0));
    const state = createInitialConsultationState();
    expect(state.timeTravel.cursorDateIso).toBe("2026-12-30");
    expect(state.muhurtaWindow.baselineDateIso).toBe("2026-12-30");
  });

  it("createInitialConsultationState() past 2040-12-31 -> clamps cursor and muhurta baseline to MAX_TIMELINE_ISO_DATE", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2044, 3, 18, 9, 0, 0));
    const state = createInitialConsultationState();
    expect(state.timeTravel.cursorDateIso).toBe(MAX_TIMELINE_ISO_DATE);
    expect(state.muhurtaWindow.baselineDateIso).toBe(MAX_TIMELINE_ISO_DATE);
  });

  it("SingleChartView with omitted dates -> renders fake local today in Target Date readout", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 30, 8, 22, 0));
    const html = renderToStaticMarkup(createElement(SingleChartView, {
      chart: SAMPLE_CHART, language: "en", layout: "south", selectedHouseNumber: 1,
      onLayoutChange: vi.fn(), onSelectHouse: vi.fn(),
    }));
    expect(html).toContain("Target Date: 30/12/2026");
    expect(html).not.toContain("28/12/2026");
    expect(html).not.toContain("2026-12-28");
  });

  it("SingleChartView Target Date input -> exposes clamped YYYY-MM-DD value, touch target, and tabular-nums", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2042, 4, 10, 12, 0, 0));
    const store = createConsultationStore(createInitialConsultationState(), null);
    const html = renderToStaticMarkup(createElement(SingleChartView, {
      chart: SAMPLE_CHART, language: "en", layout: "south", selectedHouseNumber: 1,
      timeline: makeTimelineProps(store.getState().timeTravel.cursorDateIso),
      onLayoutChange: vi.fn(), onSelectHouse: vi.fn(),
    }));
    expect(html).toContain(`Target Date: ${formatDDMMYYYY(MAX_TIMELINE_ISO_DATE)}`);
    expect(html).toContain(`value="${MAX_TIMELINE_ISO_DATE}"`);
    expect(html).toContain(`min="${MIN_TIMELINE_ISO_DATE}"`);
    expect(html).toContain(`max="${MAX_TIMELINE_ISO_DATE}"`);
    expect(html).toContain("ty-touch-target");
    expect(html).toContain("ty-numeric");
  });

  it("User TIME_SET_CURSOR edit -> updates Target Date, timeline, and HouseInspector without snapping back", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 30, 8, 22, 0));
    const store = createConsultationStore(createInitialConsultationState(), null);
    store.dispatch({ type: "TIME_SET_CURSOR", dateIso: "2031-07-04" });
    vi.setSystemTime(new Date(2027, 0, 15, 10, 0, 0));
    const cursor = store.getState().timeTravel.cursorDateIso;
    const scvHtml = renderToStaticMarkup(createElement(SingleChartView, {
      chart: SAMPLE_CHART, language: "en", layout: "south", selectedHouseNumber: 1,
      timeline: makeTimelineProps(cursor), onLayoutChange: vi.fn(), onSelectHouse: vi.fn(),
    }));
    const inspHtml = renderToStaticMarkup(createElement(HouseInspector, {
      chart: SAMPLE_CHART, language: "en", selectedHouseNumber: 1, selectedGraha: null,
      activeTab: "transits", sheetDetent: "half", cursorDateIso: cursor,
      onSelectHouse: vi.fn(), onSelectGraha: vi.fn(), onTabChange: vi.fn(), onDetentChange: vi.fn(),
    }));
    expect(cursor).toBe("2031-07-04");
    expect(scvHtml).toContain("Target Date: 04/07/2031");
    expect(scvHtml).toContain('value="2031-07-04"');
    expect(inspHtml).toContain("04/07/2031");
  });

  it("HouseInspector without cursorDateIso or computedAtIso -> falls back to local today", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2029, 2, 11, 7, 30, 0));
    const blankChart: ChartOutput = { ...SAMPLE_CHART, badge: { ...SAMPLE_CHART.badge, computedAtIso: "" } };
    const html = renderToStaticMarkup(createElement(HouseInspector, {
      chart: blankChart, language: "en", selectedHouseNumber: 1, selectedGraha: null,
      activeTab: "transits", sheetDetent: "half",
      onSelectHouse: vi.fn(), onSelectGraha: vi.fn(), onTabChange: vi.fn(), onDetentChange: vi.fn(),
    }));
    expect(html).toContain("11/03/2029");
  });
});

describe("Source invariants: zero hardcoded default dates & LOC ceilings", () => {
  it.each([
    { name: "main.tsx", src: mainSrc, maxLoc: 150 },
    { name: "components/SingleChartView.tsx", src: singleChartSrc, maxLoc: 150 },
    { name: "components/HouseInspector.tsx", src: houseInspectorSrc, maxLoc: 150 },
    { name: "state/consultationStore.ts", src: consultationStoreSrc, maxLoc: 250 },
    { name: "utils/dateFormat.ts", src: dateFormatSrc, maxLoc: 250 },
    { name: "utils/muhurtaWindow.ts", src: muhurtaWindowSrc, maxLoc: 250 },
    { name: "utils/dashaSystems.ts", src: dashaSystemsSrc, maxLoc: 250 },
  ])("$name -> stays within $maxLoc LOC and contains zero hardcoded default dates", ({ src, maxLoc }) => {
    expect(src.trimEnd().split("\n").length).toBeLessThanOrEqual(maxLoc);
    expect(src).not.toMatch(/2026-12-28|28\/12\/2026|2028-12-28|28\/12\/2028|2026-12-29|29\/12\/2026/);
  });
});
