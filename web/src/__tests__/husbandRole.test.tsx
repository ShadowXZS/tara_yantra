import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FAMILY_READING_PREFIX } from "../ai-prompt-prefixes/family-reading";
import { HouseholdKundaliStrip } from "../components/kutumba/HouseholdKundaliStrip";
import { HouseMeshInspector } from "../components/kutumba/HouseMeshInspector";
import { KutumbaInsights } from "../components/kutumba/KutumbaInsights";
import enDict from "../i18n/en.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, formatCompactRelationGraha, getRelationLabel, translate } from "../i18n/i18n";
import knDict from "../i18n/kn.json";
import { KutumbaPage } from "../pages/KutumbaPage";
import { PrintReportSheet, type KutumbaMemberCard } from "../print/PrintReportSheet";
import {
  KUTUMBA_STORAGE_KEY,
  SOLE_KUTUMBA_ROLES,
  createConsultationStore,
  createInitialConsultationState,
  deriveBidirectionalImpacts,
  deriveHouseMesh,
  deriveHusbandCrossChecks,
  deriveMemberKundalis,
  loadPersistedKutumbaMembers,
  validateAddKutumbaMember,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import { getClinicLetterhead } from "../storage/localPrefs";
import { IMMEDIATE_RELATIONS, type ChartOutput, type GrahaPosition, type Language } from "../types/contracts";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
}

function mkGraha(graha: GrahaPosition["graha"], signIndex: number, deg = 12, houseNumber = 1): GrahaPosition {
  return {
    graha, signIndex, degreeInSign: deg, longitudeDeg: signIndex * 30 + deg,
    nakshatraIndex: Math.floor((signIndex * 30 + deg) / (360 / 27)) % 27,
    pada: 1, houseNumber, speedDegPerDay: 0.5, isRetrograde: false, isCombust: false,
  };
}

function mkChart(id: string, ascSign: number, approx = false, moonSign = 4, jupSign = 4, venSign = 6): ChartOutput {
  return {
    chartId: `c-${id}`,
    input: {
      clientId: id, birthDateIso: "1991-06-15", birthTimeLocal: "07:30:00",
      timezoneOffsetMinutes: 330, latitudeDeg: 12.9716, longitudeDeg: 77.5946,
      placeLabel: "Bengaluru", birthTimeApproximate: approx,
      ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "WholeSign",
      backend: "Moshier", language: "en",
    },
    badge: {
      ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "WholeSign",
      backend: "Moshier", ephemerisVersion: "2.10", computedAtIso: "2026-12-29T00:00:00Z",
      birthTimeApproximate: approx,
    },
    julianDayUt: 2448422.5, ayanamshaDeg: 23.7, ascendantDeg: ascSign * 30 + 10,
    grahas: [
      mkGraha("Sun", 2, 1, 3), mkGraha("Moon", moonSign, 10, 5), mkGraha("Mars", 3, 5, 4),
      mkGraha("Mercury", 2, 18, 3), mkGraha("Jupiter", jupSign, 14, 5), mkGraha("Venus", venSign, 20, 7),
      mkGraha("Saturn", 9, 8, 10), mkGraha("Rahu", 8, 15, 9), mkGraha("Ketu", 2, 15, 3),
    ],
    houses: Array.from({ length: 12 }, (_, i) => ({ houseNumber: i + 1, longitudeDeg: ((ascSign + i) % 12) * 30, signIndex: (ascSign + i) % 12 })),
    vargas: [], sandhiAlerts: [], nodeMotionFlags: [], remedyGuardrails: [],
  };
}

const primaryRec: KutumbaMemberRecord = {
  memberId: "primary", name: "Kavya", role: "Wife", birthDateIso: "1992-07-14",
  tobUnknown: false, birthTimeLocal: "07:20:00", placeLabel: "Bengaluru",
  latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Magha", fallbackRashi: "Leo",
};

const husbandRec: KutumbaMemberRecord = {
  memberId: "hus-1", name: "Rohan", role: "Husband", birthDateIso: "1989-11-05",
  tobUnknown: false, birthTimeLocal: "11:10:00", placeLabel: "Mysuru",
  latitudeDeg: 12.2958, longitudeDeg: 76.6394, timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Purva Ashadha", fallbackRashi: "Sagittarius",
};

const husbandUnknownRec: KutumbaMemberRecord = {
  ...husbandRec, memberId: "hus-unk", tobUnknown: true, birthTimeLocal: "",
};

const noop = () => undefined;

