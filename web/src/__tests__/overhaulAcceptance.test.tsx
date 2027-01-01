/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import hiDict from "../i18n/hi.json";
import knDict from "../i18n/kn.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import { SingleChartView } from "../components/SingleChartView";
import { DualChartComparison } from "../components/matching/DualChartComparison";
import { StackedFamilyCharts } from "../components/kutumba/StackedFamilyCharts";
import { PanchangMonthCalendar, shiftMonthIso } from "../components/panchang/PanchangMonthCalendar";
import { MuhurtaScanSection, clampMuhurtaWindowToMax } from "../components/panchang/MuhurtaScanSection";
import { CollisionRadarStrip } from "../components/kundali/CollisionRadarStrip";
import { CollisionRadarPanel, buildCollisionRadarEvents } from "../components/timing/CollisionRadarPanel";
import { MultiDashaMatrix } from "../components/kundali/MultiDashaMatrix";
import { AiSummariesPage, AI_SUMMARY_MODULES } from "../pages/AiSummariesPage";
import { MilanPage } from "../pages/MilanPage";
import { KutumbaPage } from "../pages/KutumbaPage";
import { FollowUpQueueSection } from "../components/vault/FollowUpQueueSection";
import { PrintReportSheet } from "../print/PrintReportSheet";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import { MilanAndMuhurtaBench } from "../workbenches/MilanAndMuhurtaBench";
import {
  CHART_PREFERENCES_STORAGE_KEY,
  loadChartPreferences,
  resetChartPreferences,
  setChartLayoutPreference,
  setChartModePreference,
  updateChartPreferences,
} from "../state/chartPreferences";
import { createInitialConsultationState, type KutumbaMemberRecord } from "../state/consultationStore";
import { validateFollowUpRecord } from "../storage/followUpQueue";
import { MAX_TIMELINE_ISO_DATE, MIN_TIMELINE_ISO_DATE, clampTimelineIsoDate, formatDDMMYYYY, formatIsoDatesInText } from "../utils/dateFormat";
import { OnboardingForm } from "../components/OnboardingForm";
import { CandidateForm } from "../components/milan/CandidateForm";
import { KundaliHeaderControls } from "../components/kundali/KundaliHeaderControls";
import dateInputSrc from "../components/shared/DateInput.tsx?raw";
import milanBenchSrc from "../workbenches/MilanAndMuhurtaBench.tsx?raw";
import muhurtaScanSrc from "../components/panchang/MuhurtaScanSection.tsx?raw";
import { createMuhurtaWindow, shiftMuhurtaWindow } from "../utils/muhurtaWindow";
import type { ChartOutput, Language } from "../types/contracts";
import type { StorageLike } from "../storage/localPrefs";
import { compute_chart } from "../wasm/pkg/jyotish_core";
import { loadWasmForTest, readTextForTest } from "./loadWasmForTest";

await loadWasmForTest();

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY", "KP", "BAV", "SAV", "MD", "AD", "PD", "SD", "PrD", "AK", "AL", "UL", "RP", "ABCD", "AI", "API", "BYOK", "URL", "CSV", "UTC", "IST", "TOB", "ID", "IDB", "QR", "A4", "ISO", "HTTP", "HTTPS", "Kakshya", "Kua", "Lo", "Shu", "AM", "PM", "HH", "SS"]);

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeSampleChart(clientId: string, birthDateIso: string, birthTimeLocal = "06:30:00", approx = false): ChartOutput {
  return compute_chart({
    clientId,
    birthDateIso,
    birthTimeLocal,
    timezoneOffsetMinutes: 330,
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    placeLabel: "Bengaluru, Karnataka, India",
    birthTimeApproximate: approx,
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "Sripati",
    backend: "Moshier",
    language: "en",
  }) as ChartOutput;
}

const PRIMARY_CHART = makeSampleChart("acc-primary", "1992-05-14");
const MATCH_CHART = makeSampleChart("acc-match", "1994-11-22", "09:15:00");
const MEMBER_REC: KutumbaMemberRecord = {
  memberId: "acc-mem-1",
  name: "Kiran",
  role: "Father",
  birthDateIso: "1964-03-09",
  tobUnknown: false,
  birthTimeLocal: "07:45:00",
  placeLabel: "Mysuru, Karnataka, India",
  latitudeDeg: 12.2958,
  longitudeDeg: 76.6394,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Shravana",
  fallbackRashi: "Capricorn",
};

