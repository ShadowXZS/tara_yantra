/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import {
  MASTER_JYOTISH_PROMPT_TEMPLATE,
  MASTER_JYOTISH_PROMPT_TOKENS,
  hydrateJyotishPrompt,
} from "../prompts/masterJyotishPrompt";
import { PrintReportSheet } from "../print/PrintReportSheet";
import { ShareActions } from "../print/ShareActions";
import { buildChartSvgMarkup, buildDossierSections, buildPdfDocument } from "../print/pdfExport";
import { MilanAndMuhurtaBench } from "../workbenches/MilanAndMuhurtaBench";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import type { ChartOutput } from "../types/contracts";
import promptSrc from "../prompts/masterJyotishPrompt.ts?raw";
import sheetSrc from "../print/PrintReportSheet.tsx?raw";
import shareSrc from "../print/ShareActions.tsx?raw";
import pdfSrc from "../print/pdfExport.ts?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";
import milanSrc from "../workbenches/MilanAndMuhurtaBench.tsx?raw";

async function readPrintCss(): Promise<string> {
  const fsModuleId = "node:fs";
  const mod: unknown = await import(/* @vite-ignore */ fsModuleId);
  if (typeof mod === "object" && mod !== null && "readFileSync" in mod && typeof mod.readFileSync === "function") {
    const out: unknown = mod.readFileSync(new URL("../styles/print.css", import.meta.url), "utf8");
    if (typeof out === "string") return out;
  }
  throw new Error("Unable to read web/src/styles/print.css");
}

const printCss = await readPrintCss();

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-84e-1",
  input: {
    clientId: "cl-84e",
    birthDateIso: "1991-04-22",
    birthTimeLocal: "08:45:00",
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
  julianDayUt: 2448368.5,
  ayanamshaDeg: 23.74,
  ascendantDeg: 68.5,
  grahas: [
    { graha: "Sun", longitudeDeg: 7.5, signIndex: 0, degreeInSign: 7.5, nakshatraIndex: 0, pada: 3, houseNumber: 11, speedDegPerDay: 0.97, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 102.0, signIndex: 3, degreeInSign: 12.0, nakshatraIndex: 7, pada: 3, houseNumber: 2, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 88.0, signIndex: 2, degreeInSign: 28.0, nakshatraIndex: 6, pada: 3, houseNumber: 1, speedDegPerDay: 0.58, isRetrograde: false, isCombust: false },
    { graha: "Mercury", longitudeDeg: 11.0, signIndex: 0, degreeInSign: 11.0, nakshatraIndex: 0, pada: 4, houseNumber: 11, speedDegPerDay: 1.4, isRetrograde: false, isCombust: true },
    { graha: "Jupiter", longitudeDeg: 100.5, signIndex: 3, degreeInSign: 10.5, nakshatraIndex: 7, pada: 3, houseNumber: 2, speedDegPerDay: 0.14, isRetrograde: false, isCombust: false },
    { graha: "Venus", longitudeDeg: 45.0, signIndex: 1, degreeInSign: 15.0, nakshatraIndex: 3, pada: 2, houseNumber: 12, speedDegPerDay: 1.18, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 282.0, signIndex: 9, degreeInSign: 12.0, nakshatraIndex: 21, pada: 1, houseNumber: 8, speedDegPerDay: -0.02, isRetrograde: true, isCombust: false },
    { graha: "Rahu", longitudeDeg: 274.0, signIndex: 9, degreeInSign: 4.0, nakshatraIndex: 20, pada: 3, houseNumber: 8, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Ketu", longitudeDeg: 94.0, signIndex: 3, degreeInSign: 4.0, nakshatraIndex: 7, pada: 1, houseNumber: 2, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({
    houseNumber: idx + 1,
    longitudeDeg: (idx * 30 + 60) % 360,
    signIndex: (idx + 2) % 12,
  })),
  vargas: [],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [
    { graha: "Saturn", classification: "FunctionalMalefic", housesRuled: [8, 9], notes: "Avoid strengthening gemstone without review." },
  ],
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

