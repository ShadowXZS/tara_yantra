/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import enDict from "../i18n/en.json";
import knDict from "../i18n/kn.json";
import hiDict from "../i18n/hi.json";
import { flattenTranslationKeys, translate } from "../i18n/i18n";
import { MilanAndMuhurtaBench } from "../workbenches/MilanAndMuhurtaBench";
import {
  MUHURTA_MAX_HORIZON_DAYS,
  MUHURTA_STEP_DAYS,
  MUHURTA_WINDOW_DAYS,
  MUHURTA_YEAR_STEP_DAYS,
  addUtcDays,
  createMuhurtaWindow,
  formatMuhurtaRange,
  shiftMuhurtaNext60,
  shiftMuhurtaNextYear,
  shiftMuhurtaPrevious60,
  shiftMuhurtaWindow,
} from "../utils/muhurtaWindow";
import { createConsultationStore, createInitialConsultationState } from "../state/consultationStore";
import muhurtaWinSrc from "../utils/muhurtaWindow.ts?raw";
import storeSrc from "../state/consultationStore.ts?raw";
import milanBenchSrc from "../workbenches/MilanAndMuhurtaBench.tsx?raw";

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;

describe("Phase 8.13 muhurtaWindow deterministic arithmetic & 5-year horizon clamping", () => {
  it("computes 60-day scan windows with DD/MM/YYYY formatting and zero timezone drift", () => {
    expect(MUHURTA_WINDOW_DAYS).toBe(60);
    expect(MUHURTA_STEP_DAYS).toBe(60);
    expect(MUHURTA_YEAR_STEP_DAYS).toBe(365);
    expect(MUHURTA_MAX_HORIZON_DAYS).toBe(1825);

    const win = createMuhurtaWindow("2026-12-29");
    expect(win.baselineDateIso).toBe("2026-12-29");
    expect(win.startDateIso).toBe("2026-12-29");
    expect(win.endDateIso).toBe("2027-02-26");
    expect(win.horizonEndIso).toBe("2031-12-28");
    expect(win.displayStart).toBe("29/12/2026");
    expect(win.displayEnd).toBe("26/02/2027");
    expect(win.displayRange).toBe("29/12/2026 – 26/02/2027");
    expect(win.displayHorizonEnd).toBe("28/12/2031");
    expect(win.isAtMinBound).toBe(true);
    expect(win.isAtMaxBound).toBe(false);
    expect(win.canStepBack).toBe(false);
    expect(win.canStepForward).toBe(true);
    expect(formatMuhurtaRange(win)).toBe("29/12/2026 – 26/02/2027");
  });

  it("handles -60d, +60d, +1y shifts and clamps strictly at baseline and 5-year ceiling", () => {
    const base = createMuhurtaWindow("2026-12-29");

    // Previous 60 Days at baseline clamps cleanly and stays disabled.
    const clampedBack = shiftMuhurtaPrevious60(base);
    expect(clampedBack.startDateIso).toBe("2026-12-29");
    expect(clampedBack.endDateIso).toBe("2027-02-26");
    expect(clampedBack.clampedMin).toBe(true);
    expect(clampedBack.isAtMinBound).toBe(true);
    expect(clampedBack.canStepBack).toBe(false);

    // Next 60 Days moves forward cleanly and enables backward stepping.
    const step60 = shiftMuhurtaNext60(base);
    expect(step60.startDateIso).toBe("2027-02-27");
    expect(step60.endDateIso).toBe("2027-04-27");
    expect(step60.offsetDays).toBe(60);
    expect(step60.canStepBack).toBe(true);
    expect(step60.canStepForward).toBe(true);
    expect(step60.clampedMin).toBe(false);
    expect(step60.clampedMax).toBe(false);

    // Stepping back -60d returns exactly to baseline.
    const backToBase = shiftMuhurtaPrevious60(step60);
    expect(backToBase.startDateIso).toBe("2026-12-29");
    expect(backToBase.isAtMinBound).toBe(true);
    expect(backToBase.canStepBack).toBe(false);

    // Next Year (+365d) advances cleanly across leap year 2028.
    const plus1y = shiftMuhurtaNextYear(base);
    expect(plus1y.startDateIso).toBe(addUtcDays("2026-12-29", 365));
    expect(plus1y.offsetDays).toBe(365);
    expect(plus1y.canStepBack).toBe(true);
    expect(plus1y.canStepForward).toBe(true);

    // Clicking Next Year near the end of year 5 clamps to the exact 5-year ceiling.
    const nearEnd = createMuhurtaWindow("2026-12-29", "2031-06-01");
    const clampedTop = shiftMuhurtaNextYear(nearEnd);
    expect(clampedTop.startDateIso).toBe("2031-10-30");
    expect(clampedTop.endDateIso).toBe("2031-12-28");
    expect(clampedTop.displayRange).toBe("30/10/2031 – 28/12/2031");
    expect(clampedTop.clampedMax).toBe(true);
    expect(clampedTop.isAtMaxBound).toBe(true);
    expect(clampedTop.canStepForward).toBe(false);
    expect(clampedTop.canStepBack).toBe(true);

    // Repeated +60d beyond ceiling stays pinned.
    expect(shiftMuhurtaWindow(clampedTop, 60).endDateIso).toBe("2031-12-28");
  });

  it("updates muhurtaWindow deterministically in consultationStore", () => {
    const store = createConsultationStore(createInitialConsultationState("2026-12-29"));
    expect(store.getState().muhurtaWindow.startDateIso).toBe("2026-12-29");

    store.dispatch({ type: "MUHURTA_SHIFT_WINDOW", deltaDays: 60 });
    expect(store.getState().muhurtaWindow.startDateIso).toBe("2027-02-27");

    store.dispatch({ type: "MUHURTA_SHIFT_WINDOW", deltaDays: 3650 });
    expect(store.getState().muhurtaWindow.isAtMaxBound).toBe(true);
    expect(store.getState().muhurtaWindow.endDateIso).toBe("2031-12-28");
    expect(store.getState().muhurtaWindow.clampedMax).toBe(true);

    store.dispatch({ type: "MUHURTA_RESET_WINDOW" });
    expect(store.getState().muhurtaWindow.startDateIso).toBe("2026-12-29");
    expect(store.getState().muhurtaWindow.isAtMinBound).toBe(true);
  });
});

