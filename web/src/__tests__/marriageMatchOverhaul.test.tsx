/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import hiDict from "../i18n/hi.json";
import knDict from "../i18n/kn.json";
import { flattenTranslationKeys, getGrahaName, getNakshatraName, getRashiName, translate } from "../i18n/i18n";
import { CandidateDetailsExpanded } from "../components/matching/CandidateDetailsExpanded";
import { DualChartComparison } from "../components/matching/DualChartComparison";
import { MatchMeshCorrelation, computeMatchMeshReport } from "../components/matching/MatchMeshCorrelation";
import { CandidateKundaliPane } from "../components/milan/CandidateKundaliPane";
import { CompatibilityDossier } from "../components/milan/CompatibilityDossier";
import { MilanPage, scoreMilanCandidate, type MilanCandidate } from "../pages/MilanPage";
import type { ChartOutput, GrahaId, GrahaPosition } from "../types/contracts";
import detailsSrc from "../components/matching/CandidateDetailsExpanded.tsx?raw";
import dualSrc from "../components/matching/DualChartComparison.tsx?raw";
import meshSrc from "../components/matching/MatchMeshCorrelation.tsx?raw";
import candPaneSrc from "../components/milan/CandidateKundaliPane.tsx?raw";
import dossierSrc from "../components/milan/CompatibilityDossier.tsx?raw";
import milanSrc from "../pages/MilanPage.tsx?raw";
import appSrc from "../App.tsx?raw";

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

function mkGraha(graha: GrahaId, lon: number, ascSign: number, opts?: { rx?: boolean; combust?: boolean }): GrahaPosition {
  const n = ((lon % 360) + 360) % 360;
  const signIndex = Math.floor(n / 30) % 12;
  const nakIndex = Math.floor(n / (360 / 27)) % 27;
  const pada = (Math.floor(n / (360 / 108)) % 4) + 1;
  return {
    graha,
    longitudeDeg: n,
    signIndex,
    degreeInSign: n % 30,
    nakshatraIndex: nakIndex,
    pada,
    houseNumber: ((signIndex - ascSign + 12) % 12) + 1,
    speedDegPerDay: opts?.rx ? -0.2 : 0.9,
    isRetrograde: Boolean(opts?.rx),
    isCombust: Boolean(opts?.combust),
  };
}

function mkChart(id: string, dob: string, ascSign: number, lons: Readonly<Record<GrahaId, number>>, approx = false): ChartOutput {
  const grahas = (Object.entries(lons) as ReadonlyArray<[GrahaId, number]>).map(([g, lon]) =>
    mkGraha(g, lon, ascSign, { rx: g === "Saturn" }),
  );
  return {
    chartId: id,
    input: {
      clientId: id, birthDateIso: dob, birthTimeLocal: approx ? "" : "07:00:00",
      timezoneOffsetMinutes: 330, latitudeDeg: 12.9716, longitudeDeg: 77.5946,
      placeLabel: "Bengaluru", birthTimeApproximate: approx,
      ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "WholeSign",
      backend: "Moshier", language: "en",
    },
    badge: {
      ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "WholeSign",
      backend: "Moshier", ephemerisVersion: "test", computedAtIso: `${dob}T00:00:00Z`,
      birthTimeApproximate: approx,
    },
    julianDayUt: 2451545, ayanamshaDeg: 23.85, ascendantDeg: ascSign * 30 + 10,
    grahas,
    houses: Array.from({ length: 12 }, (_, i) => ({ houseNumber: i + 1, longitudeDeg: ((ascSign + i) % 12) * 30, signIndex: (ascSign + i) % 12 })),
    vargas: [],
    sandhiAlerts: [{ graha: "Mars", boundaryKind: "Rashi", degreeInSign: 1.0, orbDegrees: 1.0, severity: "Warning" }],
    nodeMotionFlags: [],
    remedyGuardrails: [],
  };
}

function maxFnLines(src: string): number {
  const lines = src.split("\n");
  let max = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (!/^(?:export\s+)?function\s+\w+\s*\(/.test(line.trim())) continue;
    let depth = 0; let seenOpen = false;
    for (let j = i; j < lines.length; j += 1) {
      const cur = lines[j] ?? "";
      for (const ch of cur) {
        if (ch === "{") { depth += 1; seenOpen = true; }
        else if (ch === "}") depth -= 1;
      }
      if (seenOpen && depth === 0) { max = Math.max(max, j - i + 1); break; }
    }
  }
  return max;
}

