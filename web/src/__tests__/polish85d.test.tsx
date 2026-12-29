/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import aiPageSrc from "../pages/AiSummariesPage.tsx?raw";
import sidebarSrc from "../components/SidebarNav.tsx?raw";
import appSrc from "../App.tsx?raw";
import sheetSrc from "../print/PrintReportSheet.tsx?raw";
import pdfSrc from "../print/pdfExport.ts?raw";
import { App } from "../App";
import { SIDEBAR_PAGES, SidebarNav } from "../components/SidebarNav";
import { AiSummariesPage, AI_SUMMARY_MODULES, buildModuleCacheKeyInput } from "../pages/AiSummariesPage";
import { PrintReportSheet, PRINT_PRESETS } from "../print/PrintReportSheet";
import {
  PDF_API_KEY_NOT_CONFIGURED,
  buildPdfDocument,
  chartToPdfLines,
  getSectionMeaningGuide,
  resolvePdfAiSummaryText,
} from "../print/pdfExport";
import { writeCachedAiSummary, type SessionStorageLike } from "../ai/aiSummaryCache";
import { createInitialConsultationState, type KutumbaMemberRecord } from "../state/consultationStore";
import type { ChartOutput } from "../types/contracts";

function makeSession(): SessionStorageLike {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-85d-1",
  input: {
    clientId: "cl-85d",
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

const LETTERHEAD = {
  clinicName: "Tara Jyotish Clinic",
  titleQualifications: "Jyotishya",
  phoneWhatsapp: "+91 90000 11111",
  addressCity: "Bengaluru",
  emblem: "om" as const,
  logoPath: "/logo.svg" as const,
  updatedAtIso: "2026-12-29T00:00:00Z",
};

const SAMPLE_MEMBER: KutumbaMemberRecord = {
  memberId: "f1",
  name: "Ramesh",
  role: "Father",
  birthDateIso: "1964-02-12",
  tobUnknown: false,
  birthTimeLocal: "07:00:00",
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Dhanishta",
  fallbackRashi: "Aquarius",
};

const EXPECTED_TITLES = [
  "Kundali &amp; Chart",
  "Marriage Match (Vivaha Milan)",
  "Family Reading (Kutumba)",
  "Numerology",
  "Panchang &amp; Muhurta",
];

describe("Phase 8.5d AiSummariesPage: 5 organized blocks, cache & unconfigured notice", () => {
  it("renders all 5 separate AI Summary blocks with clean unconfigured notice", () => {
    expect(AI_SUMMARY_MODULES).toHaveLength(5);
    const html = renderToStaticMarkup(
      <AiSummariesPage
        activeClient={createInitialConsultationState("2026-12-29").activeClient}
        chart={SAMPLE_CHART}
        cursorDateIso="2026-12-29"
        language="en"
        kutumbaMembers={[SAMPLE_MEMBER]}
        aiConfigured={false}
        onOpenSettings={vi.fn()}
      />,
    );
    for (const title of EXPECTED_TITLES) {
      expect(html).toContain(title);
    }
    for (const mod of AI_SUMMARY_MODULES) {
      expect(html).toContain(`data-ai-module="${mod.id}"`);
    }
    expect(html).toContain("API key not configured");
    expect(html).toContain("Open BYOK Settings");
    expect(html).not.toContain("Print A4");
  });

  it("reads and renders session-cached summaries for all 5 modules", () => {
    const session = makeSession();
    const state = {
      ...createInitialConsultationState("2026-12-29"),
      activeClient: {
        ...createInitialConsultationState("2026-12-29").activeClient,
        fullName: "Aarav",
        birthDateIso: "1992-07-15",
        placeLabel: "Bengaluru",
      },
    };
    const ctx = {
      primaryId: "ch-85d-1",
      clientName: "Aarav",
      birthDateIso: "1992-07-15",
      placeLabel: "Bengaluru",
      kutumbaCount: 1,
      cursorDateIso: "2026-12-29",
      provider: "gemini",
      model: "gemini-2.0-flash",
    };
    for (const mod of AI_SUMMARY_MODULES) {
      const keyInput = buildModuleCacheKeyInput(mod.id, ctx);
      writeCachedAiSummary(keyInput, `Cached insight for ${mod.id}.`, session);
    }
    const html = renderToStaticMarkup(
      <AiSummariesPage
        activeClient={state.activeClient}
        chart={SAMPLE_CHART}
        cursorDateIso="2026-12-29"
        language="en"
        kutumbaMembers={[SAMPLE_MEMBER]}
        aiConfigured
        aiProvider="gemini"
        aiModelId="gemini-2.0-flash"
        sessionStorage={session}
        onOpenSettings={vi.fn()}
      />,
    );
    for (const mod of AI_SUMMARY_MODULES) {
      expect(html).toContain(`Cached insight for ${mod.id}.`);
    }
    expect(html).toContain("Cached");
  });
});

describe("Phase 8.5d SidebarNav & App routing for AI Summaries", () => {
  it("exposes AI Summaries in SidebarNav and routes App initialPage=ai_summaries cleanly", () => {
    expect(SIDEBAR_PAGES.some((p) => p.id === "ai_summaries" && p.label === "AI Summaries")).toBe(true);
    const navHtml = renderToStaticMarkup(
      <SidebarNav activePage="ai_summaries" language="en" onNavigatePage={vi.fn()} />,
    );
    expect(navHtml).toContain("AI Summaries");
    expect(navHtml).toContain('aria-current="page"');

    const appHtml = renderToStaticMarkup(
      <App initialState={createInitialConsultationState("2026-12-29")} initialPage="ai_summaries" />,
    );
    for (const title of EXPECTED_TITLES) {
      expect(appHtml).toContain(title);
    }
    expect(appHtml).toContain("API key not configured");
  });
});

describe("Phase 8.5d Light A4 PDF: AI Summary + 'What Each Section Means' across all 4 presets", () => {
  it("renders AI Summary (or API key not configured) and What Each Section Means on every preset", () => {
    for (const preset of PRINT_PRESETS) {
      const unconfHtml = renderToStaticMarkup(
        <PrintReportSheet
          preset={preset.id}
          language="en"
          title="Report"
          letterhead={LETTERHEAD}
          showLetterhead
          verificationUrl="https://tarayantra.local"
          chart={SAMPLE_CHART}
          matchRows={[{ factor: "Ashtakoota", score: "28 / 36", status: "Good" }]}
          kutumbaMembers={[{ relation: "Father", name: "Ramesh", ascLabel: "Aq", keyGraha: "Dhanishta" }]}
          muhurtaSlots={[{ dateIso: "2026-12-30", window: "11:45-12:35", taraLabel: "Mitra", quality: "Best" }]}
          aiConfigured={false}
        />,
      );
      expect(unconfHtml, preset.id).toContain('data-theme="light"');
      expect(unconfHtml, preset.id).toContain('data-section="pdf-ai-summary"');
      expect(unconfHtml, preset.id).toContain("API key not configured");
      expect(unconfHtml, preset.id).toContain('data-section="pdf-section-guide"');
      expect(unconfHtml, preset.id).toContain("What Each Section Means");
      expect(getSectionMeaningGuide(preset.id).length).toBeGreaterThanOrEqual(3);

      const confHtml = renderToStaticMarkup(
        <PrintReportSheet
          preset={preset.id}
          language="en"
          title="Report"
          letterhead={LETTERHEAD}
          showLetterhead
          verificationUrl="https://tarayantra.local"
          chart={SAMPLE_CHART}
          matchRows={[{ factor: "Ashtakoota", score: "28 / 36", status: "Good" }]}
          kutumbaMembers={[{ relation: "Father", name: "Ramesh", ascLabel: "Aq", keyGraha: "Dhanishta" }]}
          muhurtaSlots={[{ dateIso: "2026-12-30", window: "11:45-12:35", taraLabel: "Mitra", quality: "Best" }]}
          aiConfigured
          aiProviderLabel="Gemini"
          aiModelId="gemini-2.0-flash"
          aiSummary={`Tailored ${preset.id} AI narrative.`}
        />,
      );
      expect(confHtml, preset.id).toContain(`Tailored ${preset.id} AI narrative.`);
      expect(confHtml, preset.id).toContain("What Each Section Means");
    }
  });

  it("embeds AI Summary / unconfigured notice and plain-language guides into exported %PDF-1.4 bytes", () => {
    expect(resolvePdfAiSummaryText(null, false)).toContain(PDF_API_KEY_NOT_CONFIGURED);
    expect(resolvePdfAiSummaryText("Steady Saturn transit.", true)).toBe("Steady Saturn transit.");

    const linesUnconf = chartToPdfLines(SAMPLE_CHART, "Summary", "en");
    expect(linesUnconf.some((l) => l.includes("API key not configured"))).toBe(true);
    expect(linesUnconf.some((l) => l.includes("What Each Section Means"))).toBe(true);

    const linesConf = chartToPdfLines(SAMPLE_CHART, "Summary", "en", "Jupiter supports the 11th house.");
    expect(linesConf.some((l) => l.includes("Jupiter supports the 11th house."))).toBe(true);

    const pdfBytes = buildPdfDocument({
      title: "Kundali AI Dossier",
      subtitle: "Single Kundali",
      language: "kn",
      preset: "single_kundali",
      chart: SAMPLE_CHART,
      lines: linesConf,
      aiSummary: "Jupiter supports the 11th house.",
      aiConfigured: true,
    });
    const pdfText = new TextDecoder().decode(pdfBytes);
    expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
    expect(pdfText).toContain("Jupiter supports the 11th house.");
    expect(pdfText).toContain("What Each Section Means");
    expect(pdfText).toContain("%%EOF");

    expect(pdfSrc).toContain("Noto Sans Kannada");
    expect(pdfSrc).toContain("Noto Sans Devanagari");
    expect(pdfSrc).toContain("Inter");
  });
});

describe("Phase 8.5d Static Invariants: LOC ceilings, zero raw hex, fetch, any, Print A4", () => {
  it("keeps all touched files within LOC ceilings and free of forbidden patterns", () => {
    const files: ReadonlyArray<readonly [string, string, number]> = [
      ["AiSummariesPage.tsx", aiPageSrc, 150],
      ["SidebarNav.tsx", sidebarSrc, 150],
      ["App.tsx", appSrc, 150],
      ["PrintReportSheet.tsx", sheetSrc, 150],
      ["pdfExport.ts", pdfSrc, 250],
    ];
    for (const [name, src, maxLoc] of files) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} has ${lines} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
      expect(src, `${name} re-adds Print A4`).not.toContain("Print A4");
    }
  });
});
