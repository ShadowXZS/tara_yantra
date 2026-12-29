/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import appSrc from "../App.tsx?raw";
import insightsSrc from "../components/kutumba/KutumbaInsights.tsx?raw";
import kutumbaSrc from "../pages/KutumbaPage.tsx?raw";
import numerologySrc from "../pages/NumerologyPage.tsx?raw";
import storeSrc from "../state/consultationStore.ts?raw";
import { App } from "../App";
import { KutumbaInsights } from "../components/kutumba/KutumbaInsights";
import { KutumbaPage } from "../pages/KutumbaPage";
import { NumerologyPage, analyzePhone, analyzeVehiclePlate, suggestNameLetters } from "../pages/NumerologyPage";
import {
  KUTUMBA_STORAGE_KEY,
  consultationReducer,
  createConsultationStore,
  createInitialConsultationState,
  hydrateConsultationPreferences,
  validateAddKutumbaMember,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import type { StorageLike } from "../storage/localPrefs";

const createMemoryStorage = (): StorageLike & { dump(): Record<string, string> } => {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
    removeItem: (key) => { map.delete(key); },
    dump: () => Object.fromEntries(map.entries()),
  };
};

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

describe("Phase 8.4d Store: Sister multi-entry, caps, derived insights & persistence", () => {
  it("allows multiple Sisters, caps Father/Mother/Wife at 1, and mentions Sister in invalid role message", () => {
    let state = createInitialConsultationState("2027-06-15");
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("f1", "Father", "Ramesh", "1964-02-12") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("f2", "Father", "Second Dad", "1965-03-10") });
    expect(state.kutumbaMembers.filter((m) => m.role === "Father")).toHaveLength(1);
    expect(state.kutumbaError).toContain("Father");

    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("si1", "Sister", "Kavya", "1996-08-24", false, "Chitra", "Virgo") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("si2", "Sister", "Ananya", "1999-11-09", true, "Revati", "Pisces") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("s1", "Son", "Arav", "2020-05-06") });
    state = consultationReducer(state, { type: "ADD_KUTUMBA_MEMBER", member: mkMember("d1", "Daughter", "Diya", "2022-09-14") });
    expect(state.kutumbaMembers.filter((m) => m.role === "Sister")).toHaveLength(2);
    expect(state.kutumbaMembers).toHaveLength(5);

    const invalid = validateAddKutumbaMember(state.kutumbaMembers, { ...mkMember("x1", "Father", "X"), role: "Uncle" as KutumbaMemberRecord["role"] });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.reason).toContain("Sister");

    state = consultationReducer(state, { type: "DELETE_KUTUMBA_MEMBER", memberId: "si1" });
    expect(state.kutumbaMembers.filter((m) => m.role === "Sister")).toHaveLength(1);
    expect(state.familyEdges.some((e) => e.toId === "si1")).toBe(false);
  });

  it("persists familyMembers across refresh and exposes store getters/derived insights", () => {
    const storage = createMemoryStorage();
    const store1 = createConsultationStore(createInitialConsultationState("2027-06-15"), storage);
    store1.addMember(mkMember("f1", "Father", "Ramesh", "1964-02-12", false, "Ashwini", "Aries"));
    store1.addMember(mkMember("m1", "Mother", "Lakshmi", "1968-07-04", true, "Rohini", "Taurus"));
    store1.addMember(mkMember("si1", "Sister", "Kavya", "1996-08-24", false, "Chitra", "Virgo"));

    expect(store1.familyMembers).toHaveLength(3);
    expect(store1.familyLoShuCoverage.totalDigits).toBeGreaterThan(15);
    expect(store1.bidirectionalImpacts).toHaveLength(3);
    expect(store1.houseCrossChecks).toHaveLength(2);
    expect(storage.getItem(KUTUMBA_STORAGE_KEY)).not.toBeNull();

    const store2 = createConsultationStore(createInitialConsultationState("2027-06-15"), storage);
    store2.dispatch({ type: "HYDRATE_PREFS", prefs: hydrateConsultationPreferences(storage) });
    expect(store2.familyMembers).toHaveLength(3);
    expect(store2.familyMembers.some((m) => m.name === "Kavya" && m.role === "Sister")).toBe(true);
    expect(store2.houseCrossChecks.some((c) => c.relation === "Father" && c.house === 9)).toBe(true);
    expect(store2.houseCrossChecks.some((c) => c.relation === "Mother" && c.house === 4)).toBe(true);

    store2.deleteMember("si1");
    const store3 = createConsultationStore(createInitialConsultationState("2027-06-15"), storage);
    store3.dispatch({ type: "HYDRATE_PREFS", prefs: hydrateConsultationPreferences(storage) });
    expect(store3.familyMembers).toHaveLength(2);
  });
});

