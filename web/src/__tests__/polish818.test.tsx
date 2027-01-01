/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadWasmForTest } from "./loadWasmForTest";
import { HouseInspector, acquireBodyScrollLock } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import { translate } from "../i18n/i18n";
import enBundle from "../i18n/en.json";
import hiBundle from "../i18n/hi.json";
import knBundle from "../i18n/kn.json";
import { PrintReportSheet, computeA4PreviewScale } from "../print/PrintReportSheet";
import {
  A4_LAYOUT_SPEC,
  buildPdfDocument,
  buildReportPdfFile,
  buildUnifiedA4Document,
  shareReportPdfOnWhatsApp,
} from "../print/pdfExport";
import { computeMemberChart } from "../state/consultationStore";
import type { ClinicLetterheadPrefs } from "../storage/localPrefs";
import type { ChartOutput, Language } from "../types/contracts";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import houseInspectorSrc from "../components/HouseInspector.tsx?raw";
import singleChartSrc from "../components/SingleChartView.tsx?raw";
import printSheetSrc from "../print/PrintReportSheet.tsx?raw";
import pdfExportSrc from "../print/pdfExport.ts?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";

await loadWasmForTest();

const LOCALES: readonly Language[] = ["en", "kn", "hi"];
const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

const SAMPLE_CHART: ChartOutput = computeMemberChart({
  memberId: "p-818",
  name: "PrivateName",
  role: "Father",
  birthDateIso: "1991-08-23",
  tobUnknown: false,
  birthTimeLocal: "06:45:00",
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Ashwini",
  fallbackRashi: "Aries",
}, "en", "Lahiri") as ChartOutput;

const SAMPLE_CHART_WITH_GUARDRAIL: ChartOutput = {
  ...SAMPLE_CHART,
  remedyGuardrails: [
    { graha: "Saturn", classification: "FunctionalBenefic", housesRuled: [9, 10], notes: "avoid excessive dusthana gemstones for balance" },
    { graha: "Mars", classification: "Maraka", housesRuled: [2, 7], notes: "prefer calm charity over wearing strong stones" },
  ],
};

const LETTERHEAD: ClinicLetterheadPrefs = {
  clinicName: "Tara Clinic",
  titleQualifications: "Jyotish",
  phoneWhatsapp: "+919845000000",
  addressCity: "Bengaluru",
  emblem: "om",
  logoPath: "/logo.svg",
  updatedAtIso: "2026-12-29T00:00:00.000Z",
};

function flattenKeys(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "string") out[key] = v;
    else if (v && typeof v === "object") Object.assign(out, flattenKeys(v as Record<string, unknown>, key));
  }
  return out;
}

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

function installMockDocumentBody(initialOverflow = "", initialOverscroll = "") {
  const bodyStyle = { overflow: initialOverflow, overscrollBehavior: initialOverscroll };
  const appended: Array<{ download?: string; href?: string; rel?: string; clicked: boolean }> = [];
  const doc = {
    body: {
      style: bodyStyle,
      appendChild(el: { download?: string; href?: string; rel?: string; clicked: boolean }) { appended.push(el); return el; },
      removeChild(el: unknown) { return el; },
    },
    createElement(tag: string) {
      if (tag === "a") {
        const node = { href: "", download: "", rel: "", clicked: false, click() { this.clicked = true; } };
        return node;
      }
      return { width: 0, height: 0, getContext: () => null };
    },
  };
  const origDoc = globalThis.document;
  const origCreateObj = URL.createObjectURL;
  const origRevokeObj = URL.revokeObjectURL;
  const createdUrls: string[] = [];
  Object.defineProperty(globalThis, "document", { value: doc, configurable: true, writable: true });
  URL.createObjectURL = vi.fn(() => { const u = "blob:tara-yantra-test"; createdUrls.push(u); return u; });
  URL.revokeObjectURL = vi.fn();
  return {
    bodyStyle,
    appended,
    createdUrls,
    restore() {
      Object.defineProperty(globalThis, "document", { value: origDoc, configurable: true, writable: true });
      URL.createObjectURL = origCreateObj;
      URL.revokeObjectURL = origRevokeObj;
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("Phase 8.18 — Sticky House Details Tabs & Independent Scroll Body", () => {
  it("renders non-shrinking sticky tab strip and independent overscroll-contained body", () => {
    const html = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: "en",
        selectedHouseNumber: 7,
        selectedGraha: null,
        activeTab: "summary",
        sheetDetent: "half",
        onSelectHouse: vi.fn(),
        onSelectGraha: vi.fn(),
        onTabChange: vi.fn(),
        onDetentChange: vi.fn(),
      }),
    );

    expect(html).toContain('class="ty-insp-tabs shrink-0 no-print"');
    expect(html).toContain("flex-shrink:0");
    expect(html).toContain("position:sticky");
    expect(html).toContain("flex-1 min-h-0 overflow-y-auto overscroll-contain");
    expect(html).toContain("overscroll-behavior:contain");
    expect(html).toContain("overflow:hidden");
    expect(html).toContain("ty-touch-target");
    expect(html).toContain("ty-numeric");
    for (const tab of ["Summary", "Planets", "Dasha", "Transits"]) {
      expect(html).toContain(tab);
    }
  });
});

