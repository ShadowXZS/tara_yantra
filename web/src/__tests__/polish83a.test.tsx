/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import chromeSrc from "../components/ConsultationChrome.tsx?raw";
import onboardingSrc from "../components/OnboardingForm.tsx?raw";
import timelineSrc from "../components/GocharaDashaTimeline.tsx?raw";
import geocoderSrc from "../data/geocoder.ts?raw";
import timeTravelSrc from "../state/timeTravel.ts?raw";
import { ConsultationChrome } from "../components/ConsultationChrome";
import { GocharaDashaTimeline, computeActiveDashaLabel, computeLiveGocharaSnapshot } from "../components/GocharaDashaTimeline";
import { OnboardingForm } from "../components/OnboardingForm";
import { buildManualLocation, geocodePlace, geocodePlaceWithStatus } from "../data/geocoder";
import { createBlankClientProfile } from "../state/consultationStore";
import {
  MAX_TIME_TRAVEL_DATE,
  createInitialTimeTravelState,
  jumpToBoundary,
  resolveBoundaryJump,
  setPlayback,
} from "../state/timeTravel";

describe("Phase 8.3a Geocoder: online suggestions, privacy, timeout & offline fallback", () => {
  it("queries only public place text and populates city, coordinates, and DST/historical TZ offset", async () => {
    let seenUrl = "";
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      seenUrl = String(input);
      return new Response(
        JSON.stringify({
          results: [
            {
              id: 5128581,
              name: "New York",
              admin1: "New York",
              country: "United States",
              latitude: 40.7143,
              longitude: -74.006,
              timezone: "America/New_York",
            },
          ],
        }),
        { status: 200 },
      );
    });

    const outcome = await geocodePlaceWithStatus("New York", "1995-07-15", "09:30:00", mockFetch);
    expect(outcome.status).toBe("online");
    expect(outcome.results[0]?.latitudeDeg).toBe(40.7143);
    expect(outcome.results[0]?.longitudeDeg).toBe(-74.006);
    expect(outcome.results[0]?.timezoneOffsetMinutes).toBe(-240); // EDT DST in July
    expect(seenUrl).toContain("name=New%20York");
    expect(seenUrl).not.toContain("1995-07-15");
    expect(seenUrl).not.toContain("09:30:00");
    expect(seenUrl).not.toContain("key=");
  });

  it("aborts timed-out online requests and falls back cleanly to bundled offline locations", async () => {
    const slowFetch = vi.fn(
      (_url: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Timed out", "AbortError"));
          });
        }),
    );

    const outcome = await geocodePlaceWithStatus("Bengaluru", "1943-06-15", "10:00:00", slowFetch, {
      timeoutMs: 25,
    });
    expect(outcome.status).toBe("timeout");
    expect(outcome.results[0]?.source).toBe("offline");
    expect(outcome.results[0]?.name).toBe("Bengaluru");
    expect(outcome.results[0]?.timezoneOffsetMinutes).toBe(390);
    expect(outcome.notice).toContain("offline");
  });

  it("falls back cleanly on network errors and preserves manual override editing", async () => {
    const failingFetch = vi.fn(async () => {
      throw new Error("Offline");
    });
    const list = await geocodePlace("Mysuru", "1990-08-15", "07:20:00", failingFetch);
    expect(list[0]?.source).toBe("offline");
    expect(list[0]?.name).toBe("Mysuru");

    const manual = buildManualLocation("Custom Town", 13.0827, 80.2707, 330);
    expect(manual.source).toBe("manual");
    expect(manual.latitudeDeg).toBe(13.0827);
    expect(manual.timezoneOffsetMinutes).toBe(330);
  });
});

describe("Phase 8.3a ConsultationChrome: no Reduce motion button or Drik Ganita subtitle", () => {
  it("renders /logo.svg + Tara Yantra title without Reduce motion button or subtitle badge", () => {
    const html = renderToStaticMarkup(
      <ConsultationChrome
        ayanamsha="Lahiri"
        language="en"
        reduceMotion="no-preference"
        onReduceMotionChange={vi.fn()}
      />,
    );
    expect(html).toContain('<img src="/logo.svg"');
    expect(html).toContain("Tara Yantra");
    expect(html).not.toContain("Reduce motion");
    expect(html).not.toContain("Resume motion");
    expect(html).not.toContain("Drik Ganita");
    expect(html).toContain("prefers-reduced-motion: reduce");
    expect(html).toContain("@media print");
  });
});

