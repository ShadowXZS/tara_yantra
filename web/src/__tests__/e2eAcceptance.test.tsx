/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import appSource from "../App.tsx?raw";
import mainSource from "../main.tsx?raw";
import { App } from "../App";
import {
  createConsultationStore,
  createInitialConsultationState,
  hydrateConsultationPreferences,
} from "../state/consultationStore";
import {
  getActiveLanguage,
  getClinicLetterhead,
  parseAndHydrateMagicLink,
  type StorageLike,
} from "../storage/localPrefs";
import { IMMEDIATE_RELATIONS, type ChartInput, type ChartOutput } from "../types/contracts";
import {
  compute_all_vargas,
  compute_chart,
  find_kutumba_muhurtas,
  initSync,
  parse_immediate_relation,
  ready,
  scan_rectification,
} from "../wasm/pkg/jyotish_core";

async function readLocalText(relPath: string): Promise<string> {
  const fsModuleId = "node:fs";
  const mod: unknown = await import(/* @vite-ignore */ fsModuleId);
  if (typeof mod === "object" && mod !== null && "readFileSync" in mod && typeof mod.readFileSync === "function") {
    const out: unknown = mod.readFileSync(new URL(relPath, import.meta.url), "utf8");
    if (typeof out === "string") return out;
  }
  throw new Error(`Unable to read ${relPath}`);
}

async function readLocalBytes(relPath: string): Promise<Uint8Array> {
  const fsModuleId = "node:fs";
  const mod: unknown = await import(/* @vite-ignore */ fsModuleId);
  if (typeof mod === "object" && mod !== null && "readFileSync" in mod && typeof mod.readFileSync === "function") {
    const out: unknown = mod.readFileSync(new URL(relPath, import.meta.url));
    if (out instanceof Uint8Array) return out;
  }
  throw new Error(`Unable to read bytes from ${relPath}`);
}

const APP_SRC = appSource;
const MAIN_SRC = mainSource;
const INDEX_HTML = await readLocalText("../../index.html");
const TOKENS_CSS = await readLocalText("../styles/tokens.css");
const PRINT_CSS = await readLocalText("../styles/print.css");
const WASM_BYTES = await readLocalBytes("../wasm/pkg/jyotish_core_bg.wasm");

const SAMPLE_INPUT: ChartInput = {
  clientId: "e2e-arjun",
  birthDateIso: "1992-05-14",
  birthTimeLocal: "06:30:00",
  timezoneOffsetMinutes: 330,
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  placeLabel: "Bengaluru",
  birthTimeApproximate: true,
  ayanamsha: "Lahiri",
  nodeMode: "TrueNode",
  houseSystem: "Sripati",
  backend: "Moshier",
  language: "en",
};

function createMemoryStorage(seed: Record<string, string> = {}): StorageLike {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
    removeItem: (key) => { map.delete(key); },
  };
}

function asChartOutput(value: unknown): ChartOutput {
  if (typeof value !== "object" || value === null || !("chartId" in value) || !("grahas" in value)) {
    throw new Error("Expected ChartOutput payload from WASM compute_chart");
  }
  return value as ChartOutput;
}

function countMaxFunctionLines(source: string): number {
  const lines = source.split("\n");
  let maxLen = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (!/^(?:export\s+)?function\s+\w+/.test(line.trim())) continue;
    let depth = 0;
    let started = false;
    for (let j = i; j < lines.length; j += 1) {
      const cur = lines[j] ?? "";
      for (const ch of cur) {
        if (ch === "{") { depth += 1; started = true; }
        if (ch === "}") depth -= 1;
      }
      if (started && depth === 0) {
        maxLen = Math.max(maxLen, j - i + 1);
        break;
      }
    }
  }
  return maxLen;
}

let liveChart: ChartOutput;

beforeAll(() => {
  initSync({ module: WASM_BYTES });
  expect(ready()).toBe("tara-yantra-core-ready");
  liveChart = asChartOutput(compute_chart(SAMPLE_INPUT));
});

