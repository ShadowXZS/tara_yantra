/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import enDict from "../i18n/en.json";
import hiDict from "../i18n/hi.json";
import knDict from "../i18n/kn.json";
import { flattenTranslationKeys, getRelationLabel, translate } from "../i18n/i18n";
import { HouseholdPriorityBands } from "../components/kutumba/HouseholdPriorityBands";
import { HouseMeshInspector } from "../components/kutumba/HouseMeshInspector";
import { KutumbaAshtakavarga } from "../components/kutumba/KutumbaAshtakavarga";
import { KutumbaInsights } from "../components/kutumba/KutumbaInsights";
import { StackedFamilyCharts, reduceExpandedIds, type StackedFamilyChartEntry } from "../components/kutumba/StackedFamilyCharts";
import { OnboardingForm } from "../components/OnboardingForm";
import { CandidateForm } from "../components/milan/CandidateForm";
import { KutumbaPage } from "../pages/KutumbaPage";
import { computeMemberChart, createBlankClientProfile, deriveHouseMesh, deriveMemberKundalis, type KutumbaMemberRecord } from "../state/consultationStore";
import type { ChartOutput, Language } from "../types/contracts";
import stackedSrc from "../components/kutumba/StackedFamilyCharts.tsx?raw";
import bandsSrc from "../components/kutumba/HouseholdPriorityBands.tsx?raw";
import avSrc from "../components/kutumba/KutumbaAshtakavarga.tsx?raw";
import stripSrc from "../components/kutumba/HouseholdKundaliStrip.tsx?raw";
import meshSrc from "../components/kutumba/HouseMeshInspector.tsx?raw";
import insightsSrc from "../components/kutumba/KutumbaInsights.tsx?raw";
import pageSrc from "../pages/KutumbaPage.tsx?raw";
import obSrc from "../components/OnboardingForm.tsx?raw";
import candSrc from "../components/milan/CandidateForm.tsx?raw";
import { loadWasmForTest } from "./loadWasmForTest";

await loadWasmForTest();

