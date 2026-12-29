/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import hiDict from "../i18n/hi.json";
import knDict from "../i18n/kn.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import { HouseInspector } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import { PrintReportSheet } from "../print/PrintReportSheet";
import {
  buildPdfDocument,
  buildUnifiedA4Document,
  resetActiveClinicSnapshot,
} from "../print/pdfExport";
import {
  computeMemberChart,
  deriveDashaCallingCards,
} from "../state/consultationStore";
import { formatDurationCompact } from "../utils/dateFormat";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import type { ClinicLetterheadPrefs } from "../storage/localPrefs";
import type { ChartOutput, Language } from "../types/contracts";
import singleChartSrc from "../components/SingleChartView.tsx?raw";
import houseInspectorSrc from "../components/HouseInspector.tsx?raw";
import houseTabSrc from "../components/inspector/HouseTabContent.tsx?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";
import printSheetSrc from "../print/PrintReportSheet.tsx?raw";
import pdfExportSrc from "../print/pdfExport.ts?raw";
import storeSrc from "../state/consultationStore.ts?raw";
import dateFmtSrc from "../utils/dateFormat.ts?raw";
import { loadWasmForTest } from "./loadWasmForTest";

await loadWasmForTest();

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

const LETTERHEAD: ClinicLetterheadPrefs = {
  clinicName: "Tara Jyotish Clinic",
  titleQualifications: "Jyotish Acharya",
  phoneWhatsapp: "+919845000000",
  addressCity: "Bengaluru",
  emblem: "om",
  logoPath: "/logo.svg",
  updatedAtIso: "2026-12-29T00:00:00.000Z",
};

const SAMPLE_CHART: ChartOutput = computeMemberChart({
  memberId: "p822-client",
  name: "PrivateClient822",
  role: "Father",
  birthDateIso: "1992-07-15",
  tobUnknown: false,
  birthTimeLocal: "06:30:00",
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Uttara Ashadha",
  fallbackRashi: "Capricorn",
}, "en", "Lahiri") as ChartOutput;

function maxFnLines(src: string): number {
  const lines = src.split("\n");
  let best = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^(?:export\s+)?(?:async\s+)?function\s+\w+/.test(lines[i]?.trim() ?? "")) continue;
    let depth = 0;
    let seen = false;
    for (let j = i; j < lines.length; j += 1) {
      for (const ch of lines[j] ?? "") {
        if (ch === "{") { depth += 1; seen = true; }
        else if (ch === "}") depth -= 1;
      }
      if (seen && depth <= 0) { best = Math.max(best, j - i + 1); break; }
    }
  }
  return best;
}

afterEach(() => {
  resetActiveClinicSnapshot();
});

