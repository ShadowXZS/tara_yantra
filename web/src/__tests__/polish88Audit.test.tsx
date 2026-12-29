/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, getNakshatraName, getRashiName, getTithiName, getVaraName, translate } from "../i18n/i18n";
import { SidebarNav } from "../components/SidebarNav";
import { OnboardingForm } from "../components/OnboardingForm";
import { SingleChartView } from "../components/SingleChartView";
import { HouseInspector } from "../components/HouseInspector";
import { KutumbaPage } from "../pages/KutumbaPage";
import { MilanPage, type MilanCandidate } from "../pages/MilanPage";
import { NumerologyPage } from "../pages/NumerologyPage";
import { AiSummariesPage } from "../pages/AiSummariesPage";
import { MilanAndMuhurtaBench } from "../workbenches/MilanAndMuhurtaBench";
import { PrashnaAndRectifyBench } from "../workbenches/PrashnaAndRectifyBench";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import { PrintReportSheet } from "../print/PrintReportSheet";
import { ShareActions } from "../print/ShareActions";
import { chartToPdfLines } from "../print/pdfExport";
import { createBlankClientProfile, createInitialConsultationState } from "../state/consultationStore";
import type { ClinicLetterheadPrefs } from "../storage/localPrefs";
import type { ChartOutput, Language } from "../types/contracts";

const LETTERHEAD: ClinicLetterheadPrefs = { clinicName: "", titleQualifications: "", phoneWhatsapp: "", addressCity: "", emblem: "om", logoPath: "/logo.svg", updatedAtIso: "2026-12-29T00:00:00Z" };

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

const CHART_88: ChartOutput = {
  chartId: "ch-88",
  input: {
    clientId: "primary", birthDateIso: "1992-07-15", birthTimeLocal: "06:30:00",
    timezoneOffsetMinutes: 330, latitudeDeg: 12.9716, longitudeDeg: 77.5946,
    placeLabel: "Bengaluru", birthTimeApproximate: false, ayanamsha: "Lahiri",
    nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier", language: "en",
  },
  badge: {
    ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier",
    ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)", computedAtIso: "2026-12-29T00:00:00Z", birthTimeApproximate: false,
  },
  julianDayUt: 2448818.5, ayanamshaDeg: 23.75, ascendantDeg: 95.25,
  grahas: [
    { graha: "Sun", longitudeDeg: 88.4, signIndex: 2, degreeInSign: 28.4, nakshatraIndex: 6, pada: 3, houseNumber: 12, speedDegPerDay: 0.95, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 278.5, signIndex: 9, degreeInSign: 8.5, nakshatraIndex: 20, pada: 4, houseNumber: 7, speedDegPerDay: 13.0, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 139.0, signIndex: 4, degreeInSign: 19.0, nakshatraIndex: 10, pada: 2, houseNumber: 2, speedDegPerDay: 0.16, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 292.0, signIndex: 9, degreeInSign: 22.0, nakshatraIndex: 21, pada: 4, houseNumber: 7, speedDegPerDay: -0.04, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({ houseNumber: idx + 1, longitudeDeg: (idx * 30 + 90) % 360, signIndex: (idx + 3) % 12 })),
  vargas: [], sandhiAlerts: [], nodeMotionFlags: [], remedyGuardrails: [],
};

const PRIMARY_CAND: MilanCandidate = {
  id: "primary", name: "Primary", gender: "Male", birthDateIso: "1992-07-15",
  birthTimeLocal: "06:30:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330, moonSignIndex: 9, moonNakshatraIndex: 20, moonPada: 4, marsHouse: 1,
};

