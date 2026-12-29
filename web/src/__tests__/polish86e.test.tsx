/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import storeSrc from "../state/consultationStore.ts?raw";
import kutumbaSrc from "../pages/KutumbaPage.tsx?raw";
import insightsSrc from "../components/kutumba/KutumbaInsights.tsx?raw";
import milanSrc from "../pages/MilanPage.tsx?raw";
import sheetSrc from "../print/PrintReportSheet.tsx?raw";
import pdfSrc from "../print/pdfExport.ts?raw";
import { KutumbaPage } from "../pages/KutumbaPage";
import { KutumbaInsights } from "../components/kutumba/KutumbaInsights";
import { MilanPage, type MilanCandidate } from "../pages/MilanPage";
import { PrintReportSheet } from "../print/PrintReportSheet";
import {
  buildPdfDocument,
  chartToPdfLines,
} from "../print/pdfExport";
import {
  KUTUMBA_STORAGE_KEY,
  MILAN_STORAGE_KEY,
  consultationReducer,
  createConsultationStore,
  createInitialConsultationState,
  derivePrimaryProfileId,
  loadPersistedKutumbaMembers,
  loadPersistedMilanState,
  savePersistedKutumbaMembers,
  savePersistedMilanState,
  type ActiveClientProfile,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import { writeCachedAiSummary, type SessionStorageLike } from "../ai/aiSummaryCache";
import type { StorageLike } from "../storage/localPrefs";
import type { ChartOutput } from "../types/contracts";

function makeStorage(): StorageLike & { dump(): Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
    dump: () => Object.fromEntries(map.entries()),
  };
}