describe("Phase 8.3a OnboardingForm: live place lookup & manual coordinate inputs", () => {
  it("exposes accessible autocomplete lookup and manual lat/lon/TZ fields", () => {
    const html = renderToStaticMarkup(
      <OnboardingForm
        profile={createBlankClientProfile()}
        language="en"
        onChange={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    expect(html).toContain("Place of Birth");
    expect(html).toContain('aria-autocomplete="list"');
    expect(html).toContain("Latitude");
    expect(html).toContain("Longitude");
    expect(html).toContain("TZ Offset (min)");
    expect(html).toContain("ty-touch-target");
    expect(html).toContain("ty-numeric");
    expect(html).not.toContain("Reduce motion");
  });
});

describe("Phase 8.3a timeTravel: exact Saturn/Jupiter/Dasha jumps & 2040-12-31 boundary", () => {
  it("jumps to exact Saturn sign ingress, station, and Sade Sati transitions while pausing playback", () => {
    const playing = setPlayback(createInitialTimeTravelState("2026-01-01"), "PLAYING");
    const firstStation = resolveBoundaryJump(playing, "SATURN_SHIFT");
    expect(firstStation.status).toBe("FOUND");
    if (firstStation.status === "FOUND") {
      expect(firstStation.event.dateIso).toBe("2026-07-27");
      expect(firstStation.event.label).toContain("Retrograde");
      expect(firstStation.state.playback).toBe("PAUSED");
    }

    const beforeAries = setPlayback(createInitialTimeTravelState("2027-01-01"), "PLAYING");
    // Moon at 10 deg Aries -> Saturn entering Aries is Peak Sade Sati
    const sadeSati = resolveBoundaryJump(beforeAries, "SATURN_SHIFT", { moonLongitudeDeg: 10 });
    expect(sadeSati.status).toBe("FOUND");
    if (sadeSati.status === "FOUND") {
      expect(sadeSati.event.dateIso).toBe("2027-06-03");
      expect(sadeSati.event.label).toContain("Aries");
      expect(sadeSati.event.label).toContain("Sade Sati");
      expect(sadeSati.state.playback).toBe("PAUSED");
    }
  });

  it("jumps to exact Jupiter station and sign ingress transitions", () => {
    const start = setPlayback(createInitialTimeTravelState("2026-01-01"), "PLAYING");
    const station = resolveBoundaryJump(start, "JUPITER_SHIFT");
    expect(station.status).toBe("FOUND");
    if (station.status === "FOUND") {
      expect(station.event.dateIso).toBe("2026-03-12");
      expect(station.event.label).toContain("Direct");
      expect(station.state.playback).toBe("PAUSED");
    }

    const afterDirect = createInitialTimeTravelState("2026-03-12");
    const ingress = resolveBoundaryJump(afterDirect, "JUPITER_SHIFT");
    expect(ingress.status).toBe("FOUND");
    if (ingress.status === "FOUND") {
      expect(ingress.event.dateIso).toBe("2026-06-02");
      expect(ingress.event.label).toContain("Cancer");
    }
  });

  it("computes exact Vimshottari MD/AD/PD Dasha boundary forward from cursor up to 2040-12-31", () => {
    const start = setPlayback(createInitialTimeTravelState("2026-01-01"), "PLAYING");
    const res = resolveBoundaryJump(start, "FAMILY_DASHA_CHANGE", {
      birthDateIso: "1990-08-15",
      moonLongitudeDeg: 62.0,
    });
    expect(res.status).toBe("FOUND");
    if (res.status === "FOUND") {
      expect(res.event.dateIso > "2026-01-01").toBe(true);
      expect(res.event.dateIso <= MAX_TIME_TRAVEL_DATE).toBe(true);
      expect(res.state.playback).toBe("PAUSED");
      const beforeLabel = computeActiveDashaLabel("1990-08-15", 62.0, "2026-01-01");
      const afterLabel = computeActiveDashaLabel("1990-08-15", 62.0, res.event.dateIso);
      expect(afterLabel).not.toBe(beforeLabel);
    }
  });

  it("pauses playback and returns explicit boundary notice when no shift exists before 2040-12-31", () => {
    const lateSaturn = setPlayback(createInitialTimeTravelState("2040-06-07"), "PLAYING");
    const satRes = resolveBoundaryJump(lateSaturn, "SATURN_SHIFT");
    expect(satRes.status).toBe("NO_TRANSITION_BEFORE_MAX");
    expect(satRes.state.playback).toBe("PAUSED");
    expect(satRes.state.cursorDateIso).toBe("2040-06-07");
    if (satRes.status === "NO_TRANSITION_BEFORE_MAX") {
      expect(satRes.message).toContain("2040-12-31");
      expect(satRes.maxDateIso).toBe("2040-12-31");
    }

    const lateJupiter = setPlayback(createInitialTimeTravelState("2040-12-04"), "PLAYING");
    const jupRes = resolveBoundaryJump(lateJupiter, "JUPITER_SHIFT");
    expect(jupRes.status).toBe("NO_TRANSITION_BEFORE_MAX");
    expect(jupRes.state.playback).toBe("PAUSED");

    const endDasha = setPlayback(createInitialTimeTravelState("2040-12-31"), "PLAYING");
    const dashaRes = resolveBoundaryJump(endDasha, "FAMILY_DASHA_CHANGE", {
      birthDateIso: "1990-08-15",
      moonLongitudeDeg: 62.0,
    });
    expect(dashaRes.status).toBe("NO_TRANSITION_BEFORE_MAX");
    expect(dashaRes.state.playback).toBe("PAUSED");

    const jumped = jumpToBoundary(lateSaturn, "SATURN_SHIFT", []);
    expect(jumped.playback).toBe("PAUSED");
    expect(jumped.boundaryNotice).toContain("2040-12-31");
  });
});

describe("Phase 8.3a GocharaDashaTimeline: exact snapshot, boundary notice & LOC ceilings", () => {
  it("reflects exact Lahiri sign/motion shifts on transition dates and shows boundary notice", () => {
    expect(computeLiveGocharaSnapshot("2027-06-02").saturn).toContain("Pisces");
    expect(computeLiveGocharaSnapshot("2027-06-03").saturn).toContain("Aries");
    expect(computeLiveGocharaSnapshot("2026-07-27").saturn).toContain("Rx");
    expect(computeLiveGocharaSnapshot("2026-06-01").jupiter).toContain("Gemini");
    expect(computeLiveGocharaSnapshot("2026-06-02").jupiter).toContain("Cancer");

    const html = renderToStaticMarkup(
      <GocharaDashaTimeline
        cursorDateIso="2040-06-10"
        playback="PAUSED"
        stepUnit="month"
        birthDateIso="1990-08-15"
        moonLongitudeDeg={62.0}
        boundaryNotice="No Saturn shift occurs before 2040-12-31."
        onCursorChange={vi.fn()}
        onStep={vi.fn()}
        onUnitChange={vi.fn()}
        onTogglePlayback={vi.fn()}
        onJumpBoundary={vi.fn()}
      />,
    );
    expect(html).toContain("Next Saturn Shift");
    expect(html).toContain("Next Jupiter Shift");
    expect(html).toContain("Next Dasha Change");
    expect(html).toContain("No Saturn shift occurs before 2040-12-31.");
  });

  it("enforces strict LOC ceilings (<= 150 UI, <= 250 data/state) and zero raw hex in UI", () => {
    const uiFiles: ReadonlyArray<readonly [string, string]> = [
      ["ConsultationChrome.tsx", chromeSrc],
      ["OnboardingForm.tsx", onboardingSrc],
      ["GocharaDashaTimeline.tsx", timelineSrc],
    ];
    for (const [name, src] of uiFiles) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} exceeds 150 LOC (${lines})`).toBeLessThanOrEqual(150);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
    expect(geocoderSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(250);
    expect(timeTravelSrc.trimEnd().split("\n").length).toBeLessThanOrEqual(250);
  });
});