describe("Phase 8.18 — Mobile Tap-to-Focus & Deterministic Body Scroll Lock", () => {
  it("renders mobile focus toggle, close button, and backdrop while keeping desktop header clean", () => {
    const mobClosed = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: "en",
        selectedHouseNumber: 1,
        selectedGraha: null,
        activeTab: "summary",
        sheetDetent: "peek",
        viewportMode: "mobile",
        onSelectHouse: vi.fn(),
        onSelectGraha: vi.fn(),
        onTabChange: vi.fn(),
        onDetentChange: vi.fn(),
      }),
    );
    expect(mobClosed).toContain('data-focus-mode="inactive"');
    expect(mobClosed).toContain('data-mobile-focus-toggle="true"');
    expect(mobClosed).toContain(translate("inspector.focusDetails", "en"));
    expect(mobClosed).not.toContain('data-focus-backdrop="true"');

    const mobFocused = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: "en",
        selectedHouseNumber: 1,
        selectedGraha: null,
        activeTab: "planets",
        sheetDetent: "full",
        viewportMode: "mobile",
        onSelectHouse: vi.fn(),
        onSelectGraha: vi.fn(),
        onTabChange: vi.fn(),
        onDetentChange: vi.fn(),
      }),
    );
    expect(mobFocused).toContain('data-focus-mode="active"');
    expect(mobFocused).toContain('data-focus-backdrop="true"');
    expect(mobFocused).toContain('role="dialog"');
    expect(mobFocused).toContain('aria-modal="true"');
    expect(mobFocused).toContain(translate("inspector.closeFocus", "en"));

    const desktopHtml = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: "en",
        selectedHouseNumber: 1,
        selectedGraha: null,
        activeTab: "summary",
        sheetDetent: "half",
        viewportMode: "desktop",
        onSelectHouse: vi.fn(),
        onSelectGraha: vi.fn(),
        onTabChange: vi.fn(),
        onDetentChange: vi.fn(),
      }),
    );
    const headMatch = /<div class="ty-insp-head[^"]*">([\s\S]*?)<\/div>/.exec(desktopHtml);
    expect(headMatch?.[1] ?? "").not.toContain("<button");
    expect(desktopHtml).not.toContain('data-focus-backdrop="true"');
  });

  it("locks document.body scroll deterministically and restores on close/unmount with idempotent ref-counting", () => {
    const mock = installMockDocumentBody("auto", "auto");
    try {
      const releaseA = acquireBodyScrollLock();
      expect(mock.bodyStyle.overflow).toBe("hidden");
      expect(mock.bodyStyle.overscrollBehavior).toBe("none");

      const releaseB = acquireBodyScrollLock();
      expect(mock.bodyStyle.overflow).toBe("hidden");

      // Idempotent double-release must not drop ref-count below B's lock.
      releaseA();
      releaseA();
      expect(mock.bodyStyle.overflow).toBe("hidden");

      // Closing last lock restores original body styles exactly.
      releaseB();
      expect(mock.bodyStyle.overflow).toBe("auto");
      expect(mock.bodyStyle.overscrollBehavior).toBe("auto");
    } finally {
      mock.restore();
    }
  });

  it("supports mobile house focus callback wiring in SingleChartView", () => {
    const onRequestMobileFocus = vi.fn();
    const html = renderToStaticMarkup(
      createElement(SingleChartView, {
        chart: SAMPLE_CHART,
        language: "en",
        layout: "south",
        selectedHouseNumber: 4,
        viewportMode: "mobile",
        onRequestMobileFocus,
        onLayoutChange: vi.fn(),
        onSelectHouse: vi.fn(),
      }),
    );
    expect(html).toContain('data-mobile-focus-ready="true"');
  });
});

