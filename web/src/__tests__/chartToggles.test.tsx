/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import hiDict from "../i18n/hi.json";
import knDict from "../i18n/kn.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import { App } from "../App";
import { HouseInspector } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import { KundaliHeaderControls } from "../components/kundali/KundaliHeaderControls";
import { KundaliSummaryStrip } from "../components/kundali/KundaliSummaryStrip";
import { CandidateKundaliPane } from "../components/milan/CandidateKundaliPane";
import { HouseholdKundaliStrip } from "../components/kutumba/HouseholdKundaliStrip";
import { ChartToggleSwitch } from "../components/shared/ChartToggleSwitch";
import { KutumbaPage } from "../pages/KutumbaPage";
import {
  CHART_PREFERENCES_STORAGE_KEY,
  DEFAULT_CHART_PREFERENCES,
  evaluateSandhiAlerts,
  getDirectStationaryNodes,
  loadChartPreferences,
  resetChartPreferences,
  setChartLayoutPreference,
  setChartModePreference,
  subscribeChartPreferences,
  updateChartPreferences,
} from "../state/chartPreferences";
import { computeMemberChart, createConsultationStore, createInitialConsultationState, deriveMemberKundalis, type KutumbaMemberRecord } from "../state/consultationStore";
import type { ChartOutput, Language } from "../types/contracts";
import type { StorageLike } from "../storage/localPrefs";
import { loadWasmForTest } from "./loadWasmForTest";
import switchSrc from "../components/shared/ChartToggleSwitch.tsx?raw";
import prefsSrc from "../state/chartPreferences.ts?raw";
import headerSrc from "../components/kundali/KundaliHeaderControls.tsx?raw";
import summarySrc from "../components/kundali/KundaliSummaryStrip.tsx?raw";
import singleChartSrc from "../components/SingleChartView.tsx?raw";
import houseInspSrc from "../components/HouseInspector.tsx?raw";
import houseTabSrc from "../components/inspector/HouseTabContent.tsx?raw";
import appSrc from "../App.tsx?raw";
import kutumbaSrc from "../pages/KutumbaPage.tsx?raw";
import milanPaneSrc from "../components/milan/CandidateKundaliPane.tsx?raw";
import householdSrc from "../components/kutumba/HouseholdKundaliStrip.tsx?raw";

await loadWasmForTest();

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

const SAMPLE_MEMBER: KutumbaMemberRecord = {
  memberId: "ct-native",
  name: "TestClient",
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
};

const BASE_CHART: ChartOutput = computeMemberChart(SAMPLE_MEMBER, "en", "Lahiri") as ChartOutput;

function withGrahaOverride(
  base: ChartOutput,
  opts: {
    readonly ascDeg?: number;
    readonly approx?: boolean;
    readonly saturnDeg?: number;
    readonly jupiterDeg?: number;
    readonly marsDeg?: number;
    readonly rahuSpeed?: number;
  },
): ChartOutput {
  const grahas = base.grahas.map((g) => {
    if (g.graha === "Saturn" && opts.saturnDeg !== undefined) return { ...g, longitudeDeg: opts.saturnDeg, degreeInSign: opts.saturnDeg % 30 };
    if (g.graha === "Jupiter" && opts.jupiterDeg !== undefined) return { ...g, longitudeDeg: opts.jupiterDeg, degreeInSign: opts.jupiterDeg % 30 };
    if (g.graha === "Mars" && opts.marsDeg !== undefined) return { ...g, longitudeDeg: opts.marsDeg, degreeInSign: opts.marsDeg % 30 };
    if (g.graha === "Rahu" && opts.rahuSpeed !== undefined) return { ...g, speedDegPerDay: opts.rahuSpeed };
    return g;
  });
  const flags = opts.rahuSpeed !== undefined
    ? [{ graha: "Rahu" as const, speedDegPerDay: opts.rahuSpeed, isDirect: opts.rahuSpeed > 0, mode: "TrueNode" as const }]
    : base.nodeMotionFlags;
  return {
    ...base,
    ascendantDeg: opts.ascDeg ?? base.ascendantDeg,
    input: { ...base.input, birthTimeApproximate: opts.approx ?? base.input.birthTimeApproximate },
    badge: { ...base.badge, birthTimeApproximate: opts.approx ?? base.badge.birthTimeApproximate },
    grahas,
    nodeMotionFlags: flags,
  };
}

