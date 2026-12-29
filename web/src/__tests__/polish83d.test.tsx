/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import appSrc from "../App.tsx?raw";
import milanSrc from "../workbenches/MilanAndMuhurtaBench.tsx?raw";
import prashnaSrc from "../workbenches/PrashnaAndRectifyBench.tsx?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";
import pdfSrc from "../print/pdfExport.ts?raw";
import sheetSrc from "../print/PrintReportSheet.tsx?raw";
import shareSrc from "../print/ShareActions.tsx?raw";
import { App } from "../App";
import {
  buildChartSvgMarkup,
  buildPdfDocument,
  chartToPdfLines,
} from "../print/pdfExport";
import { PrintReportSheet } from "../print/PrintReportSheet";
import { ShareActions } from "../print/ShareActions";
import { createInitialConsultationState } from "../state/consultationStore";
import type { ChartOutput } from "../types/contracts";
import {
  MilanAndMuhurtaBench,
  buildPersonalCalendar,
  computeDailyPanchang,
  runMuhurtaScan60,
} from "../workbenches/MilanAndMuhurtaBench";
import {
  PrashnaAndRectifyBench,
  captureLivePrashnaSnapshot,
} from "../workbenches/PrashnaAndRectifyBench";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";

const CHART: ChartOutput = {
  chartId: "ch-p83d-1",
  input: {
    clientId: "cl-p83d",
    birthDateIso: "1990-08-15",
    birthTimeLocal: "07:20:00",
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
  julianDayUt: 2448118.5,
  ayanamshaDeg: 23.72,
  ascendantDeg: 135.0,
  grahas: [
    { graha: "Sun", longitudeDeg: 118.0, signIndex: 3, degreeInSign: 28.0, nakshatraIndex: 8, pada: 4, houseNumber: 12, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 62.0, signIndex: 2, degreeInSign: 2.0, nakshatraIndex: 4, pada: 3, houseNumber: 11, speedDegPerDay: 13.2, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 22.0, signIndex: 0, degreeInSign: 22.0, nakshatraIndex: 1, pada: 3, houseNumber: 9, speedDegPerDay: 0.65, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 95.0, signIndex: 3, degreeInSign: 5.0, nakshatraIndex: 7, pada: 1, houseNumber: 12, speedDegPerDay: 0.21, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 266.0, signIndex: 8, degreeInSign: 26.0, nakshatraIndex: 20, pada: 4, houseNumber: 5, speedDegPerDay: -0.03, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({
    houseNumber: idx + 1,
    longitudeDeg: (idx * 30 + 120) % 360,
    signIndex: (idx + 4) % 12,
  })),
  vargas: [],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [],
};

const LETTERHEAD = {
  clinicName: "Tara Clinic",
  titleQualifications: "Jyotishya",
  phoneWhatsapp: "+91 90000 00000",
  addressCity: "Bengaluru",
  emblem: "om" as const,
  logoPath: "/logo.svg" as const,
  updatedAtIso: "2026-12-29T00:00:00Z",
};

describe("Phase 8.3d Panchang, Tarabala/Chandrabala & 60-day Muhurta Scan", () => {
  it("computes all Daily Panchang limbs, personal calendar, and ranked 60-day windows", () => {
    const pan = computeDailyPanchang("2026-12-29", 12.9716, 77.5946, 330);
    expect(pan.sunrise).toMatch(/^\d{2}:\d{2}$/);
    expect(pan.sunset).toMatch(/^\d{2}:\d{2}$/);
    expect(pan.tithi.length).toBeGreaterThan(0);
    expect(pan.vara.length).toBeGreaterThan(0);
    expect(pan.nakshatra.length).toBeGreaterThan(0);
    expect(pan.yoga.length).toBeGreaterThan(0);
    expect(pan.karana.length).toBeGreaterThan(0);
    expect(pan.rahuKalam).toContain("–");
    expect(pan.yamaganda).toContain("–");
    expect(pan.gulikaKalam).toContain("–");
    expect(pan.abhijitMuhurta).toContain("–");

    const cal = buildPersonalCalendar("2026-12-29", 4, 2, 7, 12.9716, 77.5946, 330);
    expect(cal).toHaveLength(7);
    expect(cal[0]?.tarabala.length).toBeGreaterThan(0);
    expect(cal[0]?.chandrabalaHouse).toBeGreaterThanOrEqual(1);
    expect(cal[0]?.chandrabalaHouse).toBeLessThanOrEqual(12);

    const scan = runMuhurtaScan60({
      anchorDateIso: "2026-12-29",
      latitudeDeg: 12.9716,
      longitudeDeg: 77.5946,
      timezoneOffsetMinutes: 330,
      event: "GrihaPravesh",
      allowRikta: false,
      natalMoonSignIndex: 2,
      natalMoonNakshatraIndex: 4,
    });
    expect(scan.metrics.daysScanned).toBe(60);
    expect(scan.slots.length).toBeGreaterThan(0);
    expect(scan.slots[0]?.score).toBeGreaterThanOrEqual(scan.slots[scan.slots.length - 1]?.score ?? 0);
  });

  it("renders full Daily Panchang, Tarabala/Chandrabala calendar, and 60-day scan results in UI", () => {
    const html = renderToStaticMarkup(
      <MilanAndMuhurtaBench
        pair={null}
        batchRankings={[]}
        muhurtaEvent="GrihaPravesh"
        allowRikta={false}
        slots={[]}
        metrics={null}
        markers={[]}
        anchorDateIso="2026-12-29"
        natalMoonSignIndex={2}
        natalMoonNakshatraIndex={4}
        onEventChange={vi.fn()}
        onToggleRikta={vi.fn()}
        onSelectCandidate={vi.fn()}
      />,
    );
    for (const field of [
      "Sunrise", "Sunset", "Tithi", "Vara", "Nakshatra", "Yoga", "Karana",
      "Rahu Kalam", "Yamaganda", "Gulika Kalam", "Abhijit Muhurta",
      "Tarabala", "Chandrabala", "60 days", "Rikta", "Vishti", "Ashtama Chandra",
    ]) {
      expect(html).toContain(field);
    }
    expect(html).toContain('data-section="daily-panchang"');
    expect(html).toContain('data-section="tarabala-calendar"');
    expect(html).toContain("ty-numeric");
    expect(html).toContain("ty-touch-target");
    expect(html).not.toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
  });
});

describe("Phase 8.3d Prashna KP Ruling Planets, Legend, Arudha & Applying Aspects", () => {
  it("renders full KP Ruling Planets, ABCD legend, Arudha meaning, and Itthasala/Easarpha guidance", () => {
    const snap = captureLivePrashnaSnapshot(new Date("2026-12-29T06:15:30.000Z"), 12.9716, 77.5946, "Kp249", 108, 7);
    expect(snap.rulingPlanets).toBeDefined();
    expect(snap.rulingPlanets?.dayLord).toBeTruthy();
    expect(snap.rulingPlanets?.moonSubLord).toBeTruthy();
    expect(snap.rulingPlanets?.lagnaSubLord).toBeTruthy();
    expect(snap.aspectInterpretation?.length).toBeGreaterThan(10);

    const html = renderToStaticMarkup(
      <PrashnaAndRectifyBench
        horaryScheme="Kp249"
        horarySeed={108}
        queryHouse={7}
        significatorFilter="all"
        capturedAtIso={snap.capturedAtIso}
        arudhaSignLabel={snap.arudhaSignLabel}
        applyingAspect={snap.applyingAspect}
        rpFlags={snap.rpFlags}
        rulingPlanets={snap.rulingPlanets}
        rectifyScanMs={1.4}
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
    for (const label of [
      "Day Lord", "Moon Sign", "Moon Star", "Moon Sub",
      "Lagna Sign", "Lagna Star", "Lagna Sub",
      "Significator Legend", "Arudha", "108 % 12 = 0", "Itthasala",
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain("Star of occupant");
    expect(html).toContain("Occupant");
    expect(html).toContain("Easarpha");
    expect(html).not.toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
  });
});

describe("Phase 8.3d SVG Chart Inside Report Preview & PDF Export + Clean Chrome", () => {
  it("generates standalone South & North Indian SVG charts and embeds vector chart in PDF output", () => {
    const southSvg = buildChartSvgMarkup(CHART, "en", "south");
    const northSvg = buildChartSvgMarkup(CHART, "kn", "north");
    expect(southSvg).toContain("<svg");
    expect(southSvg).toContain("</svg>");
    expect(southSvg).toContain("<rect");
    expect(southSvg).toContain("Noto Sans Kannada");
    expect(northSvg).toContain("<polygon");
    expect(northSvg).toContain("ಲ");

    const pdfBytes = buildPdfDocument({
      title: "Consultation Report",
      subtitle: "Single Kundali",
      language: "kn",
      chart: CHART,
      chartLayout: "south",
      chartSvg: southSvg,
      lines: chartToPdfLines(CHART, "Summary line"),
    });
    const pdfText = new TextDecoder().decode(pdfBytes);
    expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
    expect(pdfText).toContain("%%EOF");
    // Real vector chart drawing operators in the PDF content stream
    expect(pdfText).toContain(" re S");
    expect(pdfText).not.toContain("Drik Ganita");
    expect(pdfText).not.toContain("Swiss Ephemeris");
    expect(pdfText).not.toContain("Offline local-first report");
  });

  it("embeds a live South/North Indian SVG chart inside PrintReportSheet without Drik Ganita or stray footer notes", () => {
    const southHtml = renderToStaticMarkup(
      <PrintReportSheet
        preset="single_kundali"
        language="en"
        title="Client Report"
        letterhead={LETTERHEAD}
        showLetterhead
        verificationUrl="https://tarayantra.local"
        chart={CHART}
        chartLayout="south"
      />,
    );
    const northHtml = renderToStaticMarkup(
      <PrintReportSheet
        preset="single_kundali"
        language="hi"
        title="कुंडली"
        letterhead={LETTERHEAD}
        showLetterhead={false}
        verificationUrl="https://tarayantra.local"
        chart={CHART}
        chartLayout="north"
      />,
    );
    expect(southHtml).toContain("<svg");
    expect(southHtml).toContain('data-sign-index="4"');
    expect(southHtml).not.toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
    expect(southHtml).not.toContain("ದೃಕ್ ಗಣಿತ");
    expect(southHtml).not.toContain("Nothing is uploaded");

    expect(northHtml).toContain("<polygon");
    expect(northHtml).toContain('lang="hi"');
    expect(northHtml).not.toContain("Drik Ganita");
    expect(northHtml).not.toContain("कुछ भी अपलोड नहीं किया जाता");
  });

  it("keeps ShareActions, VaultAndByokPanel, and App free of Drik Ganita & stray footer notes with balanced layout", () => {
    const shareHtml = renderToStaticMarkup(
      <ShareActions
        language="kn"
        title="ವರದಿ"
        presetLabel="Clinic Kundali"
        summary="Chart ready"
        baseUrl="https://tarayantra.local"
        letterhead={LETTERHEAD}
        chart={CHART}
        chartLayout="south"
        onDownloadPdf={vi.fn()}
      />,
    );
    expect(shareHtml).toContain('lang="kn"');
    expect(shareHtml).toContain("ty-touch-target");
    expect(shareHtml).not.toContain("Drik Ganita");

    const vaultHtml = renderToStaticMarkup(
      <VaultAndByokPanel
        clients={[]}
        searchQuery=""
        offlineSummary="Local vault ready."
        byokProvider="Gemini"
        byokMaskedKey=""
        byokState={{ status: "IDLE" }}
        onSearchChange={vi.fn()}
        onSaveClient={vi.fn()}
        onResolveDuplicate={vi.fn()}
        onSaveSnapshot={vi.fn()}
        onRestoreSnapshot={vi.fn()}
        onExportFile={vi.fn()}
        onImportFile={vi.fn()}
        onCopyPrompt={vi.fn()}
        onSaveByok={vi.fn()}
        onClearByok={vi.fn()}
      />,
    );
    expect(vaultHtml).toContain("0 clients in local vault.");
    expect(vaultHtml).toContain("ty-vp");
    expect(vaultHtml).not.toContain("Drik Ganita");
    expect(vaultHtml).not.toContain("client(s)");

    const appVaultHtml = renderToStaticMarkup(
      <App
        initialState={{ ...createInitialConsultationState("2026-12-29"), onboardingComplete: true }}
        initialPage="vault"
        viewportMode="desktop"
      />,
    );
    expect(appVaultHtml).not.toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
    expect(appVaultHtml).not.toContain("Nothing is uploaded");
  });

  it("enforces strict LOC ceilings and zero raw hex colors across all Section 3 files", () => {
    const uiFiles: ReadonlyArray<readonly [string, string, number]> = [
      ["App.tsx", appSrc, 150],
      ["MilanAndMuhurtaBench.tsx", milanSrc, 150],
      ["PrashnaAndRectifyBench.tsx", prashnaSrc, 150],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
      ["PrintReportSheet.tsx", sheetSrc, 150],
      ["ShareActions.tsx", shareSrc, 150],
      ["pdfExport.ts", pdfSrc, 250],
    ];
    for (const [name, src, maxLoc] of uiFiles) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} has ${lines} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains Drik Ganita`).not.toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} contains analytics`).not.toMatch(/gtag|posthog|mixpanel|sentry|analytics\./i);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
