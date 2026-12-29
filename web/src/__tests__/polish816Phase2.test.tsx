/// <reference types="vite/client" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { initSync } from "../wasm/pkg/jyotish_core";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import { HouseholdKundaliStrip } from "../components/kutumba/HouseholdKundaliStrip";
import { HouseMeshInspector } from "../components/kutumba/HouseMeshInspector";
import { KutumbaInsights } from "../components/kutumba/KutumbaInsights";
import { KutumbaPage } from "../pages/KutumbaPage";
import {
  computeMemberChart,
  createConsultationStore,
  createInitialConsultationState,
  deriveHouseMesh,
  deriveMemberKundalis,
  evaluateSaturnPhase,
  setActiveConsultationState,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import { getTransitStateAt } from "../state/timeTravel";
import type { ChartOutput } from "../types/contracts";

const WASM_PATH = resolve(process.cwd(), "src/wasm/pkg/jyotish_core_bg.wasm");
initSync({ module: readFileSync(WASM_PATH) });

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);

const mkMember = (
  id: string,
  role: KutumbaMemberRecord["role"],
  name: string,
  dob: string,
  tob: string,
  tobUnknown = false,
  fallbackNakshatra = "Rohini",
  fallbackRashi = "Taurus",
): KutumbaMemberRecord => ({
  memberId: id, name, role, birthDateIso: dob, tobUnknown,
  birthTimeLocal: tobUnknown ? "" : tob, placeLabel: "Bengaluru",
  latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
  fallbackNakshatra, fallbackRashi,
});

const patchMoon = (chart: ChartOutput, lonDeg: number, staleNak = 3, stalePada = 4): ChartOutput => ({
  ...chart,
  grahas: chart.grahas.map((g) => g.graha === "Moon" ? {
    ...g,
    longitudeDeg: lonDeg,
    signIndex: Math.floor(lonDeg / 30) % 12,
    degreeInSign: lonDeg % 30,
    nakshatraIndex: staleNak,
    pada: stalePada,
  } : g),
});

describe("Phase 2 Kutumba single source of truth for Nakshatra, Pada, Rashi & Lagna", () => {
  it("derives calling card Nakshatra & Pada from Moon longitude (Revati 21.8° Pisces, never stale Rohini)", () => {
    const sisMember = mkMember("si1", "Sister", "Kavya", "1996-08-24", "07:05:00", false, "Rohini", "Taurus");
    const rawChart = computeMemberChart(sisMember, "en", "Lahiri");
    expect(rawChart).not.toBeNull();
    // 21.8° Pisces = 351.8° => Revati (index 26), Pada 2
    const patchedChart = patchMoon(rawChart as ChartOutput, 351.8, 3, 4);

    const kundalis = deriveMemberKundalis([sisMember], { si1: patchedChart }, "2026-12-29");
    expect(kundalis[0]?.moonSignIndex).toBe(11);
    expect(kundalis[0]?.moonSignName).toBe("Pisces");
    expect(kundalis[0]?.moonNakshatra).toBe("Revati");
    expect(kundalis[0]?.moonPada).toBe(2);

    const html = renderToStaticMarkup(
      createElement(HouseholdKundaliStrip, {
        clientName: "Client", clientBirthDateIso: "1990-05-15", clientChart: rawChart as ChartOutput,
        memberKundalis: kundalis, chartsById: { si1: patchedChart },
        defaultExpandedId: "si1", chartMode: "natal", cursorDateIso: "2026-12-29", language: "en",
      }),
    );
    // Calling card for si1 MUST display Revati / Pada 2 / Pisces and NEVER stale Rohini!
    const cardMatch = /data-member-id="si1"[\s\S]*?<\/article>/.exec(html);
    expect(cardMatch?.[0]).toContain("Revati");
    expect(cardMatch?.[0]).toContain("Pada 2");
    expect(cardMatch?.[0]).toContain("Pisces");
    expect(cardMatch?.[0]).not.toContain("Rohini");

    // Expanded planet table Moon row MUST also display Revati (2) and 21.8°
    const tableMatch = /<table[\s\S]*?<\/table>/.exec(html);
    expect(tableMatch?.[0]).toContain("Revati (2)");
    expect(tableMatch?.[0]).toContain("21.8°");
    expect(tableMatch?.[0]).not.toContain("Rohini");
  });

  it("keeps TOB-unknown members strictly Rashi/Nakshatra fallback with zero fabricated Lagna", () => {
    const mom = mkMember("m1", "Mother", "Lakshmi", "1964-02-12", "", true, "Magha", "Leo");
    const kundalis = deriveMemberKundalis([mom], {}, "2026-12-29");
    expect(kundalis[0]?.lagnaSignIndex).toBeNull();
    expect(kundalis[0]?.moonSignName).toBe("Leo");
    expect(kundalis[0]?.moonNakshatra).toBe("Magha");
    const html = renderToStaticMarkup(
      createElement(HouseholdKundaliStrip, {
        clientName: "Client", clientBirthDateIso: "1990-05-15",
        memberKundalis: kundalis, defaultExpandedId: "m1", language: "en",
      }),
    );
    expect(html).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(html).not.toContain("Lagna:");
  });
});

