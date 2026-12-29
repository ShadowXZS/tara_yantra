/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import candidateFormSrc from "../components/milan/CandidateForm.tsx?raw";
import dossierSrc from "../components/milan/CompatibilityDossier.tsx?raw";
import milanPageSrc from "../pages/MilanPage.tsx?raw";
import {
  CandidateForm,
  applyGeoToCandidateDraft,
  buildCandidateFromDraft,
  createEmptyCandidateDraft,
  parseCsvCandidates,
} from "../components/milan/CandidateForm";
import {
  ASHTAKOOTA_MEANINGS,
  CompatibilityDossier,
  RAJJU_BODY_PARTS,
} from "../components/milan/CompatibilityDossier";
import {
  MilanPage,
  scoreMilanCandidate,
  type MilanCandidate,
} from "../pages/MilanPage";
import type { GeocodingResult } from "../data/geocoder";
import { to24HourTime } from "../utils/timeFormat";

const PRIMARY: MilanCandidate = {
  id: "p-84c",
  name: "Aarav Kulkarni",
  gender: "Male",
  birthDateIso: "1991-06-18",
  birthTimeLocal: "06:45:00",
  placeLabel: "Bengaluru, Karnataka",
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330,
  moonSignIndex: 2,
  moonNakshatraIndex: 4,
  moonPada: 3,
  marsHouse: 9,
};

const CANDIDATE_CLEAR: MilanCandidate = {
  id: "c-clear",
  name: "Meera Nair",
  gender: "Female",
  birthDateIso: "1994-03-11",
  birthTimeLocal: "09:15:00",
  placeLabel: "Mysuru, Karnataka",
  latitudeDeg: 12.2958,
  longitudeDeg: 76.6394,
  timezoneOffsetMinutes: 330,
  moonSignIndex: 7,
  moonNakshatraIndex: 16,
  moonPada: 2,
  marsHouse: 5,
};

const CANDIDATE_RAJJU_VEDHA: MilanCandidate = {
  id: "c-crit",
  name: "Divya Joshi",
  gender: "Female",
  birthDateIso: "1994-11-22",
  birthTimeLocal: "21:30:00",
  placeLabel: "Hubballi, Karnataka",
  latitudeDeg: 15.3647,
  longitudeDeg: 75.124,
  timezoneOffsetMinutes: 330,
  moonSignIndex: 2,
  moonNakshatraIndex: 13,
  moonPada: 1,
  marsHouse: 12,
};

const SAMPLE_GEO: GeocodingResult = {
  id: "online-123",
  name: "Mysuru",
  region: "Karnataka",
  country: "India",
  latitudeDeg: 12.2958,
  longitudeDeg: 76.6394,
  timezoneOffsetMinutes: 330,
  tzLabel: "UTC+05:30",
  historicalRule: "IST (standard)",
  source: "online",
};

const ASHTAKOOTA_NAMES = [
  "Varna",
  "Vashya",
  "Tara",
  "Yoni",
  "Graha Maitri",
  "Gana",
  "Bhakoot",
  "Nadi",
] as const;

const DASHAKOOTA_NAMES = [
  "Dina",
  "Gana",
  "Mahendra",
  "Stree Deergha",
  "Yoni",
  "Rashi",
  "Rashyadhipati",
  "Vasya",
  "Rajju",
  "Vedha",
] as const;

describe("Phase 8.4c CandidateForm: live geocoder, Lat/Long/TZ auto-fill, AM/PM TOB & collapsible CSV", () => {
  it("renders live Place of Birth lookup, AM/PM toggle, HH:MM:SS inputs, and collapsed CSV drawer by default", () => {
    const html = renderToStaticMarkup(<CandidateForm onAdd={vi.fn()} />);
    expect(html).toContain("Place of Birth");
    expect(html).toContain('aria-autocomplete="list"');
    expect(html).toContain("Lookup");
    expect(html).toContain("Offline");
    expect(html).toContain("Latitude");
    expect(html).toContain("Longitude");
    expect(html).toContain("TZ Offset (min)");
    expect(html).toContain('aria-label="AM or PM"');
    expect(html).toContain(">AM<");
    expect(html).toContain(">PM<");
    expect(html).toContain("ty-numeric");
    expect(html).toContain("ty-touch-target");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Bulk CSV Import");
    expect(html).not.toContain("Import CSV Batch");
  });

  it("renders CSV bulk importer controls when drawer is expanded", () => {
    const html = renderToStaticMarkup(
      <CandidateForm onAdd={vi.fn()} onImportBatch={vi.fn()} defaultCsvOpen />,
    );
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("Import CSV Batch");
    expect(html).toContain('aria-label="Batch CSV candidates"');
  });

  it("auto-fills Lat/Long/TZ on geocoded city selection and converts AM/PM TOB accurately", () => {
    const base = {
      ...createEmptyCandidateDraft(),
      name: "Meera Nair",
      gender: "Female" as const,
      dob: "1994-03-11",
      hh: "09",
      mm: "30",
      ss: "15",
      meridiem: "PM" as const,
    };
    const filled = applyGeoToCandidateDraft(base, SAMPLE_GEO);
    expect(filled.placeLabel).toBe("Mysuru, Karnataka");
    expect(filled.latitudeDeg).toBe(12.2958);
    expect(filled.longitudeDeg).toBe(76.6394);
    expect(filled.timezoneOffsetMinutes).toBe(330);
    expect(filled.locationSource).toBe("online");

    const built = buildCandidateFromDraft(filled);
    expect(built).not.toBeNull();
    expect(built?.birthTimeLocal).toBe(to24HourTime("09", "30", "15", "PM"));
    expect(built?.birthTimeLocal).toBe("21:30:15");
    expect(built?.latitudeDeg).toBe(12.2958);
    expect(built?.longitudeDeg).toBe(76.6394);
    expect(built?.timezoneOffsetMinutes).toBe(330);

    const csvRows = parseCsvCandidates("Name,Gender,DOB,Place,TOB\nAnanya,Female,1995-04-20,Mysuru,08:15:00");
    expect(csvRows).toHaveLength(1);
    expect(csvRows[0]?.placeLabel).toContain("Mysuru");
    expect(csvRows[0]?.birthTimeLocal).toBe("08:15:00");
  });

  it("wires CandidateForm to geocoder.ts and timeFormat.ts with offline fallback", () => {
    expect(candidateFormSrc).toContain("data/geocoder");
    expect(candidateFormSrc).toContain("geocodePlaceWithStatus");
    expect(candidateFormSrc).toContain("lookupOfflineLocations");
    expect(candidateFormSrc).toContain("utils/timeFormat");
    expect(candidateFormSrc).toContain("to24HourTime");
  });
});

