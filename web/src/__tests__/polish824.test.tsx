/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { HouseInspector, acquireBodyScrollLock } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import enDict from "../i18n/en.json";
import hiDict from "../i18n/hi.json";
import knDict from "../i18n/kn.json";
import { flattenTranslationKeys, getRelationLabel, translate } from "../i18n/i18n";
import { KutumbaPage } from "../pages/KutumbaPage";
import { MilanPage } from "../pages/MilanPage";
import { PrintReportSheet } from "../print/PrintReportSheet";
import { buildPdfDocument, buildUnifiedA4Document, resetActiveClinicSnapshot } from "../print/pdfExport";
import { computeMemberChart, createConsultationStore, createInitialConsultationState, type KutumbaMemberRecord } from "../state/consultationStore";
import { getClinicLetterhead } from "../storage/localPrefs";
import { IMMEDIATE_RELATIONS, type ChartOutput, type Language } from "../types/contracts";
import { PrashnaAndRectifyBench } from "../workbenches/PrashnaAndRectifyBench";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import indexHtmlSrc from "../../index.html?raw";
import appSrc from "../App.tsx?raw";
import singleChartSrc from "../components/SingleChartView.tsx?raw";
import houseInspectorSrc from "../components/HouseInspector.tsx?raw";
import houseTabSrc from "../components/inspector/HouseTabContent.tsx?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";
import prashnaSrc from "../workbenches/PrashnaAndRectifyBench.tsx?raw";
import printSheetSrc from "../print/PrintReportSheet.tsx?raw";
import pdfExportSrc from "../print/pdfExport.ts?raw";
import storeSrc from "../state/consultationStore.ts?raw";
import kutumbaSrc from "../pages/KutumbaPage.tsx?raw";
import milanSrc from "../pages/MilanPage.tsx?raw";
import { loadWasmForTest } from "./loadWasmForTest";

await loadWasmForTest();

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const noop = () => undefined;

const SAMPLE_MEMBER: KutumbaMemberRecord = {
  memberId: "p824-client",
  name: "PrivateName824",
  role: "Husband",
  birthDateIso: "1992-07-15",
  tobUnknown: false,
  birthTimeLocal: "06:30:00",
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Uttara Ashadha",
  fallbackRashi: "Capricorn",
};

const SAMPLE_CHART: ChartOutput = computeMemberChart(SAMPLE_MEMBER, "en", "Lahiri") as ChartOutput;

const LETTERHEAD = {
  ...getClinicLetterhead(null),
  clinicName: "Tara Jyotish Clinic",
  titleQualifications: "Jyotish Acharya",
  phoneWhatsapp: "+919845000000",
  addressCity: "Bengaluru",
};