describe("Phase 8.18 — 1:1 Light-Mode A4 Preview vs. Downloaded PDF", () => {
  it("builds preview and PDF from the exact same light-mode A4 source with Title Case Remedy Guardrail and AI omission", () => {
    const unconfDoc = buildUnifiedA4Document({
      title: "Client Dossier",
      subtitle: "Clinic Kundali",
      language: "en",
      preset: "single_kundali",
      chart: SAMPLE_CHART_WITH_GUARDRAIL,
      chartLayout: "south",
      aiConfigured: false,
      aiSummary: "Should not appear when unconfigured",
      lines: [],
    });
    expect(unconfDoc.theme).toBe("light");
    expect(unconfDoc.spec).toEqual(A4_LAYOUT_SPEC);
    expect(unconfDoc.aiSummary).toBeNull();
    expect(unconfDoc.dossier?.remedyNote).toContain("Remedy:");
    expect(unconfDoc.dossier?.remedyNote).not.toContain("Remedy Guardrail");
    expect(unconfDoc.dossier?.remedyNote).toContain("Functional Benefic");
    expect(unconfDoc.dossier?.remedyNote).toContain("Maraka");
    expect(unconfDoc.dossier?.remedyNote).not.toMatch(/FunctionalBenefic|functional benefic/);

    const previewHtml = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "single_kundali",
        language: "en",
        title: "Client Dossier",
        letterhead: LETTERHEAD,
        showLetterhead: true,
        fitToContainer: true,
        previewScale: 0.5,
        verificationUrl: "https://tarayantra.local",
        chart: SAMPLE_CHART_WITH_GUARDRAIL,
        chartLayout: "south",
        aiConfigured: false,
        aiSummary: "Should not appear when unconfigured",
      }),
    );
    expect(previewHtml).toContain('data-theme="light"');
    expect(previewHtml).toContain('data-a4-canvas="true"');
    expect(previewHtml).toContain("data-a4-source=\"unified\"");
    expect(previewHtml).toContain("scale(0.5)");
    expect(previewHtml).toContain("Functional Benefic");
    expect(previewHtml).not.toContain('data-section="pdf-ai-summary"');
    expect(previewHtml).not.toContain("Should not appear when unconfigured");

    const pdfBytes = buildPdfDocument({
      title: "Client Dossier",
      subtitle: "Clinic Kundali",
      language: "en",
      preset: "single_kundali",
      chart: SAMPLE_CHART_WITH_GUARDRAIL,
      chartLayout: "south",
      aiConfigured: false,
      aiSummary: "Should not appear when unconfigured",
      lines: [],
    });
    const pdfText = new TextDecoder().decode(pdfBytes);
    expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
    expect(pdfText).toContain("Functional Benefic");
    expect(pdfText).not.toContain("Should not appear when unconfigured");
    expect(pdfText).not.toContain("API key not configured");

    expect(computeA4PreviewScale(397)).toBeCloseTo(0.5, 2);
    expect(computeA4PreviewScale(1200)).toBe(1);
    expect(computeA4PreviewScale(120)).toBe(0.25);
  });
});