const escHtml = (text: string): string => text.replaceAll("&", "&amp;");

describe("Phase 8.4c CompatibilityDossier: hero cards, 8-row Ashtakoota & 2-col Dashakoota", () => {
  it("renders hero verdict cards, 8-row Ashtakoota matrix with progress bars, Parihara & meanings", () => {
    const crit = scoreMilanCandidate(PRIMARY, CANDIDATE_RAJJU_VEDHA, 1);
    const html = renderToStaticMarkup(<CompatibilityDossier match={crit} onClose={vi.fn()} />);

    expect(html).toContain("Kuja Dosha");
    expect(html).toContain("Papa Samya");
    expect(html).toContain("Dasha Sandhi");
    expect(html).toContain('data-ashtakoota-matrix="true"');
    const rowCount = (html.match(/data-koota-row="/g) ?? []).length;
    expect(rowCount).toBe(8);
    for (const name of ASHTAKOOTA_NAMES) {
      expect(html).toContain(name);
      expect(html).toContain(escHtml(ASHTAKOOTA_MEANINGS[name] ?? ""));
    }
    expect(html).toContain('role="progressbar"');
    expect(html).toContain("Parihara");
    expect(html).toContain("ty-numeric");
    expect(html).toContain("ty-touch-target");
  });

  it("renders 2-column Dashakoota grid spotlighting Rajju (body part, pass/fail, severity) and Vedha", () => {
    const crit = scoreMilanCandidate(PRIMARY, CANDIDATE_RAJJU_VEDHA, 1);
    const html = renderToStaticMarkup(<CompatibilityDossier match={crit} onClose={vi.fn()} />);

    expect(html).toContain('data-dashakoota-grid="true"');
    for (const name of DASHAKOOTA_NAMES) {
      expect(html).toContain(name);
    }
    expect(html).toContain('data-spotlight="rajju"');
    expect(html).toContain('data-spotlight="vedha"');
    expect(html).toContain("Shiro");
    expect(html).toContain(escHtml(RAJJU_BODY_PARTS.Shiro ?? ""));
    expect(html).toContain("Critical");
    expect(html).toContain("Fail");
    expect(html).toContain("Pass");
  });
});

describe("Phase 8.4c MilanPage: 2-column layout, score rings/bars, Online/Offline & Copy JSON", () => {
  it("renders 2-column consultation layout with ranked leaderboard rings/bars and Inspect dossier", () => {
    const html = renderToStaticMarkup(
      <MilanPage
        primary={PRIMARY}
        initialCandidates={[CANDIDATE_CLEAR, CANDIDATE_RAJJU_VEDHA]}
        initialInspectId="c-crit"
      />,
    );
    expect(html).toContain('data-milan-layout="two-column"');
    expect(html).toContain('data-score-ring="true"');
    expect(html).toContain('data-score-bar="true"');
    expect(html).toContain("Offline");
    expect(html).toContain("Copy JSON");
    expect(html).toContain("Inspect");
    expect(html).toContain("Delete");
    expect(html).toContain("Compatibility Dossier");
    expect(html).toContain("Bulk CSV Import");
    expect(html).toContain('data-ashtakoota-matrix="true"');
    expect(html).toContain('data-dashakoota-grid="true"');
    expect(html).toContain("Shiro");
    expect(html).toContain(escHtml(RAJJU_BODY_PARTS.Shiro ?? ""));
  });

  it("shows editorial empty-selection prompt when no candidate is inspected", () => {
    const html = renderToStaticMarkup(
      <MilanPage primary={PRIMARY} initialCandidates={[CANDIDATE_CLEAR]} />,
    );
    expect(html).toContain('data-milan-layout="two-column"');
    expect(html).toContain("Select a candidate to inspect");
    expect(html).not.toContain('data-ashtakoota-matrix="true"');
  });
});

describe("Phase 8.4c Static Invariants: <= 150 LOC, zero raw hex, zero Arrow/DuckDB", () => {
  it("enforces <= 150 LOC, zero raw hex colors, zero fetch/any, and zero Apache Arrow/DuckDB", () => {
    const files: ReadonlyArray<readonly [string, string]> = [
      ["CandidateForm.tsx", candidateFormSrc],
      ["CompatibilityDossier.tsx", dossierSrc],
      ["MilanPage.tsx", milanPageSrc],
    ];
    for (const [name, src] of files) {
      const lines = src.trimEnd().split("\n").length;
      expect(lines, `${name} exceeds 150 LOC (${lines})`).toBeLessThanOrEqual(150);
      expect(src, `${name} contains raw hex color`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} contains fetch()`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} contains any escape`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
      expect(src.toLowerCase(), `${name} references arrow`).not.toContain("arrow");
      expect(src.toLowerCase(), `${name} references duckdb`).not.toContain("duckdb");
    }
  });
});
