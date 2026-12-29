/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, getNakshatraName, getRashiName, translate } from "../i18n/i18n";
import candidateKundaliSrc from "../components/milan/CandidateKundaliPane.tsx?raw";
import dossierSrc from "../components/milan/CompatibilityDossier.tsx?raw";
import milanPageSrc from "../pages/MilanPage.tsx?raw";
import prashnaSrc from "../workbenches/PrashnaAndRectifyBench.tsx?raw";
import prashnaHorarySrc from "../utils/prashnaHorary.ts?raw";
import storeSrc from "../state/consultationStore.ts?raw";
import { CandidateKundaliPane, buildCandidateChart } from "../components/milan/CandidateKundaliPane";
import { CompatibilityDossier } from "../components/milan/CompatibilityDossier";
import { MilanPage, scoreMilanCandidate, type MilanCandidate } from "../pages/MilanPage";
import { PrashnaAndRectifyBench, captureLivePrashnaSnapshot } from "../workbenches/PrashnaAndRectifyBench";
import {
  KP_249_SEGMENTS,
  KP_108_SEGMENTS,
  buildPrashnaPromptContext,
  clampHorarySeed,
  pickOneClickHorarySeed,
  resolvePrashnaHorary,
} from "../utils/prashnaHorary";
import { createConsultationStore, createInitialConsultationState } from "../state/consultationStore";

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

const PRIMARY: MilanCandidate = {
  id: "p-817",
  name: "Aarav Kulkarni",
  gender: "Male",
  birthDateIso: "1991-06-18",
  birthTimeLocal: "06:45:00",
  placeLabel: "Bengaluru, Karnataka",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  moonSignIndex: 2,
  moonNakshatraIndex: 4,
  moonPada: 3,
  marsHouse: 9,
};

const CANDIDATE: MilanCandidate = {
  id: "c-817",
  name: "Meera Nair",
  gender: "Female",
  birthDateIso: "1994-03-11",
  birthTimeLocal: "09:15:00",
  placeLabel: "Mysuru, Karnataka",
  latitudeDeg: 12.2958,
  longitudeDeg: 76.6394,
  timezoneOffsetMinutes: 330,
  moonSignIndex: 7,
  moonNakshatraIndex: 16,
  moonPada: 2,
  marsHouse: 5,
};

