/// <reference types="vite/client" />
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { buildExportBundle, type ExportBundleInput } from "../prompts/buildExportBundle";
import {
  getLocaleLockDirective,
  hydrateJyotishPrompt,
  hydrateVerifiedJyotishPrompt,
  serializeJyotishContextJson,
} from "../prompts/masterJyotishPrompt";
import { createBlankClientProfile, type KutumbaMemberRecord } from "../state/consultationStore";
import type { ChartOutput } from "../types/contracts";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";
import bundleSrc from "../prompts/buildExportBundle.ts?raw";
import promptSrc from "../prompts/masterJyotishPrompt.ts?raw";
import vaultSrc from "../workbenches/VaultAndByokPanel.tsx?raw";

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-86c-1",
  input: {
    clientId: "cl-86c",
    birthDateIso: "1991-04-22",
    birthTimeLocal: "08:45:00",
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
    computedAtIso: "2026-12-29T00:00:00Z",
    birthTimeApproximate: false,
  },
  julianDayUt: 2448368.5,
  ayanamshaDeg: 23.74,
  ascendantDeg: 68.5,
  grahas: [
    { graha: "Sun", longitudeDeg: 7.5, signIndex: 0, degreeInSign: 7.5, nakshatraIndex: 0, pada: 3, houseNumber: 11, speedDegPerDay: 0.97, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 102.0, signIndex: 3, degreeInSign: 12.0, nakshatraIndex: 7, pada: 3, houseNumber: 2, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Mars", longitudeDeg: 88.0, signIndex: 2, degreeInSign: 28.0, nakshatraIndex: 6, pada: 3, houseNumber: 1, speedDegPerDay: 0.58, isRetrograde: false, isCombust: false },
    { graha: "Mercury", longitudeDeg: 11.0, signIndex: 0, degreeInSign: 11.0, nakshatraIndex: 0, pada: 4, houseNumber: 11, speedDegPerDay: 1.4, isRetrograde: false, isCombust: true },
    { graha: "Jupiter", longitudeDeg: 100.5, signIndex: 3, degreeInSign: 10.5, nakshatraIndex: 7, pada: 3, houseNumber: 2, speedDegPerDay: 0.14, isRetrograde: false, isCombust: false },
    { graha: "Venus", longitudeDeg: 45.0, signIndex: 1, degreeInSign: 15.0, nakshatraIndex: 3, pada: 2, houseNumber: 12, speedDegPerDay: 1.18, isRetrograde: false, isCombust: false },
    { graha: "Saturn", longitudeDeg: 282.0, signIndex: 9, degreeInSign: 12.0, nakshatraIndex: 21, pada: 1, houseNumber: 8, speedDegPerDay: -0.02, isRetrograde: true, isCombust: false },
    { graha: "Rahu", longitudeDeg: 274.0, signIndex: 9, degreeInSign: 4.0, nakshatraIndex: 20, pada: 3, houseNumber: 8, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Ketu", longitudeDeg: 94.0, signIndex: 3, degreeInSign: 4.0, nakshatraIndex: 7, pada: 1, houseNumber: 2, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({
    houseNumber: idx + 1,
    longitudeDeg: (idx * 30 + 60) % 360,
    signIndex: (idx + 2) % 12,
  })),
  vargas: [
    {
      varga: "D9",
      ascendantSignIndex: 5,
      grahaSigns: [
        { graha: "Sun", signIndex: 2 },
        { graha: "Moon", signIndex: 6 },
      ],
    },
  ],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [
    { graha: "Saturn", classification: "FunctionalMalefic", housesRuled: [8, 9], notes: "Review before gemstone use." },
  ],
};

const SAMPLE_KUTUMBA: readonly KutumbaMemberRecord[] = [
  {
    memberId: "km-f1",
    name: "Raghav",
    role: "Father",
    birthDateIso: "1962-05-14",
    tobUnknown: false,
    birthTimeLocal: "06:15:00",
    placeLabel: "Mysuru",
    latitudeDeg: 12.2958,
    longitudeDeg: 76.6394,
    fallbackNakshatra: "Hasta",
    fallbackRashi: "Virgo",
  },
  {
    memberId: "km-m1",
    name: "Kavitha",
    role: "Mother",
    birthDateIso: "1966-11-08",
    tobUnknown: true,
    birthTimeLocal: "",
    placeLabel: "Bengaluru",
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    fallbackNakshatra: "Uttara Phalguni",
    fallbackRashi: "Virgo",
  },
];

