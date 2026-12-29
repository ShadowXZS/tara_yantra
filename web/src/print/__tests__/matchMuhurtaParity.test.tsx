/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../../App";
import { translate } from "../../i18n/i18n";
import { PrintReportSheet, type MatchSummaryRow, type MuhurtaSlot } from "../PrintReportSheet";
import { ShareActions, buildSharePdfPayload } from "../ShareActions";
import {
  buildPdfDocument,
  buildUnifiedA4Document,
  resetActiveClinicSnapshot,
  waitForPrintReadiness,
  withExportingFlag,
} from "../pdfExport";
import { resolveMatchSummaryRows, resolveMilanAiSummary, resolveMuhurtaSlots } from "../presetPdfLayout";
import {
  createConsultationStore,
  createInitialConsultationState,
  derivePrimaryProfileId,
  savePersistedCustomRemedy,
  savePersistedMilanState,
} from "../../state/consultationStore";
import type { ClinicLetterheadPrefs, StorageLike } from "../../storage/localPrefs";
import type { ChartOutput, Language } from "../../types/contracts";
import sheetSrc from "../PrintReportSheet.tsx?raw";
import shareSrc from "../ShareActions.tsx?raw";
import pdfSrc from "../pdfExport.ts?raw";
import presetSrc from "../presetPdfLayout.ts?raw";
import appSrc from "../../App.tsx?raw";

async function readPrintCss(): Promise<string> {
  const fsModuleId = "node:fs";
  const mod: unknown = await import(/* @vite-ignore */ fsModuleId);
  if (typeof mod === "object" && mod !== null && "readFileSync" in mod && typeof mod.readFileSync === "function") {
    const out: unknown = mod.readFileSync(new URL("../../styles/print.css", import.meta.url), "utf8");
    if (typeof out === "string") return out;
  }
  throw new Error("Unable to read web/src/styles/print.css");
}
const printCss = await readPrintCss();

function makeStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

const LETTERHEAD: ClinicLetterheadPrefs = {
  clinicName: "Tara Jyotish Clinic",
  titleQualifications: "Vidwat, Jyotish Acharya",
  phoneWhatsapp: "+91 98450 12345",
  addressCity: "Bengaluru",
  emblem: "om",
  logoPath: "/logo.svg",
  updatedAtIso: "2026-12-30T00:00:00Z",
};

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-parity-1",
  input: {
    clientId: "cl-p1",
    birthDateIso: "1992-05-14",
    birthTimeLocal: "06:30:00",
    timezoneOffsetMinutes: 330,
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    placeLabel: "Bengaluru",
    birthTimeApproximate: false,
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "Sripati",
    backend: "Moshier",
    language: "en",
  },
  badge: {
    ayanamsha: "Lahiri",
    nodeMode: "TrueNode",
    houseSystem: "Sripati",
    backend: "Moshier",
    ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)",
    computedAtIso: "2026-12-30T00:00:00Z",
    birthTimeApproximate: false,
  },
  julianDayUt: 2448756.5,
  ayanamshaDeg: 23.75,
  ascendantDeg: 44.5,
  grahas: [
    { graha: "Sun", longitudeDeg: 30.1, signIndex: 1, degreeInSign: 0.1, nakshatraIndex: 2, pada: 2, houseNumber: 1, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 185.0, signIndex: 6, degreeInSign: 5.0, nakshatraIndex: 13, pada: 4, houseNumber: 6, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({ houseNumber: idx + 1, longitudeDeg: (idx * 30 + 30) % 360, signIndex: (idx + 1) % 12 })),
  vargas: [],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [],
};

const MATCH_ROWS: readonly MatchSummaryRow[] = [
  { factor: "#1 Kavya Rao (Udupi)", score: "28 / 36 · 8/10", status: "Rajju: Clear · Kuja Dosha: Balanced" },
  { factor: "#2 Meera Nair (Mysuru)", score: "24 / 36 · 7/10", status: "Rajju: Warning · Kuja Dosha: Review" },
];

const MUHURTA_SLOTS: readonly MuhurtaSlot[] = [
  { dateIso: "2027-01-15", window: "09:12–10:04", taraLabel: "Sadhana · Rohini", quality: "Score 92.5" },
  { dateIso: "2027-01-22", window: "11:45–12:35", taraLabel: "Mitra · Pushya", quality: "Score 88.0" },
];

function maxFnLines(src: string): number {
  const lines = src.split("\n");
  let best = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^(?:export\s+)?(?:async\s+)?function\s+\w+/.test(lines[i]?.trim() ?? "")) continue;
    let depth = 0;
    let seen = false;
    for (let j = i; j < lines.length; j += 1) {
      for (const ch of lines[j] ?? "") {
        if (ch === "{") { depth += 1; seen = true; }
        else if (ch === "}") depth -= 1;
      }
      if (seen && depth <= 0) { best = Math.max(best, j - i + 1); break; }
    }
  }
  return best;
}