describe("Phase 8.17: prashnaHorary deterministic 1–249 & 1–108 resolver", () => {
  it("builds exact 249 gap-free KP Sub-Lord segments with 6 sign-boundary splits and 108 uniform Pada/Navamsa segments", () => {
    expect(KP_249_SEGMENTS).toHaveLength(249);
    expect(KP_249_SEGMENTS[0]?.startArcsec).toBe(0);
    expect(KP_249_SEGMENTS[248]?.endArcsec).toBe(1_296_000);
    for (let i = 1; i < KP_249_SEGMENTS.length; i += 1) {
      expect(KP_249_SEGMENTS[i]?.startArcsec).toBe(KP_249_SEGMENTS[i - 1]?.endArcsec);
    }
    const splitPairs = KP_249_SEGMENTS.filter((seg, i, arr) => {
      const prev = arr[i - 1];
      return prev !== undefined && prev.nakshatraIndex === seg.nakshatraIndex && prev.subLord === seg.subLord && prev.signIndex !== seg.signIndex;
    });
    expect(splitPairs).toHaveLength(6);

    expect(KP_108_SEGMENTS).toHaveLength(108);
    expect(KP_108_SEGMENTS[0]?.startArcsec).toBe(0);
    expect(KP_108_SEGMENTS[107]?.endArcsec).toBe(1_296_000);
    expect(KP_108_SEGMENTS[0]?.pada).toBe(1);
    expect(KP_108_SEGMENTS[0]?.navamsaSignIndex).toBe(0);
    expect(KP_108_SEGMENTS[3]?.pada).toBe(4);
    expect(KP_108_SEGMENTS[12]?.navamsaSignIndex).toBe(0);
  });

  it("clamps and validates out-of-range numbers cleanly in both 1–249 and 1–108 modes", () => {
    const low249 = clampHorarySeed("Kp249", 0);
    expect(low249.value).toBe(1);
    expect(low249.wasOutOfRange).toBe(true);
    expect(low249.max).toBe(249);

    const high249 = clampHorarySeed("Kp249", 350);
    expect(high249.value).toBe(249);
    expect(high249.wasOutOfRange).toBe(true);

    const high108 = clampHorarySeed("Kp108", 249);
    expect(high108.value).toBe(108);
    expect(high108.wasOutOfRange).toBe(true);
    expect(high108.max).toBe(108);

    const neg108 = clampHorarySeed("Kp108", -12);
    expect(neg108.value).toBe(1);
    expect(neg108.wasOutOfRange).toBe(true);

    const nanVal = clampHorarySeed("Kp249", Number.NaN);
    expect(nanVal.value).toBe(1);
    expect(nanVal.wasOutOfRange).toBe(true);

    const valid = clampHorarySeed("Kp108", 54.6);
    expect(valid.value).toBe(55);
    expect(valid.wasOutOfRange).toBe(false);
  });

  it("resolves deterministic 1-click seeds, DD/MM/YYYY date, Ruling Planets, Pada/Navamsa, and name-free prompt context", () => {
    const now = new Date("2026-12-29T06:15:30.000Z");
    const seed249 = pickOneClickHorarySeed("Kp249", now.getTime(), 12.9716, 77.5946);
    const seed108 = pickOneClickHorarySeed("Kp108", now.getTime(), 12.9716, 77.5946);
    expect(seed249).toBeGreaterThanOrEqual(1);
    expect(seed249).toBeLessThanOrEqual(249);
    expect(seed108).toBeGreaterThanOrEqual(1);
    expect(seed108).toBeLessThanOrEqual(108);
    expect(pickOneClickHorarySeed("Kp249", now.getTime(), 12.9716, 77.5946)).toBe(seed249);

    const res249 = resolvePrashnaHorary({ scheme: "Kp249", rawSeed: 108, now, latitudeDeg: 12.9716, longitudeDeg: 77.5946 });
    expect(res249.capturedDisplayDate).toBe("29/12/2026");
    expect(res249.arudhaMod12).toBe(0);
    expect(res249.arudhaSignIndex).toBe(11);
    expect(res249.rulingPlanets.uniqueRulers.length).toBeGreaterThan(0);

    const res108 = resolvePrashnaHorary({ scheme: "Kp108", rawSeed: 109, now, latitudeDeg: 12.9716, longitudeDeg: 77.5946 });
    expect(res108.seed).toBe(108);
    expect(res108.wasClamped).toBe(true);
    expect(res108.pada).toBe(4);
    expect(res108.navamsaSignIndex).toBe(11);

    const prompt = buildPrashnaPromptContext(res249, 7, "en", ["Aarav Kulkarni", "Meera Nair"]);
    expect(prompt).toContain("29/12/2026");
    expect(prompt).toContain("12.9716");
    expect(prompt).toContain("108");
    expect(prompt).not.toContain("Aarav");
    expect(prompt).not.toContain("Kulkarni");
    expect(prompt).not.toContain("Meera");
    expect(prompt).not.toContain("Nair");
  });
});