describe("Phase 8.18 — WhatsApp PDF File Sharing & Fallback Download", () => {
  it("creates an application/pdf File and calls navigator.share when file sharing is supported", async () => {
    const payload = {
      title: "Raghavendra Kundali",
      subtitle: "Clinic Kundali",
      language: "en" as const,
      chart: SAMPLE_CHART,
      lines: ["Summary"],
    };
    const builtFile = buildReportPdfFile(payload);
    expect(builtFile).toBeInstanceOf(File);
    expect(builtFile.type).toBe("application/pdf");
    expect(builtFile.name).toBe("raghavendra-kundali.pdf");
    expect(builtFile.size).toBeGreaterThan(100);

    const canShare = vi.fn(({ files }: ShareData) => Array.isArray(files) && files.length === 1 && files[0]?.type === "application/pdf");
    const share = vi.fn<(data: ShareData) => Promise<void>>(async () => undefined);
    const res = await shareReportPdfOnWhatsApp(payload, { canShare, share });
    expect(canShare).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledTimes(1);
    const callArg = share.mock.calls[0]?.[0];
    expect(callArg?.title).toBe("Raghavendra Kundali");
    expect(callArg?.files?.[0]?.type).toBe("application/pdf");
    expect(res.mode).toBe("shared");
    expect(res.messageKey).toBe("print.whatsappSharedPdf");
  });

  it.each(LOCALES)("falls back to direct PDF download and localized attach notice in %s when file share is unsupported", async (lang) => {
    vi.useFakeTimers();
    const mock = installMockDocumentBody();
    try {
      const res = await shareReportPdfOnWhatsApp(
        { title: "Clinic Report", subtitle: "Single Kundali", language: lang, chart: SAMPLE_CHART, lines: ["Note"] },
        { canShare: () => false, share: vi.fn() },
      );
      expect(res.mode).toBe("downloaded");
      expect(res.messageKey).toBe("print.whatsappAttachFallback");
      expect(mock.appended).toHaveLength(1);
      expect(mock.appended[0]?.clicked).toBe(true);
      expect(mock.appended[0]?.download).toBe("clinic-report.pdf");
      const msg = translate(res.messageKey, lang);
      expect(msg).toContain("PDF");
      expect(msg).toContain("WhatsApp");
      if (lang === "kn") expect(KANNADA_RE.test(msg)).toBe(true);
      if (lang === "hi") expect(DEVANAGARI_RE.test(msg)).toBe(true);
    } finally {
      mock.restore();
    }
  });

  it("omits duplicate A4 preview inside VaultAndByokPanel while keeping clinic preview and share flow clean", () => {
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
    expect(html).toContain('id="byok-settings-panel"');
    expect(html).not.toContain("https://wa.me/");
    expect(html).not.toContain('data-section="pdf-ai-summary"');

    const previewHtml = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "single_kundali",
        language: "en",
        title: "Clinic Report",
        letterhead: LETTERHEAD,
        showLetterhead: true,
        verificationUrl: "https://tarayantra.local",
        chart: SAMPLE_CHART,
        chartLayout: "south",
      }),
    );
    expect(previewHtml).toContain('data-a4-canvas="true"');
    expect(previewHtml).toContain('data-theme="light"');
    expect(previewHtml).not.toContain('data-section="pdf-ai-summary"');
  });
});

describe("Phase 8.18 — i18n Parity & Architectural Invariants", () => {
  it("maintains 100% EN/KN/HI key parity and strict script isolation with zero unexpected Latin tokens", () => {
    const enKeys = flattenKeys(enBundle as Record<string, unknown>);
    const knKeys = flattenKeys(knBundle as Record<string, unknown>);
    const hiKeys = flattenKeys(hiBundle as Record<string, unknown>);
    expect(Object.keys(knKeys).sort()).toEqual(Object.keys(enKeys).sort());
    expect(Object.keys(hiKeys).sort()).toEqual(Object.keys(enKeys).sort());
    for (const [lang, bundle] of [["kn", knKeys], ["hi", hiKeys]] as const) {
      for (const [key, val] of Object.entries(bundle)) {
        const cleaned = val.replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (cleaned.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked Latin: ${leaks.join(", ")} in "${val}"`).toEqual([]);
      }
    }
  });

  it("enforces LOC ceilings, <= 40 LOC functions, zero raw hex, and zero fetch calls across edited modules", () => {
    const files: ReadonlyArray<readonly [string, string, number]> = [
      ["HouseInspector.tsx", houseInspectorSrc, 150],
      ["SingleChartView.tsx", singleChartSrc, 150],
      ["PrintReportSheet.tsx", printSheetSrc, 150],
      ["pdfExport.ts", pdfExportSrc, 250],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
    ];
    for (const [name, src, maxLoc] of files) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name} has ${loc} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(maxFnLines(src), `${name} has function > 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
    }
  });
});