function installMockLocalStorage(): StorageLike {
  const store = makeMemoryStorage();
  vi.stubGlobal("localStorage", store);
  vi.stubGlobal("window", { localStorage: store, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  return store;
}

afterEach(() => {
  try { resetChartPreferences(); } catch { /* Ignore cleanup. */ }
  vi.unstubAllGlobals();
});

describe("Overhaul M1.0-M6.0 Acceptance: Trilingual Parity & Font Readiness", () => {
  it("enforces 100% key parity across en/kn/hi and zero untranslated Latin prose in kn/hi", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    const knKeys = flattenTranslationKeys(knDict).sort();
    const hiKeys = flattenTranslationKeys(hiDict).sort();
    expect(knKeys).toEqual(enKeys);
    expect(hiKeys).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThanOrEqual(1200);

    const walk = (obj: unknown, path: string, out: Map<string, string>): void => {
      if (typeof obj === "string") { out.set(path, obj); return; }
      if (typeof obj === "object" && obj !== null && !Array.isArray(obj)) {
        for (const [k, v] of Object.entries(obj)) walk(v, path ? `${path}.${k}` : k, out);
      }
    };
    const knMap = new Map<string, string>(); const hiMap = new Map<string, string>(); const enMap = new Map<string, string>();
    walk(enDict, "", enMap); walk(knDict, "", knMap); walk(hiDict, "", hiMap);
    for (const [lang, map] of [["kn", knMap], ["hi", hiMap]] as const) {
      for (const [k, val] of map.entries()) {
        const cleaned = val.replace(/\{\{?[^}]+\}\}?\s*/g, " ");
        const words = cleaned.match(/[A-Za-z]{2,}/g) ?? [];
        const unexpected = words.filter((w) => !ALLOWED_LATIN.has(w) && !/^D\d+$/.test(w));
        expect(unexpected, `${lang}:${k} leaked Latin: ${val}`).toEqual([]);
        if (/[A-Za-z]{3,}/.test(cleaned)) expect(val, `${lang}:${k} identical to en`).not.toBe(enMap.get(k));
      }
    }
  });

  it("declares Inter, Noto Sans Kannada, Noto Sans Devanagari and >=44px touch target tokens", async () => {
    const indexHtml = await readTextForTest("../../index.html");
    const tokensCss = await readTextForTest("../styles/tokens.css");
    const printCss = await readTextForTest("../styles/print.css");
    for (const family of ["Inter", "Noto Sans Kannada", "Noto Sans Devanagari"]) {
      expect(indexHtml).toContain(family.replace(/ /g, "+"));
      expect(tokensCss).toContain(family);
      expect(printCss).toContain(family);
    }
    expect(tokensCss).toContain("--size-touch-min: 44px;");
    expect(tokensCss).toContain(".ty-touch-target");
    expect(printCss).toContain("transform: none !important");
  });
});

