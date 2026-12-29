/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import {
  getLocaleLockDirective,
  hydrateJyotishPrompt,
} from "../prompts/masterJyotishPrompt";
import { GocharaDashaTimeline } from "../components/GocharaDashaTimeline";
import { NumerologyPage } from "../pages/NumerologyPage";
import type { ChartOutput } from "../types/contracts";
import promptSrc from "../prompts/masterJyotishPrompt.ts?raw";
import timelineSrc from "../components/GocharaDashaTimeline.tsx?raw";
import numerologySrc from "../pages/NumerologyPage.tsx?raw";

const ALLOWED_LATIN_ABBR = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);

const EXPECTED_REMEDY_CHIPS = [
  "Copper Water",
  "Sun Focus",
  "Silver Accent",
  "Lunar Calm",
  "Wood Element",
  "Guru Study",
  "Declutter SE",
  "Green Accent",
  "Yellow Quartz",
  "Center Placement",
  "White Accent",
  "Metal Accent",
  "Metal Chime",
  "Journaling",
  "Structured Savings",
  "Earth Tone",
  "South Lamp",
  "Active Service",
] as const;

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-86a",
  input: {
    clientId: "cl-86a",
    birthDateIso: "1992-07-15",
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
    language: "kn",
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
  julianDayUt: 2448818.5,
  ayanamshaDeg: 23.75,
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

describe("Phase 8.6a i18n Key Parity & Zero Cross-Language Bleed", () => {
  it("maintains identical flattened key trees across en.json, kn.json, and hi.json", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    const knKeys = flattenTranslationKeys(knDict).sort();
    const hiKeys = flattenTranslationKeys(hiDict).sort();
    expect(knKeys).toEqual(enKeys);
    expect(hiKeys).toEqual(enKeys);
    expect(enKeys.some((k) => k.startsWith("numerology."))).toBe(true);
    expect(enKeys.some((k) => k.startsWith("ai."))).toBe(true);
  });

  it("contains zero untranslated Latin UI prose inside kn.json and hi.json outside allowed abbreviations", () => {
    const enKeys = flattenTranslationKeys(enDict);
    for (const lang of ["kn", "hi"] as const) {
      for (const key of enKeys) {
        const value = translate(key, lang);
        const withoutTokens = value.replace(/\{\{[^}]+\}\}/g, "");
        const latinTokens = withoutTokens.match(/[A-Za-z]+/g) ?? [];
        const unexpected = latinTokens.filter((tok) => !ALLOWED_LATIN_ABBR.has(tok));
        expect(unexpected, `${lang}.${key} leaked Latin tokens: ${unexpected.join(", ")} in "${value}"`).toEqual([]);
      }
    }
  });

  it("localizes missing-key and API-key notices exclusively into each active script", () => {
    expect(translate("ai.apiKeyNotConfigured", "en")).toBe("API Key Not Configured");
    expect(translate("ai.apiKeyNotConfigured", "kn")).toMatch(/[\u0C80-\u0CFF]/);
    expect(translate("ai.apiKeyNotConfigured", "hi")).toMatch(/[\u0900-\u097F]/);
    expect(translate("ai.missingKeyNotice", "kn")).not.toMatch(/[A-Za-z]{4,}/);
    expect(translate("ai.missingKeyNotice", "hi")).not.toMatch(/[A-Za-z]{4,}/);
  });
});

