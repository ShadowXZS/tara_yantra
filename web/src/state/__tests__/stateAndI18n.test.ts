import { describe, expect, it } from "vitest";
import enDict from "../../i18n/en.json";
import knDict from "../../i18n/kn.json";
import hiDict from "../../i18n/hi.json";
import {
  flattenTranslationKeys,
  formatCompactRelationGraha,
  formatLocalizedDate,
  formatLocalizedNumber,
  getAscendantGlyph,
  getDrikBadge,
  getRetrogradeGlyph,
  isSupportedLanguage,
  translate,
} from "../../i18n/i18n";
import {
  MAX_TIME_TRAVEL_DATE,
  MIN_TIME_TRAVEL_DATE,
  addDaysIso,
  clampDateIso,
  createInitialTimeTravelState,
  cursorToNormalizedProgress,
  findNextBoundary,
  jumpToBoundary,
  normalizedProgressToCursor,
  setCursorDate,
  setPlayback,
  setStepUnit,
  stepTimeTravel,
  tickTimeTravel,
  type BoundaryEvent,
} from "../timeTravel";
import {
  consultationReducer,
  createConsultationStore,
  createInitialConsultationState,
  hydrateConsultationPreferences,
} from "../consultationStore";
import { IMMEDIATE_RELATIONS, type DomainError, type FamilyImpactEdge } from "../../types/contracts";
import type { StorageLike } from "../../storage/localPrefs";

const BANNED_COPY_TERMS = [
  "next-gen",
  "seamlessly",
  "revolutionary",
  "delve",
  "synergy",
  "game-changer",
  "cutting-edge",
  "empower",
  "supercharge",
  "best-in-class",
  "unlock your cosmic destiny",
  "ancient secrets revealed",
  "celestial magic",
  "life-changing prophecy",
  "wasm runtime hydrated",
  "indexeddb transaction aborted",
  "moshier ephemeris kernel panic",
  "state machine fault",
];

const SAMPLE_BOUNDARIES: readonly BoundaryEvent[] = [
  { kind: "SATURN_SHIFT", dateIso: "2025-03-29", label: "Saturn enters Pisces (out of range)" },
  { kind: "JUPITER_SHIFT", dateIso: "2026-06-02", label: "Jupiter enters Cancer" },
  { kind: "MD_CHANGE", dateIso: "2026-09-14", label: "MD: Mercury", memberId: "c-1" },
  { kind: "AD_CHANGE", dateIso: "2027-02-18", label: "AD: Venus", memberId: "c-1" },
  { kind: "SATURN_SHIFT", dateIso: "2027-06-03", label: "Saturn enters Aries" },
  { kind: "PD_CHANGE", dateIso: "2027-08-09", label: "PD: Sun", memberId: "c-1" },
  { kind: "FAMILY_DASHA_CHANGE", dateIso: "2028-01-22", label: "Wife Dasha shift", memberId: "c-2" },
  { kind: "JUPITER_SHIFT", dateIso: "2028-07-24", label: "Jupiter enters Virgo" },
  { kind: "SATURN_SHIFT", dateIso: "2041-02-10", label: "Saturn out of range" },
];

const SAMPLE_ERROR: DomainError = {
  code: "OutOfRangeDate",
  message: "Date outside supported range.",
  field: "birthDateIso",
};

