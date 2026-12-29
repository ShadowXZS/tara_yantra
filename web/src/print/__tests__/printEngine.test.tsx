/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import sheetSource from "../PrintReportSheet.tsx?raw";
import shareSource from "../ShareActions.tsx?raw";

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
import {
  PrintReportSheet,
  PRINT_PRESETS,
  buildQrMatrix,
  type MuhurtaSlot,
  type MatchSummaryRow,
} from "../PrintReportSheet";
import {
  ShareActions,
  buildShareMagicLink,
  buildWhatsAppShareUrl,
} from "../ShareActions";
import type { ClinicLetterheadPrefs } from "../../storage/localPrefs";
import type { ChartOutput } from "../../types/contracts";

const SAMPLE_LETTERHEAD: ClinicLetterheadPrefs = {
  clinicName: "Sri Tara Jyotish Clinic",
  titleQualifications: "Pt. Raghavendra · Vidwat, Jyotishya",
  phoneWhatsapp: "+91 98450 12345",
  addressCity: "Jayanagar, Bengaluru",
  emblem: "om",
  logoPath: "/logo.svg",
  updatedAtIso: "2026-12-28T10:00:00Z",
};

const SAMPLE_CHART: ChartOutput = {
  chartId: "ch-print-1",
  input: {
    clientId: "c-1",
    birthDateIso: "1992-05-14",
    birthTimeLocal: "06:30",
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
    computedAtIso: "2026-12-28T10:00:00Z",
    birthTimeApproximate: false,
  },
  julianDayUt: 2448756.5,
  ayanamshaDeg: 23.75,
  ascendantDeg: 44.5,
  grahas: [
    { graha: "Sun", longitudeDeg: 30.1, signIndex: 1, degreeInSign: 0.1, nakshatraIndex: 2, pada: 2, houseNumber: 1, speedDegPerDay: 0.96, isRetrograde: false, isCombust: false },
    { graha: "Moon", longitudeDeg: 185.0, signIndex: 6, degreeInSign: 5.0, nakshatraIndex: 13, pada: 4, houseNumber: 6, speedDegPerDay: 13.1, isRetrograde: false, isCombust: false },
    { graha: "Jupiter", longitudeDeg: 132.2, signIndex: 4, degreeInSign: 12.2, nakshatraIndex: 10, pada: 1, houseNumber: 4, speedDegPerDay: -0.05, isRetrograde: true, isCombust: false },
    { graha: "Saturn", longitudeDeg: 294.5, signIndex: 9, degreeInSign: 24.5, nakshatraIndex: 22, pada: 1, houseNumber: 10, speedDegPerDay: -0.02, isRetrograde: true, isCombust: false },
  ],
  houses: Array.from({ length: 12 }, (_, idx) => ({
    houseNumber: idx + 1,
    longitudeDeg: (idx * 30 + 30) % 360,
    signIndex: (idx + 1) % 12,
  })),
  vargas: [],
  sandhiAlerts: [],
  nodeMotionFlags: [],
  remedyGuardrails: [],
};

const MATCH_ROWS: readonly MatchSummaryRow[] = [
  { factor: "Ashtakoota", score: "28 / 36", status: "Good" },
  { factor: "Dashakoota", score: "8 / 10", status: "Rajju clear" },
  { factor: "Kuja Dosha", score: "Balanced", status: "Cancelled" },
];

const MUHURTA_SLOTS: readonly MuhurtaSlot[] = [
  { dateIso: "2026-12-30", window: "09:12 – 10:04", taraLabel: "Sadhana", quality: "Best" },
  { dateIso: "2027-01-04", window: "07:45 – 08:38", taraLabel: "Mitra", quality: "Good" },
];

