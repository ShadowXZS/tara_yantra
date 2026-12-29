/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadWasmForTest } from "./loadWasmForTest";
import { translate } from "../i18n/i18n";
import {
  bytesToBase64,
  isNativeCapacitorAndroid,
  sharePdfFileWithFallback,
  type CapacitorBridge,
} from "../print/nativeShare";
import { shareReportPdfOnWhatsApp } from "../print/pdfExport";
import { computeMemberChart } from "../state/consultationStore";
import type { ChartOutput, Language } from "../types/contracts";
import viteConfigSrc from "../../vite.config.ts?raw";
import capacitorConfigSrc from "../../../capacitor.config.ts?raw";
import pdfExportSrc from "../print/pdfExport.ts?raw";
import nativeShareSrc from "../print/nativeShare.ts?raw";

await loadWasmForTest();

const LOCALES: readonly Language[] = ["en", "kn", "hi"];
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);

const SAMPLE_CHART: ChartOutput = computeMemberChart({
  memberId: "p-819",
  name: "PrivateName",
  role: "Father",
  birthDateIso: "1991-08-23",
  tobUnknown: false,
  birthTimeLocal: "06:45:00",
  placeLabel: "Bengaluru",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Ashwini",
  fallbackRashi: "Aries",
}, "en", "Lahiri") as ChartOutput;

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

function installMockDocument() {
  const appended: Array<{ download: string; href: string; rel: string; clicked: boolean }> = [];
  const doc = {
    body: {
      appendChild(el: { download: string; href: string; rel: string; clicked: boolean }) { appended.push(el); return el; },
      removeChild(el: unknown) { return el; },
    },
    createElement(tag: string) {
      if (tag === "a") return { href: "", download: "", rel: "", clicked: false, click() { this.clicked = true; } };
      return { width: 0, height: 0, getContext: () => null };
    },
  };
  const origDoc = globalThis.document;
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  Object.defineProperty(globalThis, "document", { value: doc, configurable: true, writable: true });
  URL.createObjectURL = vi.fn(() => "blob:tara-yantra-android-test");
  URL.revokeObjectURL = vi.fn();
  return {
    appended,
    restore() {
      Object.defineProperty(globalThis, "document", { value: origDoc, configurable: true, writable: true });
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    },
  };
}

function makeAndroidBridge(overrides?: Partial<NonNullable<CapacitorBridge["Plugins"]>>): {
  bridge: CapacitorBridge;
  writeFile: ReturnType<typeof vi.fn>;
  share: ReturnType<typeof vi.fn>;
} {
  const writeFile = vi.fn(async ({ path }: { path: string; data: string; directory: "CACHE" }) => ({
    uri: `file:///data/user/0/org.tarayantra.app/cache/${path}`,
  }));
  const share = vi.fn(async () => ({ activityType: "com.whatsapp" }));
  const bridge: CapacitorBridge = {
    isNativePlatform: () => true,
    getPlatform: () => "android",
    Plugins: {
      Filesystem: { writeFile },
      Share: { share },
      ...overrides,
    },
  };
  return { bridge, writeFile, share };
}

afterEach(() => {
  vi.useRealTimers();
});

function bytesToBinaryString(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i] ?? 0);
  return out;
}

describe("Phase 8.19 — Relative Asset Config & Module Ceilings", () => {
  it("configures Vite with relative base path and Capacitor for offline Android WebView", () => {
    expect(viteConfigSrc).toMatch(/base\s*:\s*['"]\.\/['"]/);
    expect(capacitorConfigSrc).toContain('webDir: "web/dist"');
    expect(capacitorConfigSrc).toContain('androidScheme: "https"');
    expect(capacitorConfigSrc).toContain("cleartext: false");
    expect(capacitorConfigSrc).toContain("allowMixedContent: false");
  });

  it("enforces strict LOC ceilings, <= 40 LOC functions, zero raw hex, and zero fetch", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["nativeShare.ts", nativeShareSrc, 120],
      ["pdfExport.ts", pdfExportSrc, 250],
    ];
    for (const [name, src, maxLoc] of checks) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name} has ${loc} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      expect(maxFnLines(src), `${name} has function > 40 LOC`).toBeLessThanOrEqual(40);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
    }
  });
});