function createMemoryStorage(seed: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(seed));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe("i18n trilingual dictionaries & helpers", () => {
  it("keeps 100% identical nested key sets across en, kn, and hi", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    const knKeys = flattenTranslationKeys(knDict).sort();
    const hiKeys = flattenTranslationKeys(hiDict).sort();

    expect(enKeys.length).toBeGreaterThan(80);
    expect(knKeys).toEqual(enKeys);
    expect(hiKeys).toEqual(enKeys);
  });

  it("includes classical Panchangam terms, Drik Ganita badges, and compact glyphs", () => {
    expect(getAscendantGlyph("en")).toBe("Asc");
    expect(getAscendantGlyph("kn")).toBe("ಲ");
    expect(getAscendantGlyph("hi")).toBe("ल");
    expect(getRetrogradeGlyph("en")).toBe("R");
    expect(getRetrogradeGlyph("kn")).toBe("ವ");
    expect(getRetrogradeGlyph("hi")).toBe("व");

    expect(getDrikBadge("Lahiri", "en")).toBe("Drik Ganita • Swiss Ephemeris • Lahiri");
    expect(getDrikBadge("Lahiri", "kn")).toContain("ಗಣಿತ ಪದ್ಧತಿ: ದೃಕ್ ಗಣಿತ");
    expect(getDrikBadge("Kp", "hi")).toContain("दृक गणित");

    expect(translate("panchangam.tithi", "en")).toBe("Tithi");
    expect(translate("panchangam.vara", "en")).toBe("Vara");
    expect(translate("panchangam.nakshatra", "en")).toBe("Nakshatra");
    expect(translate("panchangam.yoga", "en")).toBe("Yoga");
    expect(translate("panchangam.karana", "en")).toBe("Karana");
    expect(translate("panchangam.rahuKalam", "en")).toBe("Rahu Kalam");
    expect(translate("panchangam.yamaganda", "en")).toBe("Yamaganda");
    expect(translate("panchangam.gulikaKalam", "en")).toBe("Gulika Kalam");
    expect(translate("panchangam.abhijitMuhurta", "en")).toBe("Abhijit Muhurta");

    expect(formatCompactRelationGraha("Father", "Jupiter", "en")).toBe("F:Ju");
    expect(formatCompactRelationGraha("Mother", "Sun", "en")).toBe("M:Su");
    expect(formatCompactRelationGraha("Wife", "Venus", "en")).toBe("W:Ve");
    expect(formatCompactRelationGraha("Son", "Mars", "en")).toBe("So:Ma");
    expect(formatCompactRelationGraha("Daughter", "Moon", "en")).toBe("Da:Mo");
  });

  it("falls back to en when a locale is missing a key, then returns the key", () => {
    expect(translate("panchangam.rahuKalam", "kn")).not.toBe("panchangam.rahuKalam");
    expect(translate("nonexistent.section.key", "kn")).toBe("nonexistent.section.key");
    expect(
      translate(
        "chart.degreeSummary",
        "en",
        { house: 1, degrees: 14 },
        { en: { chart: { degreeSummary: "House {{house}} at {{degrees}}°" } }, kn: {}, hi: {} },
      ),
    ).toBe("House 1 at 14°");
    expect(
      translate(
        "only.inEn",
        "kn",
        undefined,
        { en: { only: { inEn: "Fallback text" } }, kn: {}, hi: {} },
      ),
    ).toBe("Fallback text");
  });

  it("contains zero banned buzzwords or mystic/tech jargon in en copy", () => {
    const enValues = flattenTranslationKeys(enDict).map((k) => translate(k, "en").toLowerCase());
    for (const term of BANNED_COPY_TERMS) {
      const hit = enValues.find((text) => text.includes(term));
      expect(hit, `Found banned term "${term}" in "${hit ?? ""}"`).toBeUndefined();
    }
  });

  it("formats dates and numbers by locale and validates language codes", () => {
    expect(isSupportedLanguage("en")).toBe(true);
    expect(isSupportedLanguage("kn")).toBe(true);
    expect(isSupportedLanguage("hi")).toBe(true);
    expect(isSupportedLanguage("fr")).toBe(false);
    expect(formatLocalizedNumber(1234.5, "en")).toContain("1,234");
    expect(formatLocalizedDate("2026-06-02", "en").length).toBeGreaterThan(4);
    expect(formatLocalizedDate("2026-06-02", "kn").length).toBeGreaterThan(4);
    expect(formatLocalizedDate("2026-06-02", "hi").length).toBeGreaterThan(4);
  });
});