describe("Phase 8.17: Right-side CandidateKundaliPane in Vivaha Milan", () => {
  it("renders North/South toggles, Natal/Current Transit toggles, Sign/Nakshatra/Dasha badges, DD/MM/YYYY, and edge lighting", () => {
    const southHtml = renderToStaticMarkup(
      <CandidateKundaliPane
        candidate={CANDIDATE}
        language="en"
        activeDateIso="2026-12-29"
        defaultLayout="south"
        defaultMode="natal"
      />,
    );
    expect(southHtml).toContain('data-candidate-kundali-pane="true"');
    expect(southHtml).toContain('data-candidate-layout="south"');
    expect(southHtml).toContain('data-candidate-mode="natal"');
    expect(southHtml).toContain("<rect");
    expect(southHtml).toContain("North Indian");
    expect(southHtml).toContain("South Indian");
    expect(southHtml).toContain("Natal");
    expect(southHtml).toContain("Current Transit");
    expect(southHtml).toContain("11/03/1994");
    expect(southHtml).toContain("ty-touch-target");
    expect(southHtml).toContain("ty-numeric");
    expect(southHtml).toContain('data-edge-light=');
    expect(southHtml).toContain(getRashiName(CANDIDATE.moonSignIndex, "en"));
    expect(southHtml).toContain(getNakshatraName(CANDIDATE.moonNakshatraIndex, "en"));
    expect(southHtml).toContain("Dasha");

    const northTransitHtml = renderToStaticMarkup(
      <CandidateKundaliPane
        candidate={CANDIDATE}
        language="en"
        activeDateIso="2026-12-29"
        defaultLayout="north"
        defaultMode="gochara"
      />,
    );
    expect(northTransitHtml).toContain('data-candidate-layout="north"');
    expect(northTransitHtml).toContain('data-candidate-mode="gochara"');
    expect(northTransitHtml).toContain("<polygon");
    expect(northTransitHtml).toContain("29/12/2026");

    const built = buildCandidateChart(CANDIDATE, "en");
    expect(built.grahas.find((g) => g.graha === "Moon")?.signIndex).toBe(CANDIDATE.moonSignIndex);
  });

  it("wires CandidateKundaliPane beside CompatibilityDossier in MilanPage with DD/MM/YYYY and name-free AI prompt", () => {
    const html = renderToStaticMarkup(
      <MilanPage
        primary={PRIMARY}
        initialCandidates={[CANDIDATE]}
        initialInspectId={CANDIDATE.id}
        activeDateIso="2026-12-29"
      />,
    );
    expect(html).toContain('data-milan-layout="two-column"');
    expect(html).toContain('data-candidate-kundali-pane="true"');
    expect(html).toContain("Compatibility Dossier");
    expect(html).toContain("11/03/1994");
    expect(html).not.toContain("1994-03-11");

    const match = scoreMilanCandidate(PRIMARY, CANDIDATE, 1);
    const dossierHtml = renderToStaticMarkup(<CompatibilityDossier match={match} onClose={vi.fn()} />);
    expect(dossierHtml).toContain("11/03/1994");

    expect(milanPageSrc).not.toContain("${props.primary.name} and ${inspected.candidate.name}");
  });
});

describe("Phase 8.17: 1-Click Prashna UI (1–249 & 1–108) & consultationStore wiring", () => {
  it("renders 1–249 and 1–108 controls, 1-click pick, DD/MM/YYYY timestamp, Pada/Navamsa/Sub-Lord readout & name-free prompt", () => {
    const snap = captureLivePrashnaSnapshot(new Date("2026-12-29T06:15:30.000Z"), 12.9716, 77.5946, "Kp249", 108, 7);
    const html249 = renderToStaticMarkup(
      <PrashnaAndRectifyBench
        language="en"
        horaryScheme="Kp249"
        horarySeed={108}
        queryHouse={7}
        significatorFilter="all"
        capturedAtIso={snap.capturedAtIso}
        arudhaSignLabel={snap.arudhaSignLabel}
        applyingAspect={snap.applyingAspect}
        rpFlags={snap.rpFlags}
        rulingPlanets={snap.rulingPlanets}
        rectifyScanMs={null}
        rectifyOffsetSec={0}
        candidates={[]}
        selectedGraha="Saturn"
        remedyClass="Yogakaraka"
        housesRuled={[9, 10]}
        requestedRemedyKind="Daana"
        onHoraryChange={vi.fn()}
        onFilterChange={vi.fn()}
        onNudge={vi.fn()}
        onRunBacktest={vi.fn()}
        onRemedyChange={vi.fn()}
      />,
    );
    expect(html249).toContain("29/12/2026");
    expect(html249).toContain("12.9716");
    expect(html249).toContain('data-horary-scheme="Kp249"');
    expect(html249).toContain('data-prashna-prompt=');
    expect(html249).toContain("1-Click");
    expect(html249).toContain("Navamsa");
    expect(html249).toContain("Pada");
    expect(html249).toContain("Sub-Lord");

    const html108Clamped = renderToStaticMarkup(
      <PrashnaAndRectifyBench
        language="en"
        horaryScheme="Kp108"
        horarySeed={249}
        queryHouse={5}
        significatorFilter="all"
        capturedAtIso="2026-12-29T06:15:30.000Z"
        arudhaSignLabel="Pisces"
        applyingAspect=""
        rpFlags={snap.rpFlags}
        rulingPlanets={snap.rulingPlanets}
        rectifyScanMs={null}
        rectifyOffsetSec={0}
        candidates={[]}
        selectedGraha="Jupiter"
        remedyClass="Yogakaraka"
        housesRuled={[9, 12]}
        requestedRemedyKind="Daana"
        onHoraryChange={vi.fn()}
        onFilterChange={vi.fn()}
        onNudge={vi.fn()}
        onRunBacktest={vi.fn()}
        onRemedyChange={vi.fn()}
      />,
    );
    expect(html108Clamped).toContain('data-horary-scheme="Kp108"');
    expect(html108Clamped).toContain('data-horary-clamped="true"');
    expect(html108Clamped).toContain("108");
  });

  it("supports SET_PRASHNA_HORARY and CAST_PRASHNA_ONE_CLICK in consultationStore with name-free prompt context", () => {
    const store = createConsultationStore(createInitialConsultationState("2026-12-29"), null);
    store.dispatch({
      type: "SET_ACTIVE_CLIENT",
      profile: {
        ...store.getState().activeClient,
        fullName: "Secret Person Name",
        latitudeDeg: 12.9716,
        longitudeDeg: 77.5946,
      },
    });
    store.dispatch({ type: "SET_PRASHNA_HORARY", scheme: "Kp108", seed: 200, queryHouse: 10 });
    expect(store.getState().prashnaHorary.scheme).toBe("Kp108");
    expect(store.getState().prashnaHorary.seed).toBe(108);

    store.dispatch({
      type: "CAST_PRASHNA_ONE_CLICK",
      scheme: "Kp249",
      nowIso: "2026-12-29T06:15:30.000Z",
      latitudeDeg: 12.9716,
      longitudeDeg: 77.5946,
      queryHouse: 7,
    });
    const st = store.getState().prashnaHorary;
    expect(st.scheme).toBe("Kp249");
    expect(st.capturedDisplayDate).toBe("29/12/2026");
    expect(st.snapshot).not.toBeNull();
    expect(st.promptContext).toContain("29/12/2026");
    expect(st.promptContext).not.toContain("Secret Person Name");
  });
});

