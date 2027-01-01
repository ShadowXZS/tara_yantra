/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import {
  circularOrbDeg,
  deriveHouseMesh,
  deriveMemberKundalis,
  evaluateSaturnPhase,
  parashariAspectOffsets,
  relativeHouseOverlay,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import { HouseholdKundaliStrip } from "../components/kutumba/HouseholdKundaliStrip";
import { HouseMeshInspector } from "../components/kutumba/HouseMeshInspector";
import { KutumbaPage } from "../pages/KutumbaPage";
import type { ChartOutput, Language } from "../types/contracts";

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

const mkChart = (id: string, ascDeg: number, moonLon: number, sunLon: number, marsLon: number, dob = "1990-05-15", approx = false, jupLon = 125.0, satLon = 335.0): ChartOutput => {
  const mkG = (graha: ChartOutput["grahas"][number]["graha"], lon: number) => ({
    graha,
    longitudeDeg: lon,
    signIndex: Math.floor((((lon % 360) + 360) % 360) / 30),
    degreeInSign: ((lon % 30) + 30) % 30,
    nakshatraIndex: Math.floor((((lon % 360) + 360) % 360) / (360 / 27)),
    pada: (Math.floor((((lon % 360) + 360) % 360) / (360 / 108)) % 4) + 1,
    houseNumber: ((Math.floor((((lon % 360) + 360) % 360) / 30) - Math.floor(ascDeg / 30) + 12) % 12) + 1,
    speedDegPerDay: 0.5,
    isRetrograde: false,
    isCombust: false,
  });
  return {
    chartId: `ch-${id}`,
    input: {
      clientId: id, birthDateIso: dob, birthTimeLocal: approx ? "" : "08:30:00",
      timezoneOffsetMinutes: 330, latitudeDeg: 12.9716, longitudeDeg: 77.5946,
      placeLabel: "Bengaluru", birthTimeApproximate: approx, ayanamsha: "Lahiri",
      nodeMode: "TrueNode", houseSystem: "WholeSign", backend: "Moshier", language: "en",
    },
    badge: {
      ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "WholeSign", backend: "Moshier",
      ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)", computedAtIso: "2026-12-29T00:00:00Z", birthTimeApproximate: approx,
    },
    julianDayUt: 2448027.0, ayanamshaDeg: 23.75, ascendantDeg: ascDeg,
    grahas: [mkG("Sun", sunLon), mkG("Moon", moonLon), mkG("Mars", marsLon), mkG("Jupiter", jupLon), mkG("Saturn", satLon)],
    houses: Array.from({ length: 12 }, (_, i) => ({ houseNumber: i + 1, longitudeDeg: (ascDeg + i * 30) % 360, signIndex: (Math.floor(ascDeg / 30) + i) % 12 })),
    vargas: [], sandhiAlerts: [], nodeMotionFlags: [], remedyGuardrails: [],
  };
};

const mkMember = (id: string, role: KutumbaMemberRecord["role"], name: string, dob: string, tobUnknown = false, nak = "Rohini", rashi = "Taurus"): KutumbaMemberRecord => ({
  memberId: id, name, role, birthDateIso: dob, tobUnknown,
  birthTimeLocal: tobUnknown ? "" : "08:30:00", placeLabel: "Bengaluru",
  latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
  fallbackNakshatra: nak, fallbackRashi: rashi,
});

const CLIENT_CHART = mkChart("primary", 15.0, 359.0, 30.0, 5.0, "1990-05-15", false, 125.0, 290.0);
const WIFE_CHART = mkChart("w1", 75.0, 1.0, 165.0, 95.0, "1992-08-04", false, 200.0, 320.0);
const MOM_CHART = mkChart("m1", 0.0, 130.0, 300.0, 210.0, "1964-02-12", true, 50.0, 250.0);