describe("Overhaul M1.0-M6.0 Acceptance: Global Chart Toggle Persistence", () => {
  it("persists South/North, Natal/Gochara, Ayanamsha, NodeMode & HouseSystem across chart views", () => {
    const storage = installMockLocalStorage();
    updateChartPreferences({ layout: "north", mode: "gochara", ayanamsha: "Kp", nodeMode: "MeanNode", houseSystem: "Placidus" }, storage);
    expect(storage.getItem(CHART_PREFERENCES_STORAGE_KEY)).toBeTruthy();

    const loaded = loadChartPreferences(storage);
    expect(loaded).toEqual({ layout: "north", mode: "gochara", ayanamsha: "Kp", nodeMode: "MeanNode", houseSystem: "Placidus" });

    const singleHtml = renderToStaticMarkup(createElement(SingleChartView, {
      chart: PRIMARY_CHART, language: "en", layout: loaded.layout, chartMode: loaded.mode,
      ayanamsha: loaded.ayanamsha, nodeMode: loaded.nodeMode, houseSystem: loaded.houseSystem,
      selectedHouseNumber: 1, transitDateIso: "2027-06-15", onLayoutChange: vi.fn(), onSelectHouse: vi.fn(),
    }));
    const dualHtml = renderToStaticMarkup(createElement(DualChartComparison, {
      primaryChart: PRIMARY_CHART, matchChart: MATCH_CHART, primaryName: "Asha", matchName: "Rohan",
      language: "en", activeDateIso: "2027-06-15",
    }));
    const stackedHtml = renderToStaticMarkup(createElement(StackedFamilyCharts, {
      entries: [{
        id: "m1", name: "Kiran", roleLabel: "Father", birthDateIso: "1964-03-09", tobUnknown: false,
        moonSignIndex: 9, moonNakshatra: "Shravana", moonPada: 2, lagnaSignIndex: 1,
        activeMd: "Jupiter", activeAd: "Saturn", chart: PRIMARY_CHART,
      }],
      cursorDateIso: "2027-06-15", language: "en", chartMode: loaded.mode,
    }));

    expect(singleHtml).toContain('data-active-layout="north"');
    expect(singleHtml).toContain('data-chart-mode="gochara"');
    expect(dualHtml).toContain('data-dual-layout="north"');
    expect(dualHtml).toContain('data-dual-mode="gochara"');
    expect(stackedHtml).toContain('data-chart-layout="north"');
    expect(stackedHtml).toContain('data-chart-mode="gochara"');

    setChartLayoutPreference("south", storage);
    setChartModePreference("natal", storage);
    expect(loadChartPreferences(storage).layout).toBe("south");
    expect(loadChartPreferences(storage).mode).toBe("natal");
  });
});

