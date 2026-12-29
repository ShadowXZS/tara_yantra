/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { loadWasmForTest } from "./loadWasmForTest";
import { translate } from "../i18n/i18n";
import { HouseInspector } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import { computeMemberChart } from "../state/consultationStore";
import type { ChartOutput, Language } from "../types/contracts";
import houseInspectorSrc from "../components/HouseInspector.tsx?raw";
import singleChartSrc from "../components/SingleChartView.tsx?raw";

await loadWasmForTest();

const LOCALES: readonly Language[] = ["en", "kn", "hi"];
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

const SAMPLE_CHART: ChartOutput = computeMemberChart({
  memberId: "p-ai-btn",
  name: "TestNative",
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

function maxFnLines(src: string): number {
  const lines = src.split("\n");
  let best = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^(?:export\s+)?(?:async\s+)?function\s+\w+/.test(lines[i]?.trim() ?? "")) continue;
    let depth = 0; let seen = false;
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

describe("Kundali/Chart single AI Summary button placement", () => {
  it.each(LOCALES)("removes AI Summary button from HouseInspector header in %s while keeping nav, tabs, and details", (lang) => {
    const html = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: lang,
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

    const pillLabel = translate("chartView.aiSummaryPill", lang);
    const headMatch = /<div class="ty-insp-head">([\s\S]*?)<\/div>/.exec(html);
    expect(headMatch).not.toBeNull();
    const headHtml = headMatch?.[1] ?? "";

    expect(headHtml).toContain(translate("chart.houseLabel", lang, { house: 1 }));
    expect(headHtml).not.toContain("<button");
    expect(headHtml).not.toContain(pillLabel);
    expect(html).not.toContain('data-pill="house-ai-summary"');
    expect(html).not.toContain('data-pill="ai-summary"');
    expect(html).toContain('data-ai-inline="hidden"');
    expect(html).toContain("display:none");

    expect(html).toContain(translate("ui.prevHouse", lang));
    expect(html).toContain(translate("ui.selectHouse", lang));
    expect(html).toContain(translate("ui.nextHouse", lang));
    for (const tab of ["summary", "planets", "dasha", "transits"] as const) {
      expect(html).toContain(translate(`inspector.tabs.${tab}`, lang));
    }
  });

  it.each(LOCALES)("keeps exactly one localized >=44px AI Summary button in SingleChartView center bar in %s", (lang) => {
    const viewHtml = renderToStaticMarkup(
      createElement(SingleChartView, {
        chart: SAMPLE_CHART,
        language: lang,
        layout: "south",
        selectedHouseNumber: 1,
        transitDateIso: "2026-12-29",
        onLayoutChange: vi.fn(),
        onSelectHouse: vi.fn(),
      }),
    );
    const inspHtml = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: lang,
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

    const barMatch = /<div class="ty-scv-bar no-print">([\s\S]*?)<\/div>\s*<div class="ty-scv-canvas">/.exec(viewHtml);
    expect(barMatch).not.toBeNull();
    const barHtml = barMatch?.[1] ?? "";
    const pillLabel = translate("chartView.aiSummaryPill", lang);

    expect(barHtml).toContain(translate("chart.northIndian", lang));
    expect(barHtml).toContain(translate("chart.southIndian", lang));
    expect(barHtml).toContain(translate("chartView.modeNatal", lang));
    expect(barHtml).toContain(translate("chartView.modeGochara", lang));
    expect(barHtml).toContain('data-pill="ai-summary"');
    expect(barHtml).toContain("ty-touch-target");
    expect(barHtml).toContain(`>${pillLabel}</button>`);

    const combined = `${viewHtml}${inspHtml}`;
    expect(combined.match(/data-pill="ai-summary"/g) ?? []).toHaveLength(1);
    expect(combined.match(/data-pill="house-ai-summary"/g) ?? []).toHaveLength(0);
    expect(viewHtml).toContain("ty-numeric");

    if (lang === "en") expect(pillLabel).toBe("AI Summary");
    if (lang === "kn") {
      expect(pillLabel).toMatch(KANNADA_RE);
      expect(barHtml).not.toContain("AI Summary");
      expect(inspHtml).not.toContain("AI Summary");
    }
    if (lang === "hi") {
      expect(pillLabel).toMatch(DEVANAGARI_RE);
      expect(barHtml).not.toContain("AI Summary");
      expect(inspHtml).not.toContain("AI Summary");
    }
  });

  it("enforces <= 150 LOC, <= 40 LOC functions, and removes unused onToggleAiSummary from HouseInspector", () => {
    for (const [name, src] of [["HouseInspector.tsx", houseInspectorSrc], ["SingleChartView.tsx", singleChartSrc]] as const) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} has ${lines} LOC`).toBeLessThanOrEqual(150);
      expect(maxFnLines(src), `${name} has function > 40 LOC`).toBeLessThanOrEqual(40);
    }
    expect(houseInspectorSrc).not.toContain("onToggleAiSummary");
    expect(houseInspectorSrc).not.toContain("house-ai-summary");
    expect(singleChartSrc).toContain('data-pill="ai-summary"');
  });
});