const PRIMARY_CHART = mkChart("p-1", "1991-06-18", 0, {
  Sun: 65, Moon: 359, Mars: 1, Mercury: 80, Jupiter: 100, Venus: 125, Saturn: 270, Rahu: 250, Ketu: 70,
});
const MATCH_CHART = mkChart("m-1", "1994-03-11", 3, {
  Sun: 340, Moon: 1, Mars: 91, Mercury: 310, Jupiter: 220, Venus: 20, Saturn: 330, Rahu: 210, Ketu: 30,
});
const PRIMARY_CAND: MilanCandidate = {
  id: "p-1", name: "Aarav Kulkarni", gender: "Male", birthDateIso: "1991-06-18",
  birthTimeLocal: "06:45:00", placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330, moonSignIndex: 11, moonNakshatraIndex: 26, moonPada: 4, marsHouse: 1,
};
const MATCH_CAND: MilanCandidate = {
  id: "m-1", name: "Meera Nair", gender: "Female", birthDateIso: "1994-03-11",
  birthTimeLocal: "09:15:00", placeLabel: "Mysuru", latitudeDeg: 12.2958, longitudeDeg: 76.6394,
  timezoneOffsetMinutes: 330, moonSignIndex: 0, moonNakshatraIndex: 0, moonPada: 1, marsHouse: 1,
};

describe("Marriage Match Overhaul: Expanded details & no disclosure wrapper", () => {
  it("renders CandidateDetailsExpanded always expanded beneath CandidateKundaliPane with zero <details> wrapper", () => {
    const html = renderToStaticMarkup(
      <CandidateKundaliPane candidate={MATCH_CAND} language="en" activeDateIso="2027-01-15" defaultLayout="south" defaultMode="natal" />,
    );
    expect(html).not.toContain("<details");
    expect(html).not.toContain("<summary");
    expect(html).not.toContain("data-disclosure");
    expect(html).toContain('data-expanded-details="true"');
    expect(html).toContain("Meera Nair");
    expect(html).toContain('data-planet-row="Sun"');
    expect(html).toContain('data-planet-row="Moon"');
    expect(html).toContain('data-planet-row="Ketu"');
    expect(html).toContain("ty-numeric");
  });

  it("shows TOB-unknown fallback and skips house numbers inside CandidateDetailsExpanded", () => {
    const approxChart = mkChart("u-1", "1994-03-11", 3, {
      Sun: 340, Moon: 1, Mars: 91, Mercury: 310, Jupiter: 220, Venus: 20, Saturn: 330, Rahu: 210, Ketu: 30,
    }, true);
    const html = renderToStaticMarkup(<CandidateDetailsExpanded chart={approxChart} name="Meera Nair" tobUnknown language="en" />);
    expect(html).toContain('data-tob-unknown="true"');
    expect(html).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(html).not.toContain("House 1");
    expect(html).toContain("—");
    expect(html).not.toContain("<details");
  });
});

describe("Marriage Match Overhaul: Synced Dual-Chart Comparison", () => {
  it("highlights the same house on both charts and stacks cleanly below 768px", () => {
    const html = renderToStaticMarkup(
      <DualChartComparison
        primaryChart={PRIMARY_CHART} matchChart={MATCH_CHART}
        primaryName="Aarav Kulkarni" matchName="Meera Nair"
        defaultLayout="south" defaultMode="natal" initialHighlightedKey="house:7"
      />,
    );
    expect(html).toContain('data-dual-chart-comparison="true"');
    expect(html).toContain('data-highlighted-key="house:7"');
    expect(html).toContain('data-dual-pane="primary" data-synced-house="7"');
    expect(html).toContain('data-dual-pane="match" data-synced-house="7"');
    expect(html).toContain("@media (min-width:768px)");
    expect(html).toContain("grid-template-columns:minmax(0,1fr)");
    expect(html).toContain("ty-touch-target");
    expect(html).toContain("ty-numeric");
    expect(html).toContain("South Indian");
    expect(html).toContain("North Indian");
    expect(html).toContain("Natal (Janma)");
    expect(html).toContain("Current Transit (Gochara)");
  });

  it("highlights each chart's corresponding house when a planet key is selected and guards unknown TOB", () => {
    // Primary Mars = Aries (sign 0) in Aries Lagna (0) -> H1; Match Mars = Cancer (sign 3) in Cancer Lagna (3) -> H1
    // Primary Jupiter = Cancer (sign 3) in Aries Lagna (0) -> H4; Match Jupiter = Scorpio (sign 7) in Cancer Lagna (3) -> H5
    const html = renderToStaticMarkup(
      <DualChartComparison
        primaryChart={PRIMARY_CHART} matchChart={MATCH_CHART}
        primaryName="Aarav Kulkarni" matchName="Meera Nair"
        initialHighlightedKey="planet:Jupiter"
      />,
    );
    expect(html).toContain('data-dual-pane="primary" data-synced-house="4"');
    expect(html).toContain('data-dual-pane="match" data-synced-house="5"');
    expect(html).toContain("Jupiter (Aarav Kulkarni H4 · Meera Nair H5)");

    const tobHtml = renderToStaticMarkup(
      <DualChartComparison
        primaryChart={PRIMARY_CHART} matchChart={MATCH_CHART}
        primaryName="Aarav Kulkarni" matchName="Meera Nair"
        matchTobUnknown initialHighlightedKey="house:7"
      />,
    );
    expect(tobHtml).toContain('data-dual-tob-fallback="match"');
    expect(tobHtml).toContain('data-dual-pane="match" data-synced-house=""');
    expect(tobHtml).toContain("Rashi / Nakshatra Only (TOB Unknown)");
  });
});