describe("Phase 8.4d Cross-Page Sync: Kutumba -> Numerology without stale N/A", () => {
  it("immediately populates Numerology Family Lo Shu, edges & 9th/4th checks from shared Kutumba store", () => {
    const storage = createMemoryStorage();
    const store = createConsultationStore({
      ...createInitialConsultationState("2027-06-15"),
      onboardingComplete: true,
      activeClient: {
        fullName: "Aarav Kulkarni", gender: "Male", birthDateIso: "1992-05-14",
        birthTimeLocal: "06:30:00", birthTimeApproximate: false, placeLabel: "Bengaluru",
        latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
        tzRuleNote: "IST", locationSource: "offline",
      },
    }, storage);

    store.addMember(mkMember("f1", "Father", "Ramesh", "1964-02-12", false, "Ashwini", "Aries"));
    store.addMember(mkMember("si1", "Sister", "Kavya", "1996-08-24", false, "Chitra", "Virgo"));

    const html = renderToStaticMarkup(<App store={store} storage={storage} initialPage="numerology" />);
    expect(html).toContain("Family Lo Shu");
    expect(html).toContain("Ramesh");
    expect(html).toContain("Kavya");
    expect(html).toContain("Sister");
    expect(html).toContain("9th House");
    expect(html).toContain("Pitru");
    expect(html).toContain("Ramesh ↔ Kavya");
    expect(html).not.toContain("No bidirectional edges yet");
    expect(html).not.toContain("9th / 4th House Checks: N/A");
    expect(html).not.toContain("Family Lo Shu: N/A");
  });
});