const SAMPLE_MATCHES = [
  { candidateId: "cand-1", name: "Ananya", ashtakootaScore: 28, dashakootaPassed: 8, rajjuSeverity: "Clear" },
];

const FULL_INPUT: ExportBundleInput = {
  client: {
    fullName: "Aarav Rao",
    gender: "Male",
    birthDateIso: "1991-04-22",
    birthTimeLocal: "08:45:00",
    timezoneOffsetMinutes: 330,
    placeLabel: "Bengaluru",
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    birthTimeApproximate: false,
  },
  chart: SAMPLE_CHART,
  kutumbaMembers: SAMPLE_KUTUMBA,
  milanMatches: SAMPLE_MATCHES,
  currentLocation: "Mysuru, IN",
  activeGemstone: "None",
  activeDate: "2026-12-29",
  language: "en",
  apiKey: "sk-must-not-leak-9999",
};

function maxFunctionLines(src: string): number {
  const lines = src.split("\n");
  let max = 0;
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (/^\s*(export\s+)?(async\s+)?function\s+\w+/.test(line)) {
      let depth = 0;
      let started = false;
      let j = i;
      for (; j < lines.length; j += 1) {
        const cur = lines[j] ?? "";
        for (const ch of cur) {
          if (ch === "{") { depth += 1; started = true; }
          if (ch === "}") depth -= 1;
        }
        if (started && depth === 0) break;
      }
      max = Math.max(max, j - i + 1);
      i = j + 1;
      continue;
    }
    i += 1;
  }
  return max;
}