describe("PrintReportSheet presets and remaining export formats", () => {
  it("exposes the 3 A4 print profile presets without Kutumba 2-Page", () => {
    expect(PRINT_PRESETS.map((p) => p.label)).toEqual([
      "Clinic Kundali",
      "Match Sheet",
      "Muhurta Slip",
    ]);
    expect(PRINT_PRESETS.some((p) => /kutumba|2-page/i.test(p.label) || /kutumba/i.test(p.id))).toBe(false);
  });

  it("renders Single Kundali, Vivaha Milan, and Muhurta Slip with Drik Ganita badge", () => {
    const single = renderToStaticMarkup(
      <PrintReportSheet
        preset="single_kundali"
        language="en"
        title="Raghavendra"
        letterhead={SAMPLE_LETTERHEAD}
        showLetterhead
        verificationUrl="https://tarayantra.local/?clinic=Sri+Tara"
        chart={SAMPLE_CHART}
        dashaRows={[{ memberName: "Raghavendra", periodLabel: "Ju–Sa", startYear: 2026, endYear: 2030 }]}
      />,
    );
    const match = renderToStaticMarkup(
      <PrintReportSheet
        preset="vivaha_milan"
        language="en"
        title="Vivaha Milan Report"
        letterhead={SAMPLE_LETTERHEAD}
        showLetterhead
        verificationUrl="https://tarayantra.local/?view=milan"
        matchRows={MATCH_ROWS}
      />,
    );
    const muhurta = renderToStaticMarkup(
      <PrintReportSheet
        preset="muhurta_slip"
        language="en"
        title="Griha Pravesha Slip"
        letterhead={SAMPLE_LETTERHEAD}
        showLetterhead={false}
        verificationUrl="https://tarayantra.local/?view=muhurta"
        muhurtaSlots={MUHURTA_SLOTS}
      />,
    );

    expect(single).toContain("Clinic Kundali");
    expect(single).toContain("ty-print-chart-box");
    expect(single).toContain("ty-print-dasha-row");
    expect(single).toContain("ty-numeric");

    expect(match).toContain("Match Sheet");
    expect(match).toContain("28 / 36");
    expect(match).toContain("Rajju clear");

    expect(muhurta).toContain("Muhurta Slip");
    expect(muhurta).toContain("09:12 – 10:04");
    expect(muhurta).toContain("ty-print-slot-row");
    expect(muhurta).not.toContain("Sri Tara Jyotish Clinic");
  });
});

describe("Letterhead toggle, /logo.svg fallback, QR determinism, and trilingual scripts", () => {
  it("renders all 5 letterhead fields, /logo.svg fallback, and accessible toggle button", () => {
    const shown = renderToStaticMarkup(
      <PrintReportSheet
        preset="single_kundali"
        language="kn"
        title="ರಾಘವೇಂದ್ರ"
        letterhead={{ ...SAMPLE_LETTERHEAD, emblem: "custom", customEmblemDataUrl: "javascript:alert(1)" }}
        showLetterhead
        onToggleLetterhead={vi.fn()}
        verificationUrl="https://tarayantra.local/?lang=kn"
        chart={SAMPLE_CHART}
      />,
    );
    const hidden = renderToStaticMarkup(
      <PrintReportSheet
        preset="single_kundali"
        language="hi"
        title="राघवेंद्र"
        letterhead={SAMPLE_LETTERHEAD}
        showLetterhead={false}
        onToggleLetterhead={vi.fn()}
        verificationUrl="https://tarayantra.local/?lang=hi"
        chart={SAMPLE_CHART}
      />,
    );

    expect(shown).toContain('src="/logo.svg"');
    expect(shown).not.toContain("javascript:");
    expect(shown).toContain("Sri Tara Jyotish Clinic");
    expect(shown).toContain("Pt. Raghavendra");
    expect(shown).toContain("+91 98450 12345");
    expect(shown).toContain("Jayanagar, Bengaluru");
    expect(shown).toContain('lang="kn"');
    expect(shown).toContain('aria-pressed="true"');
    expect(shown).toContain("ty-touch-target");

    expect(hidden).not.toContain("Sri Tara Jyotish Clinic");
    expect(hidden).toContain('aria-pressed="false"');
    expect(hidden).toContain('lang="hi"');
  });

  it("renders identical HTML output with no QR matrix for identical payloads", () => {
    const urlA = "https://tarayantra.local/?clinic=Tara&lang=kn";
    const urlB = "https://tarayantra.local/?clinic=Other&lang=en";
    expect(buildQrMatrix(urlA)).toEqual(buildQrMatrix(urlA));
    expect(buildQrMatrix(urlA)).not.toEqual(buildQrMatrix(urlB));

    const htmlA1 = renderToStaticMarkup(
      <PrintReportSheet preset="muhurta_slip" language="en" title="Slip" letterhead={SAMPLE_LETTERHEAD} showLetterhead={false} verificationUrl={urlA} muhurtaSlots={MUHURTA_SLOTS} />,
    );
    const htmlA2 = renderToStaticMarkup(
      <PrintReportSheet preset="muhurta_slip" language="en" title="Slip" letterhead={SAMPLE_LETTERHEAD} showLetterhead={false} verificationUrl={urlA} muhurtaSlots={MUHURTA_SLOTS} />,
    );
    expect(htmlA1).toBe(htmlA2);
    expect(htmlA1).not.toContain('data-qr-matrix="deterministic"');
  });
});