const ALLOWED_LATIN = new Set(["PDF", "JSON", "WhatsApp", "DD", "MM", "YYYY"]);
const KANNADA_RE = /[\u0C80-\u0CFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const noop = () => undefined;

const mkMember = (id: string, role: KutumbaMemberRecord["role"], name: string, dob: string, tob = "08:30:00", tobUnknown = false): KutumbaMemberRecord => ({
  memberId: id, name, role, birthDateIso: dob, tobUnknown,
  birthTimeLocal: tobUnknown ? "" : tob, placeLabel: "Bengaluru, Karnataka, India",
  latitudeDeg: 12.9716, longitudeDeg: 77.5946, timezoneOffsetMinutes: 330,
  fallbackNakshatra: "Rohini", fallbackRashi: "Taurus",
});

const PRIMARY_REC = mkMember("primary", "Father", "Arjun Rao", "1990-05-15", "07:15:00");
const FULL_FAMILY: readonly KutumbaMemberRecord[] = [
  mkMember("f1", "Father", "Ramesh Rao", "1962-03-10"),
  mkMember("m1", "Mother", "Lakshmi Rao", "1964-02-12", "", true),
  mkMember("w1", "Wife", "Priya Nair", "1992-08-04"),
  mkMember("h1", "Husband", "Rohan Menon", "1989-11-05"),
  mkMember("so1", "Son", "Arav Rao", "2018-04-12"),
  mkMember("da1", "Daughter", "Diya Rao", "2020-09-22"),
  mkMember("si1", "Sister", "Kavya Rao", "1995-07-19"),
];

const PRIMARY_CHART = computeMemberChart(PRIMARY_REC, "en", "Lahiri") as ChartOutput;
const CHARTS_BY_ID: Readonly<Record<string, ChartOutput>> = Object.fromEntries(
  FULL_FAMILY.filter((m) => !m.tobUnknown).map((m) => [m.memberId, computeMemberChart(m, "en", "Lahiri") as ChartOutput]),
);
const KUNDALIS = deriveMemberKundalis(FULL_FAMILY, CHARTS_BY_ID, "2027-01-15");
const STACKED_ENTRIES: readonly StackedFamilyChartEntry[] = KUNDALIS.map((k) => ({
  id: k.memberId, name: k.name, roleLabel: getRelationLabel(k.role, "en"), birthDateIso: k.birthDateIso,
  tobUnknown: k.tobUnknown, moonSignIndex: k.moonSignIndex, moonNakshatra: k.moonNakshatra, moonPada: k.moonPada,
  lagnaSignIndex: k.lagnaSignIndex, activeMd: k.activeMd, activeAd: k.activeAd, chart: CHARTS_BY_ID[k.memberId],
}));
const MESH_PAIRS = deriveHouseMesh(PRIMARY_REC, FULL_FAMILY, "2027-01-15", PRIMARY_CHART, CHARTS_BY_ID);

describe("Family Reading Overhaul: Place of Birth width constraint", () => {
  it("constrains Place of Birth input to City, State, Country cleanly across Kutumba, Onboarding, and Candidate forms", () => {
    const ktHtml = renderToStaticMarkup(
      <KutumbaPage members={[]} edges={[]} cursorDateIso="2027-01-15" playback="PAUSED" stepUnit="month" onAddMember={noop} onDeleteMember={noop} onCursorChange={noop} onStep={noop} onUnitChange={noop} onTogglePlayback={noop} onJumpBoundary={noop} />,
    );
    expect(ktHtml).toContain('data-place-field="true"');
    expect(ktHtml).toContain('placeholder="City, State, Country"');
    expect(ktHtml).toContain("max-width:460px");
    expect(ktHtml).toContain("ty-touch-target");

    const obHtml = renderToStaticMarkup(
      <OnboardingForm profile={createBlankClientProfile()} language="en" onChange={noop} onSubmit={noop} />,
    );
    expect(obHtml).toContain('placeholder="City, State, Country"');
    expect(obHtml).toContain("max-width:460px");

    const cfHtml = renderToStaticMarkup(<CandidateForm language="en" onAdd={noop} />);
    expect(cfHtml).toContain('placeholder="City, State, Country"');
    expect(cfHtml).toContain("max-width:460px");
  });
});

describe("Family Reading Overhaul: BAV + SAV Ashtakavarga", () => {
  it("exposes all 7 BAV rows and SAV totals with tabular-nums, and guards TOB-unknown sign-only columns", () => {
    const knownHtml = renderToStaticMarkup(
      <KutumbaAshtakavarga entries={[{ id: "primary", name: "Arjun Rao", roleLabel: "Active Client", tobUnknown: false, chart: PRIMARY_CHART }, ...STACKED_ENTRIES]} language="en" />,
    );
    expect(knownHtml).toContain('data-kutumba-av="true"');
    expect(knownHtml).toContain('data-status="SUCCESS"');
    expect(knownHtml).toContain("ty-numeric");
    for (const graha of ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]) {
      expect(knownHtml).toContain(`data-bav-row="${graha}"`);
    }
    expect(knownHtml).toContain('data-sav-row="true"');
    expect(knownHtml).toContain("337");

    const unkHtml = renderToStaticMarkup(
      <KutumbaAshtakavarga entries={[{ id: "m1", name: "Lakshmi Rao", roleLabel: "Mother", tobUnknown: true, chart: PRIMARY_CHART }]} language="en" />,
    );
    expect(unkHtml).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(unkHtml).not.toContain('data-house-col="1"');
    expect(unkHtml).toContain(">S1<");
  });
});

