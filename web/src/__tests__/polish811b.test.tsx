/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import fiveAxisSrc from "../ai/fiveAxisLibrary.ts?raw";
import cacheSrc from "../ai/aiSummaryCache.ts?raw";
import storeSrc from "../state/consultationStore.ts?raw";
import kutumbaPageSrc from "../pages/KutumbaPage.tsx?raw";
import kutumbaInsightsSrc from "../components/kutumba/KutumbaInsights.tsx?raw";
import milanBenchSrc from "../workbenches/MilanAndMuhurtaBench.tsx?raw";
import numerologySrc from "../pages/NumerologyPage.tsx?raw";
import appSrc from "../App.tsx?raw";
import {
  HORIZON_SCOPES,
  LIFE_DOMAINS,
  MODULE_SCOPES,
  SHASTRIC_SYSTEMS,
  buildFiveAxisLibrary,
  formatFiveAxisContext,
} from "../ai/fiveAxisLibrary";
import {
  buildAiSummaryCacheKey,
  hashChartSignature,
  readCachedAiSummary,
  writeCachedAiSummary,
  type ChartBirthSignature,
  type SessionStorageLike,
} from "../ai/aiSummaryCache";
import {
  createConsultationStore,
  createInitialConsultationState,
  deriveFamilyLoShuCoverage,
  deriveMuhurtaSeeds,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import { KutumbaPage } from "../pages/KutumbaPage";
import { KutumbaInsights } from "../components/kutumba/KutumbaInsights";
import { NumerologyPage } from "../pages/NumerologyPage";
import { MilanAndMuhurtaBench } from "../workbenches/MilanAndMuhurtaBench";
import { App } from "../App";
import { translate } from "../i18n/i18n";
import type { StorageLike } from "../storage/localPrefs";
import type { ChartOutput } from "../types/contracts";

const memStorage = (): StorageLike => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};

const memSession = (): SessionStorageLike => {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
  };
};

const mkMember = (id: string, role: KutumbaMemberRecord["role"], name: string, dob: string, tobUnknown = false, nak = "Rohini", rashi = "Taurus"): KutumbaMemberRecord => ({
  memberId: id, name, role, birthDateIso: dob, tobUnknown,
  birthTimeLocal: tobUnknown ? "" : "08:30:00", placeLabel: "Bengaluru",
  latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
  fallbackNakshatra: nak, fallbackRashi: rashi,
});

const SAMPLE_CHART_A: ChartOutput = {
  chartId: "ch-a",
  input: {
    clientId: "secret-name-alpha", birthDateIso: "1992-05-14", birthTimeLocal: "06:30:00",
    timezoneOffsetMinutes: 330, latitudeDeg: 12.9716, longitudeDeg: 77.5946,
    placeLabel: "Bengaluru", birthTimeApproximate: false, ayanamsha: "Lahiri",
    nodeMode: "MeanNode", houseSystem: "WholeSign", backend: "Moshier", language: "en",
  },
  badge: {
    ayanamsha: "Lahiri", nodeMode: "MeanNode", houseSystem: "WholeSign", backend: "Moshier",
    ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)", computedAtIso: "2026-12-29T00:00:00Z", birthTimeApproximate: false,
  },
  julianDayUt: 2448756.5, ayanamshaDeg: 23.75, ascendantDeg: 42.5,
  grahas: [
    { graha: "Sun", longitudeDeg: 29.5, signIndex: 0, degreeInSign: 29.5, nakshatraIndex: 2, pada: 1, houseNumber: 12, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 185.0, signIndex: 6, degreeInSign: 5.0, nakshatraIndex: 13, pada: 4, houseNumber: 6, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 358.5, signIndex: 11, degreeInSign: 28.5, nakshatraIndex: 26, pada: 4, houseNumber: 11, speedDegPerDay: 0.72, isRetrograde: false, isCombust: false },
    { graha: "Mercury", longitudeDeg: 2.0, signIndex: 0, degreeInSign: 2.0, nakshatraIndex: 0, pada: 1, houseNumber: 12, speedDegPerDay: -0.4, isRetrograde: true, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 130.0, signIndex: 4, degreeInSign: 10.0, nakshatraIndex: 9, pada: 4, houseNumber: 4, speedDegPerDay: 0.12, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 295.0, signIndex: 9, degreeInSign: 25.0, nakshatraIndex: 22, pada: 1, houseNumber: 9, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, i) => ({ houseNumber: i + 1, longitudeDeg: ((i + 1) * 30) % 360, signIndex: (i + 1) % 12 })),
  vargas: [], sandhiAlerts: [], nodeMotionFlags: [],
  remedyGuardrails: [
    { graha: "Mars", classification: "Maraka", housesRuled: [7, 12] },
    { graha: "Saturn", classification: "Yogakaraka", housesRuled: [9, 10] },
  ],
};

