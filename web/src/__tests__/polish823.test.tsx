/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FAMILY_READING_PREFIX } from "../ai-prompt-prefixes/family-reading";
import { HouseholdKundaliStrip } from "../components/kutumba/HouseholdKundaliStrip";
import { HouseMeshInspector } from "../components/kutumba/HouseMeshInspector";
import { KutumbaInsights } from "../components/kutumba/KutumbaInsights";
import enDict from "../i18n/en.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, formatCompactRelationGraha, getRelationLabel, translate } from "../i18n/i18n";
import knDict from "../i18n/kn.json";
import { KutumbaPage } from "../pages/KutumbaPage";
import { PrintReportSheet, type KutumbaMemberCard } from "../print/PrintReportSheet";
import {
  buildDossierSections,
  buildPdfDocument,
  chartToPdfLines,
  resetActiveClinicSnapshot,
} from "../print/pdfExport";
import {
  KUTUMBA_STORAGE_KEY,
  SOLE_KUTUMBA_ROLES,
  computeMemberChart,
  createConsultationStore,
  createInitialConsultationState,
  deriveHouseMesh,
  deriveMemberKundalis,
  loadPersistedKutumbaMembers,
  validateAddKutumbaMember,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import { getClinicLetterhead } from "../storage/localPrefs";
import { IMMEDIATE_RELATIONS, type ChartOutput, type Language } from "../types/contracts";
import { PrashnaAndRectifyBench, evaluateRemedyGuardrail } from "../workbenches/PrashnaAndRectifyBench";
import pdfExportSrc from "../print/pdfExport.ts?raw";
import printSheetSrc from "../print/PrintReportSheet.tsx?raw";
import { loadWasmForTest } from "./loadWasmForTest";

await loadWasmForTest();

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const noop = () => undefined;

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
}

const primaryRec: KutumbaMemberRecord = {
  memberId: "primary", name: "Kavya", role: "Wife", birthDateIso: "1992-07-14",
  tobUnknown: false, birthTimeLocal: "07:20:00", placeLabel: "Bengaluru",
  latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Magha", fallbackRashi: "Leo",
};

const brotherRec: KutumbaMemberRecord = {
  memberId: "bro-1", name: "Arjun", role: "Brother", birthDateIso: "1994-03-11",
  tobUnknown: false, birthTimeLocal: "09:15:00", placeLabel: "Mysuru",
  latitudeDeg: 12.2958, longitudeDeg: 76.6394, timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Revati", fallbackRashi: "Pisces",
};

const SAMPLE_CHART: ChartOutput = computeMemberChart({
  ...primaryRec, memberId: "p823-client",
}, "en", "Lahiri") as ChartOutput;

const BRO_CHART: ChartOutput = computeMemberChart(brotherRec, "en", "Lahiri") as ChartOutput;

const LETTERHEAD = {
  ...getClinicLetterhead(null),
  clinicName: "Tara Jyotish Clinic",
  titleQualifications: "Jyotish Acharya",
  phoneWhatsapp: "+919845000000",
  addressCity: "Bengaluru",
};

afterEach(() => {
  resetActiveClinicSnapshot();
});