describe("Marriage Match Overhaul: Bidirectional House Mesh Co-Relation with actual names", () => {
  it("computes ±5.0° wraparound orbs, exact house overlays, and Parashari Drishti (7th, Mars 4/7/8, Jupiter 5/7/9, Saturn 3/7/10)", () => {
    const report = computeMatchMeshReport({
      primaryChart: PRIMARY_CHART, matchChart: MATCH_CHART,
      primaryName: "Aarav Kulkarni", matchName: "Meera Nair",
      activeDateIso: "2027-01-15", language: "en",
    });
    // Wraparound: Primary Moon 359° <-> Match Moon 1° = 2.0° <= 5.0°
    expect(report.tightConjunctions.some((c) => c.fromGraha === "Moon" && c.toGraha === "Moon" && c.orbDeg === 2.0)).toBe(true);
    // Primary Moon sign 11 in Match Lagna 3 => ((11 - 3 + 12) % 12) + 1 = 9
    expect(report.primaryToMatchMoonHouse).toBe(9);
    // Match Moon sign 0 in Primary Lagna 0 => ((0 - 0 + 12) % 12) + 1 = 1
    expect(report.matchToPrimaryMoonHouse).toBe(1);
    // Parashari Mars 4th aspect: Primary Mars Aries (0) -> Cancer (3), hits Match Mars (3)
    expect(report.drishtiLinks.some((d) => d.fromName === "Aarav Kulkarni" && d.fromGraha === "Mars" && d.toGraha === "Mars" && d.aspectHouse === 4)).toBe(true);
    // Parashari Jupiter 5th aspect: Primary Jupiter Cancer (3) -> Scorpio (7), hits Match Jupiter (7)
    expect(report.drishtiLinks.some((d) => d.fromName === "Aarav Kulkarni" && d.fromGraha === "Jupiter" && d.toGraha === "Jupiter" && d.aspectHouse === 5)).toBe(true);
    // Parashari Saturn 3rd aspect: Primary Saturn Capricorn (9) -> Pisces (11), hits Match Saturn (11)
    expect(report.drishtiLinks.some((d) => d.fromName === "Aarav Kulkarni" && d.fromGraha === "Saturn" && d.toGraha === "Saturn" && d.aspectHouse === 3)).toBe(true);
    // Parashari 7th aspect: Primary Sun Gemini (2) -> Sagittarius (8) / verify any 7th exists
    expect(report.drishtiLinks.some((d) => d.aspectHouse === 7)).toBe(true);
  });

  it("renders actual names with zero generic Member or Candidate labels and handles unknown TOB safely", () => {
    const html = renderToStaticMarkup(
      <MatchMeshCorrelation
        primaryChart={PRIMARY_CHART} matchChart={MATCH_CHART}
        primaryName="Aarav Kulkarni" matchName="Meera Nair"
        activeDateIso="2027-01-15" language="en"
      />,
    );
    expect(html).toContain("Aarav Kulkarni → Meera Nair");
    expect(html).toContain("Meera Nair → Aarav Kulkarni");
    expect(html).toContain("Cause &amp; Effect Breakdown");
    expect(html).toContain("2.0°");
    expect(html).not.toMatch(/\bMember\b/);
    expect(html).not.toMatch(/\bCandidate\b/);

    const fallbackHtml = renderToStaticMarkup(
      <MatchMeshCorrelation
        primaryChart={PRIMARY_CHART} matchChart={MATCH_CHART}
        primaryName="Aarav Kulkarni" matchName="Meera Nair"
        matchTobUnknown activeDateIso="2027-01-15" language="en"
      />,
    );
    expect(fallbackHtml).toContain('data-mesh-tob-fallback="true"');
    expect(fallbackHtml).not.toContain("Aarav Kulkarni Moon → Meera Nair House");
  });
});