describe("Phase 8.22 — Single Vault Preview & Matching Clinic PDF Export", () => {
  it("removes the duplicate 1:1 Print & PDF Preview wrapper from VaultAndByokPanel", () => {
    const html = renderToStaticMarkup(
      createElement(VaultAndByokPanel, {
        clients: [],
        searchQuery: "",
        offlineSummary: "Local summary ready.",
        byokProvider: "Gemini",
        byokMaskedKey: "",
        byokState: { status: "IDLE" },
        clientJson: { chart: SAMPLE_CHART },
        activeDate: "2026-12-29",
        language: "en",
        onSearchChange: vi.fn(),
        onSaveClient: vi.fn(),
        onResolveDuplicate: vi.fn(),
        onSaveSnapshot: vi.fn(),
        onRestoreSnapshot: vi.fn(),
        onExportFile: vi.fn(),
        onImportFile: vi.fn(),
        onCopyPrompt: vi.fn(),
        onSaveByok: vi.fn(),
        onClearByok: vi.fn(),
      }),
    );

    expect(html).not.toContain('data-a4-canvas="true"');
    expect(html).not.toContain("Print &amp; PDF Preview (1:1)");
    expect(html).toContain('id="byok-settings-panel"');
  });

  it("matches Download PDF output to the visible clinic preview with letterhead/tables and omits QR and unconfigured AI", () => {
    const previewHtml = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "single_kundali",
        language: "en",
        title: "Clinic Kundali",
        letterhead: LETTERHEAD,
        showLetterhead: true,
        onToggleLetterhead: vi.fn(),
        verificationUrl: "https://tarayantra.local/verify",
        chart: SAMPLE_CHART,
        chartLayout: "south",
        aiConfigured: false,
        aiSummary: "Unconfigured secret draft",
      }),
    );

    expect(previewHtml).toContain("Hide Clinic Letterhead");
    expect(previewHtml).not.toContain('data-qr-matrix="deterministic"');
    expect(previewHtml).not.toContain('data-section="pdf-ai-summary"');
    expect(previewHtml).not.toContain("PrivateClient822");

    const doc = buildUnifiedA4Document({
      title: "Clinic Kundali",
      subtitle: "Clinic Kundali",
      language: "en",
      chart: SAMPLE_CHART,
      chartLayout: "south",
      aiConfigured: false,
      lines: [],
    });
    expect(doc.showLetterhead).toBe(true);
    expect(doc.letterhead?.clinicName).toBe("Tara Jyotish Clinic");
    expect(doc.verificationUrl).toBe("https://tarayantra.local/verify");
    expect(doc.aiSummary).toBeNull();
    expect(doc.dossier?.planetaryRows.length).toBe(9);
    expect(doc.dossier?.houseRows.length).toBe(12);

    const pdfBytes = buildPdfDocument({
      title: "Clinic Kundali",
      subtitle: "Clinic Kundali",
      language: "en",
      chart: SAMPLE_CHART,
      chartLayout: "south",
      aiConfigured: false,
      lines: [],
    });
    const pdfText = new TextDecoder().decode(pdfBytes);
    expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
    expect(pdfText).toContain("Tara Jyotish Clinic");
    expect(pdfText).toContain("Planetary");
    expect(pdfText).not.toContain("Unconfigured secret draft");
    expect(pdfText).not.toContain("PrivateClient822");
  });

  it("respects Hide Clinic Letterhead toggle in the synced PDF document", () => {
    renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "single_kundali",
        language: "en",
        title: "Clinic Kundali",
        letterhead: LETTERHEAD,
        showLetterhead: false,
        onToggleLetterhead: vi.fn(),
        verificationUrl: "https://tarayantra.local/verify",
        chart: SAMPLE_CHART,
        chartLayout: "north",
        aiConfigured: false,
      }),
    );

    const doc = buildUnifiedA4Document({
      title: "Clinic Kundali",
      subtitle: "Clinic Kundali",
      language: "en",
      chart: SAMPLE_CHART,
      chartLayout: "north",
      aiConfigured: false,
      lines: [],
    });
    expect(doc.showLetterhead).toBe(false);
    expect(doc.chartLayout).toBe("north");
  });
});

describe("Phase 8.22 — Clean Main Kundali View & Dasha Calling Cards", () => {
  it("removes Calculation Metadata bar from SingleChartView and places Dasha calling cards below Gochara & Dasha Timeline", () => {
    const html = renderToStaticMarkup(
      createElement(SingleChartView, {
        chart: SAMPLE_CHART,
        language: "en",
        layout: "south",
        selectedHouseNumber: 1,
        transitDateIso: "2026-12-29",
        timeline: {
          cursorDateIso: "2026-12-29",
          playback: "PAUSED",
          stepUnit: "day",
          birthDateIso: "1992-07-15",
          moonLongitudeDeg: SAMPLE_CHART.grahas.find((g) => g.graha === "Moon")?.longitudeDeg ?? 270,
          onCursorChange: vi.fn(),
          onStep: vi.fn(),
          onUnitChange: vi.fn(),
          onTogglePlayback: vi.fn(),
          onJumpBoundary: vi.fn(),
        },
        onLayoutChange: vi.fn(),
        onSelectHouse: vi.fn(),
      }),
    );

    expect(html).not.toContain('data-calc-meta-bar="true"');
    expect(html).not.toContain("Calculation Metadata");

    const tlPos = html.indexOf("Gochara &amp; Dasha Timeline");
    const cardsPos = html.indexOf('data-dasha-calling-cards="true"');
    expect(tlPos).toBeGreaterThan(-1);
    expect(cardsPos).toBeGreaterThan(tlPos);
    expect(html).toContain('data-dasha-card="true"');
    expect(html).toContain('data-dasha-selector="true"');
    expect(html).toMatch(/\d{2}\/\d{2}\/\d{4}/);
    expect(html).toContain("Active");
  });

  it("keeps HouseInspector Dasha tab and its dropdown controls intact", () => {
    const html = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: "en",
        selectedHouseNumber: 1,
        selectedGraha: null,
        activeTab: "dasha",
        sheetDetent: "half",
        cursorDateIso: "2026-12-29",
        onSelectHouse: vi.fn(),
        onSelectGraha: vi.fn(),
        onTabChange: vi.fn(),
        onDetentChange: vi.fn(),
      }),
    );

    expect(html).toContain('data-dasha-selector-card="true"');
    expect(html).toContain('id="ty-insp-dasha-sel"');
    expect(html).toContain("Mahadasha (MD)");
    expect(html).toContain("Antardasha (AD)");
    expect(html).toMatch(/\d{2}\/\d{2}\/\d{4}/);
  });

  it("derives deterministic Vimshottari calling cards with DD/MM/YYYY dates and compact duration", () => {
    const cards = deriveDashaCallingCards(SAMPLE_CHART, "Vimshottari", "2026-12-29", "en");
    expect(cards.length).toBeGreaterThanOrEqual(5);
    expect(cards.some((c) => c.isActive)).toBe(true);
    for (const c of cards) {
      expect(c.startDisplay).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect(c.endDisplay).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      expect(c.durationLabel.length).toBeGreaterThan(0);
    }
    expect(formatDurationCompact(365, "en")).toContain("1y");
  });
});

