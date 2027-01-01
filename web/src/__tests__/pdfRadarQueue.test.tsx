/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import hiDict from "../i18n/hi.json";
import knDict from "../i18n/kn.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import { CollisionRadarPanel, buildCollisionRadarEvents } from "../components/timing/CollisionRadarPanel";
import { FollowUpQueueSection } from "../components/vault/FollowUpQueueSection";
import { PrintReportSheet } from "../print/PrintReportSheet";
import { ShareActions, buildSharePdfPayload, buildWhatsAppShareUrl } from "../print/ShareActions";
import {
  buildDossierSections, buildPdfDocument, buildUnifiedA4Document, chartToPdfLines,
  hasConfiguredAiSummary, resetActiveClinicSnapshot, stripRawEngineMetadata, waitForPrintReadiness,
} from "../print/pdfExport";
import { computeVimshottariMdAdPd } from "../print/presetPdfLayout";
import {
  FOLLOW_UP_DB_NAME, FOLLOW_UP_INDEXES, FOLLOW_UP_STORE_NAME, FOLLOW_UP_TAGS,
  filterAndSortFollowUps, listFollowUpRecords, openFollowUpDb, queryFollowUpsByTag,
  removeFollowUpRecord, toggleFollowUpTag, upsertFollowUpRecord, type FollowUpQueueRecord,
} from "../storage/followUpQueue";
import type { ClinicLetterheadPrefs } from "../storage/localPrefs";
import type { ChartOutput, Language } from "../types/contracts";
import { MAX_TIMELINE_ISO_DATE } from "../utils/dateFormat";
import { loadWasmForTest } from "./loadWasmForTest";
import sheetSrc from "../print/PrintReportSheet.tsx?raw";
import shareSrc from "../print/ShareActions.tsx?raw";
import pdfSrc from "../print/pdfExport.ts?raw";
import presetSrc from "../print/presetPdfLayout.ts?raw";
import radarSrc from "../components/timing/CollisionRadarPanel.tsx?raw";
import queueSrc from "../storage/followUpQueue.ts?raw";
import queueUiSrc from "../components/vault/FollowUpQueueSection.tsx?raw";

await loadWasmForTest();

async function readPrintCss(): Promise<string> {
  const fsId = "node:fs";
  const mod: unknown = await import(/* @vite-ignore */ fsId);
  if (typeof mod === "object" && mod !== null && "readFileSync" in mod && typeof mod.readFileSync === "function") {
    const out: unknown = mod.readFileSync(new URL("../styles/print.css", import.meta.url), "utf8");
    if (typeof out === "string") return out;
  }
  throw new Error("Unable to read web/src/styles/print.css");
}
const printCss = await readPrintCss();

const LETTERHEAD: ClinicLetterheadPrefs = {
  clinicName: "Tara Jyotish Clinic", titleQualifications: "Jyotish Acharya",
  phoneWhatsapp: "+91 98450 12345", addressCity: "Bengaluru",
  emblem: "om", logoPath: "/logo.svg", updatedAtIso: "2026-12-30T00:00:00Z",
};