describe("Phase 8.11b Household Lo Shu compensation & Title Case remedies", () => {
  it("excludes any digit present in at least one saved family member from household missing digits", () => {
    // Primary has 1,9,2,5,4 -> missing 3,6,7,8
    const base = deriveFamilyLoShuCoverage([], "1992-05-14");
    expect(base.missingDigits).toEqual([3, 6, 7, 8]);

    // Father brings 3 & 6; Sister brings 7 -> only 8 remains missing!
    const members = [
      mkMember("f1", "Father", "Ramesh", "1963-06-11"),
      mkMember("si1", "Sister", "Kavya", "1997-01-01"),
    ];
    const covered = deriveFamilyLoShuCoverage(members, "1992-05-14");
    expect(covered.missingDigits).toEqual([8]);

    // Mother brings 8 -> all 9 digits balanced (0 missing)
    const full = deriveFamilyLoShuCoverage([...members, mkMember("m1", "Mother", "Lakshmi", "1968-02-02")], "1992-05-14");
    expect(full.missingDigits).toEqual([]);
  });

  it("keeps Title Case remedies inside existing Lo Shu card across EN, KN, and HI without splitting cards", () => {
    const members = [mkMember("f1", "Father", "Ramesh", "1963-06-11")];
    const kiEn = renderToStaticMarkup(<KutumbaInsights members={members} cursorDateIso="2026-12-29" primaryBirthDateIso="1992-05-14" language="en" />);
    const npEn = renderToStaticMarkup(<NumerologyPage fullName="Client" gender="Male" birthDateIso="1992-05-14" cursorDateIso="2026-12-29" familyMembers={members} language="en" />);
    // Missing digits are 7 & 8 -> both views share exact Title Case remedies inside existing card
    for (const d of [7, 8]) {
      expect(kiEn).toContain(translate(`numerology.remedyChips.${d}.a`, "en"));
      expect(kiEn).toContain(translate(`numerology.remedyChips.${d}.b`, "en"));
      expect(npEn).toContain(translate(`numerology.remedyChips.${d}.a`, "en"));
      expect(npEn).toContain(translate(`numerology.remedyChips.${d}.b`, "en"));
    }
    // Digit 3 & 6 held by Father must NOT appear as missing remedies
    expect(kiEn).not.toContain(translate("numerology.missingRemedyLabel", "en", { digit: 3 }));
    expect(kiEn).not.toContain(translate("numerology.missingRemedyLabel", "en", { digit: 6 }));
    // Remedies stay inside the existing Combined Family Lo Shu card (empty BidirectionalPanel hidden)
    expect(kiEn.split('class="ty-ki-sub"').length - 1).toBe(4);
  });
});