describe("E2E WASM Moshier engine & Shastric invariants", () => {
  it("computes real sidereal Moshier chart and rejects Se1Memory backend explicitly", () => {
    expect(liveChart.badge.backend).toBe("Moshier");
    expect(liveChart.badge.ephemerisVersion).toBe("swisseph-rs 0.4.1 (Moshier)");
    expect(liveChart.grahas).toHaveLength(9);
    expect(liveChart.houses).toHaveLength(12);
    const vargas: unknown = compute_all_vargas(liveChart);
    expect(Array.isArray(vargas) ? vargas.length : 0).toBe(16);
    expect(() => compute_chart({ ...SAMPLE_INPUT, backend: "Se1Memory" })).toThrow();
  });

  it("enforces strict 5-role ImmediateRelation cap across Rust WASM and TypeScript", () => {
    expect(IMMEDIATE_RELATIONS).toEqual(["Father", "Mother", "Son", "Daughter", "Wife"]);
    for (const rel of IMMEDIATE_RELATIONS) {
      expect(parse_immediate_relation(rel)).toBe(rel);
    }
    for (const rejected of ["Brother", "Sister", "Husband", "Uncle", "Friend", ""]) {
      expect(() => parse_immediate_relation(rejected)).toThrow();
    }
  });

  it("runs Kutumba Muhurta 60-day scan and 1-min Event Back-Tester deterministically", () => {
    const muhurtaRaw: unknown = find_kutumba_muhurtas({
      startJdUt: 2461055.5,
      days: 60,
      latitudeDeg: 12.9716,
      longitudeDeg: 77.5946,
      timezoneOffsetMinutes: 330,
      ayanamsha: "Lahiri",
      event: "GrihaPravesh",
      familyMembers: [
        { memberId: "self", moonSignIndex: 0, moonNakshatraIndex: 0 },
        { memberId: "wife", moonSignIndex: 3, moonNakshatraIndex: 7 },
      ],
      allowRikta: false,
      maxResults: 10,
    });
    expect(muhurtaRaw).toMatchObject({ metrics: { daysScanned: 60 } });

    const rectifyRaw: unknown = scan_rectification({
      baseJdUt: liveChart.julianDayUt,
      windowBeforeMin: 15,
      windowAfterMin: 15,
      latitudeDeg: 12.9716,
      longitudeDeg: 77.5946,
      ayanamsha: "Kp",
      houseSystem: "Placidus",
      events: [
        { eventId: "career", eventJdUt: liveChart.julianDayUt + 24 * 365.25, kind: "Career", primaryHouse: 10 },
      ],
      maxResults: 5,
    });
    expect(rectifyRaw).toMatchObject({ minutesScanned: 31 });
  });
});