describe("Phase 8.6c buildExportBundle deterministic full payload", () => {
  it("builds a complete verified JSON bundle with all required sections and zero leaks", () => {
    const res = buildExportBundle(FULL_INPUT);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const parsed = JSON.parse(res.json) as Record<string, unknown>;
    expect(res.json).not.toContain('"client": null');
    expect(res.json).not.toMatch(/not provided/i);
    expect(res.json).not.toContain("{{");
    expect(res.json).not.toContain("}}");
    expect(res.json).not.toContain("sk-must-not-leak-9999");
    expect(res.json).not.toContain("apiKey");

    // Client
    expect(res.bundle.client).not.toBeNull();
    expect(res.bundle.client.fullName).toBe("Aarav Rao");
    expect(res.bundle.client.birthDateIso).toBe("1991-04-22");
    expect(res.bundle.client.placeLabel).toBe("Bengaluru");

    // Chart: longitudes, cusps, vargas
    expect(res.bundle.chart).not.toBeNull();
    expect(res.bundle.chart?.longitudes).toHaveLength(9);
    expect(res.bundle.chart?.cusps).toHaveLength(12);
    expect(res.bundle.chart?.vargas).toHaveLength(1);
    expect(res.bundle.chart?.longitudes[0]?.longitudeDeg).toBe(7.5);

    // Dashas
    expect(typeof res.bundle.dashas["md"]).toBe("string");
    expect(typeof res.bundle.dashas["ad"]).toBe("string");
    expect(typeof res.bundle.dashas["pd"]).toBe("string");
    expect(typeof res.bundle.dashas["birthBalance"]).toBe("string");

    // Transits
    expect(res.bundle.transits["saturn"]).toBeTruthy();
    expect(res.bundle.transits["jupiter"]).toBeTruthy();
    expect(res.bundle.transits["cursorDateIso"]).toBe("2026-12-29");

    // SAV & Yogas
    const savBindus = res.bundle.savAndYogas["savBindus"] as number[];
    expect(savBindus).toHaveLength(12);
    expect(savBindus.reduce((a, b) => a + b, 0)).toBe(337);
    expect((res.bundle.savAndYogas["yogas"] as string[]).length).toBeGreaterThan(0);

    // Numerology
    expect(res.bundle.numerology["mulank"]).toBe(4);
    expect(res.bundle.numerology["bhagyank"]).toBe(1);
    expect(typeof res.bundle.numerology["kua"]).toBe("number");
    expect(Array.isArray(res.bundle.numerology["loShuCounts"])).toBe(true);
    expect((res.bundle.numerology["loShuCounts"] as number[])).toHaveLength(9);

    // Kutumba
    expect(res.bundle.kutumba["memberCount"]).toBe(2);
    expect(Array.isArray(res.bundle.kutumba["members"])).toBe(true);
    expect(Array.isArray(res.bundle.kutumba["houseCrossChecks"])).toBe(true);
    expect(res.bundle.kutumba["familyLoShuCoverage"]).toBeTruthy();

    // Milan Matches
    expect(res.bundle.milanMatches).toHaveLength(1);
    expect(parsed["milanMatches"]).toEqual(SAMPLE_MATCHES);
  });

  it("blocks blank or incomplete active client gracefully with actionable missingFields", () => {
    const nullRes = buildExportBundle(null);
    expect(nullRes.ok).toBe(false);
    if (!nullRes.ok) {
      expect(nullRes.missingFields.length).toBeGreaterThan(0);
      expect(nullRes.reason.length).toBeGreaterThan(0);
    }

    const blankRes = buildExportBundle({ client: createBlankClientProfile(), chart: null });
    expect(blankRes.ok).toBe(false);
    if (!blankRes.ok) {
      expect(blankRes.missingFields).toContain("birthDateIso");
      expect(blankRes.missingFields).toContain("birthTimeLocal");
      expect(blankRes.missingFields).toContain("placeLabel");
      expect(blankRes.missingFields).toContain("latitudeDeg");
      expect(blankRes.missingFields).toContain("longitudeDeg");
    }
  });

  it("blocks caller-injected 'Not provided' or '{{' leaks before returning", () => {
    const leaked = buildExportBundle({
      ...FULL_INPUT,
      kutumba: { note: "Not provided" },
    });
    expect(leaked.ok).toBe(false);
    if (!leaked.ok) {
      expect(leaked.issues.some((x) => /not provided/i.test(x))).toBe(true);
    }

    const tokenLeak = buildExportBundle({
      ...FULL_INPUT,
      transits: { note: "raw {{LAGNA}} leaked" },
    });
    expect(tokenLeak.ok).toBe(false);
    if (!tokenLeak.ok) {
      expect(tokenLeak.issues.some((x) => x.includes("{{"))).toBe(true);
    }
  });
});

