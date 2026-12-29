/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import storeSrc from "../state/consultationStore.ts?raw";
import {
  circularOrbDeg,
  createConsultationStore,
  createInitialConsultationState,
  deriveBidirectionalImpacts,
  deriveMemberKundalis,
  deriveSaturnOverlapWindows,
  deriveSisterCrossChecks,
  evaluateSaturnPhase,
  isTightConjunction,
  parashariAspectOffsets,
  relativeHouseOverlay,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import type { StorageLike } from "../storage/localPrefs";

const createMemoryStorage = (): StorageLike => {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
};

const mkMember = (
  id: string,
  role: KutumbaMemberRecord["role"],
  name: string,
  dob = "1990-05-15",
  tobUnknown = false,
  fallbackNakshatra = "Rohini",
  fallbackRashi = "Taurus",
): KutumbaMemberRecord => ({
  memberId: id,
  name,
  role,
  birthDateIso: dob,
  tobUnknown,
  birthTimeLocal: tobUnknown ? "" : "08:30:00",
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra,
  fallbackRashi,
});

describe("Phase 8.11a Kutumba exact circular math & Drishti", () => {
  it("computes wraparound conjunction orb accurately across 359° <-> 0° and asymmetric house overlays", () => {
    expect(circularOrbDeg(359, 1)).toBeCloseTo(2.0, 9);
    expect(circularOrbDeg(1, 359)).toBeCloseTo(2.0, 9);
    expect(circularOrbDeg(359.5, 0.5)).toBeCloseTo(1.0, 9);
    expect(isTightConjunction(359, 1)).toBe(true);
    expect(isTightConjunction(357, 3)).toBe(false);
    expect(relativeHouseOverlay(2, 0)).toBe(3);
    expect(relativeHouseOverlay(0, 2)).toBe(11);
    expect(relativeHouseOverlay(2, 0)).not.toBe(relativeHouseOverlay(0, 2));
  });

  it("enforces exact Parashari Drishti offsets and Sade Sati / Ashtama Shani indices", () => {
    expect(parashariAspectOffsets("Sun")).toEqual([7]);
    expect(parashariAspectOffsets("Mars")).toEqual([4, 7, 8]);
    expect(parashariAspectOffsets("Jupiter")).toEqual([5, 7, 9]);
    expect(parashariAspectOffsets("Saturn")).toEqual([3, 7, 10]);

    expect(evaluateSaturnPhase(0, 11)).toBe("SadeSatiRising");
    expect(evaluateSaturnPhase(0, 0)).toBe("SadeSatiPeak");
    expect(evaluateSaturnPhase(0, 1)).toBe("SadeSatiSetting");
    expect(evaluateSaturnPhase(0, 7)).toBe("AshtamaShani");
    expect(evaluateSaturnPhase(0, 4)).toBe("None");
  });
});

describe("Phase 8.11a Member Kundalis, TOB-unknown fallback, Sister checks & 2+ overlaps", () => {
  it("generates a Kundali for every saved member and never fabricates Lagna when TOB is unknown", () => {
    const members: readonly KutumbaMemberRecord[] = [
      mkMember("f1", "Father", "Ramesh", "1964-02-12", false, "Ashwini", "Aries"),
      mkMember("m1", "Mother", "Lakshmi", "1968-07-04", true, "Rohini", "Taurus"),
      mkMember("si1", "Sister", "Kavya", "1996-08-24", true, "Revati", "Pisces"),
      mkMember("si2", "Sister", "Ananya", "1999-11-09", false, "Chitra", "Virgo"),
    ];
    const kundalis = deriveMemberKundalis(members);
    expect(kundalis).toHaveLength(4);
    const mom = kundalis.find((k) => k.memberId === "m1");
    expect(mom?.tobUnknown).toBe(true);
    expect(mom?.chartMode).toBe("rashi-nakshatra-fallback");
    expect(mom?.lagnaSignIndex).toBeNull();
    expect(mom?.lagnaSignName).toBeNull();
    expect(mom?.moonNakshatra).toBe("Rohini");
    expect(mom?.moonSignName).toBe("Taurus");

    const sis1 = kundalis.find((k) => k.memberId === "si1");
    expect(sis1?.lagnaSignIndex).toBeNull();
    expect(sis1?.moonSignName).toBe("Pisces");
  });

  it("emits 3rd/11th Mars/Mercury cross-checks for every Sister and keeps Father/Mother checks intact", () => {
    const store = createConsultationStore(createInitialConsultationState("2026-12-29"), createMemoryStorage());
    store.addMember(mkMember("f1", "Father", "Ramesh", "1964-02-12", false, "Ashwini", "Aries"));
    store.addMember(mkMember("m1", "Mother", "Lakshmi", "1968-07-04", true, "Rohini", "Taurus"));
    store.addMember(mkMember("si1", "Sister", "Kavya", "1996-08-24", true, "Revati", "Pisces"));
    store.addMember(mkMember("si2", "Sister", "Ananya", "1999-11-09", false, "Chitra", "Virgo"));

    expect(store.memberKundalis).toHaveLength(4);
    expect(store.houseCrossChecks).toHaveLength(2);
    expect(store.sisterCrossChecks).toHaveLength(2);
    for (const sc of store.sisterCrossChecks) {
      expect(sc.relation).toBe("Sister");
      expect(sc.houses).toEqual([3, 11]);
      expect(sc.karakas).toEqual(["Mars", "Mercury"]);
    }
    const direct = deriveSisterCrossChecks(store.familyMembers);
    expect(direct).toHaveLength(2);
    expect(direct.find((c) => c.memberId === "si1")?.lagnaAware).toBe(false);
  });

  it("flags simultaneous pressure windows where 2+ members share Sade Sati or Ashtama Shani", () => {
    const members: readonly KutumbaMemberRecord[] = [
      mkMember("f1", "Father", "Ramesh", "1964-02-12", true, "Revati", "Pisces"),
      mkMember("m1", "Mother", "Lakshmi", "1968-07-04", true, "Ashwini", "Aries"),
    ];
    // In 2026 Saturn is in Pisces (11): Pisces=Peak(0), Aries=Rising(11) -> 2 simultaneous alerts.
    const windows = deriveSaturnOverlapWindows(members, "2026-06-15", 10);
    expect(windows.length).toBeGreaterThan(0);
    const w2026 = windows.find((w) => w.year === 2026);
    expect(w2026?.isSimultaneousAlert).toBe(true);
    expect(w2026?.affectedMembers).toHaveLength(2);
    expect(w2026?.affectedMembers.some((m) => m.phase === "SadeSatiPeak")).toBe(true);
    expect(w2026?.affectedMembers.some((m) => m.phase === "SadeSatiRising")).toBe(true);

    const store = createConsultationStore(createInitialConsultationState("2026-06-15"), createMemoryStorage());
    for (const m of members) store.addMember(m);
    expect(store.saturnOverlapWindows.some((w) => w.year === 2026)).toBe(true);

    const impacts = deriveBidirectionalImpacts(members, "2026-06-15");
    expect(impacts[0]?.aToBHouse).toBeNull();
    expect(impacts[0]?.bToAHouse).toBeNull();
  });

  it("keeps consultationStore.ts <= 250 LOC with zero any escapes", () => {
    expect(storeSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(250);
    expect(storeSrc).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
  });
});