describe("timeTravel 2026–2040 scrubber & boundary jumps", () => {
  it("clamps dates strictly within [2026-01-01, 2040-12-31]", () => {
    expect(MIN_TIME_TRAVEL_DATE).toBe("2026-01-01");
    expect(MAX_TIME_TRAVEL_DATE).toBe("2040-12-31");
    expect(clampDateIso("2025-12-31")).toBe("2026-01-01");
    expect(clampDateIso("2041-01-01")).toBe("2040-12-31");
    expect(clampDateIso("2030-05-15")).toBe("2030-05-15");
    expect(clampDateIso("invalid-date")).toBe("2026-01-01");
  });

  it("steps cleanly by day, week, month, and year with leap-year handling", () => {
    const base = createInitialTimeTravelState("2028-01-31");
    expect(stepTimeTravel(base, 1, "day").cursorDateIso).toBe("2028-02-01");
    expect(stepTimeTravel(base, 1, "week").cursorDateIso).toBe("2028-02-07");
    expect(stepTimeTravel(base, 1, "month").cursorDateIso).toBe("2028-02-29");
    expect(stepTimeTravel(setCursorDate(base, "2028-02-29"), 1, "year").cursorDateIso).toBe("2029-02-28");
    expect(stepTimeTravel(setCursorDate(base, "2026-01-02"), -5, "day").cursorDateIso).toBe("2026-01-01");
    expect(stepTimeTravel(setCursorDate(base, "2040-12-25"), 1, "month").cursorDateIso).toBe("2040-12-31");
    expect(addDaysIso("2026-01-01", 365)).toBe("2027-01-01");
  });

  it("advances deterministically on play ticks without Date.now() and pauses at bounds", () => {
    let state = createInitialTimeTravelState("2040-12-29");
    state = setStepUnit(state, "day");
    expect(tickTimeTravel(state).cursorDateIso).toBe("2040-12-29");

    state = setPlayback(state, "PLAYING");
    state = tickTimeTravel(state);
    expect(state.cursorDateIso).toBe("2040-12-30");
    expect(state.playback).toBe("PLAYING");

    state = tickTimeTravel(state);
    expect(state.cursorDateIso).toBe("2040-12-31");
    expect(state.playback).toBe("PLAYING");

    state = tickTimeTravel(state);
    expect(state.cursorDateIso).toBe("2040-12-31");
    expect(state.playback).toBe("PAUSED");
  });

  it("maps normalized scrubber ratio round-trip at bounds", () => {
    expect(normalizedProgressToCursor(0)).toBe("2026-01-01");
    expect(normalizedProgressToCursor(1)).toBe("2040-12-31");
    expect(cursorToNormalizedProgress("2026-01-01")).toBe(0);
    expect(cursorToNormalizedProgress("2040-12-31")).toBe(1);
  });

  it("jumps to exact Saturn, Jupiter, Family Dasha, and MD/AD/PD boundary dates", () => {
    const start = createInitialTimeTravelState("2026-01-15");
    expect(findNextBoundary("2026-01-15", "SATURN_SHIFT", SAMPLE_BOUNDARIES)?.dateIso).toBe("2027-06-03");
    expect(findNextBoundary("2026-01-15", "JUPITER_SHIFT", SAMPLE_BOUNDARIES)?.dateIso).toBe("2026-06-02");
    expect(findNextBoundary("2026-01-15", "FAMILY_DASHA_CHANGE", SAMPLE_BOUNDARIES)?.dateIso).toBe("2028-01-22");
    expect(findNextBoundary("2026-01-15", "MD_CHANGE", SAMPLE_BOUNDARIES)?.dateIso).toBe("2026-09-14");
    expect(findNextBoundary("2026-01-15", "AD_CHANGE", SAMPLE_BOUNDARIES)?.dateIso).toBe("2027-02-18");
    expect(findNextBoundary("2026-01-15", "PD_CHANGE", SAMPLE_BOUNDARIES)?.dateIso).toBe("2027-08-09");

    const jumped = jumpToBoundary(setPlayback(start, "PLAYING"), "SATURN_SHIFT", SAMPLE_BOUNDARIES);
    expect(jumped.cursorDateIso).toBe("2027-06-03");
    expect(jumped.playback).toBe("PAUSED");
    expect(jumped.lastBoundaryLabel).toBe("Saturn enters Aries");

    expect(findNextBoundary("2027-06-03", "SATURN_SHIFT", SAMPLE_BOUNDARIES)).toBeNull();
    expect(findNextBoundary("2028-08-01", "JUPITER_SHIFT", SAMPLE_BOUNDARIES, -1)?.dateIso).toBe("2028-07-24");
  });
});