function makeAppStore(language: Language = "en") {
  const store = createConsultationStore(createInitialConsultationState("2026-12-29"), null);
  store.dispatch({ type: "SET_LANGUAGE", language });
  store.dispatch({
    type: "COMPLETE_ONBOARDING",
    profile: {
      fullName: "TestClient",
      gender: "Male",
      birthDateIso: "1992-05-14",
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
  store.dispatch({ type: "CHART_SUCCESS", data: BASE_CHART, completedAtMs: 2 });
  return store;
}

afterEach(() => {
  resetChartPreferences();
});

describe("Global Chart Preferences Persistence", () => {
  it("defaults fresh localStorage to South Indian + Natal (Janma) and persists toggles", () => {
    const storage = makeMemoryStorage();
    expect(loadChartPreferences(storage)).toEqual(DEFAULT_CHART_PREFERENCES);
    expect(loadChartPreferences(storage).layout).toBe("south");
    expect(loadChartPreferences(storage).mode).toBe("natal");

    const listener = vi.fn();
    const unsub = subscribeChartPreferences(listener);
    setChartLayoutPreference("north", storage);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(JSON.parse(storage.getItem(CHART_PREFERENCES_STORAGE_KEY) ?? "{}").layout).toBe("north");

    // Simulate reload reading the same storage instance
    expect(loadChartPreferences(storage).layout).toBe("north");
    expect(loadChartPreferences(storage).mode).toBe("natal");

    setChartModePreference("gochara", storage);
    updateChartPreferences({ ayanamsha: "Kp", nodeMode: "MeanNode", houseSystem: "Placidus" }, storage);
    const reloaded = loadChartPreferences(storage);
    expect(reloaded).toEqual({ layout: "north", mode: "gochara", ayanamsha: "Kp", nodeMode: "MeanNode", houseSystem: "Placidus" });
    unsub();
  });

  it("handles corrupt localStorage gracefully without throwing", () => {
    const storage = makeMemoryStorage();
    storage.setItem(CHART_PREFERENCES_STORAGE_KEY, "{not-valid-json");
    expect(loadChartPreferences(storage)).toEqual(DEFAULT_CHART_PREFERENCES);
    storage.setItem(CHART_PREFERENCES_STORAGE_KEY, JSON.stringify({ layout: "east", mode: "invalid", ayanamsha: "Unknown" }));
    expect(loadChartPreferences(storage)).toEqual(DEFAULT_CHART_PREFERENCES);
  });
});

describe("Tactile ChartToggleSwitch & Cross-View Switch Wiring", () => {
  it("renders accessible role='switch' with aria-checked, >=44px touch target, and focus ring", () => {
    const offHtml = renderToStaticMarkup(
      createElement(ChartToggleSwitch, {
        checked: false,
        offLabel: "South Indian",
        onLabel: "North Indian",
        ariaLabel: "Toggle orientation",
        testId: "chart-layout",
        onChange: vi.fn(),
      }),
    );
    expect(offHtml).toContain('role="switch"');
    expect(offHtml).toContain('aria-checked="false"');
    expect(offHtml).toContain("ty-touch-target");
    expect(offHtml).toContain(":focus-visible");
    expect(offHtml).toContain("prefers-reduced-motion:reduce");
    expect(offHtml).not.toContain("Reduce motion");

    const onHtml = renderToStaticMarkup(
      createElement(ChartToggleSwitch, {
        checked: true,
        offLabel: "Natal (Janma)",
        onLabel: "Current Transit (Gochara)",
        ariaLabel: "Toggle mode",
        testId: "chart-mode",
        onChange: vi.fn(),
      }),
    );
    expect(onHtml).toContain('aria-checked="true"');
  });

  it("renders Kundali switches, Ayanamsha/Node/House strip, Drik Ganita badge, and NO inline AI Summary button", () => {
    const html = renderToStaticMarkup(
      createElement(SingleChartView, {
        chart: BASE_CHART,
        language: "en",
        layout: "south",
        selectedHouseNumber: 1,
        transitDateIso: "2026-12-29",
        onLayoutChange: vi.fn(),
        onSelectHouse: vi.fn(),
      }),
    );
    expect(html).toContain('data-kundali-header-controls="true"');
    expect(html).toContain('data-switch-id="chart-layout"');
    expect(html).toContain('data-switch-id="chart-mode"');
    expect(html).toContain('data-calc-controls-strip="true"');
    expect(html).toContain('data-ayanamsha-select="true"');
    expect(html).toContain('data-node-mode-select="true"');
    expect(html).toContain('data-house-system-select="true"');
    expect(html).toContain('data-engine-value="MEAN_NODE"');
    expect(html).toContain('data-engine-value="TRUE_NODE"');
    expect(html).toContain(">Mean Node</option>");
    expect(html).toContain(">True Node</option>");
    expect(html).not.toContain(">MEAN_NODE</option>");
    expect(html).not.toContain(">TRUE_NODE</option>");
    expect(html).toContain("Whole Sign / Equal");
    expect(html).toContain("Sripati Bhava Chalit");
    expect(html).toContain("KP Placidus");
    expect(html).toContain('data-drik-badge="true"');
    expect(html).toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
    expect(html).not.toContain('data-pill="ai-summary"');
    expect(html).not.toContain('data-ai-summary-panel="open"');
    expect(html).not.toContain("Calculation Metadata");
  });

  it("wires tactile switches into Marriage Match, Family Reading, and Vault preview", () => {
    const storage = makeMemoryStorage();
    setChartLayoutPreference("north", storage);

    const candHtml = renderToStaticMarkup(
      createElement(CandidateKundaliPane, {
        candidate: {
          id: "c1", name: "CandA", gender: "Female", birthDateIso: "1994-03-12", birthTimeLocal: "08:00:00",
          placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
          moonSignIndex: 11, moonNakshatraIndex: 25, moonPada: 2, marsHouse: 4,
        },
        language: "en",
        activeDateIso: "2026-12-29",
      }),
    );
    expect(candHtml).toContain('data-switch-id="candidate-chart-layout"');
    expect(candHtml).toContain('data-switch-id="candidate-chart-mode"');

    const kutumbaHtml = renderToStaticMarkup(
      createElement(KutumbaPage, {
        members: [SAMPLE_MEMBER], edges: [], cursorDateIso: "2026-12-29", playback: "PAUSED", stepUnit: "day",
        language: "en", primaryChart: BASE_CHART, memberChartsById: { [SAMPLE_MEMBER.memberId]: BASE_CHART },
        onAddMember: vi.fn(), onDeleteMember: vi.fn(), onCursorChange: vi.fn(), onStep: vi.fn(),
        onUnitChange: vi.fn(), onTogglePlayback: vi.fn(), onJumpBoundary: vi.fn(),
      }),
    );
    expect(kutumbaHtml).toContain('data-switch-id="kutumba-chart-mode"');
    expect(kutumbaHtml).toContain('data-switch-id="household-chart-mode"');

    const stripHtml = renderToStaticMarkup(
      createElement(HouseholdKundaliStrip, {
        clientName: "TestClient", clientBirthDateIso: "1992-05-14", clientChart: BASE_CHART,
        memberKundalis: deriveMemberKundalis([SAMPLE_MEMBER], { [SAMPLE_MEMBER.memberId]: BASE_CHART }, "2026-12-29"),
        defaultExpandedId: SAMPLE_MEMBER.memberId, cursorDateIso: "2026-12-29", language: "en",
      }),
    );
    expect(stripHtml).toContain('data-switch-id="household-chart-layout"');
    expect(stripHtml).toContain('data-switch-id="household-chart-mode"');

    const vaultHtml = renderToStaticMarkup(
      createElement(App, { store: makeAppStore("en"), storage, initialPage: "vault", viewportMode: "desktop" }),
    );
    expect(vaultHtml).toContain('data-switch-id="vault-chart-layout"');
    expect(vaultHtml).toContain('data-switch-id="vault-chart-mode"');
    expect(vaultHtml).toMatch(/data-switch-id="vault-chart-layout"[^>]*aria-checked="true"|aria-checked="true"[^>]*data-switch-id="vault-chart-layout"/);
  });
});

describe("Sandhi Alert, Direct Nodes, Unknown TOB, Summary Strip & HouseInspector Defaults", () => {
  it("flags Sandhi at 0°00'–2°30' and 27°30'–30°00' on Lagna, Saturn, Jupiter, or Mars", () => {
    const startChart = withGrahaOverride(BASE_CHART, { ascDeg: 31.2, saturnDeg: 299.0, jupiterDeg: 100.0, marsDeg: 15.0 });
    const startAlerts = evaluateSandhiAlerts(startChart);
    expect(startAlerts.map((a) => a.subject)).toEqual(["Lagna", "Saturn"]);

    const hdrHtml = renderToStaticMarkup(
      createElement(KundaliHeaderControls, {
        chart: startChart, language: "en", layout: "south", mode: "natal", ayanamsha: "Kp", nodeMode: "MeanNode",
        houseSystem: "Placidus", transitDateIso: "2026-12-29", onLayoutChange: vi.fn(), onModeChange: vi.fn(),
        onAyanamshaChange: vi.fn(), onNodeModeChange: vi.fn(), onHouseSystemChange: vi.fn(),
      }),
    );
    expect(hdrHtml).toContain('data-sandhi-alert="true"');
    expect(hdrHtml).toContain("Sandhi Alert");
    expect(hdrHtml).toContain("Drik Ganita • Swiss Ephemeris • KP");

    const directNodeChart = withGrahaOverride(BASE_CHART, { rahuSpeed: 0.04 });
    expect(getDirectStationaryNodes(directNodeChart)).toEqual([{ graha: "Rahu", speedDegPerDay: 0.04, status: "Direct" }]);
  });

  it("displays Rashi / Nakshatra Only (TOB Unknown) without fabricating Lagna or Lagna Lord", () => {
    const unknownChart = withGrahaOverride(BASE_CHART, { approx: true, ascDeg: 1.0 });
    expect(evaluateSandhiAlerts(unknownChart).find((a) => a.subject === "Lagna")).toBeUndefined();

    const hdrHtml = renderToStaticMarkup(
      createElement(KundaliHeaderControls, {
        chart: unknownChart, language: "en", layout: "south", mode: "natal", ayanamsha: "Lahiri", nodeMode: "TrueNode",
        houseSystem: "Sripati", transitDateIso: "2026-12-29", onLayoutChange: vi.fn(), onModeChange: vi.fn(),
        onAyanamshaChange: vi.fn(), onNodeModeChange: vi.fn(), onHouseSystemChange: vi.fn(),
      }),
    );
    expect(hdrHtml).toContain('data-tob-unknown-badge="true"');
    expect(hdrHtml).toContain("Rashi / Nakshatra Only (TOB Unknown)");

    const sumHtml = renderToStaticMarkup(
      createElement(KundaliSummaryStrip, {
        chart: unknownChart, natalChart: unknownChart, language: "en", mode: "natal", transitDateIso: "2026-12-29", selectedHouse: 1,
      }),
    );
    expect(sumHtml).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(sumHtml).toContain("29/12/2026");
    expect(sumHtml).toContain("ty-numeric");
  });

  it("renders Kundali Summary Strip with Lagna, Moon, Nakshatra/Pada, Lagna Lord dignity, MD/AD/PD, and Saturn status", () => {
    const html = renderToStaticMarkup(
      createElement(KundaliSummaryStrip, {
        chart: BASE_CHART, natalChart: BASE_CHART, language: "en", mode: "natal", transitDateIso: "2026-12-29", selectedHouse: 1,
      }),
    );
    expect(html).toContain('data-kundali-summary-strip="true"');
    expect(html).toContain("Lagna Lord");
    expect(html).toContain("MD / AD / PD");
    expect(html).toContain("29/12/2026");
    expect(html).toContain("Saturn Status");
    expect(html).toContain("ty-numeric");
  });

  it("starts Ashtavarga Matrix, Shadbala Summary, and Varga Placements expanded (open) on desktop and mobile", () => {
    for (const vp of ["desktop", "mobile"] as const) {
      const planetsHtml = renderToStaticMarkup(
        createElement(HouseInspector, {
          chart: BASE_CHART, language: "en", selectedHouseNumber: 1, selectedGraha: null, activeTab: "planets",
          sheetDetent: "half", viewportMode: vp, cursorDateIso: "2026-12-29",
          onSelectHouse: vi.fn(), onSelectGraha: vi.fn(), onTabChange: vi.fn(), onDetentChange: vi.fn(),
        }),
      );
      expect(planetsHtml).toMatch(/<details[^>]*open=""[^>]*data-disclosure="shadbala-summary"/);
      expect(planetsHtml).toMatch(/<details[^>]*open=""[^>]*data-disclosure="varga-placements"/);

      const transitsHtml = renderToStaticMarkup(
        createElement(HouseInspector, {
          chart: BASE_CHART, language: "en", selectedHouseNumber: 1, selectedGraha: null, activeTab: "transits",
          sheetDetent: "half", viewportMode: vp, cursorDateIso: "2026-12-29",
          onSelectHouse: vi.fn(), onSelectGraha: vi.fn(), onTabChange: vi.fn(), onDetentChange: vi.fn(),
        }),
      );
      expect(transitsHtml).toMatch(/<details[^>]*open=""[^>]*data-disclosure="ashtakavarga-matrix"/);
    }
  });
});

describe("I18n Key Parity, Script Purity & LOC Caps", () => {
  it("preserves 100% en/kn/hi key parity with zero unexpected Latin leaks", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    for (const [lang, scriptRe] of [["kn", KANNADA_RE], ["hi", DEVANAGARI_RE]] as const) {
      for (const key of enKeys) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
      }
      const html = renderToStaticMarkup(
        createElement(SingleChartView, {
          chart: BASE_CHART, language: lang, layout: "south", selectedHouseNumber: 1,
          transitDateIso: "2026-12-29", onLayoutChange: vi.fn(), onSelectHouse: vi.fn(),
        }),
      );
      expect(html).toMatch(scriptRe);
      expect(html).not.toContain(">MEAN_NODE</option>");
      expect(html).not.toContain(">Mean Node</option>");
      expect(html).not.toContain("Sandhi Alert");
    }
  });

  it("enforces strict LOC caps and zero raw hex / fetch across modified and new files", () => {
    const caps: ReadonlyArray<readonly [string, string, number]> = [
      ["ChartToggleSwitch.tsx", switchSrc, 120],
      ["chartPreferences.ts", prefsSrc, 150],
      ["KundaliHeaderControls.tsx", headerSrc, 140],
      ["KundaliSummaryStrip.tsx", summarySrc, 120],
      ["SingleChartView.tsx", singleChartSrc, 150],
      ["HouseInspector.tsx", houseInspSrc, 150],
      ["HouseTabContent.tsx", houseTabSrc, 150],
      ["App.tsx", appSrc, 150],
      ["KutumbaPage.tsx", kutumbaSrc, 150],
      ["CandidateKundaliPane.tsx", milanPaneSrc, 150],
      ["HouseholdKundaliStrip.tsx", householdSrc, 150],
    ];
    for (const [name, src, maxLoc] of caps) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name} has ${loc} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} has raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} has fetch()`).not.toMatch(/\bfetch\s*\(/);
    }
  });
});
