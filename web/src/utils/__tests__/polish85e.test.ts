/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../../i18n/en.json";
import knDict from "../../i18n/kn.json";
import hiDict from "../../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../../i18n/i18n";
import dateFormatSrc from "../dateFormat.ts?raw";
import hintSrc from "../../components/common/ShastricTermHint.tsx?raw";
import printSheetSrc from "../../print/PrintReportSheet.tsx?raw";
import timelineSrc from "../../components/GocharaDashaTimeline.tsx?raw";
import inspectorSrc from "../../components/HouseInspector.tsx?raw";
import { formatDDMMYYYY, formatIsoDatesInText } from "../dateFormat";
import { ShastricTermHint, SHASTRIC_TERM_KEYS } from "../../components/common/ShastricTermHint";
import { GocharaDashaTimeline } from "../../components/GocharaDashaTimeline";
import { HouseInspector } from "../../components/HouseInspector";
import { PrintReportSheet } from "../../print/PrintReportSheet";
import type { ChartOutput } from "../../types/contracts";

const KNOWN_TYPOS = [
  "In In",
  "Insiight",
  "Capitilization",
  "Ofline",
  "Mariage",
  "Sumarry",
  "Panchang Muhurta",
] as const;

const REQUIRED_GLOSSARY_KEYS = [
  "glossary.whatThisMeans",
  "glossary.lagna.label",
  "glossary.lagna.plain",
  "glossary.lagna.meaning",
  "glossary.rashi.label",
  "glossary.rashi.plain",
  "glossary.rashi.meaning",
  "glossary.nakshatra.label",
  "glossary.nakshatra.plain",
  "glossary.nakshatra.meaning",
  "glossary.mahadasha.label",
  "glossary.mahadasha.plain",
  "glossary.mahadasha.meaning",
  "glossary.antardasha.label",
  "glossary.antardasha.plain",
  "glossary.antardasha.meaning",
  "glossary.mahadashaAntardasha.label",
  "glossary.mahadashaAntardasha.plain",
  "glossary.mahadashaAntardasha.meaning",
  "glossary.gochara.label",
  "glossary.gochara.plain",
  "glossary.gochara.meaning",
  "glossary.sadeSati.label",
  "glossary.sadeSati.plain",
  "glossary.sadeSati.meaning",
  "glossary.rajju.label",
  "glossary.rajju.plain",
  "glossary.rajju.meaning",
  "glossary.kujaDosha.label",
  "glossary.kujaDosha.plain",
  "glossary.kujaDosha.meaning",
  "glossary.mulank.label",
  "glossary.mulank.plain",
  "glossary.mulank.meaning",
  "glossary.bhagyank.label",
  "glossary.bhagyank.plain",
  "glossary.bhagyank.meaning",
  "glossary.mulankBhagyank.label",
  "glossary.mulankBhagyank.plain",
  "glossary.mulankBhagyank.meaning",
] as const;

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-85e",
  input: {
    clientId: "cl-85e",
    birthDateIso: "1996-07-04",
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
  julianDayUt: 2450268.5,
  ayanamshaDeg: 23.81,
  ascendantDeg: 95.25,
  grahas: [
    { graha: "Sun", longitudeDeg: 88.4, signIndex: 2, degreeInSign: 28.4, nakshatraIndex: 6, pada: 3, houseNumber: 12, speedDegPerDay: 0.95, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 278.5, signIndex: 9, degreeInSign: 8.5, nakshatraIndex: 20, pada: 4, houseNumber: 7, speedDegPerDay: 13.0, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 29.0, signIndex: 0, degreeInSign: 29.0, nakshatraIndex: 2, pada: 1, houseNumber: 10, speedDegPerDay: 0.61, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 139.0, signIndex: 4, degreeInSign: 19.0, nakshatraIndex: 10, pada: 2, houseNumber: 2, speedDegPerDay: 0.16, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 292.0, signIndex: 9, degreeInSign: 22.0, nakshatraIndex: 21, pada: 4, houseNumber: 7, speedDegPerDay: -0.04, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({
    houseNumber: idx + 1,
    longitudeDeg: (idx * 30 + 90) % 360,
    signIndex: (idx + 3) % 12,
  })),
  vargas: [],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [],
};

const LETTERHEAD = {
  clinicName: "Tara Jyotish Clinic",
  titleQualifications: "Jyotishya",
  phoneWhatsapp: "+91 90000 11111",
  addressCity: "Bengaluru",
  emblem: "om" as const,
  logoPath: "/logo.svg" as const,
  updatedAtIso: "2026-12-29T00:00:00Z",
};

describe("Phase 8.5e formatDDMMYYYY deterministic date formatting", () => {
  it("formats edge ISO dates strictly as DD/MM/YYYY with zero timezone drift", () => {
    expect(formatDDMMYYYY("1996-07-04")).toBe("04/07/1996");
    expect(formatDDMMYYYY("2026-12-29")).toBe("29/12/2026");
    expect(formatDDMMYYYY("2026-01-01")).toBe("01/01/2026");
    expect(formatDDMMYYYY("2040-12-31")).toBe("31/12/2040");
    expect(formatDDMMYYYY("2028-02-29")).toBe("29/02/2028");
    expect(formatDDMMYYYY("2026-12-29T00:00:00Z")).toBe("29/12/2026");
    expect(formatDDMMYYYY("1996-07-04T23:59:59-05:00")).toBe("04/07/1996");
  });

  it("formats Date objects via UTC getters and preserves already-formatted or invalid input", () => {
    expect(formatDDMMYYYY(new Date("1996-07-04"))).toBe("04/07/1996");
    expect(formatDDMMYYYY(new Date(Date.UTC(2026, 11, 29)))).toBe("29/12/2026");
    expect(formatDDMMYYYY("04/07/1996")).toBe("04/07/1996");
    expect(formatDDMMYYYY("")).toBe("");
    expect(formatDDMMYYYY("2026-02-30")).toBe("2026-02-30");
    expect(formatDDMMYYYY("2026-13-01")).toBe("2026-13-01");
    expect(formatDDMMYYYY("not-a-date")).toBe("not-a-date");
    expect(formatDDMMYYYY(new Date("invalid"))).toBe("");
  });

  it("converts embedded YYYY-MM-DD spans inside prose using formatIsoDatesInText", () => {
    expect(formatIsoDatesInText("Mercury MD (2026-07-04 → 2029-12-31)")).toBe(
      "Mercury MD (04/07/2026 → 31/12/2029)",
    );
  });
});

describe("Phase 8.5e i18n copy hygiene, glossary & 100% EN/KN/HI key parity", () => {
  it("contains zero known typos, doubled words, or spacing defects in en.json", () => {
    const enKeys = flattenTranslationKeys(enDict);
    for (const key of enKeys) {
      const value = translate(key, "en");
      for (const typo of KNOWN_TYPOS) {
        expect(value.toLowerCase(), `Key ${key} has "${typo}"`).not.toContain(typo.toLowerCase());
      }
      expect(value, `Key ${key} has doubled word`).not.toMatch(/\b([a-zA-Z]{2,})\s+\1\b/i);
      expect(value, `Key ${key} has double space`).not.toMatch(/ {2,}/);
      expect(value, `Key ${key} has leading/trailing whitespace`).toBe(value.trim());
    }
    expect(translate("timeTravel.clampedMin", "en")).toContain("01/01/2026");
    expect(translate("timeTravel.clampedMax", "en")).toContain("31/12/2040");
    expect(translate("timeTravel.clampedMin", "kn")).toContain("01/01/2026");
    expect(translate("timeTravel.clampedMax", "hi")).toContain("31/12/2040");
    expect(translate("panchangam.date", "hi")).toBe("दिनांक");
  });

  it("maintains 100% EN/KN/HI key parity including all glossary.* entries", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    const knKeys = flattenTranslationKeys(knDict).sort();
    const hiKeys = flattenTranslationKeys(hiDict).sort();
    expect(knKeys).toEqual(enKeys);
    expect(hiKeys).toEqual(enKeys);

    for (const key of REQUIRED_GLOSSARY_KEYS) {
      expect(enKeys, `Missing ${key}`).toContain(key);
      expect(translate(key, "en").length, `Empty EN ${key}`).toBeGreaterThan(0);
      expect(translate(key, "kn").length, `Empty KN ${key}`).toBeGreaterThan(0);
      expect(translate(key, "hi").length, `Empty HI ${key}`).toBeGreaterThan(0);
    }
  });
});

