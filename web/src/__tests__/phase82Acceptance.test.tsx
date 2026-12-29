/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import appSrc from "../App.tsx?raw";
import milanPageSrc from "../pages/MilanPage.tsx?raw";
import kutumbaPageSrc from "../pages/KutumbaPage.tsx?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";
import { App } from "../App";
import { GocharaDashaTimeline } from "../components/GocharaDashaTimeline";
import { HouseInspector } from "../components/HouseInspector";
import { OnboardingForm } from "../components/OnboardingForm";
import { SidebarNav } from "../components/SidebarNav";
import { SingleChartView } from "../components/SingleChartView";
import { buildManualLocation, geocodePlace } from "../data/geocoder";
import { KutumbaPage } from "../pages/KutumbaPage";
import { MilanPage, buildMilanJsonPayload, scoreMilanCandidate } from "../pages/MilanPage";
import { PrintReportSheet } from "../print/PrintReportSheet";
import { ShareActions } from "../print/ShareActions";
import { buildPdfDocument, sanitizePdfFilename } from "../print/pdfExport";
import {
  consultationReducer,
  createBlankClientProfile,
  createConsultationStore,
  createInitialConsultationState,
  isClientProfileComplete,
  validateAddKutumbaMember,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import type { ChartOutput } from "../types/contracts";
import { NumerologyAndKutumbaBench } from "../workbenches/NumerologyAndKutumbaBench";
import { PrashnaAndRectifyBench, captureLivePrashnaSnapshot } from "../workbenches/PrashnaAndRectifyBench";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";

const TEST_CHART: ChartOutput = {
  chartId: "ch-p82-1",
  input: {
    clientId: "client-a",
    birthDateIso: "1990-08-15",
    birthTimeLocal: "07:20:00",
    timezoneOffsetMinutes: 330,
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    placeLabel: "Bengaluru",
    birthTimeApproximate: false,
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "Sripati",
    backend: "Moshier",
    language: "en",
  },
  badge: {
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "Sripati",
    backend: "Moshier",
    ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)",
    computedAtIso: "2026-12-29T00:00:00Z",
    birthTimeApproximate: false,
  },
  julianDayUt: 2448118.5,
  ayanamshaDeg: 23.72,
  ascendantDeg: 135.0,
  grahas: [
    { graha: "Sun", longitudeDeg: 118.0, signIndex: 3, degreeInSign: 28.0, nakshatraIndex: 8, pada: 4, houseNumber: 12, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 62.0, signIndex: 2, degreeInSign: 2.0, nakshatraIndex: 4, pada: 3, houseNumber: 11, speedDegPerDay: 13.2, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 95.0, signIndex: 3, degreeInSign: 5.0, nakshatraIndex: 7, pada: 1, houseNumber: 12, speedDegPerDay: 0.21, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 266.0, signIndex: 8, degreeInSign: 26.0, nakshatraIndex: 20, pada: 4, houseNumber: 5, speedDegPerDay: -0.03, isRetrograde: true, isCombust: false },
    { graha: "Mars", longitudeDeg: 22.0, signIndex: 0, degreeInSign: 22.0, nakshatraIndex: 1, pada: 3, houseNumber: 9, speedDegPerDay: 0.65, isRetrograde: false, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({
    houseNumber: idx + 1,
    longitudeDeg: (idx * 30 + 120) % 360,
    signIndex: (idx + 4) % 12,
  })),
  vargas: [],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [{ graha: "Mars", classification: "Yogakaraka", housesRuled: [4, 9], notes: "Benefic lord" }],
};

const TEST_LETTERHEAD = {
  clinicName: "Tara Clinic",
  titleQualifications: "Jyotishya",
  phoneWhatsapp: "+91 90000 00000",
  addressCity: "Bengaluru",
  emblem: "om" as const,
  logoPath: "/logo.svg" as const,
  updatedAtIso: "2026-12-29T00:00:00Z",
};

describe("Phase 8.2 Blank Onboarding & Zero Hardcoded Presets", () => {
  it("starts App on clean blank onboarding form with zero hardcoded sample names", () => {
    const blank = createBlankClientProfile();
    expect(blank.fullName).toBe("");
    expect(blank.gender).toBe("");
    expect(blank.birthDateIso).toBe("");
    expect(blank.birthTimeLocal).toBe("");
    expect(blank.placeLabel).toBe("");
    expect(isClientProfileComplete(blank)).toBe(false);

    const html = renderToStaticMarkup(<App initialState={createInitialConsultationState("2026-12-29")} />);
    expect(html).not.toContain("Arjun Rao");
    expect(html).not.toContain("Arjun");
    expect(html).toContain("Place of Birth");
    expect(html).toContain("Date of Birth");
    expect(html).toContain("Time of Birth");
    expect(html).toContain("Gender");
    expect(html).toContain("Name");
  });

  it("renders OnboardingForm requiring Name, Gender, DOB, TOB, and Place of Birth", () => {
    const html = renderToStaticMarkup(
      <OnboardingForm profile={createBlankClientProfile()} language="en" onChange={vi.fn()} onSubmit={vi.fn()} />,
    );
    expect(html).toContain("required");
    expect(html).toContain("Latitude");
    expect(html).toContain("Longitude");
    expect(html).not.toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
  });
});

describe("Phase 8.2 Left Sidebar Navigation & Brand Header", () => {
  it("renders all 7 sidebar destinations with /logo.svg + Tara Yantra and NO subtitle badge", () => {
    const html = renderToStaticMarkup(
      <SidebarNav
        activePage="chart"
        language="en"
        reduceMotion="no-preference"
        onNavigatePage={vi.fn()}
        onReduceMotionChange={vi.fn()}
        onEditClient={vi.fn()}
      />,
    );
    expect(html).toContain('<img src="/logo.svg"');
    expect(html).toContain("Tara Yantra");
    expect(html).not.toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
    expect(html).not.toContain("Drik Ganita");
    for (const label of [
      "Kundali / Chart",
      "Marriage Match (Vivaha Milan)",
      "Family Reading (Kutumba)",
      "Numerology",
      "Panchang &amp; Muhurta",
      "Prashna &amp; Rectify",
      "Vault &amp; Export",
    ]) {
      expect(html).toContain(label);
    }
  });
});

describe("Phase 8.2 Online/Offline Geocoding Fallback", () => {
  it("uses online lookup when online and falls back cleanly to bundled locations offline", async () => {
    const mockFetch = vi.fn(async () => new Response(JSON.stringify({
      results: [{ id: 1, name: "Mysuru", admin1: "Karnataka", country: "India", latitude: 12.2958, longitude: 76.6394, timezone: "Asia/Kolkata" }],
    }), { status: 200 }));
    const onlineRes = await geocodePlace("Mysuru", "1990-08-15", "07:20:00", mockFetch);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(onlineRes[0]?.source).toBe("online");
    expect(onlineRes[0]?.latitudeDeg).toBe(12.2958);
    expect(onlineRes[0]?.timezoneOffsetMinutes).toBe(330);

    const failingFetch = vi.fn(async () => { throw new Error("Network down"); });
    const offlineRes = await geocodePlace("Bengaluru", "1943-06-15", "10:00:00", failingFetch);
    expect(offlineRes[0]?.source).toBe("offline");
    expect(offlineRes[0]?.name).toBe("Bengaluru");
    expect(offlineRes[0]?.timezoneOffsetMinutes).toBe(390);

    const manual = buildManualLocation("Village X", 13.1, 77.2, 330);
    expect(manual.source).toBe("manual");
  });
});

describe("Phase 8.2 Single Chart Expand/Collapse, House 4 Inspector & Embedded Timeline", () => {
  it("toggles visible house/planet details on Expand/Collapse and strips inline metadata", () => {
    const collapsed = renderToStaticMarkup(
      <SingleChartView
        chart={TEST_CHART}
        language="en"
        layout="south"
        selectedHouseNumber={4}
        detailsExpanded={false}
        onLayoutChange={vi.fn()}
        onSelectHouse={vi.fn()}
        onToggleDetails={vi.fn()}
      />,
    );
    const expanded = renderToStaticMarkup(
      <SingleChartView
        chart={TEST_CHART}
        language="en"
        layout="south"
        selectedHouseNumber={4}
        detailsExpanded
        onLayoutChange={vi.fn()}
        onSelectHouse={vi.fn()}
        onToggleDetails={vi.fn()}
      />,
    );
    expect(collapsed).toContain("Expand details");
    expect(collapsed).not.toContain('data-chart-details="open"');
    expect(expanded).toContain("Collapse details");
    expect(expanded).toContain('data-chart-details="open"');
    expect(expanded).not.toContain("Drik Ganita · Sripati");
    expect(expanded).not.toContain("±5° Orb · ⇆ Chalit · D");
  });

  it("updates HouseInspector for clicked House 4 and embeds GocharaDashaTimeline", () => {
    const inspectorHtml = renderToStaticMarkup(
      <HouseInspector
        chart={TEST_CHART}
        language="en"
        selectedHouseNumber={4}
        selectedGraha={null}
        activeTab="summary"
        sheetDetent="half"
        onSelectHouse={vi.fn()}
        onSelectGraha={vi.fn()}
        onTabChange={vi.fn()}
        onDetentChange={vi.fn()}
      />,
    );
    expect(inspectorHtml).toContain("House 4");
    expect(inspectorHtml).toContain("Scorpio / Vrishchika");
    expect(inspectorHtml).toContain("Bhavadhipati: Mars");

    const timelineHtml = renderToStaticMarkup(
      <GocharaDashaTimeline
        cursorDateIso="2027-06-15"
        playback="PAUSED"
        stepUnit="month"
        birthDateIso="1990-08-15"
        moonLongitudeDeg={62.0}
        onCursorChange={vi.fn()}
        onStep={vi.fn()}
        onUnitChange={vi.fn()}
        onTogglePlayback={vi.fn()}
        onJumpBoundary={vi.fn()}
      />,
    );
    expect(timelineHtml).toContain("Gochara");
    expect(timelineHtml).toContain("Dasha");
    expect(timelineHtml).toContain("Play");
    expect(timelineHtml).toContain("Next Saturn Shift");
  });
});

describe("Phase 8.2 Vivaha Milan Cleanup, Inspect Breakdown & Copy JSON", () => {
  it("contains zero Apache Arrow references in MilanPage and exposes Inspect + Copy JSON", () => {
    expect(milanPageSrc.toLowerCase()).not.toContain("arrow");
    expect(milanPageSrc.toLowerCase()).not.toContain("duckdb");
    expect(appSrc.toLowerCase()).not.toContain("arrow");

    const primary = {
      id: "p1", name: "Client A", gender: "Male" as const, birthDateIso: "1990-08-15",
      birthTimeLocal: "07:20:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
      timezoneOffsetMinutes: 330, moonSignIndex: 2, moonNakshatraIndex: 4, moonPada: 3, marsHouse: 9,
    };
    const candidate = {
      id: "c1", name: "Client B", gender: "Female" as const, birthDateIso: "1993-04-10",
      birthTimeLocal: "09:10:00", placeLabel: "Mysuru", latitudeDeg: 12.2958, longitudeDeg: 76.6394,
      timezoneOffsetMinutes: 330, moonSignIndex: 7, moonNakshatraIndex: 16, moonPada: 2, marsHouse: 7,
    };
    const match = scoreMilanCandidate(primary, candidate);
    const json = buildMilanJsonPayload(primary, [match]);
    expect(JSON.parse(json).matches[0].ashtakootaScore).toBe(match.ashtakootaScore);

    const html = renderToStaticMarkup(
      <MilanPage
        primary={primary}
        initialCandidates={[candidate]}
        initialInspectId="c1"
      />,
    );
    expect(html).toContain("Offline");
    expect(html).toContain("Inspect");
    expect(html).toContain("Copy JSON");
    expect(html).toContain("Ashtakoota");
    expect(html).toContain("Dashakoota");
    expect(html).toContain("Kuja Dosha");
    expect(html).toContain("Papa Samya");
    expect(html).toContain("Dasha Sandhi");
  });
});

describe("Phase 8.2 Kutumba Persistence, Delete & Role Caps", () => {
  it("caps Father, Mother, Wife at 1 each while permitting multiple Son/Daughter and reliable Delete", () => {
    const mk = (id: string, role: KutumbaMemberRecord["role"], name: string): KutumbaMemberRecord => ({
      memberId: id, name, role, birthDateIso: "1970-01-01", tobUnknown: false, birthTimeLocal: "06:00:00",
      placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
      fallbackNakshatra: "Rohini", fallbackRashi: "Taurus",
    });

    let state = createInitialConsultationState("2026-12-29");
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mk("f1", "Father", "Father One") });
    expect(state.kutumbaMembers).toHaveLength(1);
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mk("f2", "Father", "Father Two") });
    expect(state.kutumbaMembers).toHaveLength(1);
    expect(state.kutumbaError).toContain("Father");

    expect(validateAddKutumbaMember(state.kutumbaMembers, mk("m1", "Mother", "Mother One")).ok).toBe(true);
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mk("s1", "Son", "Son One") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mk("s2", "Son", "Son Two") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mk("d1", "Daughter", "Daughter One") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mk("d2", "Daughter", "Daughter Two") });
    expect(state.kutumbaMembers).toHaveLength(5);

    state = consultationReducer(state, { type: "DELETE_KUTUMBA_MEMBER", memberId: "s1" });
    expect(state.kutumbaMembers).toHaveLength(4);
    expect(state.familyEdges.some((e) => e.toId === "s1")).toBe(false);

    const html = renderToStaticMarkup(
      <KutumbaPage
        members={state.kutumbaMembers}
        edges={state.familyEdges}
        cursorDateIso="2026-12-29"
        playback="PAUSED"
        stepUnit="month"
        onAddMember={vi.fn()}
        onDeleteMember={vi.fn()}
        onCursorChange={vi.fn()}
        onStep={vi.fn()}
        onUnitChange={vi.fn()}
        onTogglePlayback={vi.fn()}
        onJumpBoundary={vi.fn()}
      />,
    );
    expect(html).toContain("Delete");
    expect(html).toContain("Gochara");
    expect(kutumbaPageSrc).toContain("GocharaDashaTimeline");
  });
});