describe("Overhaul M1.0-M6.0 Acceptance: 2040-12-31 Cap & DD/MM/YYYY Formatting", () => {
  it("clamps dates strictly to [2026-01-01, 2040-12-31] across calendar, radar, matrix, muhurta & queue", () => {
    expect(MAX_TIMELINE_ISO_DATE).toBe("2040-12-31");
    expect(MIN_TIMELINE_ISO_DATE).toBe("2026-01-01");
    expect(clampTimelineIsoDate("2045-07-19")).toBe("2040-12-31");
    expect(clampTimelineIsoDate("2024-02-01")).toBe("2026-01-01");
    expect(shiftMonthIso("2040-12-15", 1)).toBe("2040-12-15");

    const shifted = shiftMuhurtaWindow(createMuhurtaWindow("2040-12-20"), 365);
    const clampedWin = clampMuhurtaWindowToMax(shifted);
    expect(clampedWin.endDateIso <= MAX_TIMELINE_ISO_DATE).toBe(true);
    expect(clampedWin.isAtMaxBound).toBe(true);

    const radarRes = buildCollisionRadarEvents(PRIMARY_CHART, "2040-11-01", "en", 50);
    expect(radarRes.status).toBe("SUCCESS");
    if (radarRes.status === "SUCCESS") {
      for (const ev of radarRes.events) {
        expect(ev.isoDate <= MAX_TIMELINE_ISO_DATE).toBe(true);
        expect(ev.displayDate).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      }
    }

    const qRec = validateFollowUpRecord({ clientId: "c1", clientLabel: "Asha", tags: ["Dasha Shift Due"], dueDateIso: "2046-01-10" });
    expect(qRec.ok).toBe(true);
    if (qRec.ok) expect(qRec.value.dueDateIso).toBe("2040-12-31");

    const calHtml = renderToStaticMarkup(createElement(PanchangMonthCalendar, {
      selectedDateIso: "2040-12-25", natalMoonSignIndex: 2, natalMoonNakshatraIndex: 4,
      latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330, language: "en", onSelectDate: vi.fn(),
    }));
    expect(calHtml).toContain("25/12/2040");
    expect(calHtml).toContain('data-cal-nav="next-month" disabled=""');

    const matrixHtml = renderToStaticMarkup(createElement(MultiDashaMatrix, {
      chart: PRIMARY_CHART, language: "en", targetDateIso: "2042-05-01",
    }));
    expect(matrixHtml).toContain("31/12/2040");
  });

  it("renders DD/MM/YYYY without raw YYYY-MM-DD leaks in radar, muhurta markers, snapshots & PDF preview", () => {
    expect(formatDDMMYYYY("1992-05-14")).toBe("14/05/1992");
    expect(formatDDMMYYYY("2040-12-31T18:30:00Z")).toBe("31/12/2040");
    expect(formatIsoDatesInText("Shift on 2027-08-05 and cap 2040-12-31")).toBe("Shift on 05/08/2027 and cap 31/12/2040");

    const stripHtml = renderToStaticMarkup(createElement(CollisionRadarStrip, {
      chart: PRIMARY_CHART, language: "en", targetDateIso: "2027-06-15",
    }));
    const panelHtml = renderToStaticMarkup(createElement(CollisionRadarPanel, {
      chart: PRIMARY_CHART, language: "en", targetDateIso: "2027-06-15",
    }));
    const scanHtml = renderToStaticMarkup(createElement(MuhurtaScanSection, {
      language: "en", muhurtaEvent: "Marriage", allowRikta: false,
      slots: [{ rank: 1, label: "2027-01-20 11:55–12:41", lagnaLabel: "Aries", score: 88, abhijit: true, beneficLagna: true, filteredFlags: [] }],
      metrics: { daysScanned: 60, scanMs: 1.5, rejectedRikta: 4, rejectedVishti: 2, rejectedAshtamaChandra: 3 },
      markers: [{ kind: "Sankranti", dateIso: "2027-01-14", label: "Capricorn Sankranti" }],
      win: createMuhurtaWindow("2027-01-01"), selectedNotice: "",
      onEventChange: vi.fn(), onToggleRikta: vi.fn(), onShiftWindow: vi.fn(), onSelectMuhurta: vi.fn(),
    }));
    const sheetHtml = renderToStaticMarkup(createElement(PrintReportSheet, {
      preset: "single_kundali", language: "en", title: "Clinic Kundali",
      letterhead: { clinicName: "Tara Clinic", titleQualifications: "Jyotish", phoneWhatsapp: "", addressCity: "Bengaluru", emblem: "om", logoPath: "/logo.svg", updatedAtIso: "2027-06-15T00:00:00Z" },
      showLetterhead: true, verificationUrl: "https://tarayantra.local", chart: PRIMARY_CHART,
      targetDateIso: "2027-06-15", aiConfigured: false, aiSummary: "API key not configured",
    }));
    const vaultHtml = renderToStaticMarkup(createElement(VaultAndByokPanel, {
      clients: [], searchQuery: "", offlineSummary: "Offline Ready",
      snapshots: [{ snapshotId: "s1", label: "Snapshot A", createdAtIso: "2027-06-15T10:20:00Z" }],
      byokProvider: "Gemini", byokMaskedKey: "", byokState: { status: "IDLE" },
      onSearchChange: vi.fn(), onSaveClient: vi.fn(), onResolveDuplicate: vi.fn(),
      onSaveSnapshot: vi.fn(), onRestoreSnapshot: vi.fn(), onExportFile: vi.fn(),
      onImportFile: vi.fn(), onCopyPrompt: vi.fn(), onSaveByok: vi.fn(), onClearByok: vi.fn(),
    }));

    expect(stripHtml).toContain("15/06/2027");
    expect(stripHtml).not.toMatch(/\b20\d{2}-\d{2}-\d{2}\b/);
    expect(panelHtml).toContain("31/12/2040");
    expect(panelHtml).not.toMatch(/\b20\d{2}-\d{2}-\d{2}\b/);
    expect(scanHtml).toContain("14/01/2027");
    expect(scanHtml).toContain("20/01/2027");
    expect(scanHtml).not.toMatch(/\b20\d{2}-\d{2}-\d{2}\b/);
    expect(sheetHtml).toContain("15/06/2027");
    expect(sheetHtml).not.toContain("API key not configured");
    expect(sheetHtml).not.toContain("Sripati");
    expect(sheetHtml).not.toContain("Moshier");
    expect(sheetHtml).toContain(translate("print.remedyGuardrail", "en"));
    expect(vaultHtml).toContain("15/06/2027");
    expect(vaultHtml).not.toContain("2027-06-15T");
  });
});