function renderAllScreens(lang: Language): ReadonlyArray<readonly [string, string]> {
  const base = createInitialConsultationState("2026-12-29");
  return [
    ["SidebarNav", renderToStaticMarkup(<SidebarNav activePage="chart" language={lang} onNavigatePage={vi.fn()} onEditClient={vi.fn()} />)],
    ["OnboardingForm", renderToStaticMarkup(<OnboardingForm profile={createBlankClientProfile()} language={lang} onChange={vi.fn()} onSubmit={vi.fn()} />)],
    ["SingleChartView", renderToStaticMarkup(<SingleChartView chart={CHART_88} language={lang} layout="south" selectedHouseNumber={1} onLayoutChange={vi.fn()} onSelectHouse={vi.fn()} />)],
    ["HouseInspector", renderToStaticMarkup(<HouseInspector chart={CHART_88} language={lang} selectedHouseNumber={7} selectedGraha={null} activeTab="summary" sheetDetent="half" onSelectHouse={vi.fn()} onSelectGraha={vi.fn()} onTabChange={vi.fn()} onDetentChange={vi.fn()} />)],
    ["KutumbaPage", renderToStaticMarkup(<KutumbaPage language={lang} members={[]} edges={[]} cursorDateIso="2026-12-29" playback="PAUSED" stepUnit="day" onAddMember={vi.fn()} onDeleteMember={vi.fn()} onCursorChange={vi.fn()} onStep={vi.fn()} onUnitChange={vi.fn()} onTogglePlayback={vi.fn()} onJumpBoundary={vi.fn()} />)],
    ["MilanPage", renderToStaticMarkup(<MilanPage language={lang} primary={PRIMARY_CAND} />)],
    ["NumerologyPage", renderToStaticMarkup(<NumerologyPage language={lang} fullName="" gender="Male" birthDateIso="1992-07-15" cursorDateIso="2026-12-29" familyMembers={[]} />)],
    ["AiSummariesPage", renderToStaticMarkup(<AiSummariesPage activeClient={base.activeClient} chart={CHART_88} cursorDateIso="2026-12-29" language={lang} kutumbaMembers={[]} aiConfigured={false} onOpenSettings={vi.fn()} />)],
    ["MilanAndMuhurtaBench", renderToStaticMarkup(<MilanAndMuhurtaBench language={lang} pair={null} batchRankings={[]} muhurtaEvent="Marriage" allowRikta={false} slots={[]} metrics={null} markers={[]} onEventChange={vi.fn()} onToggleRikta={vi.fn()} onSelectCandidate={vi.fn()} />)],
    ["PrashnaAndRectifyBench", renderToStaticMarkup(<PrashnaAndRectifyBench language={lang} horaryScheme="Kp249" horarySeed={108} queryHouse={7} significatorFilter="all" arudhaSignLabel="" applyingAspect="" rpFlags={[]} rectifyScanMs={null} rectifyOffsetSec={0} candidates={[]} selectedGraha="Saturn" remedyClass="Yogakaraka" housesRuled={[9, 10]} requestedRemedyKind="Daana" onHoraryChange={vi.fn()} onFilterChange={vi.fn()} onNudge={vi.fn()} onRunBacktest={vi.fn()} onRemedyChange={vi.fn()} />)],
    ["VaultAndByokPanel", renderToStaticMarkup(<VaultAndByokPanel language={lang} clients={[]} searchQuery="" offlineSummary="" byokProvider="Gemini" byokMaskedKey="" byokState={{ status: "IDLE" }} onSearchChange={vi.fn()} onSaveClient={vi.fn()} onResolveDuplicate={vi.fn()} onSaveSnapshot={vi.fn()} onRestoreSnapshot={vi.fn()} onExportFile={vi.fn()} onImportFile={vi.fn()} onCopyPrompt={vi.fn()} onSaveByok={vi.fn()} onClearByok={vi.fn()} />)],
    ["ShareActions", renderToStaticMarkup(<ShareActions language={lang} title="Test" presetLabel="Clinic" summary="Summary" baseUrl="https://tarayantra.local" letterhead={LETTERHEAD} />)],
    ["PrintReportSheet", renderToStaticMarkup(<PrintReportSheet preset="single_kundali" language={lang} title="Test" letterhead={LETTERHEAD} showLetterhead verificationUrl="https://tarayantra.local" chart={CHART_88} />)],
  ];
}

describe("Phase 8.8 Strict KN & HI Localization Isolation Audit", () => {
  it("enforces 100% EN/KN/HI key parity and zero unexpected Latin tokens in KN/HI bundles", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    expect(enKeys.length).toBeGreaterThan(700);
    for (const lang of ["kn", "hi"] as const) {
      for (const key of enKeys) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
      }
    }
  });

  it("localizes shared astro lookup helpers (Rashi, Nakshatra, Vara, Tithi) strictly into KN/HI scripts", () => {
    expect(getRashiName(0, "kn")).toMatch(KANNADA_RE);
    expect(getRashiName(0, "hi")).toMatch(DEVANAGARI_RE);
    expect(getNakshatraName(3, "kn")).toMatch(KANNADA_RE);
    expect(getNakshatraName(3, "hi")).toMatch(DEVANAGARI_RE);
    expect(getVaraName(0, "kn")).toMatch(KANNADA_RE);
    expect(getVaraName(0, "hi")).toMatch(DEVANAGARI_RE);
    expect(getTithiName(1, "kn")).toMatch(KANNADA_RE);
    expect(getTithiName(1, "hi")).toMatch(DEVANAGARI_RE);
  });

  it("renders every active UI screen, hub, workbench, and PDF preview in native KN and HI scripts with zero English UI leakage", () => {
    const forbiddenEnPhrases = [
      "Kundali / Chart",
      "Marriage Match (Vivaha Milan)",
      "Family Reading (Kutumba)",
      "New / Edit Client",
      "Save Family Member",
      "Clear Family Records",
      "Open API Key Settings",
      "API key not configured",
      "What Each Section Means",
      "Houses 1–12 &amp; Bhavadhipati",
      "Planetary Table",
      "Validate &amp; Save",
      "Clear Key",
      "Cast Live Prashna",
    ];
    for (const [lang, scriptRe] of [["kn", KANNADA_RE], ["hi", DEVANAGARI_RE]] as const) {
      for (const [name, html] of renderAllScreens(lang)) {
        expect(html, `${name} (${lang}) should contain native script`).toMatch(scriptRe);
        for (const phrase of forbiddenEnPhrases) {
          expect(html, `${name} (${lang}) leaked English phrase: ${phrase}`).not.toContain(phrase);
        }
      }
    }
  });

  it("emits strictly localized KN and HI PDF dossier lines via chartToPdfLines", () => {
    const knLines = chartToPdfLines(CHART_88, "", "kn").join("\n");
    const hiLines = chartToPdfLines(CHART_88, "", "hi").join("\n");
    expect(knLines).toMatch(KANNADA_RE);
    expect(hiLines).toMatch(DEVANAGARI_RE);
    for (const leak of ["Dasha Balance:", "Remedy Guardrail:", "What Each Section Means", "Strongest SAV support"]) {
      expect(knLines).not.toContain(leak);
      expect(hiLines).not.toContain(leak);
    }
  });
});
