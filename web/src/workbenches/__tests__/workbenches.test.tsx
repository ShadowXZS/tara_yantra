/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import milanSource from "../MilanAndMuhurtaBench.tsx?raw";
import kutumbaSource from "../NumerologyAndKutumbaBench.tsx?raw";
import prashnaSource from "../PrashnaAndRectifyBench.tsx?raw";
import vaultSource from "../VaultAndByokPanel.tsx?raw";
import { MilanAndMuhurtaBench, type MilanPairSummary, type MuhurtaSlotSummary } from "../MilanAndMuhurtaBench";
import {
  NumerologyAndKutumbaBench, detectDuplicateSoleRoles,
  type KutumbaMemberNode, type MatrixEdgeSummary,
} from "../NumerologyAndKutumbaBench";
import {
  PrashnaAndRectifyBench, evaluateRemedyGuardrail, filterPrashnaSignificators,
  type RpAbcdEntry,
} from "../PrashnaAndRectifyBench";
import { VaultAndByokPanel } from "../VaultAndByokPanel";
import type { VaultClientRecord } from "../../storage/vaultDb";
import { IMMEDIATE_RELATIONS } from "../../types/contracts";

const SAMPLE_PAIR: MilanPairSummary = {
  primaryId: "c-arjun",
  candidateId: "c-meera",
  ashtakootaRaw: 24,
  ashtakootaAdjusted: 29,
  pariharaApplied: true,
  pariharaReasons: ["Nadi Dosha cancelled: different pada"],
  dashakootaPassed: 7,
  girlRajju: "Shiro",
  boyRajju: "Shiro",
  rajjuWarning: "Critical",
  vedhaAfflicted: false,
  kujaCompatible: false,
  kujaNote: "Active Mars placement from Moon",
  dashaSandhiOverlap: true,
  dashaSandhiWarning: "Dasha transition overlap within 6 months",
  papaSamyaDiff: 2.5,
  papaSamyaBalanced: false,
  compositeScore: 68.5,
};

const SAMPLE_MUHURTA_SLOTS: readonly MuhurtaSlotSummary[] = [
  { rank: 1, label: "2026-05-14 07:10–08:45", lagnaLabel: "Taurus", score: 92.4, abhijit: false, beneficLagna: true, filteredFlags: [] },
  { rank: 2, label: "2026-05-18 11:52–12:40", lagnaLabel: "Leo", score: 86.1, abhijit: true, beneficLagna: true, filteredFlags: [] },
];

const SAMPLE_MEMBERS: readonly KutumbaMemberNode[] = [
  { clientId: "m-self", name: "Arjun", relation: "Son" },
  { clientId: "m-dad1", name: "Ramesh", relation: "Father" },
  { clientId: "m-dad2", name: "Suresh", relation: "Father" },
  { clientId: "m-mom", name: "Lakshmi", relation: "Mother" },
  { clientId: "m-wife", name: "Meera", relation: "Wife" },
];

const SAMPLE_MATRIX: readonly MatrixEdgeSummary[] = [
  { fromId: "m-dad1", toId: "m-self", relation: "Father", score: 8.4, sharedAxis: "Sun-Saturn 1/7" },
  { fromId: "m-self", toId: "m-dad1", relation: "Son", score: 7.9, sharedAxis: "9th lord link" },
];

const SAMPLE_RP_FLAGS: readonly RpAbcdEntry[] = [
  { graha: "Jupiter", inRulingPlanets: true, inAbcd: true, abcdGrades: ["A", "B"] },
  { graha: "Venus", inRulingPlanets: true, inAbcd: false, abcdGrades: [] },
  { graha: "Saturn", inRulingPlanets: false, inAbcd: true, abcdGrades: ["C"] },
  { graha: "Mercury", inRulingPlanets: false, inAbcd: false, abcdGrades: [] },
];

const SAMPLE_CLIENTS: readonly VaultClientRecord[] = [
  {
    clientId: "cl-1",
    displayName: "Meera Rao",
    birthDateIso: "1994-03-11",
    birthTimeLocal: "08:15",
    timezoneOffsetMinutes: 330,
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    placeLabel: "Bengaluru",
    birthTimeApproximate: false,
    phone: "+91 98450 11223",
    createdAtIso: "2026-01-01T00:00:00Z",
    updatedAtIso: "2026-01-02T00:00:00Z",
  },
];