describe("Phase 8.17: Strict EN/KN/HI localization isolation & static invariants", () => {
  it("keeps 100% EN/KN/HI key parity with zero unexpected Latin tokens and pure KN/HI component output", () => {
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
    const snap = captureLivePrashnaSnapshot(new Date("2026-12-29T06:15:30.000Z"), 12.9716, 77.5946, "Kp249", 108, 7);
    for (const [lang, scriptRe] of [["kn", KANNADA_RE], ["hi", DEVANAGARI_RE]] as const) {
      const pane = renderToStaticMarkup(<CandidateKundaliPane candidate={CANDIDATE} language={lang} activeDateIso="2026-12-29" />);
      expect(pane).toMatch(scriptRe);
      expect(pane).not.toContain("Current Transit");
      expect(pane).not.toContain("North Indian");
      expect(pane).not.toContain("South Indian");
      expect(pane).not.toContain("Active Dasha");

      const prashna = renderToStaticMarkup(
        <PrashnaAndRectifyBench
          language={lang} horaryScheme="Kp108" horarySeed={54} queryHouse={7} significatorFilter="all"
          capturedAtIso={snap.capturedAtIso} arudhaSignLabel={snap.arudhaSignLabel} applyingAspect=""
          rpFlags={snap.rpFlags} rulingPlanets={snap.rulingPlanets} rectifyScanMs={null} rectifyOffsetSec={0}
          candidates={[]} selectedGraha="Saturn" remedyClass="Yogakaraka" housesRuled={[9, 10]}
          requestedRemedyKind="Daana" onHoraryChange={vi.fn()} onFilterChange={vi.fn()}
          onNudge={vi.fn()} onRunBacktest={vi.fn()} onRemedyChange={vi.fn()}
        />,
      );
      expect(prashna).toMatch(scriptRe);
      expect(prashna).not.toContain("Cast Live Prashna");
      expect(prashna).not.toContain("1-Click Pick");
      expect(prashna).not.toContain("Sub-Lord");
    }
  });

  it("enforces LOC caps, zero raw hex colors, zero fetch/any, and zero Apache Arrow/DuckDB", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["CandidateKundaliPane.tsx", candidateKundaliSrc, 150],
      ["CompatibilityDossier.tsx", dossierSrc, 150],
      ["MilanPage.tsx", milanPageSrc, 150],
      ["PrashnaAndRectifyBench.tsx", prashnaSrc, 150],
      ["prashnaHorary.ts", prashnaHorarySrc, 200],
      ["consultationStore.ts", storeSrc, 250],
    ];
    for (const [name, src, maxLoc] of checks) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} LOC ${lines} > ${maxLoc}`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
      expect(src.toLowerCase(), `${name} arrow ref`).not.toContain("arrow");
      expect(src.toLowerCase(), `${name} duckdb ref`).not.toContain("duckdb");
    }
  });
});