describe("Phase 8.4d KutumbaInsights & KutumbaPage: Deep prose, Sister, AM/PM TOB & geocoder", () => {
  it("renders rich astrologer prose across all 5 insight panels in KutumbaInsights", () => {
    const members: readonly KutumbaMemberRecord[] = [
      mkMember("f1", "Father", "Ramesh", "1964-02-12", false, "Ashwini", "Aries"),
      mkMember("m1", "Mother", "Lakshmi", "1968-07-04", true, "Rohini", "Taurus"),
      mkMember("si1", "Sister", "Kavya", "1996-08-24", false, "Chitra", "Virgo"),
    ];
    const html = renderToStaticMarkup(<KutumbaInsights members={members} cursorDateIso="2027-06-15" primaryBirthDateIso="1992-05-14" />);
    expect(html).toContain("Bidirectional Impact");
    expect(html).toContain("orb");
    expect(html).toContain("Dasha ripple");
    expect(html).toContain("Sade Sati");
    expect(html).toContain("Ashtama Shani");
    expect(html).toContain("Rising");
    expect(html).toContain("Peak");
    expect(html).toContain("Setting");
    expect(html).toContain("Pitru");
    expect(html).toContain("Matru");
    expect(html).toContain("20-Year");
    expect(html).toContain("Golden");
    expect(html).toContain("Balanced");
    expect(html).toContain("Pressure");
    expect(html).toContain("Combined Family Lo Shu Balancing");
  });

  it("renders KutumbaPage with Sister option, AM/PM TOB toggle, geocoder lookup, fallback & KutumbaInsights", () => {
    const members: readonly KutumbaMemberRecord[] = [
      mkMember("f1", "Father", "Ramesh", "1964-02-12"),
      mkMember("si1", "Sister", "Kavya", "1996-08-24", true, "Revati", "Pisces"),
    ];
    const html = renderToStaticMarkup(
      <KutumbaPage
        members={members}
        edges={[{ edgeId: "e1", fromId: "primary", toId: "f1", relation: "Father" }]}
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
    expect(html).toContain("Sister");
    expect(html).toContain('aria-label="AM or PM"');
    expect(html).toContain(">AM<");
    expect(html).toContain(">PM<");
    expect(html).toContain("Revati / Pisces");
    expect(html).toContain("Lookup");
    expect(html).toContain("Gochara &amp; Dasha Timeline");
    expect(html).toContain("Pitru");
  });
});

describe("Phase 8.4d NumerologyPage: Core numbers, planes, remedies, sandbox & analyzers", () => {
  it("computes phone/plate checks and letter suggestions accurately", () => {
    const phone = analyzePhone("9876543210", 1, 8);
    expect(phone.normalized).toBe("9876543210");
    expect(phone.validLength).toBe(true);
    expect(phone.total).toBe(9);

    const plate = analyzeVehiclePlate("KA-01-XX-1234", 5, 3);
    expect(plate.normalized).toBe("KA01XX1234");
    expect(plate.total).toBeGreaterThanOrEqual(1);
    expect(plate.total).toBeLessThanOrEqual(9);

    const suggestions = suggestNameLetters(5, 1);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions[0]?.letters.length).toBeGreaterThan(0);
  });

  it("renders Core Numbers, Master 11/22/33, Kua directions, Personal Y/M/D, 3x3 planes, remedies, sandbox & phone/plate analyzers", () => {
    const html = renderToStaticMarkup(
      <NumerologyPage
        fullName="Aarav Kulkarni"
        gender="Male"
        birthDateIso="1992-11-29"
        cursorDateIso="2027-06-15"
        familyMembers={[
          mkMember("f1", "Father", "Ramesh", "1964-02-12"),
          mkMember("si1", "Sister", "Kavya", "1996-08-24"),
        ]}
      />,
    );
    expect(html).toContain("Mulank");
    expect(html).toContain("Bhagyank");
    expect(html).toContain("Master");
    expect(html).toContain("11");
    expect(html).toContain("Kua");
    expect(html).toContain("Lucky Directions");
    expect(html).toContain("Personal Year");
    expect(html).toContain("Personal Month");
    expect(html).toContain("Personal Day");
    for (const plane of ["4-9-2", "3-5-7", "8-1-6", "9-5-1", "4-5-6", "2-5-8"]) {
      expect(html).toContain(plane);
    }
    expect(html).toContain("Remedy");
    expect(html).toContain("Chaldean");
    expect(html).toContain("Pythagorean");
    expect(html).toContain("Letter Suggestions");
    expect(html).toContain("Phone");
    expect(html).toContain("Vehicle Plate");
    expect(html).toContain("Family Lo Shu Balancing");
    expect(html).not.toContain("N/A");
  });
});

describe("Phase 8.4d Static Invariants: LOC ceilings, zero raw hex, zero any", () => {
  it("enforces consultationStore.ts <= 250 LOC and all UI files <= 150 LOC with zero raw hex/any", () => {
    expect(storeSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(250);
    expect(storeSrc).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    const uiFiles: ReadonlyArray<readonly [string, string]> = [
      ["KutumbaInsights.tsx", insightsSrc],
      ["KutumbaPage.tsx", kutumbaSrc],
      ["NumerologyPage.tsx", numerologySrc],
      ["App.tsx", appSrc],
    ];
    for (const [name, src] of uiFiles) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} exceeds 150 LOC (${lines})`).toBeLessThanOrEqual(150);
      expect(src, `${name} contains raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
    }
  });
});