describe("Phase 8.23 — No QR, Brother Role, ABCD Legend, Lords Casing & Copy Polish", () => {
  it("renders zero QR code elements in clinic preview (letterhead shown or hidden) and removes drawQrCanvas from PDF export", () => {
    const withLh = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "single_kundali",
        language: "en",
        title: "Clinic Kundali",
        letterhead: LETTERHEAD,
        showLetterhead: true,
        verificationUrl: "https://tarayantra.local/verify",
        chart: SAMPLE_CHART,
        chartLayout: "south",
      }),
    );
    const withoutLh = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "single_kundali",
        language: "en",
        title: "Clinic Kundali",
        letterhead: LETTERHEAD,
        showLetterhead: false,
        verificationUrl: "https://tarayantra.local/verify",
        chart: SAMPLE_CHART,
        chartLayout: "south",
      }),
    );

    expect(withLh).not.toContain("data-qr-matrix");
    expect(withLh).not.toContain("ty-print-qr");
    expect(withLh).not.toContain("Verification QR code");
    expect(withoutLh).not.toContain("data-qr-matrix");
    expect(withoutLh).not.toContain("ty-print-qr");
    expect(withoutLh).not.toContain("Verification QR code");
    expect(printSheetSrc).not.toContain("QrCodeSvg");
    expect(pdfExportSrc).not.toContain("drawQrCanvas");

    const pdfBytes = buildPdfDocument({
      title: "Clinic Kundali",
      subtitle: "Clinic Kundali",
      language: "en",
      letterhead: LETTERHEAD,
      showLetterhead: true,
      verificationUrl: "https://tarayantra.local/verify",
      chart: SAMPLE_CHART,
      lines: [],
    });
    expect(pdfBytes.byteLength).toBeGreaterThan(200);
  });

  it("supports Brother across contracts, store, multi-entry validation, backward-compatible snapshots, and AI prompt with zero personal names", () => {
    expect(IMMEDIATE_RELATIONS).toContain("Brother");
    expect(SOLE_KUTUMBA_ROLES).not.toContain("Brother");

    const storage = createMemoryStorage();
    const legacy = [
      { memberId: "f1", name: "Raghav", role: "Father", birthDateIso: "1960-01-12", tobUnknown: true, birthTimeLocal: "", placeLabel: "Bengaluru", latitudeDeg: 12.97, longitudeDeg: 77.59, fallbackNakshatra: "Ashwini", fallbackRashi: "Aries" },
      { memberId: "s1", name: "Ananya", role: "Sister", birthDateIso: "1996-05-20", tobUnknown: true, birthTimeLocal: "", placeLabel: "Mysuru", latitudeDeg: 12.29, longitudeDeg: 76.63, fallbackNakshatra: "Rohini", fallbackRashi: "Taurus" },
    ];
    storage.setItem(KUTUMBA_STORAGE_KEY, JSON.stringify({ default: legacy }));
    expect(loadPersistedKutumbaMembers(storage, "default").map((m) => m.role)).toEqual(["Father", "Sister"]);

    const store = createConsultationStore(createInitialConsultationState("2026-12-29"), storage);
    store.addMember(brotherRec);
    store.addMember({ ...brotherRec, memberId: "bro-2", name: "Vikram" });
    expect(store.familyMembers.filter((m) => m.role === "Brother")).toHaveLength(2);
    expect(validateAddKutumbaMember(store.familyMembers, { ...brotherRec, memberId: "bro-3" }).ok).toBe(true);
    expect(store.brotherCrossChecks).toHaveLength(2);

    const mesh = deriveHouseMesh(primaryRec, [brotherRec], "2026-12-29", SAMPLE_CHART, { "bro-1": BRO_CHART });
    expect(mesh[0]?.relation).toBe("Brother");
    expect(mesh[0]?.causeEffects.some((c) => c.causeKind === "bhratruBhava")).toBe(true);

    expect(FAMILY_READING_PREFIX).toContain("Brother");
    expect(FAMILY_READING_PREFIX).not.toContain("Arjun");
    expect(FAMILY_READING_PREFIX).not.toContain("Kavya");
    expect(FAMILY_READING_PREFIX).not.toContain("Vikram");
  });

  it("renders Brother in Add Member, Kundali Strip, House Mesh, Insights, and Kutumba PDF across EN / KN / HI", () => {
    const langs: readonly Language[] = ["en", "kn", "hi"];
    expect(getRelationLabel("Brother", "en")).toBe("Brother");
    expect(getRelationLabel("Brother", "kn")).toBe("ಸಹೋದರ");
    expect(getRelationLabel("Brother", "hi")).toBe("भाई");
    expect(formatCompactRelationGraha("Brother", "Mars", "en")).toBe("Br:Ma");
    expect(formatCompactRelationGraha("Brother", "Mars", "kn")).toBe("ಸೋ:ಕು");
    expect(formatCompactRelationGraha("Brother", "Mars", "hi")).toBe("भा:मं");

    const cards: readonly KutumbaMemberCard[] = [
      { relation: "Father", name: "F", ascLabel: "Ar", keyGraha: "Su" },
      { relation: "Mother", name: "M", ascLabel: "Ta", keyGraha: "Mo" },
      { relation: "Wife", name: "W", ascLabel: "Le", keyGraha: "Ve" },
      { relation: "Husband", name: "H", ascLabel: "Li", keyGraha: "Ju" },
      { relation: "Son", name: "So", ascLabel: "Sc", keyGraha: "Ma" },
      { relation: "Daughter", name: "Da", ascLabel: "Pi", keyGraha: "Ju" },
      { relation: "Sister", name: "Si", ascLabel: "Ge", keyGraha: "Me" },
      { relation: "Brother", name: "Arjun", ascLabel: "Pi", keyGraha: "Ma", birthDateIso: "1994-03-11" },
    ];

    for (const lang of langs) {
      const pageHtml = renderToStaticMarkup(
        createElement(KutumbaPage, {
          members: [brotherRec], edges: [], cursorDateIso: "2026-12-29", language: lang,
          playback: "PAUSED", stepUnit: "month", primaryId: "primary", primaryName: "Kavya",
          primaryChart: SAMPLE_CHART, memberChartsById: { "bro-1": BRO_CHART },
          onAddMember: noop, onDeleteMember: noop, onCursorChange: noop,
          onStep: noop, onUnitChange: noop, onTogglePlayback: noop, onJumpBoundary: noop,
        }),
      );
      expect(pageHtml).toContain('<option value="Brother">');
      expect(pageHtml).toContain(getRelationLabel("Brother", lang));

      const stripHtml = renderToStaticMarkup(
        createElement(HouseholdKundaliStrip, {
          clientName: "Kavya", clientBirthDateIso: "1992-07-14", clientChart: SAMPLE_CHART,
          memberKundalis: deriveMemberKundalis([brotherRec], { "bro-1": BRO_CHART }, "2026-12-29"),
          chartsById: { "bro-1": BRO_CHART }, language: lang,
        }),
      );
      expect(stripHtml).toContain(getRelationLabel("Brother", lang));

      const meshPairs = deriveHouseMesh(primaryRec, [brotherRec], "2026-12-29", SAMPLE_CHART, { "bro-1": BRO_CHART });
      const meshHtml = renderToStaticMarkup(
        createElement(HouseMeshInspector, { pairs: meshPairs, cursorDateIso: "2026-12-29", language: lang }),
      );
      expect(meshHtml).toContain(translate("mesh.bhratruBadge", lang));

      const insightsHtml = renderToStaticMarkup(
        createElement(KutumbaInsights, {
          members: [brotherRec], cursorDateIso: "2026-12-29", language: lang,
          primaryChart: SAMPLE_CHART, memberChartsById: { "bro-1": BRO_CHART },
        }),
      );
      expect(insightsHtml).toContain(translate("mesh.brotherCheckTitle", lang));

      const pdfHtml = renderToStaticMarkup(
        createElement(PrintReportSheet, {
          preset: "kutumba_summary", language: lang, title: "Kutumba", letterhead: LETTERHEAD,
          showLetterhead: false, verificationUrl: "https://tarayantra.local", kutumbaMembers: cards,
        }),
      );
      expect(pdfHtml).toContain(`${getRelationLabel("Brother", lang)}: Arjun`);
    }
  });

  it("shows ABCD = Significators in Prashna & Rectify Significator Legend alongside A, B, C, D, RP, and RP+ABCD", () => {
    const html = renderToStaticMarkup(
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
        onHoraryChange: vi.fn(),
        onFilterChange: vi.fn(),
        onNudge: vi.fn(),
        onRunBacktest: vi.fn(),
        onRemedyChange: vi.fn(),
      }),
    );

    expect(html).toContain("Significator Legend");
    expect(html).toContain("ABCD = Significators");
    for (const token of ["A:", "B:", "C:", "D:", "RP:", "RP+ABCD:"]) {
      expect(html).toContain(token);
    }
  });

  it("capitalizes Lords in Remedy Guardrail copy and PDF output with clean English grammar and strict EN / KN / HI isolation", () => {
    expect(enDict.ui.pdfRemedyDefault).toContain("Maraka, Badhaka, or Dusthana Lords");
    expect(enDict.ui.pdfRemedyDefault).not.toContain("Dusthana lords");

    const emptyChart: ChartOutput = { ...SAMPLE_CHART, remedyGuardrails: [] };
    const dossier = buildDossierSections(emptyChart, "en");
    expect(dossier.remedyNote).toContain("Maraka, Badhaka, or Dusthana Lords");

    const dusthanaChart: ChartOutput = {
      ...SAMPLE_CHART,
      remedyGuardrails: [
        { graha: "Saturn", classification: "FunctionalMalefic", housesRuled: [6, 8], notes: "avoid strengthening for dusthana lords" },
      ],
    };
    const polished = buildDossierSections(dusthanaChart, "en");
    expect(polished.remedyNote).toContain("Dusthana Lords");
    expect(chartToPdfLines(emptyChart, "", "en").join("\n")).toContain("Maraka, Badhaka, or Dusthana Lords");

    expect(evaluateRemedyGuardrail("Jupiter", "FunctionalBenefic", [1, 4], "StrengtheningRatna").guidance)
      .toContain("Functional Benefic");

    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);

    for (const key of enKeys) {
      const knVal = translate(key, "kn");
      const hiVal = translate(key, "hi");
      const knLeaks = (knVal.replace(/\{\{[^}]+\}\}/g, "").match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
      const hiLeaks = (hiVal.replace(/\{\{[^}]+\}\}/g, "").match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
      expect(knLeaks, `KN Latin leak in ${key}: ${knVal}`).toEqual([]);
      expect(hiLeaks, `HI Latin leak in ${key}: ${hiVal}`).toEqual([]);
      expect(DEVANAGARI_RE.test(knVal), `HI script leak in KN ${key}`).toBe(false);
      expect(KANNADA_RE.test(hiVal), `KN script leak in HI ${key}`).toBe(false);
    }
  });
});