function makeSession(): SessionStorageLike {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

const CLIENT_A: ActiveClientProfile = {
  fullName: "Aarav Kulkarni",
  gender: "Male",
  birthDateIso: "1991-06-18",
  birthTimeLocal: "06:45:00",
  birthTimeApproximate: false,
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  tzRuleNote: "IST",
  locationSource: "offline",
};

const CLIENT_B: ActiveClientProfile = {
  fullName: "Meera Nair",
  gender: "Female",
  birthDateIso: "1995-11-04",
  birthTimeLocal: "09:15:00",
  birthTimeApproximate: false,
  placeLabel: "Mysuru",
  latitudeDeg: 12.2958,
  longitudeDeg: 76.6394,
  timezoneOffsetMinutes: 330,
  tzRuleNote: "IST",
  locationSource: "offline",
};

const PRIMARY_A: MilanCandidate = {
  id: "primary",
  name: CLIENT_A.fullName,
  gender: "Male",
  birthDateIso: CLIENT_A.birthDateIso,
  birthTimeLocal: CLIENT_A.birthTimeLocal,
  placeLabel: CLIENT_A.placeLabel,
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  moonSignIndex: 2,
  moonNakshatraIndex: 4,
  moonPada: 3,
  marsHouse: 9,
};

const PRIMARY_B: MilanCandidate = {
  id: "primary",
  name: CLIENT_B.fullName,
  gender: "Female",
  birthDateIso: CLIENT_B.birthDateIso,
  birthTimeLocal: CLIENT_B.birthTimeLocal,
  placeLabel: CLIENT_B.placeLabel,
  latitudeDeg: 12.2958,
  longitudeDeg: 76.6394,
  timezoneOffsetMinutes: 330,
  moonSignIndex: 7,
  moonNakshatraIndex: 16,
  moonPada: 2,
  marsHouse: 5,
};

const CANDIDATE_1: MilanCandidate = {
  id: "cand-1",
  name: "Kavya Rao",
  gender: "Female",
  birthDateIso: "1994-03-11",
  birthTimeLocal: "08:20:00",
  placeLabel: "Udupi",
  latitudeDeg: 13.3409,
  longitudeDeg: 74.7421,
  timezoneOffsetMinutes: 330,
  moonSignIndex: 7,
  moonNakshatraIndex: 16,
  moonPada: 2,
  marsHouse: 5,
};

const mkMember = (id: string, role: KutumbaMemberRecord["role"], name: string, dob = "1964-02-12"): KutumbaMemberRecord => ({
  memberId: id,
  name,
  role,
  birthDateIso: dob,
  tobUnknown: false,
  birthTimeLocal: "07:00:00",
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Rohini",
  fallbackRashi: "Taurus",
});

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-86e",
  input: {
    clientId: "cl-86e",
    birthDateIso: "1991-06-18",
    birthTimeLocal: "06:45:00",
    timezoneOffsetMinutes: 330,
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    placeLabel: "Bengaluru",
    birthTimeApproximate: false,
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "WholeSign",
    backend: "Moshier",
    language: "en",
  },
  badge: {
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "WholeSign",
    backend: "Moshier",
    ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)",
    computedAtIso: "2026-12-29T00:00:00Z",
    birthTimeApproximate: false,
  },
  julianDayUt: 2448425.5,
  ayanamshaDeg: 23.73,
  ascendantDeg: 95.0,
  grahas: [
    { graha: "Sun", longitudeDeg: 62.4, signIndex: 2, degreeInSign: 2.4, nakshatraIndex: 4, pada: 3, houseNumber: 12, speedDegPerDay: 0.95, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 185.5, signIndex: 6, degreeInSign: 5.5, nakshatraIndex: 13, pada: 4, houseNumber: 4, speedDegPerDay: 13.0, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 112.0, signIndex: 3, degreeInSign: 22.0, nakshatraIndex: 8, pada: 2, houseNumber: 1, speedDegPerDay: 0.62, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 105.0, signIndex: 3, degreeInSign: 15.0, nakshatraIndex: 7, pada: 4, houseNumber: 1, speedDegPerDay: 0.18, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 282.0, signIndex: 9, degreeInSign: 12.0, nakshatraIndex: 21, pada: 1, houseNumber: 7, speedDegPerDay: -0.03, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({
    houseNumber: idx + 1,
    longitudeDeg: (idx * 30 + 90) % 360,
    signIndex: (idx + 3) % 12,
  })),
  vargas: [],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [],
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

describe("Phase 8.6e Client-scoped persistence, Clear Family Records guard & Milan sync", () => {
  it("isolates family records and milan matches by primaryProfileId across client switches", () => {
    const storage = makeStorage();
    const idA = derivePrimaryProfileId(CLIENT_A);
    const idB = derivePrimaryProfileId(CLIENT_B);
    expect(idA).not.toBe(idB);

    const store = createConsultationStore({
      ...createInitialConsultationState("2026-12-29"),
      activeClient: CLIENT_A,
      primaryProfileId: idA,
      onboardingComplete: true,
    }, storage);

    store.addMember(mkMember("f-a", "Father", "Ramesh Kulkarni", "1964-02-12"));
    store.setMilanState({
      candidates: [CANDIDATE_1],
      rankedMatches: [{ candidateId: CANDIDATE_1.id, candidateName: CANDIDATE_1.name, placeLabel: CANDIDATE_1.placeLabel, rank: 1, ashtakootaScore: 26, maxScore: 36, dashakootaPassed: 7, rajjuSeverity: "Clear", vedhaAfflicted: false, kujaCompatible: true, papaBalanced: true, dashaSandhiOverlap: false, aiSummary: "Balanced harmony." }],
      inspectedCandidateId: CANDIDATE_1.id,
    });

    expect(store.familyMembers).toHaveLength(1);
    expect(store.milanState.candidates).toHaveLength(1);
    expect(storage.getItem(KUTUMBA_STORAGE_KEY)).not.toBeNull();
    expect(storage.getItem(MILAN_STORAGE_KEY)).not.toBeNull();

    // Switch to Client B -> clean lists, zero stale carry-over
    store.dispatch({ type: "COMPLETE_ONBOARDING", profile: CLIENT_B });
    expect(store.getState().primaryProfileId).toBe(idB);
    expect(store.familyMembers).toHaveLength(0);
    expect(store.milanState.candidates).toHaveLength(0);
    expect(store.milanState.rankedMatches).toHaveLength(0);

    // Add a Client B family member and verify clearFamilyRecords only clears Client B
    store.addMember(mkMember("m-b", "Mother", "Sujata Nair", "1968-07-04"));
    expect(store.familyMembers).toHaveLength(1);
    store.clearFamilyRecords();
    expect(store.familyMembers).toHaveLength(0);

    // Switching back to Client A restores Client A family + Milan state untouched
    store.dispatch({ type: "COMPLETE_ONBOARDING", profile: CLIENT_A });
    expect(store.familyMembers).toHaveLength(1);
    expect(store.familyMembers[0]?.name).toBe("Ramesh Kulkarni");
    expect(store.milanState.candidates).toHaveLength(1);
    expect(store.milanState.rankedMatches[0]?.aiSummary).toBe("Balanced harmony.");
  });

  it("supports Cancel / Confirm Clear semantics cleanly via reducer and renders Clear Family Records button", () => {
    const storage = makeStorage();
    const idA = derivePrimaryProfileId(CLIENT_A);
    let state = {
      ...createInitialConsultationState("2026-12-29"),
      activeClient: CLIENT_A,
      primaryProfileId: idA,
      onboardingComplete: true,
    };
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("f1", "Father", "Ramesh", "1964-02-12") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("si1", "Sister", "Kavya", "1996-08-24") });
    expect(state.kutumbaMembers).toHaveLength(2);

    const store = createConsultationStore(state, storage);
    const html = renderToStaticMarkup(
      <KutumbaPage
        store={store}
        members={store.familyMembers}
        edges={[]}
        cursorDateIso="2026-12-29"
        playback="PAUSED"
        stepUnit="month"
        aiConfigured
        aiProviderLabel="Gemini"
        aiModelId="gemini-2.0-flash"
        onAddMember={vi.fn()}
        onDeleteMember={vi.fn()}
        onCursorChange={vi.fn()}
        onStep={vi.fn()}
        onUnitChange={vi.fn()}
        onTogglePlayback={vi.fn()}
        onJumpBoundary={vi.fn()}
      />,
    );
    expect(html).toContain("Save Family Member");
    expect(html).toContain("Clear Family Records");
    expect(kutumbaSrc).toContain("ui.confirmClear");
    expect(kutumbaSrc).toContain("ui.cancel");
    expect(html).toContain("12/02/1964");
    expect(html).toContain("24/08/1996");

    // Destructive action only executes on explicit CLEAR_KUTUMBA_MEMBERS
    store.clearFamilyRecords();
    expect(store.familyMembers).toHaveLength(0);
    expect(loadPersistedKutumbaMembers(storage, idA)).toHaveLength(0);
  });

  it("renders decluttered KutumbaInsights with BYOK-wired Update AI Summary button", () => {
    const html = renderToStaticMarkup(
      <KutumbaInsights
        members={[mkMember("f1", "Father", "Ramesh", "1964-02-12")]}
        cursorDateIso="2026-12-29"
        primaryBirthDateIso="1991-06-18"
        aiConfigured
        aiProviderLabel="Gemini"
        aiModelId="gemini-2.0-flash"
      />,
    );
    expect(html).toContain("Family Reading (Kutumba)");
    expect(html).toContain("Update AI Summary");
    expect(html).toContain("What This Means for Your Family");
    expect(insightsSrc).toContain("generateLlmInsight");
  });

  it("persists Vivaha Milan candidates, ranked matches, and cached AI summaries across remounts scoped per profile", () => {
    const storage = makeStorage();
    const session = makeSession();
    const idA = derivePrimaryProfileId(PRIMARY_A);
    const idB = derivePrimaryProfileId(PRIMARY_B);
    savePersistedMilanState(idA, {
      candidates: [CANDIDATE_1],
      rankedMatches: [{
        candidateId: CANDIDATE_1.id, candidateName: CANDIDATE_1.name, placeLabel: CANDIDATE_1.placeLabel,
        rank: 1, ashtakootaScore: 28, maxScore: 36, dashakootaPassed: 8,
        rajjuSeverity: "Clear", vedhaAfflicted: false, kujaCompatible: true,
        papaBalanced: true, dashaSandhiOverlap: false,
        aiSummary: "Persisted match summary for Kavya Rao.",
      }],
      inspectedCandidateId: CANDIDATE_1.id,
      updatedAtIso: "2026-12-29T00:00:00Z",
    }, storage);

    expect(loadPersistedMilanState(storage, idA).candidates).toHaveLength(1);
    expect(loadPersistedMilanState(storage, idB).candidates).toHaveLength(0);

    // Remount for Client A restores candidate without initialCandidates prop
    const htmlA = renderToStaticMarkup(
      <MilanPage primary={PRIMARY_A} storage={storage} sessionStorage={session} activeDateIso="2026-12-29" />,
    );
    expect(htmlA).toContain("Kavya Rao");
    expect(htmlA).toContain("Ranked Matches (1)");

    // Remount for Client B stays clean with zero Client A leakage
    const htmlB = renderToStaticMarkup(
      <MilanPage primary={PRIMARY_B} storage={storage} sessionStorage={session} activeDateIso="2026-12-29" />,
    );
    expect(htmlB).not.toContain("Kavya Rao");
    expect(htmlB).toContain("Ranked Matches (0)");
  });

  it("embeds persisted Milan AI summaries, Kutumba/Muhurta data, plain-language guides & strict DD/MM/YYYY in PDFs", () => {
    const storage = makeStorage();
    const idA = derivePrimaryProfileId(CLIENT_A);
    savePersistedKutumbaMembers([mkMember("f1", "Father", "Ramesh", "1964-02-12")], storage, idA);
    savePersistedMilanState(idA, {
      candidates: [CANDIDATE_1],
      rankedMatches: [{
        candidateId: CANDIDATE_1.id, candidateName: CANDIDATE_1.name, placeLabel: CANDIDATE_1.placeLabel,
        rank: 1, ashtakootaScore: 28, maxScore: 36, dashakootaPassed: 8,
        rajjuSeverity: "Clear", vedhaAfflicted: false, kujaCompatible: true,
        papaBalanced: true, dashaSandhiOverlap: false,
        aiSummary: "Kavya and Aarav share strong emotional steadiness.",
      }],
      inspectedCandidateId: CANDIDATE_1.id,
      updatedAtIso: "2026-12-29T00:00:00Z",
    }, storage);
    writeCachedAiSummary({ module: "milan", primaryId: idA, secondaryId: CANDIDATE_1.id, scoreOrDate: "28@2026-12-29", provider: "gemini", model: "gemini-2.0-flash" }, "Kavya and Aarav share strong emotional steadiness.", makeSession());

    const milanHtml = renderToStaticMarkup(
      <PrintReportSheet
        preset="vivaha_milan"
        language="en"
        title="Match Sheet"
        letterhead={LETTERHEAD}
        showLetterhead
        verificationUrl="https://tarayantra.local"
        primaryProfileId={idA}
        storage={storage}
        aiConfigured
      />,
    );
    expect(milanHtml).toContain("Kavya Rao");
    expect(milanHtml).toContain("28 / 36");
    expect(milanHtml).toContain("Kavya and Aarav share strong emotional steadiness.");
    expect(milanHtml).toContain("What Each Section Means");
    expect(milanHtml).not.toContain("Print A4");

    const kutumbaHtml = renderToStaticMarkup(
      <PrintReportSheet
        preset="kutumba_summary"
        language="en"
        title="Kutumba 2-Page"
        letterhead={LETTERHEAD}
        showLetterhead
        verificationUrl="https://tarayantra.local"
        primaryProfileId={idA}
        storage={storage}
      />,
    );
    expect(kutumbaHtml).toContain("Ramesh");
    expect(kutumbaHtml).toContain("12/02/1964");
    expect(kutumbaHtml).not.toContain("1964-02-12");

    const muhurtaHtml = renderToStaticMarkup(
      <PrintReportSheet
        preset="muhurta_slip"
        language="en"
        title="Muhurta Slip"
        letterhead={LETTERHEAD}
        showLetterhead
        verificationUrl="https://tarayantra.local"
        muhurtaSlots={[{ dateIso: "2027-01-15", window: "09:10-10:40", taraLabel: "Mitra", quality: "Best" }]}
      />,
    );
    expect(muhurtaHtml).toContain("15/01/2027");
    expect(muhurtaHtml).not.toContain("2027-01-15");

    const lines = chartToPdfLines(SAMPLE_CHART, "Birth chart reviewed on 2026-12-29", "en", "Strong Jupiter influence.", "single_kundali");
    const joined = lines.join("\n");
    expect(joined).toContain("18/06/1991");
    expect(joined).toContain("29/12/2026");
    expect(joined).not.toContain("1991-06-18");
    expect(joined).not.toContain("2026-12-29");

    const milanLines = chartToPdfLines(SAMPLE_CHART, "Match review on 2026-12-29", "en", "Kavya and Aarav share strong emotional steadiness.", "vivaha_milan");
    const pdfBytes = buildPdfDocument({
      title: "Match Sheet",
      subtitle: "Vivaha Milan",
      language: "en",
      preset: "vivaha_milan",
      lines: milanLines,
      aiSummary: "Kavya and Aarav share strong emotional steadiness.",
      aiConfigured: true,
    });
    const pdfText = new TextDecoder().decode(pdfBytes);
    expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
    expect(pdfText).toContain("18/06/1991");
    expect(pdfText).not.toContain("1991-06-18");
    expect(pdfText).toContain("Kavya and Aarav share strong emotional steadiness.");
  });

  it("enforces strict LOC ceilings and zero forbidden patterns across all Phase 8.6e files", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["consultationStore.ts", storeSrc, 250],
      ["KutumbaPage.tsx", kutumbaSrc, 150],
      ["KutumbaInsights.tsx", insightsSrc, 150],
      ["MilanPage.tsx", milanSrc, 150],
      ["PrintReportSheet.tsx", sheetSrc, 150],
      ["pdfExport.ts", pdfSrc, 250],
    ];
    for (const [name, src, maxLoc] of checks) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} is ${lines} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} contains Print A4`).not.toContain("Print A4");
      expect(src, `${name} contains raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