describe("Family Reading Overhaul: Stacked multi-chart view & Expand All / Collapse All", () => {
  it("supports Expand All / Collapse All and per-chart toggles deterministically", () => {
    const allIds = STACKED_ENTRIES.map((e) => e.id);
    expect(reduceExpandedIds([], { type: "expand_all", ids: allIds })).toEqual(allIds);
    expect(reduceExpandedIds(allIds, { type: "collapse_all" })).toEqual([]);
    expect(reduceExpandedIds(["f1"], { type: "toggle", id: "w1" })).toEqual(["f1", "w1"]);
    expect(reduceExpandedIds(["f1", "w1"], { type: "toggle", id: "f1" })).toEqual(["w1"]);
  });

  it("renders all 7 immediate-family roles respecting South/North and Natal/Gochara without fabricating TOB-unknown Lagna", () => {
    const expandedHtml = renderToStaticMarkup(
      <StackedFamilyCharts entries={STACKED_ENTRIES} cursorDateIso="2027-01-15" language="en" chartLayout="north" chartMode="gochara" defaultExpandedIds={STACKED_ENTRIES.map((e) => e.id)} />,
    );
    for (const role of ["Father", "Mother", "Wife", "Husband", "Son", "Daughter", "Sister"]) {
      expect(expandedHtml).toContain(`data-role-label="${role}"`);
    }
    expect(expandedHtml).toContain("Expand All");
    expect(expandedHtml).toContain("Collapse All");
    expect(expandedHtml).toContain('data-chart-layout="north"');
    expect(expandedHtml).toContain('data-chart-mode="gochara"');
    expect(expandedHtml).toContain("15/01/2027");
    expect(expandedHtml).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(expandedHtml).toContain("North Indian");
    expect(expandedHtml).toContain("<svg");

    const momOnlyHtml = renderToStaticMarkup(
      <StackedFamilyCharts entries={STACKED_ENTRIES.filter((e) => e.id === "m1")} cursorDateIso="2027-01-15" language="en" defaultExpandedIds={["m1"]} />,
    );
    expect(momOnlyHtml).toContain("Rashi / Nakshatra Only (TOB Unknown)");
    expect(momOnlyHtml).not.toContain("<svg");
  });
});

describe("Family Reading Overhaul: Exact role labels, tiered bands & no empty bidirectional card", () => {
  it("replaces generic Member / Client · Member labels with actual names and exact roles", () => {
    const meshHtml = renderToStaticMarkup(
      <HouseMeshInspector pairs={MESH_PAIRS} clientName="Arjun Rao" cursorDateIso="2027-01-15" language="en" />,
    );
    expect(meshHtml).toContain("Arjun Rao → Ramesh Rao (Father)");
    expect(meshHtml).toContain("Ramesh Rao (Father) → Arjun Rao");
    expect(meshHtml).not.toContain("Client → Member");
    expect(meshHtml).not.toContain("Member → Client");
    expect(meshHtml).not.toContain("Client · Member");
    expect(meshHtml).not.toContain("Member · Client");
    expect(meshHtml).not.toContain("Member Lagna unknown");
  });

  it("renders tiered priority bands, strips AI/Custom Prefix cards, and hides empty Bidirectional Impact when members exist", () => {
    const bandsHtml = renderToStaticMarkup(<HouseholdPriorityBands pairs={MESH_PAIRS} clientName="Arjun Rao" language="en" />);
    expect(bandsHtml).toContain('data-priority-band="tight-orbs"');
    expect(bandsHtml).toContain('data-priority-band="house-overlays"');
    expect(bandsHtml).toContain('data-priority-band="parashari-drishti"');
    expect(bandsHtml).toContain("Tight Orbs ≤5°");
    expect(bandsHtml).toContain("Key House Overlays");
    expect(bandsHtml).toContain("Parashari Drishti");
    expect(bandsHtml).not.toContain("ty-hm-ce-grid");

    // Single family member: bidirectional member-pair array is empty -> MUST hide empty Bidirectional Impact card.
    const oneMemberHtml = renderToStaticMarkup(
      <KutumbaInsights members={[FULL_FAMILY[0]!]} primaryName="Arjun Rao" primaryChart={PRIMARY_CHART} memberChartsById={CHARTS_BY_ID} cursorDateIso="2027-01-15" language="en" />,
    );
    expect(oneMemberHtml).not.toContain("Bidirectional Impact (A ↔ B)");
    expect(oneMemberHtml).not.toContain("Add two or more family members");
    expect(oneMemberHtml).not.toContain("ty-ai-card");
    expect(oneMemberHtml).not.toContain("Custom Prefix");
    expect(oneMemberHtml).toContain("Tight Orbs ≤5°");
    expect(oneMemberHtml).toContain("Key House Overlays");
    expect(oneMemberHtml).toContain("Parashari Drishti");

    const fullPageHtml = renderToStaticMarkup(
      <KutumbaPage members={FULL_FAMILY} edges={[]} primaryName="Arjun Rao" primaryChart={PRIMARY_CHART} memberChartsById={CHARTS_BY_ID} cursorDateIso="2027-01-15" playback="PAUSED" stepUnit="month" onAddMember={noop} onDeleteMember={noop} onCursorChange={noop} onStep={noop} onUnitChange={noop} onTogglePlayback={noop} onJumpBoundary={noop} />,
    );
    expect(fullPageHtml).toContain('data-stacked-family-charts="true"');
    expect(fullPageHtml).toContain('data-kutumba-av="true"');
    expect(fullPageHtml).toContain('data-priority-bands="true"');
    expect(fullPageHtml).not.toContain("Client → Member");
    expect(fullPageHtml).not.toContain("Member → Client");
    expect(fullPageHtml).not.toContain("ty-ai-card");
    expect(fullPageHtml).not.toContain("Custom Prefix");
    expect(fullPageHtml).toContain("Arjun Rao → Ramesh Rao (Father)");
    expect(fullPageHtml).toContain("Husband");
    expect(fullPageHtml).toContain("Sister");
  });
});