describe("MilanAndMuhurtaBench", () => {
  it("renders Ashtakoota + Parihara, Shiro/Kantha warning, 1-10 batch rankings, and Muhurta filters", () => {
    const html = renderToStaticMarkup(
      <MilanAndMuhurtaBench
        pair={SAMPLE_PAIR}
        batchRankings={[SAMPLE_PAIR]}
        muhurtaEvent="Marriage"
        allowRikta={false}
        slots={SAMPLE_MUHURTA_SLOTS}
        metrics={{ daysScanned: 60, scanMs: 3.4, rejectedRikta: 9, rejectedVishti: 6, rejectedAshtamaChandra: 11 }}
        markers={[
          { kind: "SolarEclipse", dateIso: "2026-08-12", label: "Total Solar Eclipse" },
          { kind: "Sankranti", dateIso: "2026-05-15", label: "Vrishabha Sankranti" },
          { kind: "StationRetrograde", dateIso: "2026-06-29", label: "Saturn Retrograde" },
          { kind: "Gandanta", dateIso: "2026-05-21", label: "Ashlesha-Magha Gandanta" },
        ]}
        onEventChange={vi.fn()}
        onToggleRikta={vi.fn()}
        onSelectCandidate={vi.fn()}
      />,
    );

    expect(html).toContain("29 / 36");
    expect(html).toContain("Nadi Dosha cancelled");
    expect(html).toContain("Shiro");
    expect(html).toContain("7 / 10");
    expect(html).toContain("Dasha transition overlap");
    expect(html).toContain("3.4 ms");
    expect(html).toContain("Rikta");
    expect(html).toContain("Vishti");
    expect(html).toContain("Ashtama Chandra");
    expect(html).toContain("SolarEclipse");
    expect(html).toContain("Sankranti");
    expect(html).toContain("StationRetrograde");
    expect(html).toContain("Gandanta");
    expect(html).toContain("ty-touch-target");
    expect(html).toContain("ty-numeric");
  });
});

describe("NumerologyAndKutumbaBench", () => {
  it("enforces strict 5-role immediate family cap and flags duplicate sole roles lacking alternateNote", () => {
    const warnings = detectDuplicateSoleRoles([
      { edgeId: "e1", fromId: "m-self", toId: "m-dad1", relation: "Father" },
      { edgeId: "e2", fromId: "m-self", toId: "m-dad2", relation: "Father" },
      { edgeId: "e3", fromId: "m-self", toId: "m-mom", relation: "Mother", alternateNote: "step" },
      { edgeId: "e4", fromId: "m-self", toId: "m-mom2", relation: "Mother", alternateNote: "biological" },
    ]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.relation).toBe("Father");

    const html = renderToStaticMarkup(
      <NumerologyAndKutumbaBench
        numerology={{
          mulank: 5, bhagyank: 11, masterNumbers: [11], kua: 6,
          personalYear: 3, personalMonth: 7, personalDay: 9,
          gridCounts: [1, 1, 0, 1, 2, 1, 0, 1, 1],
          completedPlanes: ["4-5-6", "2-5-8"],
          missingDigits: [3, 7],
          chaldeanScore: 5, pythagoreanScore: 6,
          phoneResult: { normalized: "9845011223", total: 3, clash: false },
          plateResult: { normalized: "KA-01-XX-1234", total: 1, clash: true, reason: "Anti-number clash with 8" },
        }}
        members={SAMPLE_MEMBERS}
        edges={[
          { edgeId: "e1", fromId: "m-self", toId: "m-dad1", relation: "Father" },
          { edgeId: "e2", fromId: "m-self", toId: "m-dad2", relation: "Father" },
        ]}
        matrix={SAMPLE_MATRIX}
        heatmap={[
          { year: 2026, window: "Golden" },
          { year: 2027, window: "Pressure" },
        ]}
        saturnStatuses={[
          { memberId: "m-self", name: "Arjun", phase: "SadeSatiPeak" },
          { memberId: "m-mom", name: "Lakshmi", phase: "AshtamaShani" },
        ]}
        cursorDateIso="2028-06-15"
        onCursorChange={vi.fn()}
        onJumpBoundary={vi.fn()}
        onSelectMatrixEdge={vi.fn()}
        onAddMemberRole={vi.fn()}
      />,
    );

    for (const rel of IMMEDIATE_RELATIONS) {
      expect(html).toContain(`<option value="${rel}"`);
    }
    expect(html).not.toContain("Uncle");
    expect(html).not.toContain("Cousin");
    expect(html).toContain("Duplicate sole role");
    expect(html).toContain("4-5-6");
    expect(html).toContain("2-5-8");
    expect(html).toContain("KA-01-XX-1234");
    expect(html).toContain("11");
    expect(html).toContain("Sade Sati");
    expect(html).toContain("Ashtama Shani");
    expect(html).toContain("2026-01-01");
    expect(html).toContain("2040-12-31");
  });
});