afterEach(() => {
  resetActiveClinicSnapshot();
  vi.restoreAllMocks();
});

describe("Match Sheet preview-to-PDF parity (EN / KN / HI)", () => {
  it.each(["en", "kn", "hi"] as const)("matches live preview rows, language, letterhead, and AI state in %s", (lang: Language) => {
    const storage = makeStorage();
    const profileId = "prof-milan-parity";
    savePersistedMilanState(profileId, {
      candidates: [],
      rankedMatches: [{
        candidateId: "c1", candidateName: "Kavya Rao", placeLabel: "Udupi",
        rank: 1, ashtakootaScore: 28, maxScore: 36, dashakootaPassed: 8,
        rajjuSeverity: "Clear", vedhaAfflicted: false, kujaCompatible: true,
        papaBalanced: true, dashaSandhiOverlap: false,
        aiSummary: "Steady emotional bond.",
      }],
      inspectedCandidateId: "c1",
      updatedAtIso: "2026-12-30T00:00:00Z",
    }, storage);
    savePersistedCustomRemedy(profileId, "Offer water at sunrise.", storage);

    const previewTitle = translate("ui.pdfPresetMatch", lang);
    const previewHtml = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "vivaha_milan",
        language: lang,
        title: previewTitle,
        letterhead: LETTERHEAD,
        showLetterhead: true,
        primaryProfileId: profileId,
        storage,
        verificationUrl: "https://tarayantra.local",
        chart: SAMPLE_CHART,
        aiConfigured: true,
      }),
    );

    const sharePayload = buildSharePdfPayload({
      language: lang,
      title: previewTitle,
      presetLabel: previewTitle,
      summary: "Unused chart summary",
      baseUrl: "https://tarayantra.local",
      letterhead: LETTERHEAD,
      preset: "vivaha_milan",
      showLetterhead: true,
      primaryProfileId: profileId,
      storage,
      chart: SAMPLE_CHART,
      aiConfigured: true,
    }, "south");

    const doc = buildUnifiedA4Document(sharePayload);
    const expectedRows = resolveMatchSummaryRows(lang, undefined, storage, profileId);
    expect(doc.preset).toBe("vivaha_milan");
    expect(doc.language).toBe(lang);
    expect(doc.showLetterhead).toBe(true);
    expect(doc.letterhead?.clinicName).toBe("Tara Jyotish Clinic");
    expect(doc.matchRows).toEqual(expectedRows);
    expect(doc.dossier).toBeNull();
    expect(doc.aiSummary).toBe("Kavya Rao: Steady emotional bond.");
    expect(doc.customRemedyNote).toBe("Offer water at sunrise.");
    expect(previewHtml).toContain("Kavya Rao (Udupi)");
    expect(previewHtml).toContain("28 / 36");
    expect(previewHtml).toContain("Steady emotional bond.");
    expect(previewHtml).toContain("Offer water at sunrise.");
    expect(doc.lines.join("\n")).toContain("Kavya Rao (Udupi)");
    expect(doc.lines.join("\n")).toContain("28 / 36");
    expect(doc.lines.join("\n")).not.toContain("SAV:");
    expect(doc.lines.join("\n")).not.toContain("Planetary Table");

    if (lang === "en") {
      const pdfText = new TextDecoder().decode(buildPdfDocument(sharePayload));
      expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
      expect(pdfText).toContain("Tara Jyotish Clinic");
      expect(pdfText).toContain("Kavya Rao \\(Udupi\\)");
      expect(pdfText).toContain("28 / 36");
      expect(pdfText).toContain("Steady emotional bond.");
      expect(pdfText).toContain("Offer water at sunrise.");
      expect(pdfText).not.toContain("Planetary Table");
      expect(pdfText).not.toContain("Drik Ganita");
    }
  });

  it("omits Clinic Letterhead and unconfigured AI summary identically in preview and PDF", () => {
    renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "vivaha_milan",
        language: "en",
        title: "Match Sheet",
        letterhead: LETTERHEAD,
        showLetterhead: false,
        verificationUrl: "https://tarayantra.local",
        matchRows: MATCH_ROWS,
        aiConfigured: false,
        aiSummary: "Must stay hidden",
      }),
    );

    const payload = buildSharePdfPayload({
      language: "en",
      title: "Match Sheet",
      presetLabel: "Match Sheet",
      summary: "ignored",
      baseUrl: "https://tarayantra.local",
      letterhead: LETTERHEAD,
      preset: "vivaha_milan",
      showLetterhead: false,
      matchRows: MATCH_ROWS,
      aiConfigured: false,
      aiSummary: "Must stay hidden",
    }, "north");

    const doc = buildUnifiedA4Document(payload);
    expect(doc.showLetterhead).toBe(false);
    expect(doc.aiSummary).toBeNull();
    expect(doc.matchRows).toEqual(MATCH_ROWS);

    const pdfText = new TextDecoder().decode(buildPdfDocument(payload));
    expect(pdfText).not.toContain("Tara Jyotish Clinic");
    expect(pdfText).not.toContain("Must stay hidden");
    expect(pdfText).toContain("Meera Nair \\(Mysuru\\)");
    expect(pdfText).toContain("24 / 36");
  });

  it("handles empty Match Sheet cleanly without leaking natal chart rows", () => {
    const html = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "vivaha_milan",
        language: "en",
        title: "Match Sheet",
        letterhead: LETTERHEAD,
        showLetterhead: false,
        verificationUrl: "https://tarayantra.local",
        chart: SAMPLE_CHART,
        matchRows: [],
      }),
    );
    expect(html).toContain(translate("print.emptyMilan", "en"));
    expect(html).toContain(translate("print.goToMilan", "en"));

    const doc = buildUnifiedA4Document({ title: "Match Sheet", subtitle: "Match Sheet", language: "en", chart: SAMPLE_CHART, lines: [] });
    expect(doc.matchRows).toEqual([]);
    expect(doc.lines.join("\n")).toContain(translate("print.emptyMilan", "en"));
    expect(doc.lines.join("\n")).not.toContain("SAV:");
    expect(doc.lines.join("\n")).not.toContain("Date of Birth:");
  });
});

