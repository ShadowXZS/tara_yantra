/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import milanSource from "../MilanAndMuhurtaBench.tsx?raw";
import kutumbaSource from "../../pages/KutumbaPage.tsx?raw";
import prashnaSource from "../PrashnaAndRectifyBench.tsx?raw";
import vaultSource from "../VaultAndByokPanel.tsx?raw";
import { MilanAndMuhurtaBench, type MilanPairSummary, type MuhurtaSlotSummary } from "../MilanAndMuhurtaBench";
import { KutumbaPage } from "../../pages/KutumbaPage";
import { validateAddKutumbaMember } from "../../state/consultationStore";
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

describe("KutumbaPage 6-role cap", () => {
  it("enforces strict 6-role immediate family cap and blocks duplicate sole roles", () => {
    const base = {
      memberId: "m1", name: "Father One", role: "Father" as const, birthDateIso: "1965-04-10",
      tobUnknown: false, birthTimeLocal: "08:00:00", placeLabel: "Bengaluru",
      latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
      fallbackNakshatra: "Rohini", fallbackRashi: "Taurus",
    };
    expect(validateAddKutumbaMember([base], { ...base, memberId: "m2", name: "Father Two" }).ok).toBe(false);
    expect(validateAddKutumbaMember([base], { ...base, memberId: "m3", name: "Sister One", role: "Sister" }).ok).toBe(true);

    const html = renderToStaticMarkup(
      <KutumbaPage
        members={[base]}
        edges={[]}
        cursorDateIso="2028-06-15"
        playback="PAUSED"
        stepUnit="day"
        onAddMember={vi.fn()}
        onDeleteMember={vi.fn()}
        onCursorChange={vi.fn()}
        onStep={vi.fn()}
        onUnitChange={vi.fn()}
        onTogglePlayback={vi.fn()}
        onJumpBoundary={vi.fn()}
      />,
    );

    for (const rel of IMMEDIATE_RELATIONS) {
      expect(html).toContain(`<option value="${rel}"`);
    }
    expect(html).not.toContain("Uncle");
    expect(html).not.toContain("Cousin");
    expect(html).toContain("Sade Sati");
  });
});

const SAMPLE_RP_FLAGS: readonly RpAbcdEntry[] = [
  { graha: "Jupiter", inRulingPlanets: true, inAbcd: true, abcdGrades: ["A", "B"] },
  { graha: "Venus", inRulingPlanets: true, inAbcd: false, abcdGrades: [] },
  { graha: "Saturn", inRulingPlanets: false, inAbcd: true, abcdGrades: ["C"] },
  { graha: "Mercury", inRulingPlanets: false, inAbcd: false, abcdGrades: [] },
];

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
    expect(html).toContain("Rate limit");
    expect(html).toContain("Google AI Studio");
    expect(html).toContain("billing cap");
  });
});

describe("Workbench LOC, token, and zero-backend security invariants", () => {
  it("keeps every workbench file <= 150 LOC with no raw hex colors, fetch, analytics, or competing booleans", () => {
    const files: ReadonlyArray<readonly [string, string]> = [
      ["MilanAndMuhurtaBench.tsx", milanSource],
      ["KutumbaPage.tsx", kutumbaSource],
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
