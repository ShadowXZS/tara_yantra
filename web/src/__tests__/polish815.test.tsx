/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import {
  consultationReducer,
  createConsultationStore,
  createInitialConsultationState,
  deriveMemberKundalis,
  projectChartForMode,
  type KutumbaMemberRecord,
} from "../state/consultationStore";
import { SingleChartView } from "../components/SingleChartView";
import { HouseholdKundaliStrip } from "../components/kutumba/HouseholdKundaliStrip";
import { KutumbaPage } from "../pages/KutumbaPage";
import type { ChartOutput, Language } from "../types/contracts";

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const ISO_DATE_RE = /\b\d{4}-\d{2}-\d{2}\b/;

const mkChart = (id: string, ascDeg: number, moonLon: number, sunLon: number, dob = "1990-05-15", approx = false): ChartOutput => {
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
    grahas: [
      mkG("Sun", sunLon), mkG("Moon", moonLon), mkG("Mars", 5.0),
      mkG("Mercury", sunLon + 10), mkG("Jupiter", 125.0), mkG("Venus", sunLon + 25),
      mkG("Saturn", 290.0), mkG("Rahu", 300.0), mkG("Ketu", 120.0),
    ],
    houses: Array.from({ length: 12 }, (_, i) => ({
      houseNumber: i + 1, longitudeDeg: (ascDeg + i * 30) % 360, signIndex: (Math.floor(ascDeg / 30) + i) % 12,
    })),
    vargas: [], sandhiAlerts: [], nodeMotionFlags: [], remedyGuardrails: [],
  };
};

const mkMember = (id: string, role: KutumbaMemberRecord["role"], name: string, dob: string, tobUnknown = false, nak = "Rohini", rashi = "Taurus"): KutumbaMemberRecord => ({
  memberId: id, name, role, birthDateIso: dob, tobUnknown,
  birthTimeLocal: tobUnknown ? "" : "08:30:00", placeLabel: "Bengaluru",
  latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
  fallbackNakshatra: nak, fallbackRashi: rashi,
});

const CLIENT_CHART = mkChart("primary", 15.0, 45.0, 30.0, "1990-05-15", false);
const WIFE_CHART = mkChart("w1", 75.0, 10.0, 165.0, "1992-08-04", false);
const MOM_CHART = mkChart("m1", 0.0, 130.0, 300.0, "1964-02-12", true);
const SISTER_CHART = mkChart("si1", 195.0, 220.0, 150.0, "1996-08-24", false);

const MEMBERS: readonly KutumbaMemberRecord[] = [
  mkMember("f1", "Father", "Ramesh", "1962-03-10", false, "Ashwini", "Aries"),
  mkMember("m1", "Mother", "Lakshmi", "1964-02-12", true, "Magha", "Leo"),
  mkMember("w1", "Wife", "Priya", "1992-08-04", false, "Ashwini", "Aries"),
  mkMember("so1", "Son", "Aarav", "2018-06-14", false, "Punarvasu", "Gemini"),
  mkMember("da1", "Daughter", "Diya", "2021-01-22", false, "Krittika", "Taurus"),
  mkMember("si1", "Sister", "Kavya", "1996-08-24", false, "Anuradha", "Scorpio"),
  mkMember("si2", "Sister", "Ananya", "1999-11-09", false, "Chitra", "Virgo"),
];

const CHARTS_BY_ID: Readonly<Record<string, ChartOutput>> = {
  primary: CLIENT_CHART, w1: WIFE_CHART, m1: MOM_CHART, si1: SISTER_CHART,
};