describe("Muhurta Slip preview-to-PDF parity across active states", () => {
  it.each(["en", "kn", "hi"] as const)("matches live Muhurta Slip slots with DD/MM/YYYY dates and zero chart leakage in %s", (lang: Language) => {
    const previewTitle = translate("ui.pdfPresetMuhurta", lang);
    const previewHtml = renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "muhurta_slip",
        language: lang,
        title: previewTitle,
        letterhead: LETTERHEAD,
        showLetterhead: true,
        verificationUrl: "https://tarayantra.local",
        chart: SAMPLE_CHART,
        muhurtaSlots: MUHURTA_SLOTS,
        aiConfigured: true,
        aiSummary: "Favorable morning slot.",
      }),
    );
    expect(previewHtml).toContain("15/01/2027");
    expect(previewHtml).toContain("22/01/2027");
    expect(previewHtml).not.toContain("2027-01-15");
    expect(previewHtml).toContain("Sadhana");
    expect(previewHtml).toContain("Score 92.5");

    const payload = buildSharePdfPayload({
      language: lang,
      title: previewTitle,
      presetLabel: previewTitle,
      summary: "ignored chart summary",
      baseUrl: "https://tarayantra.local",
      letterhead: LETTERHEAD,
      preset: "muhurta_slip",
      showLetterhead: true,
      chart: SAMPLE_CHART,
      muhurtaSlots: MUHURTA_SLOTS,
      aiConfigured: true,
      aiSummary: "Favorable morning slot.",
    }, "south");

    const doc = buildUnifiedA4Document(payload);
    expect(doc.preset).toBe("muhurta_slip");
    expect(doc.dossier).toBeNull();
    expect(doc.muhurtaSlots).toEqual(resolveMuhurtaSlots(MUHURTA_SLOTS));
    expect(doc.lines.join("\n")).toContain("15/01/2027");
    expect(doc.lines.join("\n")).not.toContain("2027-01-15");
    expect(doc.lines.join("\n")).not.toContain("SAV:");
    expect(doc.lines.join("\n")).toContain("Favorable morning slot.");

    if (lang === "en") {
      const pdfText = new TextDecoder().decode(buildPdfDocument(payload));
      expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
      expect(pdfText).toContain("Tara Jyotish Clinic");
      expect(pdfText).toContain("15/01/2027");
      expect(pdfText).not.toContain("2027-01-15");
      expect(pdfText).toContain("Score 92.5");
      expect(pdfText).toContain("Favorable morning slot.");
      expect(pdfText).not.toContain("Planetary Table");
    }
  });

  it("isolates snapshots by preset and language so Match Sheet never leaks into Muhurta Slip", () => {
    renderToStaticMarkup(
      createElement(PrintReportSheet, {
        preset: "vivaha_milan",
        language: "en",
        title: "Match Sheet",
        letterhead: LETTERHEAD,
        showLetterhead: true,
        verificationUrl: "https://tarayantra.local",
        matchRows: MATCH_ROWS,
      }),
    );

    const muhurtaDoc = buildUnifiedA4Document({
      title: "Muhurta Slip",
      subtitle: "Muhurta Slip",
      language: "en",
      preset: "muhurta_slip",
      lines: [],
    });
    expect(muhurtaDoc.matchRows).toBeUndefined();
    expect(muhurtaDoc.lines.join("\n")).toContain(translate("print.emptyMuhurta", "en"));
    expect(muhurtaDoc.lines.join("\n")).not.toContain("Kavya Rao");

    const knDoc = buildUnifiedA4Document({
      title: "Match",
      subtitle: "Match",
      language: "kn",
      preset: "vivaha_milan",
      lines: [],
    });
    expect(knDoc.matchRows).toBeUndefined();
    expect(knDoc.lines.join("\n")).toContain(translate("print.emptyMilan", "kn"));
    expect(resolveMilanAiSummary("muhurta_slip", null)).toBeNull();
  });
});