const CHART: ChartOutput = {
  chartId: "ch-m6-1",
  input: {
    clientId: "cl-m6-1", birthDateIso: "1992-05-14", birthTimeLocal: "06:30:00",
    timezoneOffsetMinutes: 330, latitudeDeg: 12.9716, longitudeDeg: 77.5946,
    placeLabel: "Bengaluru", birthTimeApproximate: false, ayanamsha: "Lahiri",
    nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier", language: "en",
  },
  badge: {
    ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "Sripati",
    backend: "Moshier", ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)",
    computedAtIso: "2026-01-05T00:00:00Z", birthTimeApproximate: false,
  },
  julianDayUt: 2448756.5, ayanamshaDeg: 23.75, ascendantDeg: 44.5,
  grahas: [
    { graha: "Sun", longitudeDeg: 30.1, signIndex: 1, degreeInSign: 0.1, nakshatraIndex: 2, pada: 2, houseNumber: 1, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 185.0, signIndex: 6, degreeInSign: 5.0, nakshatraIndex: 13, pada: 4, houseNumber: 6, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 345.0, signIndex: 11, degreeInSign: 15.0, nakshatraIndex: 26, pada: 1, houseNumber: 11, speedDegPerDay: 0.7, isRetrograde: false, isCombust: false },
    { graha: "Mercury", longitudeDeg: 35.0, signIndex: 1, degreeInSign: 5.0, nakshatraIndex: 2, pada: 3, houseNumber: 1, speedDegPerDay: 1.3, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 132.2, signIndex: 4, degreeInSign: 12.2, nakshatraIndex: 10, pada: 1, houseNumber: 4, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Venus", longitudeDeg: 12.0, signIndex: 0, degreeInSign: 12.0, nakshatraIndex: 0, pada: 4, houseNumber: 12, speedDegPerDay: 1.1, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 294.5, signIndex: 9, degreeInSign: 24.5, nakshatraIndex: 22, pada: 1, houseNumber: 10, speedDegPerDay: -0.02, isRetrograde: true, isCombust: false },
    { graha: "Rahu", longitudeDeg: 248.0, signIndex: 8, degreeInSign: 8.0, nakshatraIndex: 18, pada: 3, houseNumber: 8, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Ketu", longitudeDeg: 68.0, signIndex: 2, degreeInSign: 8.0, nakshatraIndex: 5, pada: 1, houseNumber: 2, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, i) => ({ houseNumber: i + 1, longitudeDeg: (i * 30 + 30) % 360, signIndex: (i + 1) % 12 })),
  vargas: [], sandhiAlerts: [], nodeMotionFlags: [],
  remedyGuardrails: [
    { graha: "Jupiter", classification: "FunctionalBenefic", housesRuled: [8, 11], notes: "measured support for benefic role" },
    { graha: "Mars", classification: "Maraka", housesRuled: [7, 12], notes: "pacification only for maraka and dusthana lords" },
  ],
};

function makeBackingIdb(): { readonly factory: IDBFactory; readonly createdIndexes: Map<string, string[]> } {
  const stores = new Map<string, { keyPath: string; rows: Map<string, Record<string, unknown>> }>();
  const createdIndexes = new Map<string, string[]>();
  const makeReq = <T,>(run: () => T, done?: () => void): IDBRequest<T> => {
    const req = { result: undefined as unknown as T, error: null, onsuccess: null as (() => void) | null, onerror: null as (() => void) | null };
    queueMicrotask(() => { req.result = run(); req.onsuccess?.(); done?.(); });
    return req as unknown as IDBRequest<T>;
  };
  const makeStore = (name: string): IDBObjectStore => {
    const s = stores.get(name)!;
    return {
      get: (k: string) => makeReq(() => s.rows.get(k)),
      getAll: () => makeReq(() => [...s.rows.values()]),
      put: (v: Record<string, unknown>) => makeReq(() => { s.rows.set(String(v[s.keyPath]), structuredClone(v)); return v[s.keyPath]; }),
      delete: (k: string) => makeReq(() => { s.rows.delete(k); return undefined; }),
      index: (idxName: string) => ({
        getAll: (key: string) => makeReq(() => [...s.rows.values()].filter((row) => {
          if (idxName === "byTag" && Array.isArray(row["tags"])) return row["tags"].includes(key);
          return row[idxName] === key;
        })),
      }),
    } as unknown as IDBObjectStore;
  };
  const dbObj = {
    objectStoreNames: { contains: (n: string) => stores.has(n) },
    createObjectStore: (n: string, opts?: IDBObjectStoreParameters) => {
      stores.set(n, { keyPath: typeof opts?.keyPath === "string" ? opts.keyPath : "clientId", rows: new Map() });
      createdIndexes.set(n, []);
      return { createIndex: (idx: string) => { createdIndexes.get(n)?.push(idx); return {} as IDBIndex; } } as unknown as IDBObjectStore;
    },
    transaction: () => ({ objectStore: (n: string) => makeStore(n) }) as unknown as IDBTransaction,
    close: () => undefined,
  } as unknown as IDBDatabase;
  const factory = {
    open: (dbName: string) => {
      expect(dbName).toBe(FOLLOW_UP_DB_NAME);
      const req = { result: dbObj, error: null, onupgradeneeded: null as (() => void) | null, onsuccess: null as (() => void) | null, onerror: null as (() => void) | null };
      queueMicrotask(() => { if (!stores.has(FOLLOW_UP_STORE_NAME)) req.onupgradeneeded?.(); req.onsuccess?.(); });
      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;
  return { factory, createdIndexes };
}

function maxFnLines(src: string): number {
  const lines = src.split("\n"); let best = 0;
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^(?:export\s+)?(?:async\s+)?function\s+\w+/.test(lines[i]?.trim() ?? "")) continue;
    let depth = 0; let seen = false;
    for (let j = i; j < lines.length; j += 1) {
      for (const ch of lines[j] ?? "") { if (ch === "{") { depth += 1; seen = true; } else if (ch === "}") depth -= 1; }
      if (seen && depth <= 0) { best = Math.max(best, j - i + 1); break; }
    }
  }
  return best;
}

afterEach(() => { resetActiveClinicSnapshot(); vi.restoreAllMocks(); });

describe("PDF export targetDate Dasha sync, tag stripping, Remedy label & Client-Ready Preview", () => {
  it("syncs Active Dasha (MD / AD / PD) strictly to targetDateIso (DD/MM/YYYY) instead of computedAtIso", () => {
    const d1 = computeVimshottariMdAdPd(CHART, "en", "2027-02-15");
    const d2 = computeVimshottariMdAdPd(CHART, "en", "2034-11-20");
    expect(d1.active).toMatch(/\w+\s\/\s\w+\s\/\s\w+\s\(15\/02\/2027\s·\s\d{2}\/\d{2}\/\d{4}\s–\s\d{2}\/\d{2}\/\d{4}\)/);
    expect(d2.active).toContain("20/11/2034");
    expect(d2.active).not.toBe(d1.active);

    const dossier = buildDossierSections(CHART, "en", "2034-11-20");
    expect(dossier.targetDateDisplay).toBe("20/11/2034");
    expect(dossier.dashaActive).toBe(d2.active);
    expect(dossier.dashaActive).not.toContain("05/01/2026");

    const preview = renderToStaticMarkup(createElement(PrintReportSheet, {
      preset: "single_kundali", language: "en", title: "Client Report", letterhead: LETTERHEAD,
      showLetterhead: true, verificationUrl: "https://tarayantra.local", chart: CHART, targetDateIso: "2034-11-20",
    }));
    expect(preview).toContain('data-target-date="20/11/2034"');
    expect(preview).toContain(d2.active);

    const payload = buildSharePdfPayload({
      language: "en", title: "Client Report", presetLabel: "Clinic Kundali", summary: "Lahiri • Moshier • Sripati",
      baseUrl: "https://tarayantra.local", letterhead: LETTERHEAD, chart: CHART, targetDateIso: "2034-11-20",
    }, "south");
    const pdfText = new TextDecoder().decode(buildPdfDocument(payload));
    expect(pdfText.startsWith("%PDF-1.4")).toBe(true);
    expect(pdfText).toContain("20/11/2034");
    expect(pdfText).toContain(`${d2.md} / ${d2.ad} / ${d2.pd}`);
  });

  it("strips Sripati, Moshier, swisseph-rs, and raw ephemeris metadata from exported PDFs and previews", () => {
    expect(stripRawEngineMetadata("Lahiri • Moshier · swisseph-rs 0.4.1 (Moshier) · Sripati")).toBe("Lahiri");
    const html = renderToStaticMarkup(createElement(PrintReportSheet, {
      preset: "single_kundali", language: "en", title: "Clinic Report", letterhead: LETTERHEAD,
      showLetterhead: true, verificationUrl: "https://tarayantra.local", chart: CHART, targetDateIso: "2028-06-10",
    }));
    for (const banned of ["Sripati", "Moshier", "swisseph-rs", "Se1Memory", ".se1", "Drik Ganita", 'data-section="pdf-calc-meta"']) {
      expect(html).not.toContain(banned);
    }
    const lines = chartToPdfLines(CHART, "Sripati · Moshier · swisseph-rs 0.4.1", "en", null, "single_kundali", false, null, "2028-06-10");
    const doc = buildUnifiedA4Document({ title: "Sripati Report", subtitle: "Moshier", language: "en", chart: CHART, lines, targetDateIso: "2028-06-10" });
    const pdfText = new TextDecoder().decode(buildPdfDocument({ title: "Clinic Report", subtitle: "Single Kundali", language: "en", chart: CHART, lines, targetDateIso: "2028-06-10" }));
    for (const banned of ["Sripati", "Moshier", "swisseph-rs", "Se1Memory", ".se1"]) {
      expect(doc.lines.join("\n")).not.toContain(banned);
      expect(pdfText).not.toContain(banned);
    }
    expect(buildWhatsAppShareUrl({ title: "Report", presetLabel: "Clinic", summary: stripRawEngineMetadata("Lahiri • Moshier") })).not.toContain("Moshier");
  });

  it("renames Remedy Guardrail to Remedy across EN/KN/HI and omits unconfigured AI blocks cleanly", () => {
    expect(translate("print.remedyGuardrail", "en")).toBe("Remedy");
    expect(translate("print.remedyGuardrail", "kn")).toBe("ಪರಿಹಾರ");
    expect(translate("print.remedyGuardrail", "hi")).toBe("उपाय");
    expect(translate("ui.pdfLineRemedy", "en")).toBe("Remedy");
    expect(hasConfiguredAiSummary("API key not configured.", true)).toBe(false);
    expect(hasConfiguredAiSummary("Missing API key", true)).toBe(false);
    expect(hasConfiguredAiSummary("Valid insight", false)).toBe(false);

    const html = renderToStaticMarkup(createElement(PrintReportSheet, {
      preset: "single_kundali", language: "en", title: "Client Report", letterhead: LETTERHEAD,
      showLetterhead: false, verificationUrl: "https://tarayantra.local", chart: CHART,
      targetDateIso: "2028-06-10", aiConfigured: false, aiSummary: "Not configured",
      clientReadyPreview: true,
    }));
    expect(html).toContain(">Remedy</h3>");
    expect(html).not.toContain("Remedy Guardrail");
    expect(html).toContain("Functional Benefic");
    expect(html).toContain("Maraka");
    expect(html).toContain("Dusthana Lords");
    expect(html).not.toContain('data-section="pdf-ai-summary"');
    expect(html).toContain('data-client-ready="true"');
    expect(html).toContain('data-client-ready-toggle="true"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("ty-touch-target");
    expect(html).toContain("Client-Ready Preview");
    expect(printCss).toContain("tabular-nums");
    expect(printCss).toContain("Inter");
    expect(printCss).toContain("Noto Sans Kannada");
    expect(printCss).toContain("Noto Sans Devanagari");
    expect(printCss).toContain("transform: none !important");
    expect(printCss).toContain('[data-client-ready="true"] .ty-print-cta');
  });

  it("awaits commit tick, document.fonts.ready, image decode, and double rAF before export", async () => {
    const seq: string[] = [];
    const origDoc = globalThis.document;
    const origRaf = globalThis.requestAnimationFrame;
    const fakeImg = { complete: true, decode: vi.fn(async () => { seq.push("decode"); }), addEventListener: vi.fn(), removeEventListener: vi.fn() };
    Object.defineProperty(globalThis, "document", {
      configurable: true, writable: true,
      value: { fonts: { ready: Promise.resolve().then(() => { seq.push("fonts"); }) }, querySelector: () => ({ querySelectorAll: () => [fakeImg] }) },
    });
    Object.defineProperty(globalThis, "requestAnimationFrame", {
      configurable: true, writable: true,
      value: (cb: FrameRequestCallback) => { seq.push("raf"); queueMicrotask(() => cb(16)); return 1; },
    });
    try {
      await waitForPrintReadiness(null, 200);
      expect(seq).toEqual(["fonts", "decode", "raf", "raf"]);
    } finally {
      Object.defineProperty(globalThis, "document", { configurable: true, writable: true, value: origDoc });
      Object.defineProperty(globalThis, "requestAnimationFrame", { configurable: true, writable: true, value: origRaf });
    }
    const shareHtml = renderToStaticMarkup(createElement(ShareActions, {
      language: "en", title: "R", presetLabel: "Clinic", summary: "OK", baseUrl: "https://tarayantra.local", letterhead: LETTERHEAD,
    }));
    expect(shareHtml).toContain('data-share-status="IDLE"');
  });
});

describe("CollisionRadarPanel capped strictly at 2040-12-31 (DD/MM/YYYY)", () => {
  it("surfaces MD/AD shifts, Saturn/Jupiter ingresses, stations, and SAV/Kakshya drops without exceeding 31/12/2040", () => {
    const res = buildCollisionRadarEvents(CHART, "2026-06-01", "en", 120);
    expect(res.status).toBe("SUCCESS");
    if (res.status !== "SUCCESS") return;
    const kinds = new Set(res.events.map((e) => e.kind));
    expect(kinds.has("dasha")).toBe(true);
    expect(kinds.has("ingress")).toBe(true);
    expect(kinds.has("station")).toBe(true);
    expect(kinds.has("drop")).toBe(true);
    for (const ev of res.events) {
      expect(ev.isoDate <= MAX_TIMELINE_ISO_DATE).toBe(true);
      expect(ev.displayDate).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    }
    const clampedHtml = renderToStaticMarkup(createElement(CollisionRadarPanel, { chart: CHART, language: "en", targetDateIso: "2045-06-01" }));
    expect(clampedHtml).toContain('data-boundary-clamped="true"');
    expect(clampedHtml).toContain("31/12/2040");
    expect(clampedHtml).not.toMatch(/\b204[1-9]-\d{2}-\d{2}\b/);
    expect(clampedHtml).toContain("ty-touch-target");
    expect(clampedHtml).toContain("ty-numeric");
  });
});

describe("IndexedDB followUpQueue persistence, filtering, sorting & UI", () => {
  it("persists Dasha Shift Due, Muhurta Pending, and Remedy Review tags across reload and filters/sorts cleanly", async () => {
    const { factory, createdIndexes } = makeBackingIdb();
    const db1 = await openFollowUpDb(factory);
    expect(db1.ok).toBe(true);
    if (!db1.ok) return;
    expect(createdIndexes.get(FOLLOW_UP_STORE_NAME)).toEqual(FOLLOW_UP_INDEXES.map((i) => i.name));
    expect((await upsertFollowUpRecord(db1.value, { clientId: "c1", clientLabel: "Ananya", tags: ["Dasha Shift Due"], priority: "normal", dueDateIso: "2027-06-15", updatedAtIso: "2026-12-20T10:00:00Z" })).ok).toBe(true);
    expect((await upsertFollowUpRecord(db1.value, { clientId: "c2", clientLabel: "Bharat", tags: ["Muhurta Pending", "Remedy Review"], priority: "high", dueDateIso: "2045-02-01", updatedAtIso: "2026-12-28T10:00:00Z" })).ok).toBe(true);
    expect((await upsertFollowUpRecord(db1.value, { clientId: "bad", clientLabel: "X", tags: ["Invalid" as never] })).ok).toBe(false);
    db1.value.close();

    // Simulate reload with fresh connection against the same IndexedDB backing store.
    const db2 = await openFollowUpDb(factory);
    expect(db2.ok).toBe(true);
    if (!db2.ok) return;
    const listed = await listFollowUpRecords(db2.value);
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    expect(listed.value).toHaveLength(2);
    expect(listed.value.find((r) => r.clientId === "c2")?.dueDateIso).toBe(MAX_TIMELINE_ISO_DATE);

    const muhurtaOnly = await queryFollowUpsByTag(db2.value, "Muhurta Pending");
    expect(muhurtaOnly.ok && muhurtaOnly.value.map((r) => r.clientId)).toEqual(["c2"]);
    expect(filterAndSortFollowUps(listed.value, { tag: "Remedy Review" }).map((r) => r.clientId)).toEqual(["c2"]);
    expect(filterAndSortFollowUps(listed.value, { sortBy: "priority" }).map((r) => r.clientId)).toEqual(["c2", "c1"]);
    expect(filterAndSortFollowUps(listed.value, { sortBy: "due_asc" }).map((r) => r.clientId)).toEqual(["c1", "c2"]);
    expect(filterAndSortFollowUps(listed.value, { sortBy: "due_desc" }).map((r) => r.clientId)).toEqual(["c2", "c1"]);
    expect(filterAndSortFollowUps(listed.value, { sortBy: "updated_desc" }).map((r) => r.clientId)).toEqual(["c2", "c1"]);
    expect(filterAndSortFollowUps(listed.value, { sortBy: "name_asc" }).map((r) => r.clientId)).toEqual(["c1", "c2"]);

    const toggled = await toggleFollowUpTag(db2.value, "c1", "Ananya", "Dasha Shift Due");
    expect(toggled.ok && toggled.value === null).toBe(true);
    expect((await removeFollowUpRecord(db2.value, "c2")).ok).toBe(true);
    const empty = await listFollowUpRecords(db2.value);
    expect(empty.ok && empty.value).toEqual([]);
    db2.value.close();
  });

  it("renders FollowUpQueueSection with >= 44px targets, tabular-nums, DD/MM/YYYY, and EN/KN/HI parity", () => {
    const recs: readonly FollowUpQueueRecord[] = [{
      clientId: "c1", clientLabel: "Ananya", tags: [...FOLLOW_UP_TAGS],
      priority: "high", priorityRank: 1, dueDateIso: "2027-08-05", updatedAtIso: "2026-12-30T00:00:00Z",
    }];
    for (const lang of ["en", "kn", "hi"] as readonly Language[]) {
      const html = renderToStaticMarkup(createElement(FollowUpQueueSection, {
        language: lang, activeClientId: "c1", activeClientLabel: "Ananya", initialRecords: recs,
      }));
      expect(html).toContain("05/08/2027");
      expect(html).not.toContain("2027-08-05");
      expect(html).toContain("ty-touch-target");
      expect(html).toContain("ty-numeric");
      expect(html).toContain('data-status="SUCCESS"');
      expect(html).toContain(translate("followUp.tagDashaShiftDue", lang));
      expect(html).toContain(translate("followUp.tagMuhurtaPending", lang));
      expect(html).toContain(translate("followUp.tagRemedyReview", lang));
    }
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    const allowed = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
    for (const key of enKeys.filter((k) => k.startsWith("followUp.") || k.startsWith("print.") || k.startsWith("kundaliDiag.radar"))) {
      expect((translate(key, "kn").replace(/\{\{[^}]+\}\}/g, "").match(/[A-Za-z]+/g) ?? []).filter((w) => !allowed.has(w)), key).toEqual([]);
      expect((translate(key, "hi").replace(/\{\{[^}]+\}\}/g, "").match(/[A-Za-z]+/g) ?? []).filter((w) => !allowed.has(w)), key).toEqual([]);
    }
  });
});

describe("Strict write-scope LOC, function-length, token, and lifecycle invariants", () => {
  it("keeps every modified/created module within LOC/fn ceilings and free of raw hex/fetch/any/competing booleans", () => {
    const targets: ReadonlyArray<readonly [string, string, number]> = [
      ["PrintReportSheet.tsx", sheetSrc, 150], ["ShareActions.tsx", shareSrc, 150],
      ["pdfExport.ts", pdfSrc, 250], ["presetPdfLayout.ts", presetSrc, 250], ["print.css", printCss, 250],
      ["CollisionRadarPanel.tsx", radarSrc, 140], ["followUpQueue.ts", queueSrc, 200], ["FollowUpQueueSection.tsx", queueUiSrc, 140],
    ];
    for (const [name, src, cap] of targets) {
      expect(src.trimEnd().split("\n").length, name).toBeLessThanOrEqual(cap);
      expect(maxFnLines(src), `${name} fn > 40`).toBeLessThanOrEqual(40);
      expect(src, `${name} raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} fetch`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} any`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
      expect(src, `${name} competing booleans`).not.toMatch(/\b(isLoading|isError|isReady|isSuccess)\b/);
    }
  });
});