describe("Phase 8.13 Muhurta Scan header UI, disabled bounds & EN/KN/HI isolation", () => {
  it("renders DD/MM/YYYY range, 5-year horizon notice, 44px buttons, and disabled states at lower and upper bounds", () => {
    const minWin = createMuhurtaWindow("2026-12-29");
    const minHtml = renderToStaticMarkup(
      <MilanAndMuhurtaBench
        language="en" pair={null} batchRankings={[]} muhurtaEvent="Marriage" allowRikta={false}
        slots={[]} metrics={null} markers={[]} anchorDateIso="2026-12-29" muhurtaWindow={minWin}
        onEventChange={vi.fn()} onToggleRikta={vi.fn()} onSelectCandidate={vi.fn()}
      />,
    );
    expect(minHtml).toContain("29/12/2026 – 26/02/2027");
    expect(minHtml).toContain("28/12/2031");
    expect(minHtml).toContain("Previous 60 Days");
    expect(minHtml).toContain("Next 60 Days");
    expect(minHtml).toContain("Next Year");
    expect(minHtml).toMatch(/data-window-btn="prev-60"[^>]*disabled=""/);
    expect(minHtml).not.toMatch(/data-window-btn="next-60"[^>]*disabled=""/);
    expect(minHtml).not.toMatch(/data-window-btn="next-year"[^>]*disabled=""/);
    expect(minHtml).toContain("ty-touch-target");
    expect(minHtml).toContain("ty-numeric");

    const maxWin = shiftMuhurtaNextYear(createMuhurtaWindow("2026-12-29", "2031-06-01"));
    const maxHtml = renderToStaticMarkup(
      <MilanAndMuhurtaBench
        language="en" pair={null} batchRankings={[]} muhurtaEvent="Marriage" allowRikta={false}
        slots={[]} metrics={null} markers={[]} anchorDateIso="2026-12-29" muhurtaWindow={maxWin}
        onEventChange={vi.fn()} onToggleRikta={vi.fn()} onSelectCandidate={vi.fn()}
      />,
    );
    expect(maxHtml).toContain("30/10/2031 – 28/12/2031");
    expect(maxHtml).not.toMatch(/data-window-btn="prev-60"[^>]*disabled=""/);
    expect(maxHtml).toMatch(/data-window-btn="next-60"[^>]*disabled=""/);
    expect(maxHtml).toMatch(/data-window-btn="next-year"[^>]*disabled=""/);
    expect(maxHtml).toContain("Clamped at 5-year maximum horizon (28/12/2031).");
  });

  it("renders Muhurta window controls strictly in EN, KN, and HI with zero mixed-language leakage", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);

    const newKeys = [
      "panchangam.prev60Days",
      "panchangam.next60Days",
      "panchangam.nextYear",
      "panchangam.windowRangeLabel",
      "panchangam.horizonLimit",
      "panchangam.atMinBound",
      "panchangam.atMaxBound",
      "panchangam.windowNavAria",
    ];
    for (const lang of ["kn", "hi"] as const) {
      for (const key of newKeys) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
      }
    }

    const win = createMuhurtaWindow("2026-12-29");
    for (const [lang, scriptRe] of [["kn", KANNADA_RE], ["hi", DEVANAGARI_RE]] as const) {
      const html = renderToStaticMarkup(
        <MilanAndMuhurtaBench
          language={lang} pair={null} batchRankings={[]} muhurtaEvent="Marriage" allowRikta={false}
          slots={[]} metrics={null} markers={[]} anchorDateIso="2026-12-29" muhurtaWindow={win}
          onEventChange={vi.fn()} onToggleRikta={vi.fn()} onSelectCandidate={vi.fn()}
        />,
      );
      expect(html).toContain("29/12/2026 – 26/02/2027");
      expect(html).toContain("28/12/2031");
      expect(html).toMatch(scriptRe);
      expect(html).not.toContain("Previous 60 Days");
      expect(html).not.toContain("Next 60 Days");
      expect(html).not.toContain("Next Year");
      expect(html).not.toContain("5-year maximum horizon");
      expect(html).not.toContain("At baseline start date");
    }
  });

  it("enforces strict LOC ceilings and zero type escapes across Phase 8.13 modules", () => {
    const limits: ReadonlyArray<readonly [string, string, number]> = [
      ["muhurtaWindow.ts", muhurtaWinSrc, 180],
      ["consultationStore.ts", storeSrc, 250],
      ["MilanAndMuhurtaBench.tsx", milanBenchSrc, 150],
    ];
    for (const [name, src, maxLoc] of limits) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name}: ${loc} > ${maxLoc}`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} contains type escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