function makeStoreWithChart(language: Language = "en") {
  const store = createConsultationStore(createInitialConsultationState("2026-12-29"), null);
  store.dispatch({ type: "SET_LANGUAGE", language });
  store.dispatch({
    type: "COMPLETE_ONBOARDING",
    profile: {
      fullName: "PrivateName824",
      gender: "Male",
      birthDateIso: "1992-07-15",
      birthTimeLocal: "06:30:00",
      birthTimeApproximate: false,
      placeLabel: "Bengaluru",
      latitudeDeg: 12.9716,
      longitudeDeg: 77.5946,
      timezoneOffsetMinutes: 330,
      tzRuleNote: "IST",
      locationSource: "offline",
    },
  });
  store.dispatch({ type: "CHART_START", progress: "Calculating", startedAtMs: 1 });
  store.dispatch({ type: "CHART_SUCCESS", data: SAMPLE_CHART, completedAtMs: 2 });
  return store;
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

afterEach(() => {
  resetActiveClinicSnapshot();
});

describe("Phase 8.24 — Mobile 1:1 Scale & Header/Body Alignment", () => {
  it("keeps 1:1 viewport initial-scale without blocking accessibility zoom", () => {
    expect(indexHtmlSrc).toContain('name="viewport"');
    expect(indexHtmlSrc).toContain("width=device-width, initial-scale=1.0");
    expect(indexHtmlSrc).not.toMatch(/user-scalable\s*=\s*no/i);
    expect(indexHtmlSrc).not.toMatch(/maximum-scale\s*=\s*1(\.0)?\b/i);
  });

  it("enforces border-box reset, aligned mobile/desktop gutters, and anti-zoom mobile inputs in App", () => {
    const html = renderToStaticMarkup(createElement(App, { store: makeStoreWithChart("en"), viewportMode: "mobile" }));
    expect(html).toContain("box-sizing:border-box");
    expect(html).toMatch(/\.ty-main\{[^}]*box-sizing:border-box/);
    expect(html).toMatch(/html,body\{[^}]*margin:0/);
    expect(html).toMatch(/overflow-x:clip/);
    expect(html).toContain("@media (max-width:767px){.ty-main{padding:var(--space-3)}input,select,textarea{font-size:var(--text-h3)}}");
  });

  it("keeps body scroll lock idempotent and cleanly restored", () => {
    const unlock = acquireBodyScrollLock();
    expect(typeof unlock).toBe("function");
    unlock();
    unlock();
  });
});

describe("Phase 8.24 — Tablet Portrait Non-Overlapping Layout & Rotation", () => {
  it("renders HouseDetails stacked in document flow on tablet-portrait without overlapping center chart", () => {
    const html = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: "en",
        selectedHouseNumber: 1,
        selectedGraha: null,
        activeTab: "summary",
        sheetDetent: "full",
        viewportMode: "tablet-portrait",
        cursorDateIso: "2026-12-29",
        onSelectHouse: noop,
        onSelectGraha: noop,
        onTabChange: noop,
        onDetentChange: noop,
      }),
    );

    expect(html).toContain('data-layout="tablet-portrait-stack"');
    expect(html).not.toContain('data-focus-backdrop="true"');
    expect(html).not.toContain('aria-modal="true"');
    expect(html).toMatch(/orientation:portrait/);
    expect(html).toMatch(/position:static;width:100%;min-width:0;max-height:none/);
  });

  it("keeps App grid single-column on tablet portrait and side-by-side only on landscape/desktop", () => {
    const html = renderToStaticMarkup(createElement(App, { store: makeStoreWithChart("en"), viewportMode: "tablet-portrait" }));
    expect(html).toContain('data-layout="tablet-portrait-stack"');
    expect(html).toContain('data-viewport-mode="tablet-portrait"');
    expect(html).toMatch(/orientation:portrait/);
    expect(html).toMatch(/orientation:landscape/);
    expect(html).toContain("minmax(296px,340px)");
  });
});

