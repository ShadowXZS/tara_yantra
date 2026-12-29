/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import { HouseInspector, acquireBodyScrollLock } from "../components/HouseInspector";
import { SingleChartView } from "../components/SingleChartView";
import { HouseholdKundaliStrip } from "../components/kutumba/HouseholdKundaliStrip";
import { HouseMeshInspector } from "../components/kutumba/HouseMeshInspector";
import { CandidateKundaliPane } from "../components/milan/CandidateKundaliPane";
import { KutumbaPage } from "../pages/KutumbaPage";
import { MilanPage, type MilanCandidate } from "../pages/MilanPage";
import { PrintReportSheet } from "../print/PrintReportSheet";
import {
  computeMemberChart,
  createConsultationStore,
  deriveHouseMesh,
  deriveMemberKundalis,
  resolveCalculationMetadata,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import { formatUtcOffsetLabel } from "../utils/dateFormat";
import type { ClinicLetterheadPrefs } from "../storage/localPrefs";
import type { ChartOutput, Language } from "../types/contracts";
import { loadWasmForTest } from "./loadWasmForTest";

await loadWasmForTest();

const LETTERHEAD: ClinicLetterheadPrefs = {
  clinicName: "Tara Yantra Clinic",
  titleQualifications: "Jyotish",
  phoneWhatsapp: "",
  addressCity: "Bengaluru",
  emblem: "om",
  logoPath: "/logo.svg",
  updatedAtIso: "2026-12-29T00:00:00Z",
};
const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

const SAMPLE_CHART: ChartOutput = computeMemberChart({
  memberId: "hd-primary",
  name: "PrivateNameX",
  role: "Father",
  birthDateIso: "1992-07-15",
  tobUnknown: false,
  birthTimeLocal: "06:30:00",
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Rohini",
  fallbackRashi: "Taurus",
}, "en", "Lahiri") as ChartOutput;

const PRIMARY_MILAN: MilanCandidate = {
  id: "primary",
  name: "PrimarySecret",
  gender: "Male",
  birthDateIso: "1992-07-15",
  birthTimeLocal: "06:30:00",
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  moonSignIndex: 9,
  moonNakshatraIndex: 20,
  moonPada: 4,
  marsHouse: 1,
};

const HUSBAND_TOB_UNKNOWN: KutumbaMemberRecord = {
  memberId: "m-hus",
  name: "SpouseMember",
  role: "Husband",
  birthDateIso: "1989-03-10",
  tobUnknown: true,
  birthTimeLocal: "",
  placeLabel: "Mysuru",
  latitudeDeg: 12.2958,
  longitudeDeg: 76.6394,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Revati",
  fallbackRashi: "Pisces",
};

describe("Phase 8.21 High-Density Consultation Data View", () => {
  it("exposes structured Calculation Metadata with Moshier default, Ayanamsa degree, node mode, and UTC offset", () => {
    const meta = resolveCalculationMetadata(SAMPLE_CHART);
    expect(meta.ayanamshaMode).toBe("Lahiri");
    expect(meta.ayanamshaDeg).toBeGreaterThan(20);
    expect(meta.nodeMode).toBe("TrueNode");
    expect(meta.coordinateConvention).toContain("Sidereal");
    expect(meta.usesSe1Data).toBe(false);
    expect(meta.ephemerisSourceLabel).toContain("Moshier");
    expect(meta.localDisplayDate).toBe("15/07/1992");
    expect(meta.timezoneLabel).toBe("UTC+05:30");
    expect(formatUtcOffsetLabel(-300)).toBe("UTC-05:00");
    expect(formatUtcOffsetLabel(0)).toBe("UTC+00:00");
  });

  it("renders compact Calculation Metadata pill and Unified Timing & Transit strip on SingleChartView", () => {
    const html = renderToStaticMarkup(
      createElement(SingleChartView, {
        chart: SAMPLE_CHART,
        language: "en",
        layout: "south",
        selectedHouseNumber: 1,
        transitDateIso: "2026-12-29",
        onLayoutChange: vi.fn(),
        onSelectHouse: vi.fn(),
      }),
    );

    expect(html).toContain('data-calc-meta-bar="true"');
    expect(html).toContain("Lahiri");
    expect(html).toContain("Moshier");
    expect(html).toContain("UTC+05:30");
    expect(html).toContain('data-unified-timing-bar="true"');
    expect(html).toContain("29/12/2026");
    expect(html).toContain("MD / AD / PD");
    expect(html).toContain("Gochara");
    expect(html).toContain("ty-touch-target");
    expect(html).toContain("ty-numeric");
  });

  it("updates Gochara positions and target date cleanly without stale state", () => {
    const natalHtml = renderToStaticMarkup(
      createElement(SingleChartView, {
        chart: SAMPLE_CHART,
        language: "en",
        layout: "south",
        chartMode: "natal",
        selectedHouseNumber: 1,
        transitDateIso: "2026-12-29",
        onLayoutChange: vi.fn(),
        onSelectHouse: vi.fn(),
      }),
    );
    const gocharaHtml = renderToStaticMarkup(
      createElement(SingleChartView, {
        chart: SAMPLE_CHART,
        language: "en",
        layout: "south",
        chartMode: "gochara",
        selectedHouseNumber: 1,
        transitDateIso: "2030-05-14",
        onLayoutChange: vi.fn(),
        onSelectHouse: vi.fn(),
      }),
    );

    expect(natalHtml).toContain('data-chart-mode="natal"');
    expect(gocharaHtml).toContain('data-chart-mode="gochara"');
    expect(gocharaHtml).toContain("14/05/2030");
    expect(gocharaHtml).not.toContain("29/12/2026");
  });

  it("provides progressive BAV/SAV, Shadbala, and Varga disclosure drawers inside HouseInspector without header buttons", () => {
    const transitsHtml = renderToStaticMarkup(
      createElement(HouseInspector, {
        chart: SAMPLE_CHART,
        language: "en",
        selectedHouseNumber: 1,
        selectedGraha: null,
        activeTab: "transits",
        sheetDetent: "half",
        cursorDateIso: "2026-12-29",
        onSelectHouse: vi.fn(),
        onSelectGraha: vi.fn(),
        onTabChange: vi.fn(),
        onDetentChange: vi.fn(),
      }),
    );
    const planetsHtml = renderToStaticMarkup(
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

    expect(transitsHtml).toContain('data-disclosure="ashtakavarga-matrix"');
    expect(transitsHtml).toContain("SAV");
    expect(transitsHtml).toContain("BAV");
    expect(planetsHtml).toContain('data-disclosure="shadbala-summary"');
    expect(planetsHtml).toContain('data-disclosure="varga-placements"');
    expect(planetsHtml).toContain("D-1");
    expect(planetsHtml).toContain("D-9");
    expect(acquireBodyScrollLock).toBeTypeOf("function");
    const release = acquireBodyScrollLock();
    release();
  });

  it("keeps Milan paired with live CandidateKundaliPane and Kutumba Husband TOB-unknown safe", () => {
    const cand: MilanCandidate = { ...PRIMARY_MILAN, id: "cand-1", name: "CandidateOne" };
    const milanHtml = renderToStaticMarkup(
      createElement(MilanPage, { language: "en", primary: PRIMARY_MILAN, initialCandidates: [cand], initialInspectId: "cand-1" }),
    );
    expect(milanHtml).toContain('data-candidate-kundali-pane="true"');
    expect(milanHtml).toContain('data-calc-meta-pill="true"');

    const candHtml = renderToStaticMarkup(
      createElement(CandidateKundaliPane, { candidate: cand, language: "en", activeDateIso: "2026-12-29" }),
    );
    expect(candHtml).toContain("15/07/1992");
    expect(candHtml).toContain("Moshier");

    const store = createConsultationStore();
    store.addMember(HUSBAND_TOB_UNKNOWN);
    const kutumbaHtml = renderToStaticMarkup(
      createElement(KutumbaPage, {
        store,
        members: [HUSBAND_TOB_UNKNOWN],
        edges: [],
        cursorDateIso: "2026-12-29",
        playback: "PAUSED",
        stepUnit: "day",
        language: "en",
        onAddMember: vi.fn(),
        onDeleteMember: vi.fn(),
        onCursorChange: vi.fn(),
        onStep: vi.fn(),
        onUnitChange: vi.fn(),
        onTogglePlayback: vi.fn(),
        onJumpBoundary: vi.fn(),
      }),
    );
    expect(kutumbaHtml).toContain("Husband");
    expect(kutumbaHtml).toContain("Rashi / Nakshatra Only (TOB Unknown)");

    const kundalis = deriveMemberKundalis([HUSBAND_TOB_UNKNOWN], undefined, "2026-12-29");
    const stripHtml = renderToStaticMarkup(
      createElement(HouseholdKundaliStrip, {
        clientName: "Primary",
        clientBirthDateIso: "1992-07-15",
        clientChart: SAMPLE_CHART,
        memberKundalis: kundalis,
        cursorDateIso: "2026-12-29",
        language: "en",
      }),
    );
    expect(stripHtml).toContain('data-calc-meta-pill="true"');
    expect(stripHtml).toContain("Rashi / Nakshatra Only (TOB Unknown)");

    const pairs = deriveHouseMesh(
      { ...HUSBAND_TOB_UNKNOWN, memberId: "hd-primary", name: "Primary", tobUnknown: false, birthTimeLocal: "06:30:00", birthDateIso: "1992-07-15" },
      [HUSBAND_TOB_UNKNOWN],
      "2026-12-29",
      SAMPLE_CHART,
    );
    const meshHtml = renderToStaticMarkup(createElement(HouseMeshInspector, { pairs, cursorDateIso: "2026-12-29", language: "en" }));
    expect(meshHtml).toContain("Husband");
    expect(meshHtml).toContain("29/12/2026");
  });

  it("embeds Calculation Metadata in A4 PrintReportSheet without leaking personal names", () => {
    const html = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "single_kundali",
        language: "en",
        title: "Clinic Kundali",
        letterhead: LETTERHEAD,
        showLetterhead: true,
        verificationUrl: "https://tarayantra.local",
        chart: SAMPLE_CHART,
      }),
    );
    expect(html).toContain('data-section="pdf-calc-meta"');
    expect(html).toContain("Lahiri");
    expect(html).toContain("Moshier");
    expect(html).toContain("15/07/1992");
    expect(html).not.toContain("PrivateNameX");
  });

  it("enforces strict EN/KN/HI key parity and zero Latin leaks across new metadata and strength keys", () => {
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
          language: lang,
          layout: "south",
          selectedHouseNumber: 1,
          transitDateIso: "2026-12-29",
          onLayoutChange: vi.fn(),
          onSelectHouse: vi.fn(),
        }),
      );
      expect(scv).toMatch(scriptRe);
      expect(scv).not.toContain("Calculation Metadata");
      expect(scv).not.toContain("Unified Timing");
    }
  });
});