describe("Phase 8.15 Deterministic chartMode State & Transit Projection", () => {
  it("defaults chartMode to 'natal' and transitions deterministically to 'gochara' and back", () => {
    const initial = createInitialConsultationState("2026-12-29");
    expect(initial.chartMode).toBe("natal");

    const store = createConsultationStore(initial, null);
    expect(store.chartMode).toBe("natal");
    store.setChartMode("gochara");
    expect(store.chartMode).toBe("gochara");
    expect(store.getState().chartMode).toBe("gochara");

    const back = consultationReducer(store.getState(), { type: "SET_CHART_MODE", chartMode: "natal" });
    expect(back.chartMode).toBe("natal");
  });

  it("projects distinct Gochara positions at cursor date while preserving natal identity & TOB-unknown safety", () => {
    const natal = projectChartForMode(CLIENT_CHART, "natal", "2026-12-29");
    expect(natal).toBe(CLIENT_CHART);

    const gochara = projectChartForMode(CLIENT_CHART, "gochara", "2026-12-29");
    expect(gochara.chartId).toContain("gochara-2026-12-29");
    expect(gochara.grahas).toHaveLength(9);
    const sat = gochara.grahas.find((g) => g.graha === "Saturn");
    expect(sat?.signIndex).toBe(11); // Pisces on 2026-12-29 per Swiss Ephemeris table
    expect(gochara.ascendantDeg).toBe(CLIENT_CHART.ascendantDeg);

    const wifeGochara = projectChartForMode(WIFE_CHART, "gochara", "2026-12-29");
    const wifeSat = wifeGochara.grahas.find((g) => g.graha === "Saturn");
    expect(wifeSat?.signIndex).toBe(11);
    expect(wifeSat?.houseNumber).toBe(10); // Pisces relative to Gemini (sign 2) Lagna

    const momGochara = projectChartForMode(MOM_CHART, "gochara", "2026-12-29", true);
    const momSat = momGochara.grahas.find((g) => g.graha === "Saturn");
    expect(momSat?.signIndex).toBe(11);
    expect(momGochara.input.birthTimeApproximate).toBe(true);
    expect(momSat?.houseNumber).toBe(8); // Pisces relative to Leo (sign 4) Moon
  });
});