const MEMBERS: readonly KutumbaMemberRecord[] = [
  mkMember("f1", "Father", "Ramesh", "1962-03-10", false, "Ashwini", "Aries"),
  mkMember("m1", "Mother", "Lakshmi", "1964-02-12", true, "Magha", "Leo"),
  mkMember("w1", "Wife", "Priya", "1992-08-04", false, "Ashwini", "Aries"),
  mkMember("si1", "Sister", "Kavya", "1996-08-24", true, "Revati", "Pisces"),
  mkMember("si2", "Sister", "Ananya", "1999-11-09", false, "Chitra", "Virgo"),
];

const CHARTS_BY_ID: Readonly<Record<string, ChartOutput>> = {
  primary: CLIENT_CHART,
  w1: WIFE_CHART,
  m1: MOM_CHART,
};

describe("Phase 8.14 Bidirectional House Mesh Co-Relation", () => {
  it("computes asymmetric Client->Member & Member->Client house projections, 359°<->0° orb, Drishti & Sade Sati/Ashtama", () => {
    expect(relativeHouseOverlay(11, 2)).toBe(10);
    expect(relativeHouseOverlay(0, 0)).toBe(1);
    expect(circularOrbDeg(359, 1)).toBeCloseTo(2.0, 9);
    expect(parashariAspectOffsets("Mars")).toEqual([4, 7, 8]);
    expect(parashariAspectOffsets("Jupiter")).toEqual([5, 7, 9]);
    expect(parashariAspectOffsets("Saturn")).toEqual([3, 7, 10]);
    expect(evaluateSaturnPhase(0, 11)).toBe("SadeSatiRising");
    expect(evaluateSaturnPhase(11, 11)).toBe("SadeSatiPeak");
    expect(evaluateSaturnPhase(10, 11)).toBe("SadeSatiSetting");
    expect(evaluateSaturnPhase(4, 11)).toBe("AshtamaShani");

    const kundalis = deriveMemberKundalis(MEMBERS, CHARTS_BY_ID);
    const mesh = deriveHouseMesh(
      { memberId: "primary", name: "Arjun", role: "Father", birthDateIso: "1990-05-15", tobUnknown: false, birthTimeLocal: "08:30:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330, fallbackNakshatra: "Revati", fallbackRashi: "Pisces" },
      MEMBERS,
      "2026-12-29",
      CLIENT_CHART,
      CHARTS_BY_ID,
    );
    expect(kundalis).toHaveLength(5);
    expect(kundalis.find((k) => k.memberId === "m1")?.lagnaSignIndex).toBeNull();
    expect(kundalis.find((k) => k.memberId === "w1")?.lagnaSignIndex).toBe(2);
    expect(mesh).toHaveLength(5);

    const wifePair = mesh.find((p) => p.memberId === "w1");
    expect(wifePair?.clientToMemberMoonHouse).toBe(10);
    expect(wifePair?.memberToClientMoonHouse).toBe(1);
    expect(wifePair?.isTightConjunction).toBe(true);
    expect(wifePair?.minOrbDeg).toBeCloseTo(2.0, 1);
    expect(wifePair?.drishtiCount).toBeGreaterThanOrEqual(1);
    expect(wifePair?.clientSaturnPhase).toBe("SadeSatiPeak");
    expect(wifePair?.memberSaturnPhase).toBe("SadeSatiRising");
    expect(wifePair?.causeEffects.length).toBeGreaterThanOrEqual(4);

    const momPair = mesh.find((p) => p.memberId === "m1");
    expect(momPair?.clientToMemberMoonHouse).toBeNull();
    expect(momPair?.memberToClientMoonHouse).toBe(5);
    expect(momPair?.memberSaturnPhase).toBe("AshtamaShani");
  });
});

describe("Phase 8.14 HouseholdKundaliStrip & HouseMeshInspector UI", () => {
  it("renders summaries, TOB-unknown badge without fabricated Lagna, and expandable full chart + planet table", () => {
    const kundalis = deriveMemberKundalis(MEMBERS, CHARTS_BY_ID);
    const html = renderToStaticMarkup(
      <HouseholdKundaliStrip
        clientName="Arjun"
        clientBirthDateIso="1990-05-15"
        clientChart={CLIENT_CHART}
        memberKundalis={kundalis}
        chartsById={CHARTS_BY_ID}
        defaultExpandedId="w1"
        language="en"
      />,
    );
    expect(html).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(html).toContain("10/03/1962");
    expect(html).toContain("12/02/1964");
    expect(html).toContain("Priya");
    expect(html).toContain("Kavya");
    expect(html).toContain("Ananya");
    // Expanded Wife renders full Kundali SVG chart and planet table
    expect(html).toContain("<svg");
    expect(html).toContain("<table");

    // Expanded TOB-unknown Mother must NOT fabricate Lagna or SVG house chart
    const momExpanded = renderToStaticMarkup(
      <HouseholdKundaliStrip
        clientName="Arjun"
        clientBirthDateIso="1990-05-15"
        clientChart={CLIENT_CHART}
        memberKundalis={kundalis}
        chartsById={CHARTS_BY_ID}
        defaultExpandedId="m1"
        language="en"
      />,
    );
    expect(momExpanded).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(momExpanded).not.toContain('data-house="1"');
  });

  it("renders interactive side-by-side Client -> Member and Member -> Client mesh inspector with Cause & Effect", () => {
    const pairs = deriveHouseMesh(
      { memberId: "primary", name: "Arjun", role: "Father", birthDateIso: "1990-05-15", tobUnknown: false, birthTimeLocal: "08:30:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330, fallbackNakshatra: "Revati", fallbackRashi: "Pisces" },
      MEMBERS,
      "2026-12-29",
      CLIENT_CHART,
      CHARTS_BY_ID,
    );
    const html = renderToStaticMarkup(
      <HouseMeshInspector pairs={pairs} selectedMemberId="w1" clientName="Arjun" language="en" />,
    );
    expect(html).toContain("Arjun → Priya (Wife)");
    expect(html).toContain("Priya (Wife) → Arjun");
    expect(html).toContain("House 10");
    expect(html).toContain("House 1");
    expect(html).toContain("Tight Orb");
    expect(html).toContain("2.0°");
  });

  it("wires HouseholdKundaliStrip and HouseMeshInspector into KutumbaPage across EN, KN, and HI with strict isolation", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    for (const lang of ["kn", "hi"] as const) {
      for (const key of enKeys) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
      }
    }

    const renderPage = (lang: Language) => renderToStaticMarkup(
      <KutumbaPage
        members={MEMBERS}
        edges={[]}
        cursorDateIso="2026-12-29"
        playback="PAUSED"
        stepUnit="day"
        language={lang}
        primaryChart={CLIENT_CHART}
        memberChartsById={CHARTS_BY_ID}
        birthDateIso="1990-05-15"
        onAddMember={vi.fn()}
        onDeleteMember={vi.fn()}
        onCursorChange={vi.fn()}
        onStep={vi.fn()}
        onUnitChange={vi.fn()}
        onTogglePlayback={vi.fn()}
        onJumpBoundary={vi.fn()}
      />,
    );

    const enHtml = renderPage("en");
    expect(enHtml).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(enHtml).toContain("House Mesh Co-Relation");
    expect(enHtml).toContain("Active Client → Ramesh (Father)");
    expect(enHtml).toContain("Ramesh (Father) → Active Client");

    const knHtml = renderPage("kn");
    expect(knHtml).toMatch(KANNADA_RE);
    expect(knHtml).not.toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(knHtml).not.toContain("House Mesh Co-Relation");
    expect(knHtml).not.toContain("Client → Member");

    const hiHtml = renderPage("hi");
    expect(hiHtml).toMatch(DEVANAGARI_RE);
    expect(hiHtml).not.toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(hiHtml).not.toContain("House Mesh Co-Relation");
    expect(hiHtml).not.toContain("Client → Member");
  });
});