describe("Phase 8.19 — Native Capacitor Android PDF Share Bridge", () => {
  it("detects Capacitor Android native runtime accurately", () => {
    expect(isNativeCapacitorAndroid(null)).toBe(false);
    expect(isNativeCapacitorAndroid({ isNativePlatform: () => false, getPlatform: () => "android" })).toBe(false);
    expect(isNativeCapacitorAndroid({ isNativePlatform: () => true, getPlatform: () => "ios" })).toBe(false);
    expect(isNativeCapacitorAndroid({ isNativePlatform: () => true, getPlatform: () => "web" })).toBe(false);
    expect(isNativeCapacitorAndroid({ isNativePlatform: () => true, getPlatform: () => "android" })).toBe(true);
  });

  it("encodes multi-chunk binary buffers to exact base64", () => {
    const bytes = new Uint8Array(70_000);
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = (i * 37) & 0xff;
    expect(bytesToBase64(bytes)).toBe(btoa(bytesToBinaryString(bytes)));
  });

  it("writes application/pdf to CACHE and opens native Android share sheet for WhatsApp", async () => {
    const { bridge, writeFile, share } = makeAndroidBridge();
    const res = await shareReportPdfOnWhatsApp(
      { title: "Clinic Kundali", subtitle: "Single Kundali", language: "en", chart: SAMPLE_CHART, lines: ["Report"] },
      undefined,
      bridge,
    );
    expect(res.mode).toBe("shared");
    expect(res.filename).toBe("clinic-kundali.pdf");
    expect(res.file?.type).toBe("application/pdf");
    expect(res.messageKey).toBe("print.whatsappSharedPdf");
    expect(writeFile).toHaveBeenCalledTimes(1);
    const writeArg = writeFile.mock.calls[0]?.[0] as { path: string; data: string; directory: string };
    expect(writeArg.path).toBe("clinic-kundali.pdf");
    expect(writeArg.directory).toBe("CACHE");
    const decoded = atob(writeArg.data);
    expect(decoded.startsWith("%PDF-1.4")).toBe(true);
    expect(share).toHaveBeenCalledWith({
      title: "Clinic Kundali",
      files: ["file:///data/user/0/org.tarayantra.app/cache/clinic-kundali.pdf"],
      dialogTitle: "Clinic Kundali",
    });
  });

  it("returns cancelled status when Android share sheet is dismissed", async () => {
    const { bridge } = makeAndroidBridge({
      Share: { share: vi.fn(async () => { throw new Error("Share canceled"); }) },
    });
    const file = new File([new Uint8Array([37, 80, 68, 70])], "test.pdf", { type: "application/pdf" });
    const res = await sharePdfFileWithFallback({
      file,
      bytes: new Uint8Array([37, 80, 68, 70]),
      title: "Test Report",
      capacitor: bridge,
      download: vi.fn(() => true),
    });
    expect(res.mode).toBe("cancelled");
    expect(res.messageKey).toBe("print.whatsappShareCancelled");
  });

  it("falls back to Web Share File API when Capacitor plugins are absent or fail", async () => {
    const canShare = vi.fn(({ files }: ShareData) => Array.isArray(files) && files[0]?.type === "application/pdf");
    const webShare = vi.fn(async () => undefined);
    const missingPluginsBridge: CapacitorBridge = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: {} };
    const res = await shareReportPdfOnWhatsApp(
      { title: "Fallback Share", subtitle: "Single Kundali", language: "en", chart: SAMPLE_CHART, lines: ["Note"] },
      { canShare, share: webShare },
      missingPluginsBridge,
    );
    expect(canShare).toHaveBeenCalledTimes(1);
    expect(webShare).toHaveBeenCalledTimes(1);
    expect(res.mode).toBe("shared");
    expect(res.messageKey).toBe("print.whatsappSharedPdf");
  });

  it.each(LOCALES)("downloads PDF directly with isolated %s WhatsApp attach notice when sharing is unavailable", async (lang) => {
    vi.useFakeTimers();
    const mock = installMockDocument();
    try {
      const res = await shareReportPdfOnWhatsApp(
        { title: "Offline Report", subtitle: "Single Kundali", language: lang, chart: SAMPLE_CHART, lines: ["Note"] },
        { canShare: () => false, share: vi.fn() },
        null,
      );
      expect(res.mode).toBe("downloaded");
      expect(res.messageKey).toBe("print.whatsappAttachFallback");
      expect(mock.appended).toHaveLength(1);
      expect(mock.appended[0]?.clicked).toBe(true);
      expect(mock.appended[0]?.download).toBe("offline-report.pdf");
      const msg = translate(res.messageKey, lang);
      expect(msg).toContain("PDF");
      expect(msg).toContain("WhatsApp");
      if (lang === "kn") {
        expect(KANNADA_RE.test(msg)).toBe(true);
        const leaks = (msg.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks).toEqual([]);
      }
      if (lang === "hi") {
        expect(DEVANAGARI_RE.test(msg)).toBe(true);
        const leaks = (msg.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks).toEqual([]);
      }
    } finally {
      mock.restore();
    }
  });
});