describe("Phase 8.15 Universal Natal / Current Transit (Gochara) Toggle", () => {
  it("renders universal toggle defaulting to Natal in SingleChartView with North/South parity & DD/MM/YYYY", () => {
    const natalSouth = renderToStaticMarkup(
      <SingleChartView
        chart={CLIENT_CHART} language="en" layout="south" selectedHouseNumber={1}
        transitDateIso="2026-12-29" onLayoutChange={vi.fn()} onSelectHouse={vi.fn()}
      />,
    );
    expect(natalSouth).toContain('data-chart-mode="natal"');
    expect(natalSouth).toMatch(/data-switch-id="chart-mode"[^>]*aria-checked="false"|aria-checked="false"[^>]*data-switch-id="chart-mode"/);
    expect(natalSouth).toContain("Natal (Janma)");
    expect(natalSouth).toContain("Current Transit (Gochara)");
    expect(natalSouth).toContain("ty-touch-target");

    const gocharaNorth = renderToStaticMarkup(
      <SingleChartView
        chart={CLIENT_CHART} language="en" layout="north" chartMode="gochara"
        transitDateIso="2026-12-29" selectedHouseNumber={1}
        onLayoutChange={vi.fn()} onSelectHouse={vi.fn()}
      />,
    );
    expect(gocharaNorth).toContain('data-chart-mode="gochara"');
    expect(gocharaNorth).toMatch(/data-switch-id="chart-mode"[^>]*aria-checked="true"|aria-checked="true"[^>]*data-switch-id="chart-mode"/);
    expect(gocharaNorth).toContain("29/12/2026");
    expect(gocharaNorth).toContain("ty-numeric");
    expect(gocharaNorth).not.toMatch(ISO_DATE_RE);
  });

  it("exposes Natal / Gochara toggle in HouseholdKundaliStrip & KutumbaPage across Client and family members", () => {
    const kundalis = deriveMemberKundalis(MEMBERS, CHARTS_BY_ID, "2026-12-29");
    const wifeGocharaHtml = renderToStaticMarkup(
      <HouseholdKundaliStrip
        clientName="Arjun" clientBirthDateIso="1990-05-15" clientChart={CLIENT_CHART}
        memberKundalis={kundalis} chartsById={CHARTS_BY_ID} defaultExpandedId="w1"
        chartMode="gochara" cursorDateIso="2026-12-29" language="en"
      />,
    );
    expect(wifeGocharaHtml).toContain('data-chart-mode="gochara"');
    expect(wifeGocharaHtml).toContain("Current Transit (Gochara)");
    expect(wifeGocharaHtml).toContain("29/12/2026");
    expect(wifeGocharaHtml).toContain("<svg");
    expect(wifeGocharaHtml).toContain("<table");

    // TOB-unknown Mother keeps fallback badge & no fabricated Lagna even in Gochara mode
    const momGocharaHtml = renderToStaticMarkup(
      <HouseholdKundaliStrip
        clientName="Arjun" clientBirthDateIso="1990-05-15" clientChart={CLIENT_CHART}
        memberKundalis={kundalis} chartsById={CHARTS_BY_ID} defaultExpandedId="m1"
        chartMode="gochara" cursorDateIso="2026-12-29" language="en"
      />,
    );
    expect(momGocharaHtml).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(momGocharaHtml).not.toContain('data-house="1"');
    expect(momGocharaHtml).toContain("29/12/2026");

    const store = createConsultationStore(createInitialConsultationState("2026-12-29"), null);
    for (const m of MEMBERS) store.addMember(m);
    const pageDefault = renderToStaticMarkup(
      <KutumbaPage
        store={store} members={MEMBERS} edges={[]} cursorDateIso="2026-12-29"
        playback="PAUSED" stepUnit="day" language="en" primaryChart={CLIENT_CHART}
        memberChartsById={CHARTS_BY_ID} birthDateIso="1990-05-15"
        onAddMember={vi.fn()} onDeleteMember={vi.fn()} onCursorChange={vi.fn()}
        onStep={vi.fn()} onUnitChange={vi.fn()} onTogglePlayback={vi.fn()} onJumpBoundary={vi.fn()}
      />,
    );
    expect(pageDefault).toContain('data-kutumba-chart-mode="natal"');
    expect(pageDefault).toContain("10/03/1962");
    expect(pageDefault).toContain("24/08/1996");

    store.setChartMode("gochara");
    const pageGochara = renderToStaticMarkup(
      <KutumbaPage
        store={store} members={MEMBERS} edges={[]} cursorDateIso="2026-12-29"
        playback="PAUSED" stepUnit="day" language="en" primaryChart={CLIENT_CHART}
        memberChartsById={CHARTS_BY_ID} birthDateIso="1990-05-15"
        onAddMember={vi.fn()} onDeleteMember={vi.fn()} onCursorChange={vi.fn()}
        onStep={vi.fn()} onUnitChange={vi.fn()} onTogglePlayback={vi.fn()} onJumpBoundary={vi.fn()}
      />,
    );
    expect(pageGochara).toContain('data-kutumba-chart-mode="gochara"');
    expect(pageGochara).toContain("29/12/2026");
  });

  it("enforces 100% EN/KN/HI key parity & strict language isolation for Natal / Gochara labels", () => {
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

    const renderScv = (lang: Language) => renderToStaticMarkup(
      <SingleChartView
        chart={CLIENT_CHART} language={lang} layout="south" chartMode="gochara"
        transitDateIso="2026-12-29" selectedHouseNumber={1}
        onLayoutChange={vi.fn()} onSelectHouse={vi.fn()}
      />,
    );
    const renderKt = (lang: Language) => renderToStaticMarkup(
      <KutumbaPage
        members={MEMBERS} edges={[]} cursorDateIso="2026-12-29" playback="PAUSED"
        stepUnit="day" language={lang} chartMode="gochara" primaryChart={CLIENT_CHART}
        memberChartsById={CHARTS_BY_ID} birthDateIso="1990-05-15"
        onAddMember={vi.fn()} onDeleteMember={vi.fn()} onCursorChange={vi.fn()}
        onStep={vi.fn()} onUnitChange={vi.fn()} onTogglePlayback={vi.fn()} onJumpBoundary={vi.fn()}
      />,
    );

    for (const html of [renderScv("kn"), renderKt("kn")]) {
      expect(html).toMatch(KANNADA_RE);
      expect(html).not.toContain("Natal (Janma)");
      expect(html).not.toContain("Current Transit (Gochara)");
      expect(html).not.toContain("Transit Date");
    }
    for (const html of [renderScv("hi"), renderKt("hi")]) {
      expect(html).toMatch(DEVANAGARI_RE);
      expect(html).not.toContain("Natal (Janma)");
      expect(html).not.toContain("Current Transit (Gochara)");
      expect(html).not.toContain("Transit Date");
    }
  });
});