describe("ShareActions URL builders and touch targets", () => {
  it("constructs safe WhatsApp share URLs and magic setup links without backend calls", () => {
    const waWithPhone = buildWhatsAppShareUrl({
      phone: "+91 98450-12345",
      title: "Raghavendra",
      presetLabel: "Clinic Kundali",
      summary: "Drik Ganita • Lahiri",
      shareUrl: "https://tarayantra.local/?lang=en",
    });
    expect(waWithPhone.startsWith("https://wa.me/919845012345?text=")).toBe(true);
    expect(decodeURIComponent(waWithPhone)).toContain("Clinic Kundali");
    expect(decodeURIComponent(waWithPhone)).toContain("Raghavendra");

    const waNoPhone = buildWhatsAppShareUrl({
      title: "Slip",
      presetLabel: "Muhurta Slip",
      summary: "2026-12-30",
    });
    expect(waNoPhone.startsWith("https://wa.me/?text=")).toBe(true);

    const magic = buildShareMagicLink("https://tarayantra.local/app", {
      clinic: "Sri Tara",
      title: "Jyotish Clinic",
      phone: "+919845012345",
      city: "Bengaluru",
      lang: "kn",
      emblem: "om",
    });
    expect(magic).toContain("clinic=Sri+Tara");
    expect(magic).toContain("lang=kn");
    expect(magic).toContain("emblem=om");
  });

  it("renders ShareActions with >= 44px touch targets and safe external link attributes", () => {
    const html = renderToStaticMarkup(
      <ShareActions
        language="en"
        title="Raghavendra"
        presetLabel="Clinic Kundali"
        summary="Lahiri • Moshier"
        baseUrl="https://tarayantra.local/"
        letterhead={SAMPLE_LETTERHEAD}
        onPrint={vi.fn()}
      />,
    );
    expect(html).toContain("Share on WhatsApp");
    expect(html).toContain("Copy Magic Setup Link");
    expect(html).toContain("Download PDF");
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html.match(/ty-touch-target/g)?.length).toBeGreaterThanOrEqual(3);
  });
});

describe("@media print CSS guardrails, LOC ceilings, and zero-network invariants", () => {
  it("enforces A4 margins, page-break avoidance, static motion kill, and trilingual font rules", () => {
    expect(printCss).toContain("size: A4");
    expect(printCss).toContain("margin:");
    expect(printCss).toContain("@media print");
    expect(printCss).toContain("break-inside: avoid");
    expect(printCss).toContain("page-break-inside: avoid");
    expect(printCss).toContain("animation: none !important");
    expect(printCss).toContain("transition: none !important");
    expect(printCss).toContain("Noto Sans Kannada");
    expect(printCss).toContain("Noto Sans Devanagari");
    expect(printCss).toContain("Inter");
  });

  it("keeps files within LOC ceilings and free of raw hex colors or fetch/analytics calls", () => {
    const printCssLines = printCss.trimEnd().split("\n").length;
    const sheetLines = sheetSource.trimEnd().split("\n").length;
    const shareLines = shareSource.trimEnd().split("\n").length;
    expect(printCssLines).toBeLessThanOrEqual(250);
    expect(sheetLines).toBeLessThanOrEqual(150);
    expect(shareLines).toBeLessThanOrEqual(150);

    for (const [name, content] of [
      ["print.css", printCss],
      ["PrintReportSheet.tsx", sheetSource],
      ["ShareActions.tsx", shareSource],
    ] as const) {
      expect(content, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(content, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(content, `${name} contains XMLHttpRequest/sendBeacon`).not.toMatch(/XMLHttpRequest|sendBeacon|gtag|analytics/i);
    }
  });
});
