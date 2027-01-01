/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import {
  PanchangMonthCalendar,
  buildMonthGridCells,
  resolveCalendarKeyDate,
  shiftMonthIso,
} from "../components/panchang/PanchangMonthCalendar";
import { PanchangDayDetailPanel } from "../components/panchang/PanchangDayDetailPanel";
import {
  MuhurtaScanSection,
  buildMuhurtaRationale,
  clampMuhurtaWindowToMax,
} from "../components/panchang/MuhurtaScanSection";
import {
  MilanAndMuhurtaBench,
  buildPersonalCalendar,
  computeDailyPanchang,
  runMuhurtaScan60,
} from "../workbenches/MilanAndMuhurtaBench";
import { MAX_TIMELINE_ISO_DATE, MIN_TIMELINE_ISO_DATE, formatDDMMYYYY } from "../utils/dateFormat";
import { createMuhurtaWindow } from "../utils/muhurtaWindow";
import calSrc from "../components/panchang/PanchangMonthCalendar.tsx?raw";
import detailSrc from "../components/panchang/PanchangDayDetailPanel.tsx?raw";
import scanSrc from "../components/panchang/MuhurtaScanSection.tsx?raw";
import benchSrc from "../workbenches/MilanAndMuhurtaBench.tsx?raw";

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

