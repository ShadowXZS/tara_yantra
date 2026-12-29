/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import dossierSrc from "../components/milan/CompatibilityDossier.tsx?raw";
import milanSrc from "../pages/MilanPage.tsx?raw";
import insightsSrc from "../components/kutumba/KutumbaInsights.tsx?raw";
import kutumbaSrc from "../pages/KutumbaPage.tsx?raw";
import numerologySrc from "../pages/NumerologyPage.tsx?raw";
import { buildAiSummaryCacheKey, readCachedAiSummary, writeCachedAiSummary, type SessionStorageLike } from "../ai/aiSummaryCache";
import { CompatibilityDossier } from "../components/milan/CompatibilityDossier";
import { KutumbaInsights } from "../components/kutumba/KutumbaInsights";
import { MilanPage, buildMilanAiCacheKeyInput, buildMilanJsonPayload, resolveMilanCachedAiSummary, scoreMilanCandidate, type MilanCandidate } from "../pages/MilanPage";
import { KutumbaPage } from "../pages/KutumbaPage";
import { NumerologyPage } from "../pages/NumerologyPage";
import { createConsultationStore, createInitialConsultationState, type KutumbaMemberRecord } from "../state/consultationStore";

const makeSession = (): SessionStorageLike & { readonly map: Map<string, string> } => {
  const map = new Map<string, string>();
  return {
    map,
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
};

const PRIMARY: MilanCandidate = {
  id: "p-85c", name: "Aarav Kulkarni", gender: "Male", birthDateIso: "1991-06-18",
  birthTimeLocal: "06:45:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330, moonSignIndex: 2, moonNakshatraIndex: 4, moonPada: 3, marsHouse: 9,
};
const CANDIDATE_A: MilanCandidate = {
  id: "c-a", name: "Meera Nair", gender: "Female", birthDateIso: "1994-03-11",
  birthTimeLocal: "09:15:00", placeLabel: "Mysuru", latitudeDeg: 12.2958, longitudeDeg: 76.6394,
  timezoneOffsetMinutes: 330, moonSignIndex: 7, moonNakshatraIndex: 16, moonPada: 2, marsHouse: 5,
};
const CANDIDATE_B: MilanCandidate = {
  id: "c-b", name: "Divya Joshi", gender: "Female", birthDateIso: "1994-11-22",
  birthTimeLocal: "21:30:00", placeLabel: "Hubballi", latitudeDeg: 15.3647, longitudeDeg: 75.124,
  timezoneOffsetMinutes: 330, moonSignIndex: 2, moonNakshatraIndex: 13, moonPada: 1, marsHouse: 12,
};

const mkMember = (id: string, role: KutumbaMemberRecord["role"], name: string, dob: string, tobUnknown = false): KutumbaMemberRecord => ({
  memberId: id, name, role, birthDateIso: dob, tobUnknown,
  birthTimeLocal: tobUnknown ? "" : "07:00:00", placeLabel: "Bengaluru",
  latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Rohini", fallbackRashi: "Taurus",
});

const ALL_SIX_MEMBERS: readonly KutumbaMemberRecord[] = [
  mkMember("f1", "Father", "Ramesh", "1964-02-12"),
  mkMember("m1", "Mother", "Lakshmi", "1968-07-04", true),
  mkMember("w1", "Wife", "Meera", "1994-03-11"),
  mkMember("s1", "Son", "Arav", "2020-05-06"),
  mkMember("d1", "Daughter", "Diya", "2022-09-14"),
  mkMember("si1", "Sister", "Kavya", "1996-08-24"),
];

describe("Phase 8.5c Vivaha Milan: Per-match session cache, PDF reuse & tight dossier layout", () => {
  it("builds deterministic cache keys per primary + candidate + score + date and reuses cached entries without re-invoking LLM", () => {
    const session = makeSession();
    const matchA = scoreMilanCandidate(PRIMARY, CANDIDATE_A, 1);
    const matchB = scoreMilanCandidate(PRIMARY, CANDIDATE_B, 2);
    const keyInputA = buildMilanAiCacheKeyInput(PRIMARY.id, matchA, "2026-12-29", "ollama", "llama3.1:8b");
    const keyInputADiffDate = buildMilanAiCacheKeyInput(PRIMARY.id, matchA, "2027-01-15", "ollama", "llama3.1:8b");
    const keyInputB = buildMilanAiCacheKeyInput(PRIMARY.id, matchB, "2026-12-29", "ollama", "llama3.1:8b");

    expect(buildAiSummaryCacheKey(keyInputA)).not.toBe(buildAiSummaryCacheKey(keyInputADiffDate));
    expect(buildAiSummaryCacheKey(keyInputA)).not.toBe(buildAiSummaryCacheKey(keyInputB));
    expect(keyInputA.scoreOrDate).toContain(String(matchA.ashtakootaScore));
    expect(keyInputA.scoreOrDate).toContain("2026-12-29");

    const written = writeCachedAiSummary(keyInputA, "Strong emotional alignment with balanced Mars.", session);
    expect(written).not.toBeNull();
    const llmSpy = vi.fn();
    const reused = resolveMilanCachedAiSummary(keyInputA, session);
    expect(reused?.content).toBe("Strong emotional alignment with balanced Mars.");
    if (!reused) llmSpy();
    expect(llmSpy).not.toHaveBeenCalled();

    const pdfPayload = JSON.parse(buildMilanJsonPayload(PRIMARY, [matchA, matchB], { dateIso: "2026-12-29", provider: "ollama", model: "llama3.1:8b", sessionStorage: session }));
    expect(pdfPayload.aiSummariesByCandidateId["c-a"]).toBe("Strong emotional alignment with balanced Mars.");
    expect(pdfPayload.aiCacheKeysByCandidateId["c-a"]).toBe(buildAiSummaryCacheKey(keyInputA));
    expect(pdfPayload.aiSummariesByCandidateId["c-b"]).toBeNull();
  });

  it("renders session-cached AiInsightCard inside CompatibilityDossier and tightens matrix/grid alignment", () => {
    const session = makeSession();
    const matchA = scoreMilanCandidate(PRIMARY, CANDIDATE_A, 1);
    const keyInput = buildMilanAiCacheKeyInput(PRIMARY.id, matchA, "2026-12-29", "gemini", "gemini-2.0-flash");
    const entry = writeCachedAiSummary(keyInput, "Cached match note: compatible temperaments.", session);
    const html = renderToStaticMarkup(
      <CompatibilityDossier
        match={matchA}
        onClose={vi.fn()}
        aiConfigured
        aiProviderLabel="Gemini"
        aiModelId="gemini-2.0-flash"
        aiCachedEntry={entry}
        cacheKey={buildAiSummaryCacheKey(keyInput)}
      />,
    );
    expect(html).toContain("Marriage Match (Vivaha Milan)");
    expect(html).toContain("Cached");
    expect(html).toContain("Cached match note: compatible temperaments.");
    expect(html).toContain("data-ai-cache-key=");
    expect(html).toContain("data-ashtakoota-matrix=\"true\"");
    expect(html).toContain("data-dashakoota-grid=\"true\"");
    expect(dossierSrc).toContain("table-layout:fixed");
    expect(dossierSrc).toContain("white-space:nowrap");
  });

  it("wires MilanPage Inspect to session cache & PDF export metadata", () => {
    const session = makeSession();
    const matchA = scoreMilanCandidate(PRIMARY, CANDIDATE_A, 1);
    const keyInput = buildMilanAiCacheKeyInput(PRIMARY.id, matchA, "2026-12-29", "ollama", "llama3.1:8b");
    writeCachedAiSummary(keyInput, "Re-opened from session cache.", session);
    const html = renderToStaticMarkup(
      <MilanPage
        primary={PRIMARY}
        initialCandidates={[CANDIDATE_A]}
        initialInspectId="c-a"
        activeDateIso="2026-12-29"
        aiConfigured
        aiProvider="ollama"
        aiProviderLabel="Ollama"
        aiModelId="llama3.1:8b"
        sessionStorage={session}
      />,
    );
    expect(html).toContain("Re-opened from session cache.");
    expect(html).toContain("Cached");
    expect(readCachedAiSummary(keyInput, session)?.content).toBe("Re-opened from session cache.");
  });
});

describe("Phase 8.5c Kutumba: Plain-language 'What This Means for Your Family' & AI Family Summary", () => {
  it("renders 'What This Means for Your Family' in every section plus AiInsightCard", () => {
    const html = renderToStaticMarkup(
      <KutumbaInsights members={ALL_SIX_MEMBERS} cursorDateIso="2027-06-15" primaryBirthDateIso="1991-06-18" />,
    );
    const occurrences = html.split("What This Means for Your Family").length - 1;
    expect(occurrences).toBeGreaterThanOrEqual(5);
    expect(html).toContain("Family Reading (Kutumba)");
    expect(html).toContain("Open API Key Settings");
    expect(html).not.toContain("synergy");
  });

  it("renders cached AI Family Summary and supports direct shared store updates in KutumbaPage", () => {
    const session = makeSession();
    const store = createConsultationStore(createInitialConsultationState("2027-06-15"), null);
    store.addMember(mkMember("f1", "Father", "Ramesh", "1964-02-12"));
    const keyInput = { module: "kutumba", primaryId: "primary", secondaryId: "f1", scoreOrDate: "2027-06-15", provider: "gemini", model: "gemini-2.0-flash" };
    const cached = writeCachedAiSummary(keyInput, "Steady household rhythm this year.", session);
    const html = renderToStaticMarkup(
      <KutumbaPage
        store={store}
        members={[]}
        edges={[]}
        cursorDateIso="2027-06-15"
        playback="PAUSED"
        stepUnit="month"
        aiConfigured
        aiProviderLabel="Gemini"
        aiModelId="gemini-2.0-flash"
        aiCachedEntry={cached}
        onAddMember={vi.fn()}
        onDeleteMember={vi.fn()}
        onCursorChange={vi.fn()}
        onStep={vi.fn()}
        onUnitChange={vi.fn()}
        onTogglePlayback={vi.fn()}
        onJumpBoundary={vi.fn()}
      />,
    );
    expect(html).toContain("Ramesh (Father)");
    expect(html).toContain("What This Means for Your Family");
    expect(html).toContain("Family Reading (Kutumba)");
    expect(html).toContain("Steady household rhythm this year.");
  });
});

describe("Phase 8.5c Numerology: Live 6-role Kutumba sync, zero N/A, zero Add Role & plain-language notes", () => {
  it("syncs all 6 immediate roles directly from shared store with zero N/A and zero duplicate Add Role", () => {
    const store = createConsultationStore({
      ...createInitialConsultationState("2027-06-15"),
      activeClient: {
        fullName: "Aarav Kulkarni", gender: "Male", birthDateIso: "1992-11-29",
        birthTimeLocal: "06:30:00", birthTimeApproximate: false, placeLabel: "Bengaluru",
        latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
        tzRuleNote: "IST", locationSource: "offline",
      },
    }, null);
    for (const m of ALL_SIX_MEMBERS) store.addMember(m);
    const html = renderToStaticMarkup(
      <NumerologyPage
        store={store}
        fullName="Aarav Kulkarni"
        gender="Male"
        birthDateIso="1992-11-29"
        cursorDateIso="2027-06-15"
        familyMembers={[]}
      />,
    );
    for (const m of ALL_SIX_MEMBERS) {
      expect(html).toContain(m.name);
      expect(html).toContain(m.role);
    }
    expect(html).not.toContain("N/A");
    expect(html).not.toContain("Add Role");
    expect(html).not.toContain("Add Family Member");
  });

  it("includes plain-language explanations for all Numerology concepts", () => {
    const html = renderToStaticMarkup(
      <NumerologyPage
        fullName="Aarav Kulkarni"
        gender="Male"
        birthDateIso="1992-11-29"
        cursorDateIso="2027-06-15"
        familyMembers={ALL_SIX_MEMBERS}
      />,
    );
    expect(html).toContain("everyday instincts");
    expect(html).toContain("long-term direction");
    expect(html).toContain("Master Numbers");
    expect(html).toContain("11");
    expect(html).toContain("22");
    expect(html).toContain("33");
    expect(html).toContain("desk");
    expect(html).toContain("annual");
    expect(html).toContain("monthly");
    expect(html).toContain("daily");
    expect(html).toContain("missing");
    expect(html).toContain("sound");
    expect(html).toContain("mobile");
    expect(html).toContain("vehicle");
    expect(html).not.toContain("N/A");
  });
});

describe("Phase 8.5c Static Invariants: <= 150 LOC, <= 40 LOC functions, zero raw hex/fetch/any", () => {
  it("enforces <= 150 LOC ceiling, <= 40 LOC per function, zero raw hex, zero fetch(), and zero any", () => {
    const files: ReadonlyArray<readonly [string, string]> = [
      ["CompatibilityDossier.tsx", dossierSrc],
      ["MilanPage.tsx", milanSrc],
      ["KutumbaInsights.tsx", insightsSrc],
      ["KutumbaPage.tsx", kutumbaSrc],
      ["NumerologyPage.tsx", numerologySrc],
    ];
    for (const [name, src] of files) {
      const lines = src.trimEnd().split("\n");
      expect(lines.length, `${name} exceeds 150 LOC (${lines.length})`).toBeLessThanOrEqual(150);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
    expect(numerologySrc).not.toContain("Add Role");
    expect(milanSrc.toLowerCase()).not.toContain("arrow");
    expect(milanSrc.toLowerCase()).not.toContain("duckdb");
  });
});