describe("Phase 8.11b Scan Family Muhurta shortcut & pre-populated handoff", () => {
  it("hands off all saved Kutumba members into store muhurtaHandoff and renders them in Panchang & Muhurta", () => {
    const store = createConsultationStore(createInitialConsultationState("2026-12-29"), memStorage());
    store.addMember(mkMember("f1", "Father", "Ramesh", "1964-02-12", false, "Ashwini", "Aries"));
    store.addMember(mkMember("m1", "Mother", "Lakshmi", "1968-07-04", true, "Rohini", "Taurus"));
    store.addMember(mkMember("si1", "Sister", "Kavya", "1996-08-24", true, "Revati", "Pisces"));

    const seeds = store.scanFamilyMuhurta();
    expect(seeds).toHaveLength(3);
    expect(store.getState().muhurtaHandoff.prePopulated).toBe(true);
    expect(store.getState().muhurtaHandoff.members.map((m) => m.name)).toEqual(["Ramesh", "Lakshmi", "Kavya"]);
    expect(deriveMuhurtaSeeds(store.familyMembers)[1]?.moonNakshatraIndex).toBe(3);

    const ktHtml = renderToStaticMarkup(
      <KutumbaPage
        store={store} members={[]} edges={[]} cursorDateIso="2026-12-29"
        playback="PAUSED" stepUnit="day" language="en"
        onAddMember={vi.fn()} onDeleteMember={vi.fn()} onCursorChange={vi.fn()}
        onStep={vi.fn()} onUnitChange={vi.fn()} onTogglePlayback={vi.fn()} onJumpBoundary={vi.fn()}
      />,
    );
    expect(ktHtml).toContain("Scan Family Muhurta");

    const panchangHtml = renderToStaticMarkup(
      <MilanAndMuhurtaBench
        language="en" pair={null} batchRankings={[]} muhurtaEvent="Marriage" allowRikta={false}
        slots={[]} metrics={null} markers={[]} anchorDateIso="2026-12-29"
        familyMembers={seeds} onEventChange={vi.fn()} onToggleRikta={vi.fn()} onSelectCandidate={vi.fn()}
      />,
    );
    expect(panchangHtml).toContain("Ramesh");
    expect(panchangHtml).toContain("Lakshmi");
    expect(panchangHtml).toContain("Kavya");

    const appHtml = renderToStaticMarkup(<App store={store} initialPage="panchang" storage={memStorage()} />);
    expect(appHtml).toContain("Ramesh");
  });
});

describe("Phase 8.11b Five-Axis Diverse Library (deterministic, zero random)", () => {
  it("covers all 5 Shastric systems, 5 life domains, dual clarity, module/horizon scopes, and zero randomness", () => {
    expect(SHASTRIC_SYSTEMS).toEqual(["Parashari", "KP", "Jaimini", "DashaGochara", "NumerologyLoShu"]);
    expect(LIFE_DOMAINS).toHaveLength(5);
    expect(MODULE_SCOPES).toHaveLength(7);
    expect(HORIZON_SCOPES).toEqual(["current", "upcoming_10yr"]);
    expect(fiveAxisSrc).not.toMatch(/Math\.random|crypto\.getRandomValues/);

    const entryA = buildFiveAxisLibrary({
      module: "kundali", horizon: "current", language: "en",
      chart: SAMPLE_CHART_A, cursorDateIso: "2026-12-29",
      activeDasha: "Saturn / Jupiter / Mercury", mulank: 5, bhagyank: 4, missingDigits: [7, 8],
    });
    const entryARepeat = buildFiveAxisLibrary({
      module: "kundali", horizon: "current", language: "en",
      chart: SAMPLE_CHART_A, cursorDateIso: "2026-12-29",
      activeDasha: "Saturn / Jupiter / Mercury", mulank: 5, bhagyank: 4, missingDigits: [7, 8],
    });
    expect(entryA).toEqual(entryARepeat);
    expect(entryA.domains).toHaveLength(5);
    expect(entryA.conditions.tightConjunctions.some((c) => c.includes("Mars") && c.includes("Mercury"))).toBe(true);
    expect(entryA.conditions.retrogradeGrahas).toEqual(expect.arrayContaining(["Mercury", "Saturn"]));

    // Dual-audience clarity + functional-benefic-safe guardrail (Mars is Maraka -> no gemstone recommendation)
    const ctxText = formatFiveAxisContext(entryA);
    expect(ctxText).toContain("Mars");
    expect(ctxText).toMatch(/avoid.*gemstone|non-invasive/i);

    const entryDecade = buildFiveAxisLibrary({
      module: "kundali", horizon: "upcoming_10yr", language: "en",
      chart: SAMPLE_CHART_A, cursorDateIso: "2026-12-29",
      activeDasha: "Saturn / Jupiter / Mercury",
    });
    expect(entryDecade.horizonSummary).not.toBe(entryA.horizonSummary);
  });
});