describe("PanchangMonthCalendar interactive grid & keyboard navigation", () => {
  it("builds month grid cells with >= 44px touch targets, DD/MM/YYYY labels, and keyboard nav clamped to 2026-2040", () => {
    const cells = buildMonthGridCells("2027-01-15");
    expect(cells.length).toBeGreaterThanOrEqual(28);
    expect(cells.filter((c) => c.inMonth)).toHaveLength(31);
    expect(cells[0]?.isoDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Arrow keys, Home/End, PageUp/PageDown
    expect(resolveCalendarKeyDate("2027-01-15", "ArrowRight")).toBe("2027-01-16");
    expect(resolveCalendarKeyDate("2027-01-15", "ArrowLeft")).toBe("2027-01-14");
    expect(resolveCalendarKeyDate("2027-01-15", "ArrowDown")).toBe("2027-01-22");
    expect(resolveCalendarKeyDate("2027-01-15", "ArrowUp")).toBe("2027-01-08");
    expect(resolveCalendarKeyDate("2027-01-15", "Home")).toBe("2027-01-01");
    expect(resolveCalendarKeyDate("2027-01-15", "End")).toBe("2027-01-31");
    expect(resolveCalendarKeyDate("2027-01-15", "PageUp")).toBe("2026-12-15");
    expect(resolveCalendarKeyDate("2027-01-15", "PageDown")).toBe("2027-02-15");
    expect(resolveCalendarKeyDate("2027-01-15", "Escape")).toBeNull();

    // Horizon clamping at MIN/MAX boundaries
    expect(resolveCalendarKeyDate(MIN_TIMELINE_ISO_DATE, "ArrowLeft")).toBe(MIN_TIMELINE_ISO_DATE);
    expect(resolveCalendarKeyDate(MAX_TIMELINE_ISO_DATE, "ArrowRight")).toBe(MAX_TIMELINE_ISO_DATE);
    expect(shiftMonthIso("2026-01-01", -1)).toBe("2026-01-01");
    expect(shiftMonthIso("2040-12-01", 1)).toBe("2040-12-01");

    const html = renderToStaticMarkup(
      <PanchangMonthCalendar
        selectedDateIso="2027-01-15"
        natalMoonSignIndex={2}
        natalMoonNakshatraIndex={4}
        latitudeDeg={12.9716}
        longitudeDeg={77.5946}
        timezoneOffsetMinutes={330}
        language="en"
        onSelectDate={vi.fn()}
      />,
    );
    expect(html).toContain('data-section="panchang-month-calendar"');
    expect(html).toContain('data-calendar-selected="2027-01-15"');
    expect(html).toContain('role="grid"');
    expect(html).toContain("ty-touch-target");
    expect(html).toContain("ty-numeric");
    expect(html).toContain("15/01/2027");
    expect(html).toContain('aria-selected="true"');
  });
});

describe("PanchangDayDetailPanel updates all limbs for selected calendar day", () => {
  it("renders Tithi, Vara, Nakshatra, Yoga, Karana, Sunrise/Sunset, Kalas, Abhijit, and Tarabala/Chandrabala in DD/MM/YYYY", () => {
    const p1 = computeDailyPanchang("2027-01-15", 12.9716, 77.5946, 330);
    const p2 = computeDailyPanchang("2027-01-20", 12.9716, 77.5946, 330);
    const b1 = buildPersonalCalendar("2027-01-15", 4, 2, 1, 12.9716, 77.5946, 330)[0];
    const b2 = buildPersonalCalendar("2027-01-20", 4, 2, 1, 12.9716, 77.5946, 330)[0];
    expect(b1 && b2).toBeTruthy();

    const html1 = renderToStaticMarkup(
      <PanchangDayDetailPanel selectedDay={p1} personalDay={b1!} language="en" />,
    );
    const html2 = renderToStaticMarkup(
      <PanchangDayDetailPanel selectedDay={p2} personalDay={b2!} language="en" />,
    );

    expect(html1).toContain(formatDDMMYYYY("2027-01-15"));
    expect(html2).toContain(formatDDMMYYYY("2027-01-20"));
    expect(html1).not.toEqual(html2);
    for (const label of [
      "Tithi", "Vara", "Nakshatra", "Yoga", "Karana",
      "Sunrise", "Sunset", "Rahu Kalam", "Yamaganda", "Gulika Kalam",
      "Abhijit Muhurta", "Tarabala", "Chandrabala",
    ]) {
      expect(html1).toContain(label);
    }
    expect(html1).toContain('data-section="daily-panchang"');
    expect(html1).toContain("ty-numeric");
  });
});

describe("Layout order, < 768px stacking, 2040-12-31 horizon cap & zero inline AI", () => {
  it("renders Calendar + Details BEFORE 60-Day & Kutumba Muhurta scan with < 768px stack layout", () => {
    const html = renderToStaticMarkup(
      <MilanAndMuhurtaBench
        language="en"
        pair={null}
        batchRankings={[]}
        muhurtaEvent="GrihaPravesh"
        allowRikta={false}
        slots={[]}
        metrics={null}
        markers={[]}
        anchorDateIso="2027-01-15"
        natalMoonSignIndex={2}
        natalMoonNakshatraIndex={4}
        onEventChange={vi.fn()}
        onToggleRikta={vi.fn()}
        onSelectCandidate={vi.fn()}
      />,
    );

    expect(html).toContain('data-section="panchang-calendar-layout"');
    expect(html).toContain('data-responsive-stack="below-768"');
    expect(html).toContain("@media (min-width:768px)");

    const calIdx = html.indexOf('data-section="panchang-month-calendar"');
    const detailIdx = html.indexOf('data-section="daily-panchang"');
    const muhurtaIdx = html.indexOf('data-section="muhurta-results"');
    expect(calIdx).toBeGreaterThan(-1);
    expect(detailIdx).toBeGreaterThan(calIdx);
    expect(muhurtaIdx).toBeGreaterThan(detailIdx);

    // Zero inline AI buttons, Custom Prefix cards, or duplicate API key buttons
    expect(html).not.toMatch(/Update AI Summary|Generate AI|Custom Prefix|API Key/i);
  });

  it("clamps Muhurta scan window strictly at MAX_TIMELINE_ISO_DATE (2040-12-31)", () => {
    const rawLate = createMuhurtaWindow("2039-06-01", "2040-12-01");
    expect(rawLate.horizonEndIso > MAX_TIMELINE_ISO_DATE).toBe(true);
    const clamped = clampMuhurtaWindowToMax(rawLate);
    expect(clamped.horizonEndIso).toBe(MAX_TIMELINE_ISO_DATE);
    expect(clamped.endDateIso <= MAX_TIMELINE_ISO_DATE).toBe(true);
    expect(clamped.displayHorizonEnd).toBe("31/12/2040");
    expect(clamped.isAtMaxBound).toBe(true);
    expect(clamped.canStepForward).toBe(false);

    const scan = runMuhurtaScan60({
      anchorDateIso: "2040-12-01",
      latitudeDeg: 12.9716,
      longitudeDeg: 77.5946,
      timezoneOffsetMinutes: 330,
      event: "Marriage",
      allowRikta: false,
      natalMoonSignIndex: 2,
      natalMoonNakshatraIndex: 4,
    });
    expect(scan.metrics.daysScanned).toBe(60);
    expect(scan.metrics.scanMs).toBeLessThan(100);
  });
});

describe("One-line Muhurta conflict/filter rationale badges & trilingual purity", () => {
  it("renders concise one-line rationale badges on ranked Muhurta windows in EN, KN, and HI", () => {
    const slotClean = {
      rank: 1, label: "2027-01-18 11:45–12:35", lagnaLabel: "Taurus",
      score: 91.5, abhijit: true, beneficLagna: true, filteredFlags: [],
    };
    const slotRikta = { ...slotClean, rank: 2, filteredFlags: ["Rikta"] };
    const metrics = { daysScanned: 60, scanMs: 1.8, rejectedRikta: 6, rejectedVishti: 4, rejectedAshtamaChandra: 5 };

    const rClean = buildMuhurtaRationale(slotClean, metrics, false, "en");
    expect(rClean).toContain("Excluded:");
    expect(rClean).toContain("Vishti Karana");
    expect(rClean).toContain("Rahu Kalam");
    expect(rClean).toContain("Ashtama Chandra clear");
    expect(rClean).not.toContain("\n");

    const rRikta = buildMuhurtaRationale(slotRikta, metrics, true, "en");
    expect(rRikta).toContain("Allowed:");
    expect(rRikta).toContain("Rikta");

    const win = createMuhurtaWindow("2027-01-15");
    for (const [lang, scriptRe] of [["en", null], ["kn", KANNADA_RE], ["hi", DEVANAGARI_RE]] as const) {
      const html = renderToStaticMarkup(
        <MuhurtaScanSection
          language={lang}
          muhurtaEvent="Marriage"
          allowRikta={false}
          slots={[slotClean]}
          metrics={metrics}
          markers={[]}
          win={win}
          exportedNotice=""
          onEventChange={vi.fn()}
          onToggleRikta={vi.fn()}
          onShiftWindow={vi.fn()}
          onExportSlip={vi.fn()}
        />,
      );
      expect(html).toContain("data-slot-rationale=");
      expect(html).toContain("18/01/2027");
      if (scriptRe) expect(html).toMatch(scriptRe);
    }
  });

  it("maintains 100% EN/KN/HI key parity and zero unexpected Latin tokens in KN/HI", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);

    for (const lang of ["kn", "hi"] as const) {
      for (const [key, val] of Object.entries((lang === "kn" ? knDict : hiDict).panchangam)) {
        const cleaned = val.replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (cleaned.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.panchangam.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
      }
    }
  });

  it("enforces strict LOC ceilings, zero raw hex colors, zero fetch, and zero any escapes", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["PanchangMonthCalendar.tsx", calSrc, 140],
      ["PanchangDayDetailPanel.tsx", detailSrc, 150],
      ["MuhurtaScanSection.tsx", scanSrc, 150],
      ["MilanAndMuhurtaBench.tsx", benchSrc, 150],
    ];
    for (const [name, src, maxLoc] of checks) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name}: ${loc} > ${maxLoc}`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} type escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