describe("Phase 8.4e Master Jyotish Prompt & zero hardcoded PII", () => {
  it("contains all 13 dynamic tokens and zero hardcoded PII in the template", () => {
    const requiredTokens = [
      "{{BIRTH_TIMESTAMP}}",
      "{{BIRTH_LOCATION}}",
      "{{CURRENT_LOCATION}}",
      "{{LAGNA}}",
      "{{RASHI}}",
      "{{NAKSHATRA_PADA}}",
      "{{ATMAKARAKA}}",
      "{{SUN_SIGN}}",
      "{{RAHU_HOUSE}}",
      "{{ACTIVE_GEMSTONE_OR_NONE}}",
      "{{BIRTH_NUMBER}}",
      "{{LIFE_PATH_NUMBER}}",
      "{{EVALUATION_DATE}}",
    ];
    expect(MASTER_JYOTISH_PROMPT_TOKENS).toEqual(requiredTokens);
    for (const token of requiredTokens) {
      expect(MASTER_JYOTISH_PROMPT_TEMPLATE).toContain(token);
    }
    expect(MASTER_JYOTISH_PROMPT_TEMPLATE).toContain("Master Analytical Jyotish & Numerology Engine");
    expect(MASTER_JYOTISH_PROMPT_TEMPLATE).not.toMatch(/\b(19|20)\d{2}-\d{2}-\d{2}\b/);
    expect(MASTER_JYOTISH_PROMPT_TEMPLATE).not.toMatch(/\b\d{2}:\d{2}(:\d{2})?\b/);
    expect(MASTER_JYOTISH_PROMPT_TEMPLATE).not.toMatch(/\b(12\.97|77\.59|28\.61|19\.07)\b/);
    expect(MASTER_JYOTISH_PROMPT_TEMPLATE).not.toMatch(/Bengaluru|Mumbai|Delhi|Chennai|Hyderabad|Kolkata|Mysuru/i);
  });

  it("hydrates every token dynamically at runtime with zero leftover placeholders", () => {
    const hydrated = hydrateJyotishPrompt(
      {
        chart: SAMPLE_CHART,
        currentLocation: "Mysuru, IN",
        activeGemstone: "None",
      },
      "2026-12-29",
    );
    expect(hydrated).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
    expect(hydrated).toContain("1991-04-22 08:45:00");
    expect(hydrated).toContain("Bengaluru");
    expect(hydrated).toContain("Mysuru, IN");
    expect(hydrated).toContain("Gemini");
    expect(hydrated).toContain("Cancer");
    expect(hydrated).toContain("Pushya");
    expect(hydrated).toContain("Mars");
    expect(hydrated).toContain("Aries");
    expect(hydrated).toContain("House 8");
    expect(hydrated).toContain("None");
    expect(hydrated).toContain("2026-12-29");
    expect(promptSrc).not.toMatch(/\b(19|20)\d{2}-\d{2}-\d{2}\b/);
  });

  it("wires hydrated prompt cleanly into VaultAndByokPanel with zero hardcoded PII", () => {
    const html = renderToStaticMarkup(
      <VaultAndByokPanel
        clients={[]}
        searchQuery=""
        offlineSummary="Local summary ready."
        byokProvider="Gemini"
        byokMaskedKey=""
        byokState={{ status: "IDLE" }}
        clientJson={{ chart: SAMPLE_CHART }}
        activeDate="2026-12-29"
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
    expect(html).toContain("Master Analytical Jyotish &amp; Numerology Engine");
    expect(html).toContain("Copy JSON + Prompt");
    expect(vaultSrc).toContain("hydrateJyotishPrompt");
  });
});

describe("Phase 8.4e Print A4 removal, Light A4 Dossier & Live Empty CTAs", () => {
  it("removes Print A4 button completely while keeping Download PDF as sole primary action", () => {
    const html = renderToStaticMarkup(
      <ShareActions
        language="en"
        title="Consultation"
        presetLabel="Clinic Kundali"
        summary="Ready"
        baseUrl="https://tarayantra.local"
        letterhead={LETTERHEAD}
        chart={SAMPLE_CHART}
        onPrint={vi.fn()}
        onDownloadPdf={vi.fn()}
      />,
    );
    expect(html).not.toContain("Print A4");
    expect(html).toContain("Download PDF");
    expect(html).toContain("ty-share-btn-primary");
    expect(html).toContain("Copy Magic Setup Link");
    expect(html).toContain("Share on WhatsApp");
  });

  it("renders full light A4 dossier sections and crisp light SVG/PDF output", () => {
    const dossier = buildDossierSections(SAMPLE_CHART, "en");
    expect(dossier.houseRows).toHaveLength(12);
    expect(dossier.savBindus).toHaveLength(12);
    expect(dossier.yogas.length).toBeGreaterThan(0);

    const html = renderToStaticMarkup(
      <PrintReportSheet
        preset="single_kundali"
        language="en"
        title="Client Dossier"
        letterhead={LETTERHEAD}
        showLetterhead
        verificationUrl="https://tarayantra.local"
        chart={SAMPLE_CHART}
        chartLayout="south"
      />,
    );
    expect(html).toContain('data-theme="light"');
    expect(html).toContain("<svg");
    expect(html).toContain("Planetary Table");
    expect(html).toContain("Houses 1–12 &amp; Bhavadhipati");
    expect(html).toContain("Active Vimshottari Dasha");
    expect(html).toContain("Birth Balance");
    expect(html).toContain("SAV Bindus");
    expect(html).toContain("Key Yogas / Doshas");
    expect(html).toContain("Bhanga");
    expect(html).toContain("Numerology Summary");
    expect(html).toContain("Plain-Language Notes");
    expect(html).toContain("Remedy Guardrail");
    expect(html).toContain("Tara Jyotish Clinic");
    expect(html).toContain('data-qr-matrix="deterministic"');

    const pdfBytes = buildPdfDocument({
      title: "Client Dossier",
      subtitle: "Single Kundali",
      language: "kn",
      chart: SAMPLE_CHART,
      chartLayout: "south",
      chartSvg: buildChartSvgMarkup(SAMPLE_CHART, "kn", "south"),
      lines: ["Summary"],
    });
    const pdfText = new TextDecoder().decode(pdfBytes);
    expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
    expect(pdfText).toContain(" re S");
    expect(printCss).toContain("Noto Sans Kannada");
    expect(printCss).toContain("Noto Sans Devanagari");
    expect(printCss).toContain("Inter");
    expect(printCss).toContain("--palette-light-elevated");
    expect(printCss).toContain("--palette-light-ink");
  });

  it("shows sleek inline CTAs when Match Sheet, Kutumba 2-Page, or Muhurta Slip data is empty", () => {
    const emptyMatch = renderToStaticMarkup(
      <PrintReportSheet preset="vivaha_milan" language="en" title="Match" letterhead={LETTERHEAD} showLetterhead={false} verificationUrl="https://tarayantra.local" matchRows={[]} />,
    );
    const emptyKutumba = renderToStaticMarkup(
      <PrintReportSheet preset="kutumba_summary" language="en" title="Family" letterhead={LETTERHEAD} showLetterhead={false} verificationUrl="https://tarayantra.local" kutumbaMembers={[]} />,
    );
    const emptyMuhurta = renderToStaticMarkup(
      <PrintReportSheet preset="muhurta_slip" language="en" title="Muhurta" letterhead={LETTERHEAD} showLetterhead={false} verificationUrl="https://tarayantra.local" muhurtaSlots={[]} />,
    );
    expect(emptyMatch).toContain("Go to Marriage Match →");
    expect(emptyKutumba).toContain("Go to Family Reading →");
    expect(emptyMuhurta).toContain("Go to Panchang &amp; Muhurta →");
  });
});

describe("Phase 8.4e 1-Click Muhurta Slip & Authentic EN/KN/HI Parity", () => {
  it("renders a 1-click Select & Export Muhurta Slip button on every ranked slot and localized tooltips", () => {
    const htmlEn = renderToStaticMarkup(
      <MilanAndMuhurtaBench
        language="en"
        pair={null}
        batchRankings={[]}
        muhurtaEvent="GrihaPravesh"
        allowRikta={false}
        slots={[
          { rank: 1, label: "2026-12-30 11:45–12:35", lagnaLabel: "Pisces", score: 91.5, abhijit: true, beneficLagna: true, filteredFlags: [] },
          { rank: 2, label: "2027-01-01 11:46–12:36", lagnaLabel: "Aries", score: 88.0, abhijit: true, beneficLagna: true, filteredFlags: [] },
        ]}
        metrics={{ daysScanned: 60, scanMs: 2.1, rejectedRikta: 8, rejectedVishti: 5, rejectedAshtamaChandra: 6 }}
        markers={[
          { kind: "Sankranti", dateIso: "2027-01-14", label: "Capricorn Sankranti" },
          { kind: "Panchaka", dateIso: "2027-01-11", label: "Panchaka Moon" },
        ]}
        onEventChange={vi.fn()}
        onToggleRikta={vi.fn()}
        onSelectCandidate={vi.fn()}
      />,
    );
    expect(htmlEn.match(/Select &amp; Export Muhurta Slip/g)?.length).toBe(2);
    expect(htmlEn).toContain('title="');
    expect(htmlEn).toContain("Rikta Filtered");

    const htmlKn = renderToStaticMarkup(
      <MilanAndMuhurtaBench
        language="kn"
        pair={null}
        batchRankings={[]}
        muhurtaEvent="Marriage"
        allowRikta={false}
        slots={[{ rank: 1, label: "2026-12-30 11:45–12:35", lagnaLabel: "Pisces", score: 91.5, abhijit: true, beneficLagna: true, filteredFlags: [] }]}
        metrics={{ daysScanned: 60, scanMs: 2.1, rejectedRikta: 8, rejectedVishti: 5, rejectedAshtamaChandra: 6 }}
        markers={[{ kind: "Sankranti", dateIso: "2027-01-14", label: "Makara" }, { kind: "Panchaka", dateIso: "2027-01-11", label: "Panchaka" }]}
        onEventChange={vi.fn()}
        onToggleRikta={vi.fn()}
        onSelectCandidate={vi.fn()}
      />,
    );
    expect(htmlKn).not.toContain("Select &amp; Export Muhurta Slip");
    expect(htmlKn).not.toContain("Rikta Filtered");
    expect(htmlKn).toContain(translate("panchangam.exportSlip", "kn").replace(/&/g, "&amp;"));
    expect(htmlKn).toContain(translate("panchangam.riktaFiltered", "kn"));
  });

  it("enforces 100% EN/KN/HI key parity and zero English leakage in KN/HI compact/Panchangam labels", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    const knKeys = flattenTranslationKeys(knDict).sort();
    const hiKeys = flattenTranslationKeys(hiDict).sort();
    expect(knKeys).toEqual(enKeys);
    expect(hiKeys).toEqual(enKeys);

    expect(translate("chart.compactSamples.fatherJupiter", "kn")).not.toBe("F:Ju");
    expect(translate("chart.compactSamples.fatherJupiter", "hi")).not.toBe("F:Ju");
    expect(translate("family.relationCompact.Sister", "kn")).toBeTruthy();
    expect(translate("family.relationCompact.Sister", "hi")).toBeTruthy();
    expect(translate("panchangam.riktaTooltip", "kn")).not.toMatch(/[A-Za-z]{4,}/);
    expect(translate("panchangam.riktaTooltip", "hi")).not.toMatch(/[A-Za-z]{4,}/);
    expect(translate("panchangam.panchakaTooltip", "kn")).not.toMatch(/[A-Za-z]{4,}/);
    expect(translate("panchangam.panchakaTooltip", "hi")).not.toMatch(/[A-Za-z]{4,}/);
    expect(translate("panchangam.sankrantiTooltip", "kn")).not.toMatch(/[A-Za-z]{4,}/);
    expect(translate("panchangam.sankrantiTooltip", "hi")).not.toMatch(/[A-Za-z]{4,}/);
    expect(translate("nav.print", "en")).not.toBe("Print A4");
  });

  it("meets strict LOC ceilings, zero raw hex colors, zero fetch, and zero any escapes", () => {
    const files: ReadonlyArray<readonly [string, string, number]> = [
      ["masterJyotishPrompt.ts", promptSrc, 200],
      ["PrintReportSheet.tsx", sheetSrc, 150],
      ["ShareActions.tsx", shareSrc, 150],
      ["pdfExport.ts", pdfSrc, 250],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
      ["MilanAndMuhurtaBench.tsx", milanSrc, 150],
      ["print.css", printCss, 250],
    ];
    for (const [name, src, maxLoc] of files) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} has ${lines} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} contains analytics`).not.toMatch(/gtag|posthog|mixpanel|sentry|analytics\./i);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