describe("E2E App shell, Cooper 5 states, magic-link hydration & chart UX", () => {
  it("hydrates magic-link params into localStorage and strips query via history.replaceState", () => {
    const storage = createMemoryStorage();
    const replaceState = vi.fn();
    const result = parseAndHydrateMagicLink(
      { href: "https://app.local/?clinic=Surya+Jyotish&lang=kn&emblem=om&keep=1", pathname: "/", search: "?clinic=Surya+Jyotish&lang=kn&emblem=om&keep=1", hash: "" },
      { replaceState },
      storage,
    );
    expect(result.hydrated).toBe(true);
    expect(getActiveLanguage(storage)).toBe("kn");
    expect(getClinicLetterhead(storage).clinicName).toBe("Surya Jyotish");
    expect(replaceState).toHaveBeenCalledWith(null, "", "/?keep=1");
    expect(hydrateConsultationPreferences(storage).language).toBe("kn");
  });

  it("replaces Phase 0.0 bootstrap stub and renders full live consultation journey", () => {
    const store = createConsultationStore(createInitialConsultationState("2026-12-28"));
    store.dispatch({ type: "WASM_INIT_START", stage: "boot" });
    store.dispatch({
      type: "WASM_INIT_SUCCESS",
      runtime: { coreVersion: "0.1.0", activeBackend: "Moshier", loadedSe1Files: [] },
      completedAtMs: 1,
    });
    store.dispatch({ type: "CHART_START", progress: "compute", startedAtMs: 2 });
    store.dispatch({
      type: "CHART_SUCCESS",
      data: liveChart,
      warning: { code: "APPROX_TIME", message: "Birth time marked approximate." },
      completedAtMs: 3,
    });
    store.dispatch({ type: "SELECT_HOUSE", houseNumber: 1 });

    const enHtml = renderToStaticMarkup(
      <App initialState={store.getState()} storage={createMemoryStorage()} viewportMode="desktop" baseUrl="https://tarayantra.local" />,
    );
    expect(enHtml).not.toContain("Workspace bootstrap ready.");
    expect(enHtml).toContain("Drik Ganita • Swiss Ephemeris • Lahiri");
    expect(enHtml).toContain('<img src="/logo.svg"');
    expect(enHtml).toContain('aria-label="Primary views"');
    expect(enHtml).toContain('data-layout="desktop-rail"');
    expect(enHtml).toContain(">Asc<");
    expect(enHtml).toContain("South Indian");
    expect(enHtml).toContain("North Indian");
    expect(enHtml).toContain("Vivaha Milan Pro");
    expect(enHtml).toContain("Numerology &amp; Lo Shu");
    expect(enHtml).toContain("1-Click Prashna");
    expect(enHtml).toContain("ty-touch-target");
    expect(enHtml).toContain("ty-numeric");
    expect(enHtml).toContain("Birth time marked approximate.");

    store.dispatch({ type: "SET_LANGUAGE", language: "kn" });
    const knHtml = renderToStaticMarkup(
      <App initialState={store.getState()} storage={createMemoryStorage()} viewportMode="mobile" baseUrl="https://tarayantra.local" />,
    );
    expect(knHtml).toContain(">ಲ<");
    expect(knHtml).toContain('data-layout="mobile-sheet"');

    store.dispatch({ type: "SET_LANGUAGE", language: "hi" });
    store.dispatch({ type: "SET_VIEW", activeView: "library" });
    const libHtml = renderToStaticMarkup(
      <App initialState={store.getState()} storage={createMemoryStorage()} viewportMode="desktop" baseUrl="https://tarayantra.local" />,
    );
    expect(libHtml).toContain("Client Vault &amp; Snapshots");
    expect(libHtml).toContain("3-Tier Interpretation &amp; Opt-In BYOK");

    store.dispatch({ type: "SET_VIEW", activeView: "settings" });
    const hiPrintHtml = renderToStaticMarkup(
      <App initialState={store.getState()} storage={createMemoryStorage()} viewportMode="desktop" baseUrl="https://tarayantra.local" />,
    );
    expect(hiPrintHtml).toContain("ty-print-sheet");
    expect(hiPrintHtml).toContain("WhatsApp पर साझा करें");
    expect(hiPrintHtml).toContain("मैजिक सेटअप लिंक कॉपी करें");

    store.dispatch({ type: "SET_LANGUAGE", language: "en" });
    const enPrintHtml = renderToStaticMarkup(
      <App initialState={store.getState()} storage={createMemoryStorage()} viewportMode="desktop" baseUrl="https://tarayantra.local" />,
    );
    expect(enPrintHtml).toContain("Share on WhatsApp");
    expect(enPrintHtml).toContain("Copy Magic Setup Link");
  });

  it("surfaces IDLE, INITIALIZING, and FAILURE states cleanly with accessible live regions", () => {
    const idleHtml = renderToStaticMarkup(<App initialState={createInitialConsultationState()} storage={createMemoryStorage()} />);
    expect(idleHtml).toContain("No chart open yet.");
    expect(idleHtml).toContain('role="status"');

    const failStore = createConsultationStore(createInitialConsultationState());
    failStore.dispatch({ type: "CHART_START", progress: "compute", startedAtMs: 1 });
    failStore.dispatch({
      type: "CHART_FAILURE",
      error: { code: "OutOfRangeDate", message: "Date outside supported range." },
      recoveryHint: "Use a year between 1900 and 2100.",
      failedAtMs: 2,
    });
    const failHtml = renderToStaticMarkup(<App initialState={failStore.getState()} storage={createMemoryStorage()} />);
    expect(failHtml).toContain('role="alert"');
    expect(failHtml).toContain("Date outside supported range.");
  });
});

describe("Accessibility, brand consistency, motion/print & zero-backend gates", () => {
  it("enforces /logo.svg consistency, reduced motion, static print, and 44px touch target tokens", () => {
    expect(INDEX_HTML).toContain('href="/logo.svg"');
    expect(INDEX_HTML).not.toMatch(/gtag|analytics|posthog|mixpanel|sentry/i);
    expect(TOKENS_CSS).toContain("--size-touch-min: 44px");
    expect(TOKENS_CSS).toContain("--size-inspector-rail: 380px");
    expect(TOKENS_CSS).toContain("@media (prefers-reduced-motion: reduce)");
    expect(TOKENS_CSS).toContain("@media print");
    expect(PRINT_CSS).toContain("@page { size: A4 portrait;");
    expect(PRINT_CSS).toContain(".no-print { display: none !important; }");
  });

  it("enforces App.tsx and main.tsx LOC ceilings, zero competing booleans, and zero backend calls", () => {
    for (const [name, src] of [["App.tsx", APP_SRC], ["main.tsx", MAIN_SRC]] as const) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name} exceeds 150 LOC (${loc})`).toBeLessThanOrEqual(150);
      expect(countMaxFunctionLines(src), `${name} has function > 40 LOC`).toBeLessThanOrEqual(40);
      expect(src).not.toMatch(/\b(isLoading|isError|isReady|isSuccess|hasFailed)\b/);
      expect(src).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/);
      expect(src).not.toMatch(/gtag|analytics|posthog|mixpanel|sentry/i);
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src).not.toMatch(/:\s*any\b|@ts-ignore|@ts-expect-error/);
    }
    expect(MAIN_SRC).toContain("tokens.css");
    expect(MAIN_SRC).toContain("print.css");
    expect(MAIN_SRC).toContain("parseAndHydrateMagicLink");
  });
});