describe("Phase 8.6c masterJyotishPrompt & VaultAndByokPanel integration", () => {
  it("hydrates all 13 prompt tokens from buildExportBundle with zero Not provided or {{ leaks", () => {
    const verified = hydrateVerifiedJyotishPrompt(FULL_INPUT, "2026-12-29", "en");
    expect(verified.ok).toBe(true);
    if (!verified.ok) return;

    expect(verified.prompt).not.toContain("{{");
    expect(verified.prompt).not.toContain("}}");
    expect(verified.prompt).not.toContain('"client": null');
    expect(verified.prompt).not.toMatch(/not provided/i);
    expect(verified.prompt).toContain("1991-04-22 08:45:00");
    expect(verified.prompt).toContain("Bengaluru");
    expect(verified.prompt).toContain("Mysuru, IN");
    expect(verified.prompt).toContain("savAndYogas");
    expect(verified.prompt).toContain("milanMatches");
    expect(verified.prompt).toContain("dashas");
    expect(verified.prompt).toContain("transits");
    expect(verified.prompt).toContain("numerology");
    expect(verified.prompt).toContain("kutumba");
    expect(verified.prompt).toContain(getLocaleLockDirective("en"));

    const knPrompt = hydrateJyotishPrompt(FULL_INPUT, "2026-12-29", "kn");
    expect(knPrompt).toContain(getLocaleLockDirective("kn"));
    expect(knPrompt).not.toMatch(/not provided/i);
    expect(knPrompt).not.toContain("{{");

    const serialized = serializeJyotishContextJson(FULL_INPUT);
    expect(serialized).not.toContain('"client": null');
    expect(serialized).not.toMatch(/not provided/i);
    expect(serialized).not.toContain("sk-must-not-leak-9999");
  });

  it("renders VaultAndByokPanel safely on both complete and blank states without null/placeholder leaks", () => {
    const fullHtml = renderToStaticMarkup(
      createElement(VaultAndByokPanel, {
        clients: [],
        searchQuery: "",
        offlineSummary: "Local rule summary ready.",
        byokProvider: "Gemini",
        byokMaskedKey: "",
        byokState: { status: "IDLE" },
        clientJson: FULL_INPUT,
        activeDate: "2026-12-29",
        language: "en",
        onSearchChange: vi.fn(),
        onSaveClient: vi.fn(),
        onResolveDuplicate: vi.fn(),
        onSaveSnapshot: vi.fn(),
        onRestoreSnapshot: vi.fn(),
        onExportFile: vi.fn(),
        onImportFile: vi.fn(),
        onCopyPrompt: vi.fn(),
        onSaveByok: vi.fn(),
        onClearByok: vi.fn(),
      }),
    );
    expect(fullHtml).toContain("Copy JSON + Prompt");
    expect(fullHtml).toContain("Aarav Rao");
    expect(fullHtml).toContain("savAndYogas");
    expect(fullHtml).toContain("milanMatches");
    expect(fullHtml).not.toContain("&quot;client&quot;: null");
    expect(fullHtml).not.toMatch(/not provided/i);
    expect(fullHtml).not.toContain("{{");

    const blankHtml = renderToStaticMarkup(
      createElement(VaultAndByokPanel, {
        clients: [],
        searchQuery: "",
        offlineSummary: "Local rule summary ready.",
        byokProvider: "Gemini",
        byokMaskedKey: "",
        byokState: { status: "IDLE" },
        language: "kn",
        onSearchChange: vi.fn(),
        onSaveClient: vi.fn(),
        onResolveDuplicate: vi.fn(),
        onSaveSnapshot: vi.fn(),
        onRestoreSnapshot: vi.fn(),
        onExportFile: vi.fn(),
        onImportFile: vi.fn(),
        onCopyPrompt: vi.fn(),
        onSaveByok: vi.fn(),
        onClearByok: vi.fn(),
      }),
    );
    expect(blankHtml).not.toContain("&quot;client&quot;: null");
    expect(blankHtml).not.toMatch(/not provided/i);
    expect(blankHtml).not.toContain("{{");
    expect(blankHtml).toContain("ಜ್ಯೋತಿಷ್ಯ ಮತ್ತು ಸಂಖ್ಯಾಶಾಸ್ತ್ರ ವಿಶ್ಲೇಷಣಾ ಸೂಚನೆ");
    expect(blankHtml).not.toContain("Master Analytical Jyotish");
  });
});

describe("Phase 8.6c Static LOC & Hygiene Audit", () => {
  it("enforces LOC ceilings, function caps, zero raw hex, zero fetch, zero any, and zero competing booleans", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["buildExportBundle.ts", bundleSrc, 200],
      ["masterJyotishPrompt.ts", promptSrc, 250],
      ["VaultAndByokPanel.tsx", vaultSrc, 150],
    ];
    for (const [name, src, maxLoc] of checks) {
      const lines = src.split("\n").length;
      expect(lines, `${name} has ${lines} LOC (max ${maxLoc})`).toBeLessThanOrEqual(maxLoc);
      const maxFn = maxFunctionLines(src);
      expect(maxFn, `${name} max function is ${maxFn} LOC (max 40)`).toBeLessThanOrEqual(40);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} contains type escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
      expect(src, `${name} contains competing booleans`).not.toMatch(/\b(isLoading|isError|isReady|isSuccess|hasFailed)\b/);
    }
    expect(promptSrc).toContain("buildExportBundle");
    expect(vaultSrc).toContain("hydrateVerifiedJyotishPrompt");
  });
});
