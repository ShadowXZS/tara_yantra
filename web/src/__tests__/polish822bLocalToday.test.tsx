/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import prefixesSrc from "../ai-prompt-prefixes/index.ts?raw";
import fiveAxisSrc from "../ai/fiveAxisLibrary.ts?raw";
import aiCardSrc from "../components/ai/AiInsightCard.tsx?raw";
import timeTravelSrc from "../state/timeTravel.ts?raw";
import prashnaSrc from "../workbenches/PrashnaAndRectifyBench.tsx?raw";
import { buildCleanJsonPayload, buildPrefixedPrompt } from "../ai-prompt-prefixes";
import { buildFiveAxisLibrary, formatFiveAxisContext } from "../ai/fiveAxisLibrary";
import { buildDefaultInsightPrompt } from "../components/ai/AiInsightCard";
import { setActiveConsultationState } from "../state/consultationStore";
import { createInitialTimeTravelState, resolveBoundaryJump, stepTimeTravel } from "../state/timeTravel";
import type { ChartOutput, Language } from "../types/contracts";
import { MAX_TIMELINE_ISO_DATE, formatDDMMYYYY } from "../utils/dateFormat";
import { PrashnaAndRectifyBench } from "../workbenches/PrashnaAndRectifyBench";

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-822b",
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

function renderPrashna(capturedAtIso?: string): string {
  return renderToStaticMarkup(createElement(PrashnaAndRectifyBench, {
    language: "en", horaryScheme: "Kp249", horarySeed: 108, queryHouse: 7,
    significatorFilter: "all", arudhaSignLabel: "Pisces", applyingAspect: "",
    rpFlags: [], rectifyScanMs: null, rectifyOffsetSec: 0, candidates: [],
    selectedGraha: "Saturn", remedyClass: "Yogakaraka", housesRuled: [9, 10],
    requestedRemedyKind: "Daana",
    ...(capturedAtIso !== undefined ? { capturedAtIso } : {}),
    onHoraryChange: vi.fn(), onFilterChange: vi.fn(), onNudge: vi.fn(),
    onRunBacktest: vi.fn(), onRemedyChange: vi.fn(),
  }));
}

afterEach(() => {
  setActiveConsultationState(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Phase 8.22b: Source invariants & timeTravel clock purity", () => {
  it.each([
    { name: "PrashnaAndRectifyBench.tsx", src: prashnaSrc, maxLoc: 150 },
    { name: "AiInsightCard.tsx", src: aiCardSrc, maxLoc: 150 },
    { name: "ai-prompt-prefixes/index.ts", src: prefixesSrc, maxLoc: 120 },
    { name: "fiveAxisLibrary.ts", src: fiveAxisSrc, maxLoc: 250 },
  ])("$name -> stays within $maxLoc LOC and contains zero hardcoded 2026-12-29 fallbacks", ({ src, maxLoc }) => {
    expect(src.trimEnd().split("\n").length).toBeLessThanOrEqual(maxLoc);
    expect(src).not.toContain("2026-12-29");
    expect(src).not.toContain("29/12/2026");
  });

  it("timeTravel.ts -> contains zero runtime clock reads (N/A)", () => {
    const codeOnly = timeTravelSrc.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(codeOnly).not.toContain("Date.now");
    expect(codeOnly).not.toMatch(/new Date\(\s*\)/);
  });

  it("timeTravel state & boundary jumps -> remain identical under divergent system clocks", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 30, 8, 0, 0));
    const initA = createInitialTimeTravelState();
    const stepA = stepTimeTravel(initA, 2, "month");
    const jumpA = resolveBoundaryJump(stepA, "SATURN_SHIFT", { direction: 1 });

    vi.setSystemTime(new Date(2049, 5, 20, 23, 30, 0));
    const initB = createInitialTimeTravelState();
    const stepB = stepTimeTravel(initB, 2, "month");
    const jumpB = resolveBoundaryJump(stepB, "SATURN_SHIFT", { direction: 1 });

    expect(initB).toEqual(initA);
    expect(stepB).toEqual(stepA);
    expect(jumpB).toEqual(jumpA);
  });
});