describe("Family Reading Overhaul: i18n parity & static invariants", () => {
  it("preserves 100% EN/KN/HI key parity with zero Latin/cross-script leaks", () => {
    const enKeys = flattenTranslationKeys(enDict).sort();
    expect(flattenTranslationKeys(knDict).sort()).toEqual(enKeys);
    expect(flattenTranslationKeys(hiDict).sort()).toEqual(enKeys);
    for (const [lang, scriptRe] of [["kn", KANNADA_RE], ["hi", DEVANAGARI_RE]] as const) {
      for (const key of enKeys) {
        const val = translate(key, lang).replace(/\{\{[^}]+\}\}/g, "");
        const leaks = (val.match(/[A-Za-z]+/g) ?? []).filter((w) => !ALLOWED_LATIN.has(w));
        expect(leaks, `${lang}.${key} leaked: ${leaks.join(", ")}`).toEqual([]);
        expect(lang === "kn" ? DEVANAGARI_RE.test(val) : KANNADA_RE.test(val), `${lang}.${key} cross-script`).toBe(false);
      }
      const html = renderToStaticMarkup(
        <StackedFamilyCharts entries={STACKED_ENTRIES.slice(0, 2)} cursorDateIso="2027-01-15" language={lang as Language} />,
      );
      expect(html).toMatch(scriptRe);
    }
  });

  it("enforces LOC ceilings, zero raw hex, zero fetch(), and zero any", () => {
    const checks: ReadonlyArray<readonly [string, string, number]> = [
      ["StackedFamilyCharts.tsx", stackedSrc, 150],
      ["HouseholdPriorityBands.tsx", bandsSrc, 150],
      ["KutumbaAshtakavarga.tsx", avSrc, 120],
      ["HouseholdKundaliStrip.tsx", stripSrc, 150],
      ["HouseMeshInspector.tsx", meshSrc, 150],
      ["KutumbaInsights.tsx", insightsSrc, 150],
      ["KutumbaPage.tsx", pageSrc, 150],
      ["OnboardingForm.tsx", obSrc, 150],
      ["CandidateForm.tsx", candSrc, 150],
    ];
    for (const [name, src, maxLoc] of checks) {
      const loc = src.trimEnd().split("\n").length;
      expect(loc, `${name}: ${loc} > ${maxLoc}`).toBeLessThanOrEqual(maxLoc);
      expect(src, `${name} raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${name} fetch`).not.toMatch(/\bfetch\s*\(/);
      expect(src, `${name} any`).not.toMatch(/:\s*any\b|\bas\s+any\b|<any>|@ts-ignore/);
    }
  });
});