describe("Phase 8.6a English Capitalization, Keyword Lists & Title Case Remedy Chips", () => {
  it("uses capitalized Day / Week / Month / Year labels and Title Case Numerology meanings and chips", () => {
    expect(translate("timeTravel.unit.day", "en")).toBe("Day");
    expect(translate("timeTravel.unit.week", "en")).toBe("Week");
    expect(translate("timeTravel.unit.month", "en")).toBe("Month");
    expect(translate("timeTravel.unit.year", "en")).toBe("Year");
    expect(translate("timeTravel.stepBack", "en")).toBe("Step Back");
    expect(translate("timeTravel.stepForward", "en")).toBe("Step Forward");

    expect(translate("numerology.meaning.3", "en")).toContain("Wisdom, Dharma, Growth");
    for (let d = 1; d <= 9; d += 1) {
      const meaning = translate(`numerology.meaning.${d}`, "en");
      const keywords = meaning.split(":")[1]?.split(",").map((part) => part.trim()) ?? [];
      expect(keywords.length, `numerology.meaning.${d} should have keyword list`).toBeGreaterThanOrEqual(2);
      for (const word of keywords) {
        expect(word[0], `keyword "${word}" in numerology.meaning.${d} must be capitalized`).toBe(word[0]?.toUpperCase());
      }
    }

    const chipsInEn = [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((d) => [
      translate(`numerology.remedyChips.${d}.a`, "en"),
      translate(`numerology.remedyChips.${d}.b`, "en"),
    ]);
    expect(chipsInEn).toEqual([...EXPECTED_REMEDY_CHIPS]);
  });

  it("renders Day/Week/Month/Year labels in GocharaDashaTimeline while preserving day|week|month|year values", () => {
    const enHtml = renderToStaticMarkup(
      createElement(GocharaDashaTimeline, {
        cursorDateIso: "2026-12-29",
        playback: "PAUSED",
        stepUnit: "month",
        language: "en",
        birthDateIso: "1992-07-15",
        moonLongitudeDeg: 278.5,
        onCursorChange: vi.fn(),
        onStep: vi.fn(),
        onUnitChange: vi.fn(),
        onTogglePlayback: vi.fn(),
        onJumpBoundary: vi.fn(),
      }),
    );
    expect(enHtml).toContain('<option value="day">Day</option>');
    expect(enHtml).toContain('<option value="week">Week</option>');
    expect(enHtml).toContain('<option value="month" selected="">Month</option>');
    expect(enHtml).toContain('<option value="year">Year</option>');

    const knHtml = renderToStaticMarkup(
      createElement(GocharaDashaTimeline, {
        cursorDateIso: "2026-12-29",
        playback: "PAUSED",
        stepUnit: "day",
        language: "kn",
        onCursorChange: vi.fn(),
        onStep: vi.fn(),
        onUnitChange: vi.fn(),
        onTogglePlayback: vi.fn(),
        onJumpBoundary: vi.fn(),
      }),
    );
    expect(knHtml).toContain(`<option value="day" selected="">${translate("timeTravel.unit.day", "kn")}</option>`);
    expect(knHtml).toContain(`<option value="week">${translate("timeTravel.unit.week", "kn")}</option>`);
    expect(knHtml).toContain(`<option value="month">${translate("timeTravel.unit.month", "kn")}</option>`);
    expect(knHtml).toContain(`<option value="year">${translate("timeTravel.unit.year", "kn")}</option>`);
    expect(knHtml).not.toContain("Next Saturn Shift");

    const hiHtml = renderToStaticMarkup(
      createElement(GocharaDashaTimeline, {
        cursorDateIso: "2026-12-29",
        playback: "PAUSED",
        stepUnit: "year",
        language: "hi",
        onCursorChange: vi.fn(),
        onStep: vi.fn(),
        onUnitChange: vi.fn(),
        onTogglePlayback: vi.fn(),
        onJumpBoundary: vi.fn(),
      }),
    );
    expect(hiHtml).toContain(`<option value="year" selected="">${translate("timeTravel.unit.year", "hi")}</option>`);
    expect(hiHtml).not.toContain("Next Saturn Shift");
  });

  it("renders Title Case missing-number remedy chips in EN and pure KN/HI script when toggled", () => {
    // DOB 1988-05-11 is missing 2, 3, 4, 6, 7
    const enHtml = renderToStaticMarkup(
      createElement(NumerologyPage, {
        fullName: "Aarav",
        gender: "Male",
        birthDateIso: "1988-05-11",
        cursorDateIso: "2026-12-29",
        familyMembers: [],
        language: "en",
      }),
    );
    for (const chip of ["Silver Accent", "Lunar Calm", "Wood Element", "Guru Study", "Green Accent", "Metal Chime", "Journaling"]) {
      expect(enHtml).toContain(chip);
    }
    expect(enHtml).toContain("Moon: Intuition, Empathy, Partnership");
    expect(enHtml).toContain("Venus: Comfort, Harmony, Creativity");

    const knHtml = renderToStaticMarkup(
      createElement(NumerologyPage, {
        fullName: "ಆರವ್",
        gender: "Male",
        birthDateIso: "1988-05-11",
        cursorDateIso: "2026-12-29",
        familyMembers: [],
        language: "kn",
      }),
    );
    expect(knHtml).toContain(translate("numerology.remedyChips.2.a", "kn"));
    expect(knHtml).toContain(translate("numerology.remedyChips.7.b", "kn"));
    expect(knHtml).not.toContain("Silver Accent");
    expect(knHtml).not.toContain("Metal Chime");

    const hiHtml = renderToStaticMarkup(
      createElement(NumerologyPage, {
        fullName: "आरव",
        gender: "Male",
        birthDateIso: "1988-05-11",
        cursorDateIso: "2026-12-29",
        familyMembers: [],
        language: "hi",
      }),
    );
    expect(hiHtml).toContain(translate("numerology.remedyChips.3.a", "hi"));
    expect(hiHtml).toContain(translate("numerology.remedyChips.4.b", "hi"));
    expect(hiHtml).not.toContain("Wood Element");
    expect(hiHtml).not.toContain("Green Accent");
  });
});

describe("Phase 8.6a Locale-Locked Master Jyotish Prompt", () => {
  it("emits strict script-lock directives for en, kn, and hi", () => {
    expect(getLocaleLockDirective("en")).toMatch(/English/i);
    expect(getLocaleLockDirective("kn")).toMatch(/Kannada script/i);
    expect(getLocaleLockDirective("hi")).toMatch(/Devanagari Hindi/i);

    const enPrompt = hydrateJyotishPrompt({ chart: SAMPLE_CHART }, "2026-12-29", "en");
    expect(enPrompt).toContain(getLocaleLockDirective("en"));
    expect(enPrompt).not.toContain("{{");

    // Falls back to chart.input.language ("kn") when explicit lang omitted
    const knPrompt = hydrateJyotishPrompt({ chart: SAMPLE_CHART }, "2026-12-29");
    expect(knPrompt).toContain(getLocaleLockDirective("kn"));
    expect(knPrompt).toMatch(/Kannada/i);

    const hiPrompt = hydrateJyotishPrompt({ chart: SAMPLE_CHART }, "2026-12-29", "hi");
    expect(hiPrompt).toContain(getLocaleLockDirective("hi"));
    expect(hiPrompt).toMatch(/Devanagari/i);
  });
});

describe("Phase 8.6a Static LOC & Hygiene Audit", () => {
  it("enforces LOC ceilings and zero raw hex, fetch(), or any escapes", () => {
    const files: ReadonlyArray<readonly [string, string, number]> = [
      ["masterJyotishPrompt.ts", promptSrc, 250],
      ["GocharaDashaTimeline.tsx", timelineSrc, 150],
      ["NumerologyPage.tsx", numerologySrc, 150],
    ];
    for (const [name, src, maxLoc] of files) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} has ${lines} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
    expect(promptSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(200);
  });
});