describe("Phase 8.24 — Tablet Landscape House Details Wrapping & Density", () => {
  it("prevents squished subtext in Summary and Planets tabs with min-width:0, flex-wrap, and break-word wrapping", () => {
    for (const tab of ["summary", "planets"] as const) {
      const html = renderToStaticMarkup(
        createElement(HouseInspector, {
          chart: SAMPLE_CHART,
          language: "en",
          selectedHouseNumber: SAMPLE_CHART.grahas[0]?.houseNumber ?? 1,
          selectedGraha: null,
          activeTab: tab,
          sheetDetent: "half",
          viewportMode: "desktop",
          cursorDateIso: "2026-12-29",
          onSelectHouse: noop,
          onSelectGraha: noop,
          onTabChange: noop,
          onDetentChange: noop,
        }),
      );

      expect(html).toContain("min-width:0");
      expect(html).toContain("overflow-wrap:anywhere");
      expect(html).toContain("word-break:break-word");
      expect(html).toContain("white-space:normal");
      expect(html).toContain("ty-insp-planet");
      expect(html).toContain("flex-wrap:wrap");
      expect(html.replace(/&gt;/g, ">")).toContain(".ty-insp-body>*{flex:0 0 auto;min-width:0;max-width:100%}");
      expect(html).toContain("flex:0 0 auto;height:auto;overflow:visible");
      expect(html).toContain("flex-1 min-h-0 overflow-y-auto overscroll-contain");
      expect(html).toContain(`data-inspector-panel="${tab}"`);
    }

    const crowdedChart: ChartOutput = {
      ...SAMPLE_CHART,
      grahas: [
        ...SAMPLE_CHART.grahas.slice(0, 3).map((g, i) => ({ ...g, houseNumber: 1, signIndex: SAMPLE_CHART.grahas[0]?.signIndex ?? 0, degreeInSign: 3.1 + i * 2.4 })),
        ...SAMPLE_CHART.grahas.slice(3),
      ],
    };
    for (const tab of ["summary", "planets", "dasha", "transits"] as const) {
      const multiHtml = renderToStaticMarkup(
        createElement(HouseInspector, {
          chart: crowdedChart,
          language: "en",
          selectedHouseNumber: 1,
          selectedGraha: null,
          activeTab: tab,
          sheetDetent: "half",
          viewportMode: "desktop",
          cursorDateIso: "2026-12-29",
          onSelectHouse: noop,
          onSelectGraha: noop,
          onTabChange: noop,
          onDetentChange: noop,
        }),
      );
      expect(multiHtml).toContain(`data-inspector-panel="${tab}"`);
      expect(multiHtml).toContain('tabindex="0"');
      if (tab === "summary" || tab === "planets") {
        expect(multiHtml.match(/class="ty-touch-target ty-insp-btn ty-insp-planet ty-card-lift"/g)?.length).toBeGreaterThanOrEqual(2);
        expect(multiHtml).toContain("Note:");
      }
    }

    const vaultHtml = renderToStaticMarkup(createElement(App, { store: makeStoreWithChart("en"), initialPage: "vault", viewportMode: "desktop" }));
    expect(vaultHtml).toContain("Clinic Kundali");
    expect(vaultHtml).toContain("Match Sheet");
    expect(vaultHtml).toContain("Muhurta Slip");
    expect(vaultHtml).not.toContain("Kutumba 2-Page");
    expect(vaultHtml).not.toContain("kutumba_summary");

    const planetsHtml = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: "en",
        selectedHouseNumber: 1,
        selectedGraha: null,
        activeTab: "planets",
        sheetDetent: "half",
        cursorDateIso: "2026-12-29",
        onSelectHouse: noop,
        onSelectGraha: noop,
        onTabChange: noop,
        onDetentChange: noop,
      }),
    );
    const sStart = planetsHtml.indexOf('data-disclosure="shadbala-summary"');
    const shadbala = planetsHtml.slice(sStart, planetsHtml.indexOf("</details>", sStart));
    expect(shadbala).not.toContain("Pending");
    expect(shadbala).toMatch(/\d+\.\d{2}\s*\/\s*\d+\.\d/);
    expect(planetsHtml).toContain('data-disclosure="varga-placements"');
  });
});

describe("Phase 8.24 — Center Dasha Calling Cards Below Timeline in Live App", () => {
  it("renders Dasha calling cards BELOW Gochara & Dasha Timeline inside App with no Calculation Metadata bar", () => {
    const html = renderToStaticMarkup(createElement(App, { store: makeStoreWithChart("en"), viewportMode: "desktop" }));

    expect(html).not.toContain('data-calc-meta-bar="true"');
    expect(html).not.toContain("Calculation Metadata");

    const tlPos = html.indexOf("Gochara &amp; Dasha Timeline");
    const cardsPos = html.indexOf('data-dasha-calling-cards="true"');
    expect(tlPos).toBeGreaterThan(-1);
    expect(cardsPos).toBeGreaterThan(tlPos);
    expect(html).toContain('data-dasha-card="true"');
    expect(html).toMatch(/\d{2}\/\d{2}\/\d{4}/);
    expect(html).toContain("Active");
  });

  it("keeps House Details Dasha tab dropdown controls intact", () => {
    const html = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: "en",
        selectedHouseNumber: 1,
        selectedGraha: null,
        activeTab: "dasha",
        sheetDetent: "half",
        cursorDateIso: "2026-12-29",
        onSelectHouse: noop,
        onSelectGraha: noop,
        onTabChange: noop,
        onDetentChange: noop,
      }),
    );
    expect(html).toContain('id="ty-insp-dasha-sel"');
    expect(html).toContain('data-dasha-selector-card="true"');
    expect(html).toContain("Mahadasha (MD)");
  });
});