describe("Phase 8.11b Name-free person-specific cache isolation", () => {
  it("excludes personal names from cache keys and isolates across birth signatures, dates, and EN/KN/HI", () => {
    const sigA: ChartBirthSignature = {
      birthDateIso: "1992-05-14", birthTimeLocal: "06:30:00",
      latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
      ayanamsha: "Lahiri", lagnaSignIndex: 1, moonSignIndex: 6, moonNakshatraIndex: 13, moonPada: 4,
    };
    const sigB: ChartBirthSignature = { ...sigA, birthDateIso: "1995-11-02", moonSignIndex: 10 };

    const keyName1 = buildAiSummaryCacheKey({
      module: "kundali", primaryId: "Aarav Secret Name", chartSignature: sigA,
      scoreOrDate: "2026-12-29", language: "en", provider: "gemini", model: "model-x",
    });
    const keyName2 = buildAiSummaryCacheKey({
      module: "kundali", primaryId: "Completely Different Name", chartSignature: sigA,
      scoreOrDate: "2026-12-29", language: "en", provider: "gemini", model: "model-x",
    });
    expect(keyName1).toBe(keyName2);
    expect(keyName1.toLowerCase()).not.toContain("aarav");
    expect(keyName1.toLowerCase()).not.toContain("secret");
    expect(keyName1.toLowerCase()).not.toContain("completely");
    expect(hashChartSignature(sigA)).not.toBe(hashChartSignature(sigB));

    const keySigB = buildAiSummaryCacheKey({
      module: "kundali", primaryId: "Aarav Secret Name", chartSignature: sigB,
      scoreOrDate: "2026-12-29", language: "en", provider: "gemini", model: "model-x",
    });
    const keyKn = buildAiSummaryCacheKey({
      module: "kundali", primaryId: "Aarav Secret Name", chartSignature: sigA,
      scoreOrDate: "2026-12-29", language: "kn", provider: "gemini", model: "model-x",
    });
    const keyHi = buildAiSummaryCacheKey({
      module: "kundali", primaryId: "Aarav Secret Name", chartSignature: sigA,
      scoreOrDate: "2026-12-29", language: "hi", provider: "gemini", model: "model-x",
    });
    expect(new Set([keyName1, keySigB, keyKn, keyHi]).size).toBe(4);

    const session = memSession();
    writeCachedAiSummary({ module: "kundali", primaryId: "N", chartSignature: sigA, scoreOrDate: "2026-12-29", language: "en", provider: "gemini", model: "m" }, "EN text", session);
    expect(readCachedAiSummary({ module: "kundali", primaryId: "N", chartSignature: sigA, scoreOrDate: "2026-12-29", language: "kn", provider: "gemini", model: "m" }, session)).toBeNull();
    expect(readCachedAiSummary({ module: "kundali", primaryId: "N", chartSignature: sigB, scoreOrDate: "2026-12-29", language: "en", provider: "gemini", model: "m" }, session)).toBeNull();
  });
});

describe("Phase 8.11b Static LOC & hygiene ceilings", () => {
  it("enforces strict LOC ceilings and zero type-escape violations across all touched modules", () => {
    const limits: ReadonlyArray<readonly [string, string, number]> = [
      ["fiveAxisLibrary.ts", fiveAxisSrc, 250],
      ["aiSummaryCache.ts", cacheSrc, 160],
      ["consultationStore.ts", storeSrc, 250],
      ["KutumbaPage.tsx", kutumbaPageSrc, 150],
      ["KutumbaInsights.tsx", kutumbaInsightsSrc, 150],
      ["MilanAndMuhurtaBench.tsx", milanBenchSrc, 150],
      ["NumerologyPage.tsx", numerologySrc, 150],
      ["App.tsx", appSrc, 150],
    ];
    for (const [name, src, maxLoc] of limits) {
      const count = src.trimEnd().split("\n").length;
      expect(count, `${name}: ${count} > ${maxLoc}`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} contains type escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
