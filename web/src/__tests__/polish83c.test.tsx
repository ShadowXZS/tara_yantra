/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import milanSrc from "../pages/MilanPage.tsx?raw";
import kutumbaSrc from "../pages/KutumbaPage.tsx?raw";
import benchSrc from "../workbenches/NumerologyAndKutumbaBench.tsx?raw";
import { KutumbaPage } from "../pages/KutumbaPage";
import {
  MilanPage,
  buildMilanJsonPayload,
  scoreMilanCandidate,
  type MilanCandidate,
} from "../pages/MilanPage";
import {
  consultationReducer,
  createInitialConsultationState,
  validateAddKutumbaMember,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import {
  NumerologyAndKutumbaBench,
  buildCombinedFamilyLoShu,
  buildHouseholdAnalysis,
  type KutumbaMemberNode,
  type MatrixEdgeSummary,
} from "../workbenches/NumerologyAndKutumbaBench";

const PRIMARY: MilanCandidate = {
  id: "p1", name: "Primary Native", gender: "Male", birthDateIso: "1990-08-15",
  birthTimeLocal: "07:20:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330, moonSignIndex: 2, moonNakshatraIndex: 4, moonPada: 3, marsHouse: 9,
};

const CANDIDATE_CLEAR: MilanCandidate = {
  id: "c1", name: "Candidate One", gender: "Female", birthDateIso: "1993-04-10",
  birthTimeLocal: "09:10:00", placeLabel: "Mysuru", latitudeDeg: 12.2958, longitudeDeg: 76.6394,
  timezoneOffsetMinutes: 330, moonSignIndex: 7, moonNakshatraIndex: 16, moonPada: 2, marsHouse: 7,
};

// Same Shiro Rajju group (index 4 & 13 both map to Shiro) and same Nadi (Mrigashira/Chitra)
const CANDIDATE_RAJJU_CRIT: MilanCandidate = {
  id: "c2", name: "Candidate Two", gender: "Female", birthDateIso: "1994-11-22",
  birthTimeLocal: "11:05:00", placeLabel: "Hubballi", latitudeDeg: 15.3647, longitudeDeg: 75.124,
  timezoneOffsetMinutes: 330, moonSignIndex: 2, moonNakshatraIndex: 13, moonPada: 1, marsHouse: 12,
};

const ASHTAKOOTA_NAMES = ["Varna", "Vashya", "Tara", "Yoni", "Graha Maitri", "Gana", "Bhakoot", "Nadi"] as const;
const DASHAKOOTA_NAMES = ["Dina", "Gana", "Mahendra", "Stree Deergha", "Yoni", "Rashi", "Rashyadhipati", "Vasya", "Rajju", "Vedha"] as const;

const mkMember = (
  id: string,
  role: KutumbaMemberRecord["role"],
  name: string,
  dob = "1970-01-15",
  tobUnknown = false,
  fallbackNakshatra = "Rohini",
  fallbackRashi = "Taurus",
): KutumbaMemberRecord => ({
  memberId: id, name, role, birthDateIso: dob, tobUnknown,
  birthTimeLocal: tobUnknown ? "" : "06:30:00", placeLabel: "Bengaluru",
  latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
  fallbackNakshatra, fallbackRashi,
});

describe("Phase 8.3c Vivaha Milan: Full 8 Ashtakoota + Parihara, 10 Dashakoota + Rajju, Dosha cards", () => {
  it("scores all 8 Ashtakoota factors with Parihara notes and all 10 Dashakoota factors (Dina-Vedha)", () => {
    const res = scoreMilanCandidate(PRIMARY, CANDIDATE_CLEAR, 1);
    expect(res.ashtakoota).toHaveLength(8);
    expect(res.ashtakoota.map((k) => k.name)).toEqual([...ASHTAKOOTA_NAMES]);
    expect(res.dashakoota).toHaveLength(10);
    expect(res.dashakoota.map((p) => p.name)).toEqual([...DASHAKOOTA_NAMES]);
    expect(res.kujaDetails.primaryActive).toBe(false);
    expect(res.kujaDetails.candidateActive).toBe(true);
    expect(res.papaDetails.primaryScore).toBeGreaterThanOrEqual(0);
    expect(res.papaDetails.candidateScore).toBeGreaterThanOrEqual(0);
    expect(res.dashaSandhiDetails.status).toMatch(/Clear|Overlap/);

    const crit = scoreMilanCandidate(PRIMARY, CANDIDATE_RAJJU_CRIT, 2);
    expect(crit.rajjuSeverity).toBe("Critical");
    expect(crit.rajjuAlert).toBe(true);
    expect(crit.pariharaReasons.some((r) => r.includes("Parihara"))).toBe(true);

    const payload = JSON.parse(buildMilanJsonPayload(PRIMARY, [res, crit]));
    expect(payload.matches[0].ashtakoota).toHaveLength(8);
    expect(payload.matches[0].dashakoota).toHaveLength(10);
  });

  it("renders all 8 Ashtakoota factors, all 10 Dashakoota factors with Rajju highlight, Kuja/Papa/Sandhi cards, and zero Arrow", () => {
    const html = renderToStaticMarkup(
      <MilanPage
        primary={PRIMARY}
        initialCandidates={[CANDIDATE_CLEAR, CANDIDATE_RAJJU_CRIT]}
        initialInspectId="c2"
      />,
    );
    for (const name of ASHTAKOOTA_NAMES) {
      expect(html).toContain(name);
    }
    for (const name of DASHAKOOTA_NAMES) {
      expect(html).toContain(name);
    }
    expect(html).toContain("Parihara");
    expect(html).toContain("Critical");
    expect(html).toContain("Shiro");
    expect(html).toContain("Kuja Dosha");
    expect(html).toContain("Papa Samya");
    expect(html).toContain("Dasha Sandhi");
    expect(html).toContain("Inspect");
    expect(html).toContain("Copy JSON");
    expect(html).toContain("Offline");
    expect(milanSrc.toLowerCase()).not.toContain("arrow");
    expect(milanSrc.toLowerCase()).not.toContain("duckdb");
  });
});

describe("Phase 8.3c Kutumba: Role caps, delete, TOB-unknown fallback & deep household analysis", () => {
  it("caps Father/Mother/Wife at 1 each, allows multiple Son/Daughter, and deletes cleanly", () => {
    let state = createInitialConsultationState("2027-06-15");
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("f1", "Father", "Dad 1", "1964-02-12") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("f2", "Father", "Dad 2", "1965-03-10") });
    expect(state.kutumbaMembers.filter((m) => m.role === "Father")).toHaveLength(1);
    expect(state.kutumbaError).toContain("Father");

    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("m1", "Mother", "Mom 1", "1968-07-04", true, "Rohini", "Taurus") });
    expect(validateAddKutumbaMember(state.kutumbaMembers, mkMember("m2", "Mother", "Mom 2")).ok).toBe(false);

    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("w1", "Wife", "Wife 1", "1993-09-21") });
    expect(validateAddKutumbaMember(state.kutumbaMembers, mkMember("w2", "Wife", "Wife 2")).ok).toBe(false);

    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("s1", "Son", "Son 1", "2018-05-06") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("s2", "Son", "Son 2", "2020-11-18") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("d1", "Daughter", "Daughter 1", "2022-08-29") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("d2", "Daughter", "Daughter 2", "2024-04-14") });
    expect(state.kutumbaMembers).toHaveLength(7);

    state = consultationReducer(state, { type: "DELETE_KUTUMBA_MEMBER", memberId: "s1" });
    expect(state.kutumbaMembers).toHaveLength(6);
    expect(state.familyEdges.some((e) => e.toId === "s1")).toBe(false);
  });

  it("computes bidirectional A↔B impact, 20-yr heatmap, Sade Sati, 9th/4th checks, and Family Lo Shu", () => {
    const members: readonly KutumbaMemberRecord[] = [
      mkMember("f1", "Father", "Ramesh", "1964-02-12", false, "Ashwini", "Aries"),
      mkMember("m1", "Mother", "Lakshmi", "1968-07-04", true, "Rohini", "Taurus"),
      mkMember("w1", "Wife", "Meera", "1993-09-21", false, "Anuradha", "Scorpio"),
      mkMember("s1", "Son", "Arav", "2020-11-18", false, "Shravana", "Capricorn"),
    ];
    const analysis = buildHouseholdAnalysis(members, "2027-06-15");
    expect(analysis.heatmap).toHaveLength(20);
    expect(analysis.heatmap.some((h) => h.window === "Golden" || h.window === "Pressure" || h.window === "Balanced")).toBe(true);
    expect(analysis.saturnStatuses.some((s) => s.phase === "SadeSatiPeak" || s.phase === "SadeSatiRising")).toBe(true);
    expect(analysis.parentalChecks.some((c) => c.relation === "Father" && c.house === 9)).toBe(true);
    expect(analysis.parentalChecks.some((c) => c.relation === "Mother" && c.house === 4)).toBe(true);
    const loShu = buildCombinedFamilyLoShu(members.map((m) => m.birthDateIso));
    expect(loShu.totalDigits).toBeGreaterThan(10);
    expect(loShu.gridCounts).toHaveLength(9);
  });

  it("renders KutumbaPage with A↔B impact, 20-yr windows, Sade Sati, 9th/4th checks, Family Lo Shu, fallback & timeline", () => {
    const members: readonly KutumbaMemberRecord[] = [
      mkMember("f1", "Father", "Ramesh", "1964-02-12", false, "Ashwini", "Aries"),
      mkMember("m1", "Mother", "Lakshmi", "1968-07-04", true, "Rohini", "Taurus"),
      mkMember("s1", "Son", "Arav", "2020-11-18", false, "Shravana", "Capricorn"),
    ];
    const html = renderToStaticMarkup(
      <KutumbaPage
        members={members}
        edges={[
          { edgeId: "e1", fromId: "primary", toId: "f1", relation: "Father" },
          { edgeId: "e2", fromId: "primary", toId: "m1", relation: "Mother" },
          { edgeId: "e3", fromId: "primary", toId: "s1", relation: "Son" },
        ]}
        cursorDateIso="2027-06-15"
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
    expect(html).toContain("Rohini / Taurus");
    expect(html).toContain("Nakshatra &amp; Rashi fallback");
    expect(html).toContain("↔");
    expect(html).toContain("20-Year");
    expect(html).toContain("Golden");
    expect(html).toContain("Pressure");
    expect(html).toContain("Sade Sati");
    expect(html).toContain("9th");
    expect(html).toContain("4th");
    expect(html).toContain("Family Lo Shu");
    expect(html).toContain("Gochara &amp; Dasha Timeline");
    expect(html).toContain("Delete");
  });

  it("renders full A↔B matrix, 20-yr heatmap, Sade Sati, 9th/4th checks, and Family Lo Shu in NumerologyAndKutumbaBench", () => {
    const members: readonly KutumbaMemberNode[] = [
      { clientId: "m-dad", name: "Ramesh", relation: "Father" },
      { clientId: "m-mom", name: "Lakshmi", relation: "Mother" },
      { clientId: "m-self", name: "Native", relation: "Son" },
    ];
    const matrix: readonly MatrixEdgeSummary[] = [
      { fromId: "m-dad", toId: "m-self", relation: "Father", score: 8.2, sharedAxis: "Sun-Saturn 1/7" },
      { fromId: "m-self", toId: "m-dad", relation: "Son", score: 7.5, sharedAxis: "9th lord link" },
    ];
    const html = renderToStaticMarkup(
      <NumerologyAndKutumbaBench
        fullName="Native Name"
        gender="Female"
        birthDateIso="1992-05-14"
        birthTimeLocal="06:30:00"
        numerology={null}
        members={members}
        edges={[
          { edgeId: "e1", fromId: "m-self", toId: "m-dad", relation: "Father" },
          { edgeId: "e2", fromId: "m-self", toId: "m-mom", relation: "Mother" },
        ]}
        matrix={matrix}
        heatmap={[{ year: 2027, window: "Golden" }, { year: 2028, window: "Pressure" }]}
        saturnStatuses={[{ memberId: "m-mom", name: "Lakshmi", phase: "SadeSatiRising" }]}
        cursorDateIso="2027-06-15"
        onCursorChange={vi.fn()}
        onJumpBoundary={vi.fn()}
        onSelectMatrixEdge={vi.fn()}
        onAddMemberRole={vi.fn()}
      />,
    );
    expect(html).toContain("Bidirectional");
    expect(html).toContain("↔");
    expect(html).toContain("Sun-Saturn 1/7");
    expect(html).toContain("Golden");
    expect(html).toContain("Pressure");
    expect(html).toContain("Sade Sati");
    expect(html).toContain("9th");
    expect(html).toContain("4th");
    expect(html).toContain("Family Lo Shu");
    expect(html).toContain("2026-01-01");
    expect(html).toContain("2040-12-31");
  });
});

describe("Phase 8.3c Static Invariants: <= 150 LOC, zero raw hex, zero Arrow", () => {
  it("keeps all 3 target UI files <= 150 LOC with zero raw hex colors, fetch, or any escapes", () => {
    const files: ReadonlyArray<readonly [string, string]> = [
      ["MilanPage.tsx", milanSrc],
      ["KutumbaPage.tsx", kutumbaSrc],
      ["NumerologyAndKutumbaBench.tsx", benchSrc],
    ];
    for (const [name, src] of files) {
      expect(src.split("\n").length, `${name} exceeds 150 LOC`).toBeLessThanOrEqual(150);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