describe("Overhaul M1.0-M6.0 Acceptance: Centralized AI Hub & Clean Sub-Pages", () => {
  it("keeps inline AI summary/prefix controls exclusively inside the 6-category two-pane AI Summaries Hub", () => {
    expect(AI_SUMMARY_MODULES).toHaveLength(6);
    const hubHtml = renderToStaticMarkup(createElement(AiSummariesPage, {
      activeClient: createInitialConsultationState("2027-06-15").activeClient,
      chart: PRIMARY_CHART, cursorDateIso: "2027-06-15", language: "en",
      kutumbaMembers: [MEMBER_REC], aiConfigured: false, onOpenSettings: vi.fn(),
    }));
    expect(hubHtml).toContain('data-ai-hub="two-pane"');
    expect(hubHtml).toContain('data-custom-prefix="kundali-chart"');

    const subPages: ReadonlyArray<readonly [string, string]> = [
      ["SingleChartView", renderToStaticMarkup(createElement(SingleChartView, { chart: PRIMARY_CHART, language: "en", layout: "south", selectedHouseNumber: 1, transitDateIso: "2027-06-15", onLayoutChange: vi.fn(), onSelectHouse: vi.fn() }))],
      ["MilanPage", renderToStaticMarkup(createElement(MilanPage, { language: "en", primaryChart: PRIMARY_CHART, primary: { id: "p1", name: "Asha", gender: "Female", birthDateIso: "1992-05-14", birthTimeLocal: "06:30:00", birthTimeApproximate: false, placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330, moonSignIndex: 6, moonNakshatraIndex: 13, moonPada: 2, marsHouse: 1 } }))],
      ["KutumbaPage", renderToStaticMarkup(createElement(KutumbaPage, { language: "en", members: [MEMBER_REC], edges: [], cursorDateIso: "2027-06-15", playback: "PAUSED", stepUnit: "day", birthDateIso: "1992-05-14", onAddMember: vi.fn(), onDeleteMember: vi.fn(), onCursorChange: vi.fn(), onStep: vi.fn(), onUnitChange: vi.fn(), onTogglePlayback: vi.fn(), onJumpBoundary: vi.fn() }))],
      ["MilanAndMuhurtaBench", renderToStaticMarkup(createElement(MilanAndMuhurtaBench, { language: "en", pair: null, batchRankings: [], muhurtaEvent: "Marriage", allowRikta: false, slots: [], metrics: null, markers: [], anchorDateIso: "2027-06-15", onEventChange: vi.fn(), onToggleRikta: vi.fn(), onSelectCandidate: vi.fn() }))],
      ["FollowUpQueueSection", renderToStaticMarkup(createElement(FollowUpQueueSection, { language: "en", initialRecords: [], activeClientId: "c1", activeClientLabel: "Asha" }))],
    ];
    for (const [name, html] of subPages) {
      expect(html, `${name} should not contain inline custom prefix`).not.toContain("data-custom-prefix=");
      expect(html, `${name} should not contain inline AI summary card`).not.toContain('class="ty-ai-card"');
      expect(html, `${name} should not contain Reduce motion chrome button`).not.toMatch(/Reduce motion/i);
    }
  });

  it("renders FollowUpQueueSection across languages with valid discriminated union status", () => {
    for (const lang of ["en", "kn", "hi"] as readonly Language[]) {
      const html = renderToStaticMarkup(createElement(FollowUpQueueSection, {
        language: lang,
        initialRecords: [{ clientId: "c1", clientLabel: "Asha", tags: ["Remedy Review"], priority: "high", priorityRank: 1, dueDateIso: "2027-07-04", updatedAtIso: "2027-06-15T00:00:00Z" }],
      }));
      expect(html).toContain('data-status="SUCCESS"');
      expect(html).toContain("04/07/2027");
      expect(html).toContain("ty-touch-target");
    }
  });
});