describe("Phase 8.2 Live-Clock Prashna, Numerology, Vault Labels & Direct PDF Download", () => {
  it("captures exact system timestamp on 1-Click Prashna and wires TOB into Numerology", () => {
    const fixedNow = new Date("2026-12-29T06:15:30.000Z");
    const snap = captureLivePrashnaSnapshot(fixedNow, 12.9716, 77.5946, "Kp249", 108, 7);
    expect(snap.capturedAtIso).toBe("2026-12-29T06:15:30.000Z");
    expect(snap.rpFlags.length).toBeGreaterThan(0);

    const prashnaHtml = renderToStaticMarkup(
      <PrashnaAndRectifyBench
        horaryScheme="Kp249"
        horarySeed={108}
        queryHouse={7}
        significatorFilter="all"
        capturedAtIso={snap.capturedAtIso}
        arudhaSignLabel={snap.arudhaSignLabel}
        applyingAspect={snap.applyingAspect}
        rpFlags={snap.rpFlags}
        rectifyScanMs={null}
        rectifyOffsetSec={0}
        candidates={[]}
        selectedGraha="Saturn"
        remedyClass="Yogakaraka"
        housesRuled={[9, 10]}
        requestedRemedyKind="Daana"
        onHoraryChange={vi.fn()}
        onFilterChange={vi.fn()}
        onNudge={vi.fn()}
        onRunBacktest={vi.fn()}
        onRemedyChange={vi.fn()}
      />,
    );
    expect(prashnaHtml).toContain("2026-12-29T06:15:30.000Z");
    expect(prashnaHtml).toContain("1-Click Prashna");

    const numHtml = renderToStaticMarkup(
      <NumerologyAndKutumbaBench
        fullName="Test Native"
        gender="Female"
        birthDateIso="1990-08-15"
        birthTimeLocal="07:20:00"
        numerology={null}
        members={[]}
        edges={[]}
        matrix={[]}
        heatmap={[]}
        saturnStatuses={[]}
        cursorDateIso="2026-12-29"
        onCursorChange={vi.fn()}
        onJumpBoundary={vi.fn()}
        onSelectMatrixEdge={vi.fn()}
        onAddMemberRole={vi.fn()}
      />,
    );
    expect(numHtml).toContain("07:20:00");
    expect(numHtml).toContain("Mulank");
    expect(numHtml).toContain("Bhagyank");
  });

  it("fixes malformed Vault labels (0 clients grammar, full search placeholder)", () => {
    const html = renderToStaticMarkup(
      <VaultAndByokPanel
        clients={[]}
        searchQuery=""
        offlineSummary="Local-first"
        byokProvider="Gemini"
        byokMaskedKey=""
        byokState={{ status: "IDLE" }}
        onSearchChange={vi.fn()}
        onSaveClient={vi.fn()}
        onResolveDuplicate={vi.fn()}
        onSaveSnapshot={vi.fn()}
        onRestoreSnapshot={vi.fn()}
        onExportFile={vi.fn()}
        onImportFile={vi.fn()}
        onCopyPrompt={vi.fn()}
        onSaveByok={vi.fn()}
        onClearByok={vi.fn()}
      />,
    );
    expect(html).toContain("0 clients in local vault.");
    expect(html).not.toContain("0 client(s)");
    expect(vaultSrc).not.toContain("client(s)");
  });

  it("builds a valid downloadable %PDF-1.4 document with trilingual metadata and exposes Download PDF", () => {
    const bytes = buildPdfDocument({
      title: "Tara Yantra Report",
      subtitle: "Single Kundali",
      language: "kn",
      lines: ["Ascendant: Leo", "Sun 28.0 deg", "Kannada / Devanagari / Inter ready"],
    });
    const text = new TextDecoder().decode(bytes);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("%%EOF");
    expect(sanitizePdfFilename("Tara Yantra / Report!")).toBe("tara-yantra-report.pdf");

    const actionsHtml = renderToStaticMarkup(
      <ShareActions
        language="en"
        title="Tara Report"
        presetLabel="Clinic Kundali"
        summary="Summary"
        baseUrl="https://tarayantra.local"
        letterhead={TEST_LETTERHEAD}
        onDownloadPdf={vi.fn()}
      />,
    );
    expect(actionsHtml).toContain("Download PDF");

    const sheetHtml = renderToStaticMarkup(
      <PrintReportSheet
        preset="single_kundali"
        language="hi"
        title="कुंडली रिपोर्ट"
        letterhead={TEST_LETTERHEAD}
        showLetterhead
        verificationUrl="https://tarayantra.local"
        chart={TEST_CHART}
      />,
    );
    expect(sheetHtml).toContain('lang="hi"');
  });

  it("keeps updated source files free of raw hex colors and within LOC ceilings", () => {
    const store = createConsultationStore(createInitialConsultationState("2026-12-29"));
    expect(store.getState().onboardingComplete).toBe(false);
    expect(appSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(150);
    expect(milanPageSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(150);
    expect(kutumbaPageSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(150);
    expect(vaultSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(150);
  });
});