describe("Phase 2 Zero cross-section contradictions across Kutumba panels", () => {
  it("reports identical Sade Sati / Ashtama Shani phase and Rashi across strip, mesh, insights & 20-yr window", () => {
    const cursorIso = "2026-12-29"; // Saturn in Pisces (11)
    const satIdx = getTransitStateAt("Saturn", cursorIso).signIndex;
    expect(satIdx).toBe(11);

    const sis = mkMember("si1", "Sister", "Kavya", "1996-08-24", "07:05:00", false, "Rohini", "Taurus");
    const fat = mkMember("f1", "Father", "Ramesh", "1962-03-10", "06:15:00", false, "Ashwini", "Aries");
    const sisChart = patchMoon(computeMemberChart(sis, "en", "Lahiri") as ChartOutput, 351.8); // Pisces -> Sade Sati Peak
    const fatChart = patchMoon(computeMemberChart(fat, "en", "Lahiri") as ChartOutput, 130.0); // Leo -> Ashtama Shani

    const chartsById = { si1: sisChart, f1: fatChart };
    const kundalis = deriveMemberKundalis([fat, sis], chartsById, cursorIso);
    expect(evaluateSaturnPhase(kundalis.find((k) => k.memberId === "si1")?.moonSignIndex ?? -1, satIdx)).toBe("SadeSatiPeak");
    expect(evaluateSaturnPhase(kundalis.find((k) => k.memberId === "f1")?.moonSignIndex ?? -1, satIdx)).toBe("AshtamaShani");

    const insightsHtml = renderToStaticMarkup(
      createElement(KutumbaInsights, {
        members: [fat, sis], memberKundalis: kundalis, memberChartsById: chartsById,
        cursorDateIso: cursorIso, primaryBirthDateIso: "1990-05-15", language: "en",
      }),
    );
    // Sister MUST be Sade Sati Peak (Pisces), NOT Clear (fake Taurus dSum!)
    expect(insightsHtml).toContain("Kavya (Sister): Sade Sati — Peak");
    expect(insightsHtml).not.toContain("Kavya (Sister): Clear");
    // Father MUST be Ashtama Shani (Leo), NOT Clear
    expect(insightsHtml).toContain("Ramesh (Father): Ashtama Shani (8th)");
    expect(insightsHtml).not.toContain("Ramesh (Father): Clear");
    // 20-year window for 2026 MUST show Pressure (2 members affected), NOT Golden/Balanced
    expect(insightsHtml).toContain("2026: Pressure");
    // Parental cross-check MUST reflect Leo (real Moon), not fallback Aries
    expect(insightsHtml).toContain("Ramesh (Leo)");
    expect(insightsHtml).not.toContain("Ramesh (Aries)");
    // Sister 3rd/11th cross-check MUST be present and show Pisces / Revati
    expect(insightsHtml).toContain("3rd/11th");
    expect(insightsHtml).toContain("Pisces / Revati");

    // Store getters with live charts match exactly
    const store = createConsultationStore(createInitialConsultationState(cursorIso), null);
    store.dispatch({
      type: "COMPLETE_ONBOARDING",
      profile: {
        fullName: "Client", gender: "Male", birthDateIso: "1990-05-15", birthTimeLocal: "08:30:00",
        birthTimeApproximate: false, placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
        timezoneOffsetMinutes: 330, tzRuleNote: "", locationSource: "offline",
      },
    });
    store.addMember(fat);
    store.addMember(sis);
    const pageHtml = renderToStaticMarkup(
      createElement(KutumbaPage, {
        store, members: [fat, sis], edges: [], cursorDateIso: cursorIso,
        playback: "PAUSED", stepUnit: "day", language: "en", memberChartsById: chartsById,
        onAddMember: vi.fn(), onDeleteMember: vi.fn(), onCursorChange: vi.fn(),
        onStep: vi.fn(), onUnitChange: vi.fn(), onTogglePlayback: vi.fn(), onJumpBoundary: vi.fn(),
      }),
    );
    expect(pageHtml).toContain("Kavya (Sister): Sade Sati — Peak");
    expect(pageHtml).toContain("Ramesh (Father): Ashtama Shani (8th)");
    expect(pageHtml).not.toContain("Kavya (Sister): Clear");
    setActiveConsultationState(null);
  });
});

