/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import hiDict from "../i18n/hi.json";
import knDict from "../i18n/kn.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import { AshtakavargaPanel } from "../components/kundali/AshtakavargaPanel";
import { CollisionRadarStrip } from "../components/kundali/CollisionRadarStrip";
import { MultiDashaMatrix } from "../components/kundali/MultiDashaMatrix";
import { KundaliDiagnosticsSection } from "../components/kundali/KundaliDiagnosticsSection";
import { SingleChartView } from "../components/SingleChartView";
import { computeMemberChart } from "../state/consultationStore";
import type { ChartOutput, Language } from "../types/contracts";
import { MAX_TIMELINE_ISO_DATE } from "../utils/dateFormat";
import { loadWasmForTest, readTextForTest } from "./loadWasmForTest";
import avSrc from "../components/kundali/AshtakavargaPanel.tsx?raw";
import radarSrc from "../components/kundali/CollisionRadarStrip.tsx?raw";
import dashaSrc from "../components/kundali/MultiDashaMatrix.tsx?raw";
import diagSrc from "../components/kundali/KundaliDiagnosticsSection.tsx?raw";
import scvSrc from "../components/SingleChartView.tsx?raw";

const diagCss = await readTextForTest("../styles/kundaliDiagnostics.css");
const tokensCss = await readTextForTest("../styles/tokens.css");

await loadWasmForTest();

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const ISO_DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/;

const BASE_CHART: ChartOutput = computeMemberChart({
  memberId: "kd-primary",
  name: "TestNative",
  role: "Father",
  birthDateIso: "1992-05-14",
  tobUnknown: false,
  birthTimeLocal: "06:30:00",
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Rohini",
  fallbackRashi: "Taurus",
}, "en", "Lahiri") as ChartOutput;

const UNKNOWN_TOB_CHART: ChartOutput = {
  ...BASE_CHART,
  input: { ...BASE_CHART.input, birthTimeApproximate: true },
  badge: { ...BASE_CHART.badge, birthTimeApproximate: true },
};

const INCOMPLETE_CHART: ChartOutput = {
  ...BASE_CHART,
  grahas: BASE_CHART.grahas.slice(0, 3),
};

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