describe("Phase 8.22 — Computed Shadbala Summary (No Pending)", () => {
  it("renders real computed Shadbala summary values from jyotish-core WASM instead of Pending", () => {
    const html = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: "en",
        selectedHouseNumber: 1,
        selectedGraha: null,
        activeTab: "planets",
        sheetDetent: "half",
        cursorDateIso: "2026-12-29",
        onSelectHouse: vi.fn(),
        onSelectGraha: vi.fn(),
        onTabChange: vi.fn(),
        onDetentChange: vi.fn(),
      }),
    );

    const start = html.indexOf('data-disclosure="shadbala-summary"');
    expect(start).toBeGreaterThan(-1);
    const end = html.indexOf("</details>", start);
    const shadbalaHtml = html.slice(start, end);

    expect(shadbalaHtml).not.toContain("Pending");
    expect(shadbalaHtml).toContain("Sun");
    expect(shadbalaHtml).toContain("Jupiter");
    expect(shadbalaHtml).toContain("Saturn");
    expect(shadbalaHtml).toMatch(/\d+\.\d{2}\s*\/\s*\d+\.\d/);
    expect(shadbalaHtml).toContain("Strongest");
  });
});

describe("Phase 8.22 — EN/KN/HI Isolation & Architectural Ceilings", () => {
  it("maintains 100% EN/KN/HI key parity and strict script isolation on Dasha cards and Shadbala summary", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);

    for (const [lang, scriptRe] of [["kn", KANNADA_RE], ["hi", DEVANAGARI_RE]] as const) {
      for (const key of enKeys) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
      }

      const scv = renderToStaticMarkup(
        createElement(SingleChartView, {
          chart: SAMPLE_CHART,
          language: lang as Language,
          layout: "south",
          selectedHouseNumber: 1,
          transitDateIso: "2026-12-29",
          onLayoutChange: vi.fn(),
          onSelectHouse: vi.fn(),
        }),
      );
      expect(scv).toMatch(scriptRe);
      expect(scv).toContain('data-dasha-calling-cards="true"');
      expect(scv).not.toContain("Calculation Metadata");

      const insp = renderToStaticMarkup(
        createElement(HouseInspector, {
          chart: SAMPLE_CHART,
          language: lang as Language,
          selectedHouseNumber: 1,
          selectedGraha: null,
          activeTab: "planets",
          sheetDetent: "half",
          cursorDateIso: "2026-12-29",
          onSelectHouse: vi.fn(),
          onSelectGraha: vi.fn(),
          onTabChange: vi.fn(),
          onDetentChange: vi.fn(),
        }),
      );
      const sStart = insp.indexOf('data-disclosure="shadbala-summary"');
      const sBlock = insp.slice(sStart, insp.indexOf("</details>", sStart));
      expect(sBlock).toMatch(scriptRe);
      expect(sBlock).not.toContain(translate("chartView.pending", lang as Language));
    }
  });

  it("enforces LOC ceilings, <= 40 LOC functions, zero raw hex, and zero fetch calls", () => {
    const targets: ReadonlyArray<readonly [string, string, number]> = [
      ["SingleChartView.tsx", singleChartSrc, 150],
      ["HouseInspector.tsx", houseInspectorSrc, 150],
      ["HouseTabContent.tsx", houseTabSrc, 150],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
      ["PrintReportSheet.tsx", printSheetSrc, 150],
      ["pdfExport.ts", pdfExportSrc, 250],
      ["consultationStore.ts", storeSrc, 250],
      ["dateFormat.ts", dateFmtSrc, 250],
    ];
    for (const [name, src, maxLoc] of targets) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name} has ${loc} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(maxFnLines(src), `${name} has fn > 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name} has raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} has fetch()`).not.toMatch(/\bfetch\s*\(/);
    }
  });
});