describe("Phase 8.24 — Single QR-Free Vault Preview & Matching PDF Export (Zero Personal Names)", () => {
  it("renders exactly one QR-free clinic preview in App Vault & Export without personal names or duplicate wrapper", () => {
    const html = renderToStaticMarkup(
      createElement(App, { store: makeStoreWithChart("en"), initialPage: "vault", viewportMode: "desktop" }),
    );
    const previewCount = (html.match(/data-a4-canvas="true"/g) ?? []).length;
    expect(previewCount).toBe(1);
    expect(html).not.toContain("Print &amp; PDF Preview (1:1)");
    expect(html).not.toContain("data-qr-matrix");
    expect(html).not.toContain("ty-print-qr");
    expect(html).not.toContain("Verification QR code");
    expect(html).not.toContain('data-section="pdf-ai-summary"');
    expect(html).toContain("Share on WhatsApp");
    expect(html).toContain("Download PDF");

    // Zero personal names in exported clinic preview title / PDF text.
    const sheetMatch = html.match(/<article[^>]*data-a4-canvas="true"[\s\S]*?<\/article>/);
    expect(sheetMatch?.[0] ?? "").not.toContain("PrivateName824");
  });

  it("matches Download PDF preset output 1:1 without QR codes or unconfigured AI summaries", () => {
    renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "vivaha_milan",
        language: "en",
        title: "Match Sheet",
        letterhead: LETTERHEAD,
        showLetterhead: true,
        verificationUrl: "https://tarayantra.local",
        chart: SAMPLE_CHART,
        chartLayout: "north",
        aiConfigured: false,
        aiSummary: "Should never leak",
      }),
    );
    const doc = buildUnifiedA4Document({
      title: "Match Sheet",
      subtitle: "Match Sheet",
      language: "en",
      chart: SAMPLE_CHART,
      aiConfigured: false,
      lines: [],
    });
    expect(doc.preset).toBe("vivaha_milan");
    expect(doc.chartLayout).toBe("north");
    expect(doc.aiSummary).toBeNull();

    const pdfText = new TextDecoder().decode(
      buildPdfDocument({
        title: "Match Sheet",
        subtitle: "Match Sheet",
        language: "en",
        chart: SAMPLE_CHART,
        aiConfigured: false,
        lines: [],
      }),
    );
    expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
    expect(pdfText).not.toContain("Should never leak");
    expect(pdfText).not.toContain("Planetary Table");
    expect(pdfText).not.toContain("PrivateName824");
  });

  it("removes duplicate preview from VaultAndByokPanel and keeps mobile-safe inputs", () => {
    const html = renderToStaticMarkup(
      createElement(VaultAndByokPanel, {
        clients: [],
        searchQuery: "",
        offlineSummary: "Local rule summary ready.",
        byokProvider: "Gemini",
        byokMaskedKey: "",
        byokState: { status: "IDLE" },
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
    expect(html).toContain("min(180px,100%)");
  });
});

describe("Phase 8.24 — Consultation Flow, Copy Guardrails, i18n Isolation & LOC Audit", () => {
  it("preserves ABCD = Significators, Remedy Guardrail Lords casing, Husband/Brother roles, and Milan/Kutumba rendering", () => {
    expect(IMMEDIATE_RELATIONS).toContain("Husband");
    expect(IMMEDIATE_RELATIONS).toContain("Brother");
    expect(enDict.ui.pdfRemedyDefault).toContain("Maraka, Badhaka, or Dusthana Lords");

    const prashnaHtml = renderToStaticMarkup(
      createElement(PrashnaAndRectifyBench, {
        language: "en",
        horaryScheme: "Kp249",
        horarySeed: 108,
        queryHouse: 7,
        significatorFilter: "all",
        arudhaSignLabel: "Pisces",
        applyingAspect: "Itthasala · Moon → Jupiter",
        rpFlags: [{ graha: "Jupiter", inRulingPlanets: true, inAbcd: true, abcdGrades: ["A", "B"] }],
        rectifyScanMs: null,
        rectifyOffsetSec: 0,
        candidates: [],
        selectedGraha: "Mars",
        remedyClass: "Maraka",
        housesRuled: [2, 7],
        requestedRemedyKind: "StrengtheningRatna",
        onHoraryChange: noop,
        onFilterChange: noop,
        onNudge: noop,
        onRunBacktest: noop,
        onRemedyChange: noop,
      }),
    );
    expect(prashnaHtml).toContain("ABCD = Significators");

    const kutumbaHtml = renderToStaticMarkup(
      createElement(KutumbaPage, {
        members: [SAMPLE_MEMBER],
        edges: [],
        cursorDateIso: "2026-12-29",
        language: "en",
        playback: "PAUSED",
        stepUnit: "month",
        onAddMember: noop,
        onDeleteMember: noop,
        onCursorChange: noop,
        onStep: noop,
        onUnitChange: noop,
        onTogglePlayback: noop,
        onJumpBoundary: noop,
      }),
    );
    expect(kutumbaHtml).toContain(getRelationLabel("Husband", "en"));
    expect(kutumbaHtml).toContain(getRelationLabel("Brother", "en"));
    expect(kutumbaHtml).toContain("min(148px,100%)");

    const milanHtml = renderToStaticMarkup(
      createElement(MilanPage, {
        language: "en",
        primary: {
          id: "primary", name: "Primary", gender: "Male", birthDateIso: "1992-07-15",
          birthTimeLocal: "06:30:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716,
          longitudeDeg: 77.5946, timezoneOffsetMinutes: 330, moonSignIndex: 9,
          moonNakshatraIndex: 20, moonPada: 2, marsHouse: 1,
        },
      }),
    );
    expect(milanHtml).toContain("Marriage Match (Vivaha Milan)");
    expect(milanHtml).toContain("overflow-wrap:break-word");
  });

  it("maintains 100% EN/KN/HI parity with zero script/language bleed across Dasha cards and Vault", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    for (const [lang, scriptRe] of [["kn", KANNADA_RE], ["hi", DEVANAGARI_RE]] as const) {
      for (const key of enKeys) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked`).toEqual([]);
        expect(lang === "kn" ? DEVANAGARI_RE.test(val) : KANNADA_RE.test(val), `${lang}.${key} cross-script`).toBe(false);
      }
      const scv = renderToStaticMarkup(
        createElement(SingleChartView, {
          chart: SAMPLE_CHART,
          language: lang,
          layout: "south",
          selectedHouseNumber: 1,
          transitDateIso: "2026-12-29",
          onLayoutChange: noop,
          onSelectHouse: noop,
        }),
      );
      expect(scv).toMatch(scriptRe);
      expect(scv).toContain('data-dasha-calling-cards="true"');
    }
  });

  it("enforces strict LOC ceilings (<= 150 UI, <= 250 store/export) and <= 40 LOC functions", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["App.tsx", appSrc, 150],
      ["SingleChartView.tsx", singleChartSrc, 150],
      ["HouseInspector.tsx", houseInspectorSrc, 150],
      ["HouseTabContent.tsx", houseTabSrc, 150],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
      ["PrashnaAndRectifyBench.tsx", prashnaSrc, 150],
      ["PrintReportSheet.tsx", printSheetSrc, 150],
      ["pdfExport.ts", pdfExportSrc, 250],
      ["consultationStore.ts", storeSrc, 250],
      ["KutumbaPage.tsx", kutumbaSrc, 150],
      ["MilanPage.tsx", milanSrc, 150],
    ];
    for (const [name, src, limit] of checks) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name}: ${loc} > ${limit}`).toBeLessThanOrEqual(limit);
      expect(maxFnLines(src), `${name}: fn > 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name} raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });
});