describe("Phase 8.22b: Dynamic local today fallbacks & explicit date precedence", () => {
  it.each([
    { label: "omitted capturedAtIso on Wed 2026-12-30", captured: undefined, clock: [2026, 11, 30] as const },
    { label: "empty capturedAtIso past horizon clamps to 2040-12-31", captured: "", clock: [2045, 5, 15] as const },
    { label: "whitespace capturedAtIso past horizon clamps to 2040-12-31", captured: "   ", clock: [2044, 2, 10] as const },
  ])("PrashnaAndRectifyBench($label) -> renders without 2026-12-29 fallback and uses getLocalTodayIso", ({ captured, clock }) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(clock[0], clock[1], clock[2], 9, 0, 0));
    const html = renderPrashna(captured);
    expect(prashnaSrc).toContain("getLocalTodayIso()");
    expect(html).not.toContain("2026-12-29");
    expect(html).not.toContain("29/12/2026");
  });

  it("PrashnaAndRectifyBench(explicit capturedAtIso) -> honors explicit timestamp in badge and prompt", () => {
    const explicitHtml = renderPrashna("2029-03-11T06:00:00.000Z");
    expect(explicitHtml).toContain("11/03/2029 06:00:00");
    expect(explicitHtml).toContain('data-captured-at="2029-03-11T06:00:00.000Z"');
    expect(explicitHtml).toContain("ActiveDate: 11/03/2029 06:00:00 UTC");
  });

  it.each([
    { label: "missing cursorDateIso in range", clock: [2026, 11, 30] as const, cursor: undefined, expectedIso: "2026-12-30" },
    { label: "empty cursorDateIso in range", clock: [2028, 3, 7] as const, cursor: "", expectedIso: "2028-04-07" },
    { label: "missing cursorDateIso past MAX_TIMELINE_ISO_DATE", clock: [2045, 5, 15] as const, cursor: undefined, expectedIso: MAX_TIMELINE_ISO_DATE },
    { label: "explicit cursorDateIso honored", clock: [2045, 5, 15] as const, cursor: "2031-07-04", expectedIso: "2031-07-04" },
  ])("buildDefaultInsightPrompt($label) -> resolves $expectedIso & DD/MM/YYYY", ({ clock, cursor, expectedIso }) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(clock[0], clock[1], clock[2], 12, 0, 0));
    const prompt = buildDefaultInsightPrompt({
      moduleId: "kundali-chart", title: "Kundali & Chart", language: "en",
      chart: SAMPLE_CHART, ...(cursor !== undefined ? { cursorDateIso: cursor } : {}),
    });
    expect(prompt).toContain(`"evaluationDate": "${expectedIso}"`);
    expect(prompt).toContain(`"evaluationDateDisplay": "${formatDDMMYYYY(expectedIso)}"`);
    expect(prompt).not.toContain("2026-12-29");
  });

  it.each([
    { label: "undefined activeDate", clock: [2026, 11, 30] as const, activeDate: undefined, inputDate: undefined, expectedIso: "2026-12-30" },
    { label: "empty activeDate falls back to input.activeDate", clock: [2026, 11, 30] as const, activeDate: "", inputDate: "2030-05-10", expectedIso: "2030-05-10" },
    { label: "empty both past horizon clamps to 2040-12-31", clock: [2046, 0, 5] as const, activeDate: "   ", inputDate: "", expectedIso: MAX_TIMELINE_ISO_DATE },
    { label: "explicit activeDate overrides input.activeDate", clock: [2046, 0, 5] as const, activeDate: "2032-09-18", inputDate: "2030-05-10", expectedIso: "2032-09-18" },
  ])("buildCleanJsonPayload($label) -> emits $expectedIso and DD/MM/YYYY", ({ clock, activeDate, inputDate, expectedIso }) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(clock[0], clock[1], clock[2], 12, 0, 0));
    const payload = buildCleanJsonPayload(
      { chart: SAMPLE_CHART, ...(inputDate !== undefined ? { activeDate: inputDate } : {}) },
      activeDate,
      "en",
    );
    expect(payload).toContain(`"evaluationDate": "${expectedIso}"`);
    expect(payload).toContain(`"evaluationDateDisplay": "${formatDDMMYYYY(expectedIso)}"`);
    expect(payload).not.toContain("2026-12-29");
  });

  it.each([
    { lang: "en" as Language, lockText: "English" },
    { lang: "kn" as Language, lockText: "Kannada" },
    { lang: "hi" as Language, lockText: "Devanagari" },
  ])("buildPrefixedPrompt($lang) -> omits personal names and formats local today as DD/MM/YYYY", ({ lang, lockText }) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 0, 9, 10, 0, 0));
    const prompt = buildPrefixedPrompt(
      "kundali-chart",
      {
        client: { fullName: "SecretClientName", birthDateIso: "1992-07-15" },
        kutumbaMembers: [{
          memberId: "m1", name: "SecretRelativeName", role: "Father",
          birthDateIso: "1964-03-20", tobUnknown: true, birthTimeLocal: "",
          placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
          fallbackNakshatra: "Rohini", fallbackRashi: "Taurus",
        }],
        chart: SAMPLE_CHART,
        language: lang,
      },
      "",
      lang,
    );
    expect(prompt).toContain("09/01/2027");
    expect(prompt).toContain(lockText);
    expect(prompt).not.toContain("SecretClientName");
    expect(prompt).not.toContain("SecretRelativeName");
    expect(prompt).not.toContain("2026-12-29");
  });

  it.each([
    { label: "missing cursorDateIso in range", clock: [2026, 11, 30] as const, cursor: undefined, expectedIso: "2026-12-30" },
    { label: "empty cursorDateIso past horizon", clock: [2043, 8, 2] as const, cursor: "", expectedIso: MAX_TIMELINE_ISO_DATE },
    { label: "explicit cursorDateIso honored", clock: [2043, 8, 2] as const, cursor: "2033-02-14", expectedIso: "2033-02-14" },
  ])("buildFiveAxisLibrary($label) -> puts $expectedIso in signatureKey and DD/MM/YYYY in summaries", ({ clock, cursor, expectedIso }) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(clock[0], clock[1], clock[2], 12, 0, 0));
    const current = buildFiveAxisLibrary({
      module: "kundali", horizon: "current", language: "en",
      chart: SAMPLE_CHART, ...(cursor !== undefined ? { cursorDateIso: cursor } : {}),
    });
    const decade = buildFiveAxisLibrary({
      module: "kundali", horizon: "upcoming_10yr", language: "en",
      chart: SAMPLE_CHART, ...(cursor !== undefined ? { cursorDateIso: cursor } : {}),
    });
    expect(current.signatureKey.endsWith(`|${expectedIso}`)).toBe(true);
    expect(current.horizonSummary).toContain(formatDDMMYYYY(expectedIso));
    expect(decade.horizonSummary).toContain(formatDDMMYYYY(expectedIso));
    expect(formatFiveAxisContext(current)).toContain(formatDDMMYYYY(expectedIso));
    expect(current.signatureKey).not.toContain("2026-12-29");
  });
});