describe("Husband Kutumba role, 7th-house Kalatra Bhava mapping, i18n & PDF", () => {
  it("exposes Husband in IMMEDIATE_RELATIONS and SOLE_KUTUMBA_ROLES with backward-compatible loading", () => {
    expect(IMMEDIATE_RELATIONS).toContain("Husband");
    expect(SOLE_KUTUMBA_ROLES).toContain("Husband");

    const storage = createMemoryStorage();
    const legacyMembers = [
      { memberId: "f1", name: "Raghav", role: "Father", birthDateIso: "1960-01-12", tobUnknown: true, birthTimeLocal: "", placeLabel: "Bengaluru", latitudeDeg: 12.97, longitudeDeg: 77.59, fallbackNakshatra: "Ashwini", fallbackRashi: "Aries" },
      { memberId: "m1", name: "Meera", role: "Mother", birthDateIso: "1964-05-20", tobUnknown: true, birthTimeLocal: "", placeLabel: "Mysuru", latitudeDeg: 12.29, longitudeDeg: 76.63, fallbackNakshatra: "Rohini", fallbackRashi: "Taurus" },
    ];
    storage.setItem(KUTUMBA_STORAGE_KEY, JSON.stringify({ default: legacyMembers }));
    const loadedLegacy = loadPersistedKutumbaMembers(storage, "default");
    expect(loadedLegacy).toHaveLength(2);
    expect(loadedLegacy.map((m) => m.role)).toEqual(["Father", "Mother"]);

    const store = createConsultationStore(createInitialConsultationState("2026-12-29"), storage);
    store.addMember(husbandRec);
    expect(store.familyMembers).toHaveLength(1);
    expect(store.familyMembers[0]?.role).toBe("Husband");
    const dupCheck = validateAddKutumbaMember(store.familyMembers, { ...husbandRec, memberId: "hus-2" });
    expect(dupCheck.ok).toBe(false);
    expect(loadPersistedKutumbaMembers(storage, "default")[0]?.role).toBe("Husband");
  });

  it("maps Husband to 7th house (Kalatra Bhava), Jupiter (Guru) & 7th lord while keeping TOB-unknown safe", () => {
    const clientChart = mkChart("primary", 0, false, 4, 4, 6); // Aries Lagna => 7th house Libra => Venus
    const husChart = mkChart("hus-1", 6, false, 8, 4, 6);
    const mesh = deriveHouseMesh(primaryRec, [husbandRec], "2026-12-29", clientChart, { "hus-1": husChart });
    expect(mesh).toHaveLength(1);
    const pair = mesh[0]!;
    expect(pair.relation).toBe("Husband");
    expect(pair.husbandHouse7Lord).toBe("Venus");
    const kb = pair.causeEffects.find((c) => c.causeKind === "kalatraBhava");
    expect(kb?.targetHouse).toBe(7);
    expect(kb?.astrologicalCause).toContain("Kalatra Bhava");
    expect(kb?.astrologicalCause).toContain("Jupiter");
    expect(kb?.astrologicalCause).toContain("Venus");

    const kundalis = deriveMemberKundalis([husbandRec], { "hus-1": husChart }, "2026-12-29");
    const checks = deriveHusbandCrossChecks([husbandRec], kundalis, clientChart, false);
    expect(checks).toHaveLength(1);
    expect(checks[0]?.house).toBe(7);
    expect(checks[0]?.karaka).toBe("Jupiter");
    expect(checks[0]?.house7Lord).toBe("Venus");

    const impacts = deriveBidirectionalImpacts([primaryRec, husbandRec], "2026-12-29", [
      ...deriveMemberKundalis([primaryRec], { primary: clientChart }, "2026-12-29"),
      ...kundalis,
    ]);
    expect(impacts[0]?.houseLink).toContain("7th Kalatra Bhava");
    expect(impacts[0]?.houseLink).toContain("Jupiter");

    // TOB-unknown safety: no fabricated Lagna or 7th lord
    const unkChart = mkChart("hus-unk", 6, true, 8, 4, 6);
    const unkClientChart = mkChart("primary", 0, true, 4, 4, 6);
    const unkMesh = deriveHouseMesh({ ...primaryRec, tobUnknown: true }, [husbandUnknownRec], "2026-12-29", unkClientChart, { "hus-unk": unkChart });
    expect(unkMesh[0]?.clientToMemberMoonHouse).toBeNull();
    expect(unkMesh[0]?.memberToClientMoonHouse).toBeNull();
    expect(unkMesh[0]?.husbandHouse7Lord).toBeNull();
    const unkChecks = deriveHusbandCrossChecks([husbandUnknownRec], deriveMemberKundalis([husbandUnknownRec], { "hus-unk": unkChart }, "2026-12-29"), unkClientChart, true);
    expect(unkChecks[0]?.lagnaAware).toBe(false);
    expect(unkChecks[0]?.house7Lord).toBeNull();
  });

  it("includes Husband and 7th-house Jupiter mapping in family-reading prompt with zero names", () => {
    expect(FAMILY_READING_PREFIX).toContain("Husband");
    expect(FAMILY_READING_PREFIX).toMatch(/7th|Kalatra Bhava/i);
    expect(FAMILY_READING_PREFIX).toContain("Jupiter");
    expect(FAMILY_READING_PREFIX).not.toContain("Rohan");
    expect(FAMILY_READING_PREFIX).not.toContain("Kavya");
    expect(FAMILY_READING_PREFIX.toLowerCase()).toContain("never mention, invent, or guess personal names");
  });

  it("maintains strict EN / KN / HI parity and renders Husband across Add Member, Strip, Mesh, Insights & PDF", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);

    expect(getRelationLabel("Husband", "en")).toBe("Husband");
    expect(getRelationLabel("Husband", "kn")).toBe("ಪತಿ");
    expect(getRelationLabel("Husband", "hi")).toBe("पति");
    expect(formatCompactRelationGraha("Husband", "Jupiter", "en")).toBe("H:Ju");
    expect(formatCompactRelationGraha("Husband", "Jupiter", "kn")).toBe("ಪತಿ:ಗು");
    expect(formatCompactRelationGraha("Husband", "Jupiter", "hi")).toBe("पति:गु");
    expect(translate("mesh.husbandCheckTitle", "kn")).not.toMatch(/\b(Husband|Jupiter|House)\b/);
    expect(translate("mesh.husbandCheckTitle", "hi")).not.toMatch(/\b(Husband|Jupiter|House)\b/);

    const clientChart = mkChart("primary", 0, false, 4, 4, 6);
    const husChart = mkChart("hus-1", 6, false, 8, 4, 6);
    const husUnkChart = mkChart("hus-unk", 6, true, 8, 4, 6);
    const langs: readonly Language[] = ["en", "kn", "hi"];
    for (const lang of langs) {
      const pageHtml = renderToStaticMarkup(
        <KutumbaPage
          members={[husbandRec]} edges={[]} cursorDateIso="2026-12-29" language={lang}
          playback="PAUSED" stepUnit="month" primaryId="primary" primaryName="Kavya"
          primaryChart={clientChart} memberChartsById={{ "hus-1": husChart }}
          onAddMember={noop} onDeleteMember={noop} onCursorChange={noop}
          onStep={noop} onUnitChange={noop} onTogglePlayback={noop} onJumpBoundary={noop}
        />,
      );
      expect(pageHtml).toContain('<option value="Husband">');
      expect(pageHtml).toContain(getRelationLabel("Husband", lang));

      const stripUnkHtml = renderToStaticMarkup(
        <HouseholdKundaliStrip
          clientName="Kavya" clientBirthDateIso="1992-07-14" clientChart={clientChart}
          memberKundalis={deriveMemberKundalis([husbandUnknownRec], { "hus-unk": husUnkChart }, "2026-12-29")}
          chartsById={{ "hus-unk": husUnkChart }} language={lang}
        />,
      );
      expect(stripUnkHtml).toContain(getRelationLabel("Husband", lang));
      expect(stripUnkHtml).toContain(translate("mesh.tobUnknownBadge", lang));

      const meshPairs = deriveHouseMesh(primaryRec, [husbandRec], "2026-12-29", clientChart, { "hus-1": husChart });
      const meshHtml = renderToStaticMarkup(<HouseMeshInspector pairs={meshPairs} cursorDateIso="2026-12-29" language={lang} />);
      expect(meshHtml).toContain(translate("mesh.kalatraBadge", lang));

      const insightsHtml = renderToStaticMarkup(
        <KutumbaInsights
          members={[husbandRec]} cursorDateIso="2026-12-29" language={lang}
          primaryChart={clientChart} memberChartsById={{ "hus-1": husChart }}
        />,
      );
      expect(insightsHtml).toContain(translate("mesh.husbandCheckTitle", lang));

      const cards: readonly KutumbaMemberCard[] = [
        { relation: "Father", name: "F", ascLabel: "Ar", keyGraha: "Su" },
        { relation: "Mother", name: "M", ascLabel: "Ta", keyGraha: "Mo" },
        { relation: "Wife", name: "W", ascLabel: "Le", keyGraha: "Ve" },
        { relation: "Son", name: "So", ascLabel: "Sc", keyGraha: "Ma" },
        { relation: "Daughter", name: "Da", ascLabel: "Pi", keyGraha: "Ju" },
        { relation: "Sister", name: "Si", ascLabel: "Ge", keyGraha: "Me" },
        { relation: "Husband", name: "Rohan", ascLabel: "Li", keyGraha: "Ju", birthDateIso: "1989-11-05" },
      ];
      const pdfHtml = renderToStaticMarkup(
        <PrintReportSheet
          preset="kutumba_summary" language={lang} title="Kutumba" letterhead={getClinicLetterhead(null)}
          showLetterhead={false} verificationUrl="https://example.invalid" kutumbaMembers={cards}
        />,
      );
      expect(pdfHtml).toContain(`${getRelationLabel("Husband", lang)}: Rohan`);
    }
  });
});