describe("consultationStore deterministic state machine", () => {
  it("uses zero competing boolean lifecycle flags", () => {
    const state = createInitialConsultationState("2026-05-01");
    const keys = Object.keys(state);
    expect(keys.some((k) => k.startsWith("is") || k.startsWith("has"))).toBe(false);
    expect(state.wasm.status).toBe("IDLE");
    expect(state.chart.status).toBe("IDLE");
    expect(state.muhurta.status).toBe("IDLE");
    expect(state.backtest.status).toBe("IDLE");
    expect(state.filePicker.status).toBe("IDLE");
    expect(state.byok.status).toBe("IDLE");
  });

  it("enforces valid algebraic transitions and rejects illegal jumps", () => {
    const initial = createInitialConsultationState("2026-05-01");

    const illegalChartSuccess = consultationReducer(initial, {
      type: "CHART_FAILURE",
      error: SAMPLE_ERROR,
      recoveryHint: "Check year.",
      failedAtMs: 20,
    });
    expect(illegalChartSuccess.chart.status).toBe("IDLE");

    const initializing = consultationReducer(initial, { type: "WASM_INIT_START", stage: "loading" });
    expect(initializing.wasm.status).toBe("INITIALIZING");

    const ready = consultationReducer(initializing, {
      type: "WASM_INIT_SUCCESS",
      runtime: { coreVersion: "0.1.0", activeBackend: "Moshier", loadedSe1Files: [] },
      completedAtMs: 100,
    });
    expect(ready.wasm.status).toBe("SUCCESS");

    const processing = consultationReducer(ready, {
      type: "CHART_START",
      progress: "Computing",
      startedAtMs: 200,
    });
    expect(processing.chart.status).toBe("PROCESSING");

    const failed = consultationReducer(processing, {
      type: "CHART_FAILURE",
      error: SAMPLE_ERROR,
      recoveryHint: "Pick a valid date.",
      failedAtMs: 300,
    });
    expect(failed.chart.status).toBe("FAILURE");
    if (failed.chart.status === "FAILURE") {
      expect(failed.chart.error.code).toBe("OutOfRangeDate");
    }

    const reset = consultationReducer(failed, { type: "CHART_RESET" });
    expect(reset.chart.status).toBe("IDLE");
  });

  it("keeps focusId excluded from overlayIds and guards family edge invariants", () => {
    const store = createConsultationStore(createInitialConsultationState("2026-05-01"));
    store.dispatch({ type: "SET_FOCUS", clientId: "c-1" });
    store.dispatch({ type: "ADD_OVERLAY", clientId: "c-1" });
    store.dispatch({ type: "ADD_OVERLAY", clientId: "c-2" });
    store.dispatch({ type: "ADD_OVERLAY", clientId: "c-2" });
    store.dispatch({ type: "ADD_OVERLAY", clientId: "c-3" });
    expect(store.getState().overlayIds).toEqual(["c-2", "c-3"]);

    store.dispatch({ type: "SET_FOCUS", clientId: "c-2" });
    expect(store.getState().focusId).toBe("c-2");
    expect(store.getState().overlayIds).toEqual(["c-3"]);

    const selfEdge: FamilyImpactEdge = { edgeId: "e-self", fromId: "c-1", toId: "c-1", relation: "Father" };
    const validEdge: FamilyImpactEdge = { edgeId: "e-1", fromId: "c-1", toId: "c-2", relation: "Wife" };
    store.dispatch({ type: "SET_FAMILY_EDGES", edges: [selfEdge, validEdge] });
    expect(store.getState().familyEdges).toEqual([validEdge]);
    expect(IMMEDIATE_RELATIONS).toEqual(["Father", "Mother", "Son", "Daughter", "Wife", "Husband", "Sister", "Brother"]);
  });

  it("hydrates localStorage preferences without leaking raw API keys", () => {
    const storage = createMemoryStorage({
      "taraYantra.v1.activeLang": JSON.stringify("kn"),
      "taraYantra.v1.reduceMotion": JSON.stringify("reduce"),
      "taraYantra.v1.byokConfig": JSON.stringify({
        enabled: true,
        providerLabel: "OpenRouter",
        persistLocally: true,
        apiKey: "sk-secret-123456",
      }),
    });
    const hydrated = hydrateConsultationPreferences(storage);
    expect(hydrated.language).toBe("kn");
    expect(hydrated.reduceMotion).toBe("reduce");
    expect(hydrated.byokMasked?.keyHint).toBe("••••3456");
    expect("apiKey" in (hydrated.byokMasked ?? {})).toBe(false);
  });
});