describe("AshtakavargaPanel (BAV, SAV & 3°45' Kakshya)", () => {
  it("renders per-planet BAV rows, grand total 337, SAV 28+ benchmark, and Kakshya at targetDate with tabular-nums", () => {
    const html = renderToStaticMarkup(
      createElement(AshtakavargaPanel, {
        chart: BASE_CHART,
        language: "en",
        targetDateIso: "2027-03-15",
      }),
    );
    expect(html).toContain('data-ashtakavarga-panel="true"');
    expect(html).toContain('data-status="SUCCESS"');
    expect(html).toContain("ty-numeric");
    expect(html.replace(/&#x27;/g, "'")).toContain("3°45'");
    expect(html).toContain("337");
    expect(html).toContain("15/03/2027");
    expect(html).not.toMatch(ISO_DATE_RE);
    for (const code of ["Su", "Mo", "Ma", "Me", "Ju", "Ve", "Sa"]) {
      expect(html).toContain(`data-bav-row="${code}"`);
    }
    expect(html).toContain('data-sav-strong="true"');
    expect(html).toContain("28+");
    expect(html).toContain('data-kakshya-strip="true"');
    expect(html).toContain("Kakshya");
  });

  it("handles unknown TOB without fabricating Lagna houses and fails cleanly on incomplete grahas", () => {
    const unk = renderToStaticMarkup(
      createElement(AshtakavargaPanel, { chart: UNKNOWN_TOB_CHART, language: "en", targetDateIso: "2027-03-15" }),
    );
    expect(unk).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(unk).not.toContain("data-house-col=");

    const inc = renderToStaticMarkup(
      createElement(AshtakavargaPanel, { chart: INCOMPLETE_CHART, language: "en", targetDateIso: "2027-03-15" }),
    );
    expect(inc).toContain('data-status="FAILURE"');
    expect(inc).toContain('role="alert"');
  });
});

describe("CollisionRadarStrip (<= 2040-12-31)", () => {
  it("surfaces upcoming MD/AD transitions, Saturn/Jupiter ingresses, stations, and Kakshya/SAV drops in DD/MM/YYYY", () => {
    const html = renderToStaticMarkup(
      createElement(CollisionRadarStrip, {
        chart: BASE_CHART,
        language: "en",
        targetDateIso: "2026-06-01",
        onSelectDate: vi.fn(),
      }),
    );
    expect(html).toContain('data-collision-radar="true"');
    expect(html).toContain('data-max-date="31/12/2040"');
    expect(html).toContain("ty-numeric");
    expect(html).toMatch(/\d{2}\/\d{2}\/\d{4}/);
    expect(html).not.toMatch(ISO_DATE_RE);
    expect(html).toContain("Saturn");
    expect(html).toContain("Jupiter");
    expect(html).toMatch(/Retrograde|Direct/);
    expect(html).toMatch(/SAV|Kakshya/);
  });

  it("clamps dates past MAX_TIMELINE_ISO_DATE (2040-12-31) cleanly and avoids dead buttons when no handler is passed", () => {
    expect(MAX_TIMELINE_ISO_DATE).toBe("2040-12-31");
    const clamped = renderToStaticMarkup(
      createElement(CollisionRadarStrip, {
        chart: BASE_CHART,
        language: "en",
        targetDateIso: "2045-09-20",
      }),
    );
    expect(clamped).toContain("31/12/2040");
    expect(clamped).not.toContain("20/09/2045");
    expect(clamped).not.toMatch(ISO_DATE_RE);
    expect(clamped).not.toContain("<button");
    expect(clamped).toContain('data-boundary-clamped="true"');
  });
});

describe("MultiDashaMatrix (Vimshottari 5-level + Yogini / Chara / Mudda)", () => {
  it("renders Vimshottari birth balance and all 5 levels (MD -> AD -> PD -> Sookshma -> Prana) synced to targetDate", () => {
    const html = renderToStaticMarkup(
      createElement(MultiDashaMatrix, {
        chart: BASE_CHART,
        language: "en",
        targetDateIso: "2027-03-15",
        activeSystem: "Vimshottari",
      }),
    );
    expect(html).toContain('data-multi-dasha-matrix="true"');
    expect(html).toContain("120");
    expect(html).toContain("Birth Balance");
    expect(html).toContain("Mahadasha");
    expect(html).toContain("Antardasha");
    expect(html).toContain("Pratyantardasha");
    expect(html).toContain("Sookshma");
    expect(html).toContain("Prana");
    expect(html).toContain('data-active="true"');
    expect(html).toContain("15/03/2027");
    expect(html).not.toMatch(ISO_DATE_RE);
  });

  it("switches cleanly across Yogini, Chara, and Mudda and guards Chara when TOB is unknown", () => {
    for (const sys of ["Yogini", "Chara", "Mudda"] as const) {
      const html = renderToStaticMarkup(
        createElement(MultiDashaMatrix, {
          chart: BASE_CHART,
          language: "en",
          targetDateIso: "2027-03-15",
          activeSystem: sys,
        }),
      );
      expect(html).toContain(`data-dasha-system="${sys}"`);
      expect(html).toContain('data-status="SUCCESS"');
      expect(html).toContain('data-active="true"');
      expect(html).not.toMatch(ISO_DATE_RE);
    }

    const charaUnk = renderToStaticMarkup(
      createElement(MultiDashaMatrix, {
        chart: UNKNOWN_TOB_CHART,
        language: "en",
        targetDateIso: "2027-03-15",
        activeSystem: "Chara",
      }),
    );
    expect(charaUnk).toContain("Rashi / Nakshatra Only (TOB Unknown)");

    const clamped = renderToStaticMarkup(
      createElement(MultiDashaMatrix, {
        chart: BASE_CHART,
        language: "en",
        targetDateIso: "2044-01-01",
        activeSystem: "Vimshottari",
      }),
    );
    expect(clamped).toContain("31/12/2040");
    expect(clamped).not.toMatch(ISO_DATE_RE);
  });
});

describe("KundaliDiagnosticsSection (Yogas/Bhanga, KP/Jaimini, Lagna Remedy Guardrail)", () => {
  it("renders Yogas/Doshas with Bhanga triggers, KP 249/ABCD + Jaimini AK/Karakamsha/AL/UL, and safe Title Case Daana remedies", () => {
    const html = renderToStaticMarkup(
      createElement(KundaliDiagnosticsSection, {
        chart: BASE_CHART,
        language: "en",
        selectedHouseNumber: 7,
      }),
    );
    expect(html).toContain('data-kundali-diagnostics="true"');
    expect(html).toContain('data-block="yogas-bhanga"');
    expect(html).toContain("Gajakesari");
    expect(html).toContain("Kuja Dosha");
    expect(html).toContain("Kalasarpa");
    expect(html).toContain("Kemadruma");
    expect(html).toContain("Pitru Dosha");
    expect(html).toContain("Bhanga Checked");

    expect(html).toContain('data-block="kp-jaimini"');
    expect(html).toContain("249");
    expect(html).toContain("ABCD");
    expect(html).toContain("AK");
    expect(html).toContain("Karakamsha");
    expect(html).toContain("AL");
    expect(html).toContain("UL");

    expect(html).toContain('data-block="functional-remedies"');
    expect(html).toContain("No Gemstone Strengthening");
    expect(html).toMatch(/Donation|Charity|Prayer|Daana/);
    expect(html).not.toContain('data-pill="ai-summary"');
    expect(html).not.toContain("Update AI Summary");
    expect(html).not.toContain("Generate AI");
    expect(html).not.toContain("Reduce motion");
  });

  it("pauses Lagna-based remedy classifications and AL/UL when TOB is unknown", () => {
    const unk = renderToStaticMarkup(
      createElement(KundaliDiagnosticsSection, {
        chart: UNKNOWN_TOB_CHART,
        language: "en",
        selectedHouseNumber: 1,
      }),
    );
    expect(unk).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(unk).not.toContain('data-remedy-row="');
  });
});

describe("SingleChartView Integration, Trilingual Parity, Font Stack & LOC Audit", () => {
  it("integrates all 4 diagnostic blocks into SingleChartView with pure EN/KN/HI isolation and zero ISO dates", () => {
    for (const [lang, scriptRe] of [["en", /[A-Za-z]/], ["kn", KANNADA_RE], ["hi", DEVANAGARI_RE]] as const) {
      const html = renderToStaticMarkup(
        createElement(SingleChartView, {
          chart: BASE_CHART,
          language: lang as Language,
          layout: "south",
          selectedHouseNumber: 1,
          transitDateIso: "2027-03-15",
          onLayoutChange: vi.fn(),
          onSelectHouse: vi.fn(),
        }),
      );
      expect(html).toContain('data-ashtakavarga-panel="true"');
      expect(html).toContain('data-collision-radar="true"');
      expect(html).toContain('data-multi-dasha-matrix="true"');
      expect(html).toContain('data-kundali-diagnostics="true"');
      expect(html).toMatch(scriptRe);
      expect(html).not.toMatch(ISO_DATE_RE);
      expect(html).not.toContain("Reduce motion");
      if (lang === "kn" || lang === "hi") {
        expect(html).not.toContain("Birth Balance");
        expect(html).not.toContain("No Gemstone Strengthening");
        expect(html).not.toContain("Bhanga Checked");
      }
    }
  });

  it("enforces 100% EN/KN/HI key parity with zero unexpected Latin leaks or cross-script chars", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    for (const lang of ["kn", "hi"] as const) {
      for (const key of enKeys.filter((k) => k.startsWith("kundaliDiag."))) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
        expect(lang === "kn" ? DEVANAGARI_RE.test(val) : KANNADA_RE.test(val)).toBe(false);
      }
    }
  });

  it("enforces Inter / Noto Sans Kannada / Noto Sans Devanagari fonts, <768px rules, and reduced motion", () => {
    expect(tokensCss).toContain("'Inter'");
    expect(tokensCss).toContain("'Noto Sans Kannada'");
    expect(tokensCss).toContain("'Noto Sans Devanagari'");
    expect(diagCss).toContain("var(--font-sans)");
    expect(diagCss).toContain("var(--font-kn)");
    expect(diagCss).toContain("var(--font-hi)");
    expect(diagCss).toContain("tabular-nums");
    expect(diagCss).toContain("@media (max-width: 767px)");
    expect(diagCss).toContain("prefers-reduced-motion: reduce");
    expect(diagCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("enforces strict LOC ceilings, <= 40 LOC functions, zero raw hex, zero fetch, and zero any", () => {
    const caps: ReadonlyArray<readonly [string, string, number]> = [
      ["AshtakavargaPanel.tsx", avSrc, 150],
      ["CollisionRadarStrip.tsx", radarSrc, 140],
      ["MultiDashaMatrix.tsx", dashaSrc, 150],
      ["KundaliDiagnosticsSection.tsx", diagSrc, 150],
      ["SingleChartView.tsx", scvSrc, 150],
      ["kundaliDiagnostics.css", diagCss, 250],
    ];
    for (const [name, src, maxLoc] of caps) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name}: ${loc} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(maxFnLines(src), `${name}: fn > 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name}: raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name}: fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name}: type escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