describe("Phase 8.5e ShastricTermHint & DD/MM/YYYY wiring across UI/PDF views", () => {
  it("renders accessible plain-language hints for every core Shastric term", () => {
    expect(SHASTRIC_TERM_KEYS.length).toBeGreaterThanOrEqual(9);
    const html = renderToStaticMarkup(
      createElement(ShastricTermHint, { term: "sadeSati", language: "en", mode: "inline" }),
    );
    expect(html).toContain("Sade Sati");
    expect(html).toContain("What This Means");
    expect(html).toContain("Saturn");

    const knHtml = renderToStaticMarkup(
      createElement(ShastricTermHint, { term: "lagna", language: "kn", defaultOpen: true }),
    );
    expect(knHtml).toContain('role="tooltip"');
    expect(knHtml).toContain(translate("glossary.lagna.label", "kn"));
  });

  it("displays DD/MM/YYYY dates in GocharaDashaTimeline, HouseInspector, and PrintReportSheet", () => {
    const tlHtml = renderToStaticMarkup(
      createElement(GocharaDashaTimeline, {
        cursorDateIso: "2026-12-29",
        playback: "PAUSED",
        stepUnit: "month",
        birthDateIso: "1996-07-04",
        moonLongitudeDeg: 278.5,
        onCursorChange: vi.fn(),
        onStep: vi.fn(),
        onUnitChange: vi.fn(),
        onTogglePlayback: vi.fn(),
        onJumpBoundary: vi.fn(),
      }),
    );
    expect(tlHtml).toContain("29/12/2026");
    expect(tlHtml).toContain("01/01/2026");
    expect(tlHtml).toContain("31/12/2040");

    const inspHtml = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: "en",
        selectedHouseNumber: 1,
        selectedGraha: null,
        activeTab: "summary",
        sheetDetent: "half",
        cursorDateIso: "2026-12-29",
        onSelectHouse: vi.fn(),
        onSelectGraha: vi.fn(),
        onTabChange: vi.fn(),
        onDetentChange: vi.fn(),
      }),
    );
    expect(inspHtml).toContain("29/12/2026");
    expect(inspHtml).toContain(translate("glossary.lagna.plain", "en"));

    const muhurtaHtml = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "muhurta_slip",
        language: "en",
        title: "Muhurta",
        letterhead: LETTERHEAD,
        showLetterhead: false,
        verificationUrl: "https://tarayantra.local",
        muhurtaSlots: [{ dateIso: "2026-12-29", window: "11:45-12:35", taraLabel: "Mitra", quality: "Best" }],
      }),
    );
    expect(muhurtaHtml).toContain("29/12/2026");
    expect(muhurtaHtml).not.toContain("2026-12-29 ·");

    const kundaliHtml = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "single_kundali",
        language: "en",
        title: "Kundali",
        letterhead: LETTERHEAD,
        showLetterhead: false,
        verificationUrl: "https://tarayantra.local",
        chart: SAMPLE_CHART,
      }),
    );
    expect(kundaliHtml).not.toMatch(/\d{4}-\d{2}-\d{2}\s*→\s*\d{4}-\d{2}-\d{2}/);
  });

  it("enforces LOC ceilings and zero raw hex / fetch / any escapes", () => {
    const files: ReadonlyArray<readonly [string, string, number]> = [
      ["dateFormat.ts", dateFormatSrc, 120],
      ["ShastricTermHint.tsx", hintSrc, 120],
      ["PrintReportSheet.tsx", printSheetSrc, 150],
      ["GocharaDashaTimeline.tsx", timelineSrc, 150],
      ["HouseInspector.tsx", inspectorSrc, 150],
    ];
    for (const [name, src, maxLoc] of files) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} has ${lines} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