describe("Phase 2 Clean deterministic House Mesh & Cause/Effect Breakdown", () => {
  it("surfaces source/target planets, houses A->B & B->A, <= 5.0° wraparound orb, Parashari Drishti, Dasha & Saturn phase", () => {
    const cMember = mkMember("primary", "Father", "Client", "1990-05-15", "08:30:00", false);
    const wMember = mkMember("w1", "Wife", "Priya", "1992-08-04", "10:20:00", false, "Rohini", "Taurus");
    const cBase = computeMemberChart(cMember, "en", "Lahiri") as ChartOutput;
    const wBase = computeMemberChart(wMember, "en", "Lahiri") as ChartOutput;

    const cChart: ChartOutput = {
      ...cBase, ascendantDeg: 15.0,
      grahas: cBase.grahas.map((g) => g.graha === "Moon" ? { ...g, longitudeDeg: 359.0, signIndex: 11, degreeInSign: 29.0 }
        : g.graha === "Mars" ? { ...g, longitudeDeg: 12.0, signIndex: 0, degreeInSign: 12.0 } : g),
    };
    const wChart: ChartOutput = {
      ...wBase, ascendantDeg: 75.0,
      grahas: wBase.grahas.map((g) => g.graha === "Moon" ? { ...g, longitudeDeg: 1.0, signIndex: 0, degreeInSign: 1.0 }
        : g.graha === "Jupiter" ? { ...g, longitudeDeg: 95.0, signIndex: 3, degreeInSign: 5.0 } : g),
    };

    const pairs = deriveHouseMesh(cMember, [wMember], "2026-12-29", cChart, { w1: wChart });
    const pair = pairs[0];
    expect(pair?.minOrbDeg).toBeLessThanOrEqual(2.0);
    expect(pair?.tightConjunctions.some((c) => c.fromGraha === "Moon" && c.toGraha === "Moon" && Math.abs(c.orbDeg - 2.0) < 0.05)).toBe(true);
    expect(pair?.drishtiLinks.some((d) => d.fromGraha === "Mars" && d.aspectHouse === 4 && d.toGraha === "Jupiter")).toBe(true);
    expect(pair?.clientActiveMd).toBeTruthy();
    expect(pair?.memberActiveMd).toBeTruthy();

    const htmlEn = renderToStaticMarkup(createElement(HouseMeshInspector, { pairs, selectedMemberId: "w1", cursorDateIso: "2026-12-29", language: "en" }));
    // Explicitly lists planets, wraparound orb, Parashari Drishti aspect house, active MD/AD & Saturn phase
    expect(htmlEn).toContain("Moon");
    expect(htmlEn).toContain("2.0°");
    expect(htmlEn).toContain("Mars");
    expect(htmlEn).toContain("Jupiter");
    expect(htmlEn).toContain("4");
    expect(htmlEn).toContain("Sade Sati — Peak");
    expect(htmlEn).toContain("Sade Sati — Rising");
    expect(htmlEn).toContain("29/12/2026");

    // Strict EN/KN/HI key parity & zero Latin leaks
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
  });
});