describe("M7.1 Final Polish: DD/MM/YYYY Placeholders, Node Labels & Select Muhurta Only", () => {
  it.each([
    ["OnboardingForm", () => renderToStaticMarkup(createElement(OnboardingForm, { profile: createInitialConsultationState("2027-06-15").activeClient, language: "en", onChange: vi.fn(), onSubmit: vi.fn() }))],
    ["CandidateForm", () => renderToStaticMarkup(createElement(CandidateForm, { language: "en", onAdd: vi.fn() }))],
    ["KutumbaPage", () => renderToStaticMarkup(createElement(KutumbaPage, { language: "en", members: [], edges: [], cursorDateIso: "2027-06-15", playback: "PAUSED", stepUnit: "day", onAddMember: vi.fn(), onDeleteMember: vi.fn(), onCursorChange: vi.fn(), onStep: vi.fn(), onUnitChange: vi.fn(), onTogglePlayback: vi.fn(), onJumpBoundary: vi.fn() }))],
    ["SingleChartView", () => renderToStaticMarkup(createElement(SingleChartView, { chart: PRIMARY_CHART, language: "en", layout: "south", selectedHouseNumber: 1, transitDateIso: "2027-06-15", timeline: { cursorDateIso: "2027-06-15", playback: "PAUSED", stepUnit: "day", language: "en", onCursorChange: vi.fn(), onStep: vi.fn(), onUnitChange: vi.fn(), onTogglePlayback: vi.fn(), onJumpBoundary: vi.fn() }, onLayoutChange: vi.fn(), onSelectHouse: vi.fn() }))],
  ] as const)("%s renders uppercase DD/MM/YYYY placeholder without lowercase dd/mm/yyyy", (_name, render) => {
    const html = render();
    expect(html).toContain('placeholder="DD/MM/YYYY"');
    expect(html).not.toContain("dd/mm/yyyy");
  });

  it("renders Mean Node / True Node display labels while preserving MEAN_NODE / TRUE_NODE engine metadata", () => {
    const html = renderToStaticMarkup(createElement(KundaliHeaderControls, {
      chart: PRIMARY_CHART, language: "en", layout: "south", mode: "natal", ayanamsha: "Lahiri",
      nodeMode: "TrueNode", houseSystem: "Sripati", transitDateIso: "2027-06-15",
      onLayoutChange: vi.fn(), onModeChange: vi.fn(), onAyanamshaChange: vi.fn(),
      onNodeModeChange: vi.fn(), onHouseSystemChange: vi.fn(),
    }));
    expect(html).toContain(">Mean Node</option>");
    expect(html).toContain(">True Node</option>");
    expect(html).toContain('data-engine-value="MEAN_NODE"');
    expect(html).toContain('data-engine-value="TRUE_NODE"');
    expect(html).not.toContain(">MEAN_NODE</option>");
    expect(html).not.toContain(">TRUE_NODE</option>");
  });

  it("renders Select Muhurta only and removes all Muhurta slip export code from Panchang & Muhurta", () => {
    const scanHtml = renderToStaticMarkup(createElement(MuhurtaScanSection, {
      language: "en", muhurtaEvent: "Marriage", allowRikta: false,
      slots: [{ rank: 1, label: "2027-01-20 11:55–12:41", lagnaLabel: "Aries", score: 88, abhijit: true, beneficLagna: true, filteredFlags: [] }],
      metrics: { daysScanned: 60, scanMs: 1.5, rejectedRikta: 4, rejectedVishti: 2, rejectedAshtamaChandra: 3 },
      markers: [], win: createMuhurtaWindow("2027-01-01"), selectedNotice: "",
      onEventChange: vi.fn(), onToggleRikta: vi.fn(), onShiftWindow: vi.fn(), onSelectMuhurta: vi.fn(),
    }));
    expect(scanHtml).toContain('data-select-muhurta="true"');
    expect(scanHtml).toContain("Select Muhurta");
    expect(scanHtml).not.toMatch(/Export Muhurta Slip|downloadReportPdf|exportSlip/i);
    expect(milanBenchSrc).not.toMatch(/downloadReportPdf|saveSelectedMuhurtaSlip|handleExportSlip|onExportMuhurtaSlip|slotExported/);
    expect(muhurtaScanSrc).not.toMatch(/onExportSlip|exportedNotice|exportSlip/);
    expect(dateInputSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(100);
  });
});