describe("PrashnaAndRectifyBench", () => {
  it("filters live KP Ruling Planets by query-house ABCD significators and defaults to clinic coords", () => {
    expect(filterPrashnaSignificators(SAMPLE_RP_FLAGS, "rp_and_abcd").map((x) => x.graha)).toEqual(["Jupiter"]);
    expect(filterPrashnaSignificators(SAMPLE_RP_FLAGS, "rp_only").map((x) => x.graha)).toEqual(["Jupiter", "Venus"]);
    expect(filterPrashnaSignificators(SAMPLE_RP_FLAGS, "abcd_only").map((x) => x.graha)).toEqual(["Jupiter", "Saturn"]);

    const html = renderToStaticMarkup(
      <PrashnaAndRectifyBench
        horaryScheme="Kp249"
        horarySeed={108}
        queryHouse={7}
        significatorFilter="rp_and_abcd"
        arudhaSignLabel="Pisces"
        applyingAspect="Itthasala · Moon → Jupiter (60° · 1.2° applying)"
        rpFlags={SAMPLE_RP_FLAGS}
        rectifyScanMs={9.8}
        rectifyOffsetSec={0}
        candidates={[{ offsetMinutes: -2, score: 88.4, d9: "Taurus", d10: "Capricorn" }]}
        selectedGraha="Mars"
        remedyClass="Maraka"
        housesRuled={[2, 7]}
        requestedRemedyKind="StrengtheningRatna"
        onHoraryChange={vi.fn()}
        onFilterChange={vi.fn()}
        onNudge={vi.fn()}
        onRunBacktest={vi.fn()}
        onRemedyChange={vi.fn()}
      />,
    );

    expect(html).toContain("12.9716");
    expect(html).toContain("77.5946");
    expect(html).toContain("108 % 12 = 0");
    expect(html).toContain("Itthasala");
    expect(html).toContain("Jupiter");
    expect(html).not.toContain("Mercury");
    expect(html).toContain("9.8 ms");
    expect(html).toContain("−5s");
    expect(html).toContain("+5s");
    expect(html).toContain("−1m");
    expect(html).toContain("+1m");
  });

  it("blocks strengthening Ratna on FunctionalMalefic, Maraka, Badhaka, and dusthana lords while allowing Daana", () => {
    const marakaRatna = evaluateRemedyGuardrail("Mars", "Maraka", [2, 7], "StrengtheningRatna");
    expect(marakaRatna.allowed).toBe(false);
    expect(marakaRatna.reasons).toContain("MarakaLord");

    const badhakaRatna = evaluateRemedyGuardrail("Saturn", "Badhaka", [9], "StrengtheningRatna");
    expect(badhakaRatna.allowed).toBe(false);
    expect(badhakaRatna.reasons).toContain("BadhakaLord");

    const dusthanaRatna = evaluateRemedyGuardrail("Mercury", "FunctionalMalefic", [6, 8], "StrengtheningRatna");
    expect(dusthanaRatna.allowed).toBe(false);
    expect(dusthanaRatna.reasons).toContain("DusthanaLord");

    const marakaDaana = evaluateRemedyGuardrail("Mars", "Maraka", [2, 7], "Daana");
    expect(marakaDaana.allowed).toBe(true);
    expect(marakaDaana.reasons).toHaveLength(0);
  });
});

describe("VaultAndByokPanel", () => {
  it("shows Duplicate & Merge choices on matching Name+DOB or phone", () => {
    const html = renderToStaticMarkup(
      <VaultAndByokPanel
        clients={SAMPLE_CLIENTS}
        searchQuery=""
        candidateClient={{
          clientId: "cl-new",
          displayName: "meera rao",
          birthDateIso: "1994-03-11",
          birthTimeLocal: "08:20",
          timezoneOffsetMinutes: 330,
          latitudeDeg: 12.9716,
          longitudeDeg: 77.5946,
          placeLabel: "Bengaluru",
          birthTimeApproximate: false,
          phone: "98450-11223",
          createdAtIso: "2026-12-28T00:00:00Z",
          updatedAtIso: "2026-12-28T00:00:00Z",
        }}
        offlineSummary="Offline deterministic rule summary ready."
        byokProvider="Gemini"
        byokMaskedKey="AIzaSySecretKey99991234"
        byokState={{ status: "FAILURE", error: { code: "RateLimited", message: "HTTP 429 quota exceeded" }, recoveryHint: "Wait 60s or lower RPM cap.", failedAtMs: 100 }}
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

    expect(html).toContain("Update Existing");
    expect(html).toContain("Save as New");
    expect(html).toContain("••••1234");
    expect(html).not.toContain("AIzaSySecretKey99991234");
    expect(html).toContain("429");
    expect(html).toContain("Google AI Studio");
    expect(html).toContain("billing cap");
  });
});

describe("Workbench LOC, token, and zero-backend security invariants", () => {
  it("keeps every workbench file <= 150 LOC with no raw hex colors, fetch, analytics, or competing booleans", () => {
    const files: ReadonlyArray<readonly [string, string]> = [
      ["MilanAndMuhurtaBench.tsx", milanSource],
      ["NumerologyAndKutumbaBench.tsx", kutumbaSource],
      ["PrashnaAndRectifyBench.tsx", prashnaSource],
      ["VaultAndByokPanel.tsx", vaultSource],
    ];
    for (const [name, src] of files) {
      const lines = src.split("\n").length;
      expect(lines, `${name} exceeds 150 LOC (${lines})`).toBeLessThanOrEqual(150);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} contains analytics/telemetry`).not.toMatch(/gtag|posthog|mixpanel|sentry|analytics\./i);
      expect(src, `${name} contains competing boolean flags`).not.toMatch(/\b(isLoading|isError|isReady|isSuccess|hasFailed)\b/);
      expect(src, `${name} contains TypeScript escapes`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