describe("Readiness guard, Vault integration, print.css & invariants", () => {
  it("waits for document.fonts.ready and image decode, and cleans up data-exporting flag", async () => {
    const order: string[] = [];
    const decode = vi.fn(async () => { order.push("decode"); });
    const fakeImg = { complete: true, decode, removeEventListener: vi.fn(), addEventListener: vi.fn() };
    const fakeScope = { querySelectorAll: () => [fakeImg] } as unknown as ParentNode;
    const origDoc = globalThis.document;
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      writable: true,
      value: {
        fonts: { ready: Promise.resolve().then(() => { order.push("fonts"); }) },
        querySelector: () => fakeScope,
      },
    });
    try {
      await waitForPrintReadiness(fakeScope, 200);
      expect(order).toEqual(["fonts", "decode"]);
      expect(decode).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(globalThis, "document", { configurable: true, writable: true, value: origDoc });
    }

    const attrs = new Map<string, string>();
    const fakeEl = {
      setAttribute: (k: string, v: string) => { attrs.set(k, v); },
      removeAttribute: (k: string) => { attrs.delete(k); },
    } as unknown as Element;
    await withExportingFlag(fakeEl, async () => {
      expect(attrs.get("data-exporting")).toBe("true");
    });
    expect(attrs.has("data-exporting")).toBe(false);
  });

  it("renders ShareActions with discriminated union state and wires VaultPane cleanly in App", () => {
    const storage = makeStorage();
    const state = {
      ...createInitialConsultationState("2026-12-30"),
      onboardingComplete: true,
      primaryProfileId: derivePrimaryProfileId({ fullName: "Client", birthDateIso: "1992-05-14", birthTimeLocal: "06:30:00", placeLabel: "Bengaluru" }),
    };
    const store = createConsultationStore(state, storage);
    const appHtml = renderToStaticMarkup(createElement(App, { store, storage, initialPage: "vault" }));
    expect((appHtml.match(/data-a4-canvas="true"/g) ?? []).length).toBe(1);
    expect(appHtml).toContain("Match Sheet");
    expect(appHtml).toContain("Muhurta Slip");
    expect(appHtml).not.toContain("Drik Ganita");
    expect(appHtml).not.toContain("data-qr-matrix");
    expect(appSrc).toContain("onNavigateSection={p.onNavigatePage}");

    const shareHtml = renderToStaticMarkup(
      createElement(ShareActions, {
        language: "en",
        title: "Match Sheet",
        presetLabel: "Match Sheet",
        summary: "Match Sheet",
        baseUrl: "https://tarayantra.local",
        letterhead: LETTERHEAD,
        preset: "vivaha_milan",
        showLetterhead: true,
        matchRows: MATCH_ROWS,
      }),
    );
    expect(shareHtml).toContain("Download PDF");
    expect(shareSrc).not.toMatch(/\b(isLoading|isError|isReady|isSuccess)\b/);
  });

  it("enforces print.css A4 light-mode, overflow reset, break-inside, and LOC/fn ceilings", () => {
    expect(printCss).toContain("size: A4");
    expect(printCss).toContain("print-color-adjust: exact");
    expect(printCss).toContain("[data-a4-scale-host], [data-a4-scale-layer]");
    expect(printCss).toContain("[data-exporting=\"true\"]");
    expect(printCss).toContain("break-inside: avoid");
    expect(printCss).toContain("break-after: avoid");
    expect(printCss).toContain("tabular-nums");
    expect(printCss).toContain("overflow: visible !important");

    const targets: ReadonlyArray<readonly [string, string, number]> = [
      ["App.tsx", appSrc, 150],
      ["PrintReportSheet.tsx", sheetSrc, 150],
      ["ShareActions.tsx", shareSrc, 150],
      ["pdfExport.ts", pdfSrc, 250],
      ["presetPdfLayout.ts", presetSrc, 250],
      ["print.css", printCss, 250],
    ];
    for (const [name, src, maxLoc] of targets) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name}: ${loc} > ${maxLoc}`).toBeLessThanOrEqual(maxLoc);
      expect(maxFnLines(src), `${name}: fn > 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name} raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} fetch`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} any`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