describe("Marriage Match Overhaul: Dossier integration, Custom Prefix removal & i18n parity", () => {
  it("removes inline Custom Prefix / AI prompt cards and keeps all compatibility cards intact in MilanPage", () => {
    const html = renderToStaticMarkup(
      <MilanPage
        primary={PRIMARY_CAND} primaryChart={PRIMARY_CHART}
        initialCandidates={[MATCH_CAND]} initialInspectId={MATCH_CAND.id}
        activeDateIso="2027-01-15"
      />,
    );
    expect(html).not.toContain("Custom Prefix");
    expect(html).not.toContain("data-custom-prefix");
    expect(html).not.toContain("ty-ai-card");
    expect(html).not.toContain("<details");
    expect(html).toContain('data-dual-chart-comparison="true"');
    expect(html).toContain('data-expanded-details="true"');
    expect(html).toContain('data-match-mesh="true"');
    expect(html).toContain('data-ashtakoota-matrix="true"');
    expect(html).toContain('data-dashakoota-grid="true"');
    expect(html).toContain("Kuja Dosha");
    expect(html).toContain("Papa Samya");
    expect(html).toContain("Dasha Sandhi");
    expect(html).toContain("Aarav Kulkarni: Active · Meera Nair: Active");
    expect(html).not.toContain("Primary: Active · Candidate: Active");

    const match = scoreMilanCandidate(PRIMARY_CAND, MATCH_CAND, 1);
    const dossierHtml = renderToStaticMarkup(
      <CompatibilityDossier match={match} primaryName="Aarav Kulkarni" onClose={vi.fn()} />,
    );
    expect(dossierHtml).toContain("Aarav Kulkarni");
    expect(dossierHtml).not.toContain("Candidate:");
  });

  it("keeps 100% EN/KN/HI key parity with zero unexpected Latin/cross-script leaks", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    for (const [lang, scriptRe] of [["kn", KANNADA_RE], ["hi", DEVANAGARI_RE]] as const) {
      for (const key of enKeys) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
        expect(lang === "kn" ? DEVANAGARI_RE.test(val) : KANNADA_RE.test(val), `${lang}.${key} cross-script`).toBe(false);
      }
      const meshHtml = renderToStaticMarkup(
        <MatchMeshCorrelation primaryChart={PRIMARY_CHART} matchChart={MATCH_CHART} primaryName="Aarav" matchName="Meera" language={lang} activeDateIso="2027-01-15" />,
      );
      expect(meshHtml).toMatch(scriptRe);
      expect(meshHtml).not.toContain("House Mesh Co-Relation");
      const expHtml = renderToStaticMarkup(<CandidateDetailsExpanded chart={MATCH_CHART} name="Meera" language={lang} />);
      expect(expHtml).toMatch(scriptRe);
      expect(expHtml).toContain(getGrahaName("Sun", lang));
      expect(expHtml).toContain(getRashiName(MATCH_CHART.grahas[0]?.signIndex ?? 0, lang));
      expect(expHtml).toContain(getNakshatraName(MATCH_CHART.grahas[0]?.nakshatraIndex ?? 0, lang));
    }
  });

  it("enforces LOC caps, <= 40 LOC functions, zero raw hex, zero fetch/any, and zero Arrow/DuckDB", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["CandidateDetailsExpanded.tsx", detailsSrc, 120],
      ["DualChartComparison.tsx", dualSrc, 150],
      ["MatchMeshCorrelation.tsx", meshSrc, 150],
      ["CandidateKundaliPane.tsx", candPaneSrc, 150],
      ["CompatibilityDossier.tsx", dossierSrc, 150],
      ["MilanPage.tsx", milanSrc, 150],
      ["App.tsx", appSrc, 150],
    ];
    for (const [name, src, maxLoc] of checks) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name}: ${loc} > ${maxLoc}`).toBeLessThanOrEqual(maxLoc);
      expect(maxFnLines(src), `${name}: fn > 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name} raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} fetch`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} any`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
      expect(src.toLowerCase(), `${name} arrow`).not.toContain("arrow");
      expect(src.toLowerCase(), `${name} duckdb`).not.toContain("duckdb");
    }
  });
});
