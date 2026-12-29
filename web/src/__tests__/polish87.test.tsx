/// <reference types="vite/client" />
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { readTextForTest } from "./loadWasmForTest";
const motionCss = await readTextForTest("../styles/motion.css");
import en from "../i18n/en.json";
import hi from "../i18n/hi.json";
import kn from "../i18n/kn.json";
import { discoverAvailableModels, generateLlmInsight, validateLlmConfig } from "../ai/llmClient";
import { AiInsightCard } from "../components/ai/AiInsightCard";
import { KutumbaInsights } from "../components/kutumba/KutumbaInsights";
import { NorthIndianChart } from "../components/NorthIndianChart";
import { SingleChartView } from "../components/SingleChartView";
import { SouthIndianChart, getChartEventFlags } from "../components/SouthIndianChart";
import { NumerologyPage } from "../pages/NumerologyPage";
import { PrintReportSheet } from "../print/PrintReportSheet";
import { buildPdfDocument, chartToPdfLines, resolvePdfAiSummaryText } from "../print/pdfExport";
import {
  createConsultationStore,
  createInitialConsultationState,
  loadPersistedCustomRemedy,
  savePersistedCustomRemedy,
} from "../state/consultationStore";
import type { ChartOutput, GrahaId, GrahaPosition } from "../types/contracts";
import { PrashnaAndRectifyBench } from "../workbenches/PrashnaAndRectifyBench";
import { VaultAndByokPanel } from "../workbenches/VaultAndByokPanel";

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  };
}

function graha(id: GrahaId, signIndex: number, degInSign: number, houseNumber: number, isRetrograde = false): GrahaPosition {
  const lon = signIndex * 30 + degInSign;
  return {
    graha: id, longitudeDeg: lon, signIndex, degreeInSign: degInSign,
    nakshatraIndex: Math.floor(lon / (360 / 27)), pada: (Math.floor(lon / (360 / 108)) % 4) + 1,
    houseNumber, speedDegPerDay: isRetrograde ? -0.5 : 0.9, isRetrograde, isCombust: false,
  };
}

function makeTestChart(): ChartOutput {
  return {
    chartId: "test-87",
    input: {
      clientId: "Asha Rao", birthDateIso: "1994-05-14", birthTimeLocal: "08:30:00",
      timezoneOffsetMinutes: 330, latitudeDeg: 12.9716, longitudeDeg: 77.5946,
      placeLabel: "Bengaluru", birthTimeApproximate: false,
      ayanamsha: "Lahiri", nodeMode: "MeanNode", houseSystem: "WholeSign",
      backend: "Moshier", language: "en",
    },
    badge: { backend: "Moshier", ayanamsha: "Lahiri", nodeMode: "MeanNode", houseSystem: "WholeSign", ephemerisVersion: "0.4.1", computedAtIso: "2026-12-29T00:00:00.000Z", birthTimeApproximate: false },
    julianDayUt: 2449486.625,
    ayanamshaDeg: 23.77,
    ascendantDeg: 15,
    houses: Array.from({ length: 12 }, (_, i) => ({ houseNumber: i + 1, longitudeDeg: i * 30, signIndex: i })),
    vargas: [],
    grahas: [
      graha("Sun", 0, 12, 1, false),
      graha("Moon", 1, 10, 2, false),
      graha("Mercury", 1, 13, 2, false),
      graha("Mars", 2, 14, 3, true),
      graha("Jupiter", 3, 1.2, 4, false),
      graha("Venus", 5, 16, 6, false),
      graha("Saturn", 6, 18, 7, false),
      graha("Rahu", 7, 15, 8, true),
      graha("Ketu", 1, 15, 2, true),
    ],
    sandhiAlerts: [{ graha: "Jupiter", boundaryKind: "Rashi", degreeInSign: 1.2, orbDegrees: 1.2, severity: "Warning" }],
    nodeMotionFlags: [{ graha: "Rahu", isDirect: false, speedDegPerDay: -0.05, mode: "MeanNode" }, { graha: "Ketu", isDirect: false, speedDegPerDay: -0.05, mode: "MeanNode" }],
    remedyGuardrails: [],
  };
}

function mockJsonFetch(body: unknown, status = 200): typeof fetch {
  return vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) as unknown as typeof fetch;
}

function flattenKeys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => flattenKeys(v, prefix ? `${prefix}.${k}` : k));
}

describe("Phase 8.7 — Dynamic BYOK Discovery without Model Pickers", () => {
  it("discovers allowed text model from Gemini /v1beta/models without hardcoded stale names", async () => {
    const fetchFn = mockJsonFetch({
      models: [
        { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] },
        { name: "models/gemini-future-alpha", supportedGenerationMethods: ["generateContent"] },
      ],
    });
    const res = await discoverAvailableModels({ provider: "gemini", apiKey: "k-test" }, fetchFn);
    expect(res.source).toBe("discovered");
    expect(res.selectedModel).toBe("gemini-future-alpha");
    expect((fetchFn as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toContain("/v1beta/models");
    const val = await validateLlmConfig({ provider: "gemini", apiKey: "k-test" }, fetchFn);
    expect(val.status).toBe("SUCCESS");
    if (val.status === "SUCCESS") expect(val.data.modelId).toBe("gemini-future-alpha");
  });

  it("discovers allowed chat model from OpenAI/OpenRouter /v1/models and filters non-text models", async () => {
    const oaFetch = mockJsonFetch({
      data: [{ id: "whisper-large" }, { id: "text-embedding-3-small" }, { id: "nova-chat-99" }],
    });
    const oaVal = await validateLlmConfig({ provider: "openai", apiKey: "sk-test" }, oaFetch);
    expect(oaVal.status).toBe("SUCCESS");
    if (oaVal.status === "SUCCESS") expect(oaVal.data.modelId).toBe("nova-chat-99");
    expect((oaFetch as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toContain("/v1/models");

    const orFetch = mockJsonFetch({ data: [{ id: "dall-e-4" }, { id: "acme/reasoning-v3" }] });
    const orRes = await discoverAvailableModels({ provider: "openrouter", apiKey: "or-test" }, orFetch);
    expect(orRes.source).toBe("discovered");
    expect(orRes.selectedModel).toBe("acme/reasoning-v3");
    expect((orFetch as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toContain("/v1/models");
  });

  it("discovers local model from Ollama /api/tags and fails cleanly when discovery returns no allowed model", async () => {
    const olFetch = mockJsonFetch({ models: [{ name: "custom-local:7b" }] });
    const olVal = await validateLlmConfig({ provider: "ollama", endpointUrl: "http://localhost:11434" }, olFetch);
    expect(olVal.status).toBe("SUCCESS");
    if (olVal.status === "SUCCESS") expect(olVal.data.modelId).toBe("custom-local:7b");
    expect((olFetch as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toContain("/api/tags");

    const failFetch = mockJsonFetch({ models: [] }, 200);
    const bad = await generateLlmInsight({ config: { provider: "gemini", apiKey: "k-bad" }, userPrompt: "Hi" }, failFetch);
    expect(bad.status).toBe("FAILURE");
  });

  it("keeps VaultAndByokPanel minimal with zero manual model picker dropdowns or toggles", () => {
    const html = renderToStaticMarkup(
      <VaultAndByokPanel
        clients={[]} searchQuery="" offlineSummary="Ready" byokProvider="Gemini" byokMaskedKey="••••9999"
        byokState={{ status: "IDLE" }} onSearchChange={() => undefined} onSaveClient={() => undefined}
        onResolveDuplicate={() => undefined} onSaveSnapshot={() => undefined} onRestoreSnapshot={() => undefined}
        onExportFile={() => undefined} onImportFile={() => undefined} onCopyPrompt={() => undefined}
        onSaveByok={() => undefined} onClearByok={() => undefined}
      />,
    );
    expect(html).toContain("Validate &amp; Save");
    expect(html).toContain("Clear Key");
    expect(html).not.toContain('aria-label="BYOK model"');
    expect(html).not.toContain("Model-Agnostic (Auto)");
    expect(html).not.toContain("Auto-Detect");
  });

  it("localizes AiInsightCard blue Update AI Summary and unconfigured prompt in EN/KN/HI", () => {
    const knUnconf = renderToStaticMarkup(
      <AiInsightCard configured={false} language="kn" state={{ status: "IDLE" }} onOpenSettings={() => undefined} />,
    );
    expect(knUnconf).toContain(kn.ai.unconfiguredBody);
    expect(knUnconf).not.toContain("API key not configured");

    const hiConf = renderToStaticMarkup(
      <AiInsightCard configured language="hi" state={{ status: "IDLE" }} onOpenSettings={() => undefined} onGenerate={() => undefined} />,
    );
    expect(hiConf).toContain(hi.ai.updateSummary);
    expect(hiConf).toContain("ty-ai-btn-primary");
  });
});

describe("Phase 8.7 — Event-Only Kundali Animation Parity (North & South)", () => {
  it("matches event-only edge-lighting flags identically across North and South charts", () => {
    const chart = makeTestChart();
    const north = renderToStaticMarkup(
      <NorthIndianChart chart={chart} language="en" selectedHouseNumber={1} timelineShiftHouses={[9]} onSelectHouse={() => undefined} />,
    );
    const south = renderToStaticMarkup(
      <SouthIndianChart chart={chart} language="en" selectedHouseNumber={1} timelineShiftHouses={[9]} onSelectHouse={() => undefined} />,
    );
    for (const h of [1, 2, 3, 4, 5, 9]) {
      const nMatch = north.match(new RegExp(`data-house="${h}"[^>]*data-edge-light="([^"]+)"`));
      const sMatch = south.match(new RegExp(`data-house="${h}"[^>]*data-edge-light="([^"]+)"`));
      expect(nMatch?.[1]).toBeTruthy();
      expect(nMatch?.[1]).toBe(sMatch?.[1]);
    }
    // Calm empty House 5 must have NO edge light.
    expect(north).toMatch(/data-house="5"[^>]*data-edge-light="none"/);
    expect(south).toMatch(/data-house="5"[^>]*data-edge-light="none"/);
    // Timeline-shifted House 9 must pulse with timeline-shift event.
    expect(north).toMatch(/data-house="9"[^>]*data-event-types="[^"]*timeline-shift[^"]*"/);
    expect(south).toMatch(/data-house="9"[^>]*data-event-types="[^"]*timeline-shift[^"]*"/);
    // Exaltation alone in unselected House 1 must NOT trigger pulse.
    const h1Flags = getChartEventFlags(chart.grahas.filter((g) => g.houseNumber === 1), chart, false, false);
    expect(h1Flags.edgeLight).toBe("none");
    expect(h1Flags.eventTypes).toEqual([]);
    // SingleChartView does not use unmotivated mount animation classes.
    const scv = renderToStaticMarkup(
      <SingleChartView chart={chart} language="en" layout="south" selectedHouseNumber={1} onLayoutChange={() => undefined} onSelectHouse={() => undefined} />,
    );
    expect(scv).not.toContain("ty-view-enter");
    expect(scv).not.toContain("ty-tab-panel");
  });

  it("disables all chart edge-lighting animations in @media print", () => {
    const css = motionCss;
    const printIdx = css.indexOf("@media print");
    expect(printIdx).toBeGreaterThan(-1);
    const printBlock = css.slice(printIdx);
    expect(printBlock).toContain(".ty-edge-beam");
    expect(printBlock).toContain(".ty-edge-pulse-shift");
    expect(printBlock).toContain(".ty-edge-pulse-station");
    expect(printBlock).toContain("animation: none !important");
    expect(css).not.toContain("ty-cue-pulse");
  });
});

describe("Phase 8.7 — Capitalized Remedies, Strict i18n & PDF AI Omission", () => {
  it("uses identical Title Case remedies inside existing cards in Numerology and Kutumba", () => {
    // 1990-01-01 misses 2, 3, 4, 5, 6, 7, 8 — covers all requested Title Case chips.
    const numHtml = renderToStaticMarkup(
      <NumerologyPage fullName="Asha" gender="Female" birthDateIso="1990-01-01" cursorDateIso="2026-12-29" familyMembers={[]} language="en" />,
    );
    const kutHtml = renderToStaticMarkup(
      <KutumbaInsights
        members={[{ memberId: "m1", name: "Rao", role: "Father", birthDateIso: "1990-01-01", tobUnknown: false, birthTimeLocal: "09:00:00", placeLabel: "Mysuru", latitudeDeg: 12.29, longitudeDeg: 76.63, fallbackNakshatra: "Rohini", fallbackRashi: "Taurus" }]}
        cursorDateIso="2026-12-29" primaryBirthDateIso="1990-01-01" language="en"
      />,
    );
    for (const label of ["Silver Accent", "Lunar Calm", "Wood Element", "Guru Study", "Yellow Quartz", "Center Placement", "Structured Savings", "Earth Tone"]) {
      expect(numHtml).toContain(label);
      expect(kutHtml).toContain(label);
    }
    // Remedies remain inside the Lo Shu card (no extra split card aria-label).
    expect(numHtml).not.toContain("Missing Number Remedies Card");
  });

  it("maintains 100% EN/KN/HI key parity and omits unconfigured AI Summary completely in PDFs", () => {
    const enKeys = flattenKeys(en).sort();
    expect(flattenKeys(kn).sort()).toEqual(enKeys);
    expect(flattenKeys(hi).sort()).toEqual(enKeys);

    const chart = makeTestChart();
    const lh = { clinicName: "Clinic", titleQualifications: "", phoneWhatsapp: "", addressCity: "Bengaluru", emblem: "om" as const, logoPath: "/logo.svg" as const, updatedAtIso: "" };
    const unconfSheet = renderToStaticMarkup(
      <PrintReportSheet preset="single_kundali" language="en" title="Asha" letterhead={lh} showLetterhead={false} verificationUrl="https://tarayantra.local" chart={chart} aiConfigured={false} aiSummary={null} />,
    );
    expect(unconfSheet).not.toContain('data-section="pdf-ai-summary"');
    expect(unconfSheet).not.toContain("API key not configured");

    const confSheet = renderToStaticMarkup(
      <PrintReportSheet preset="single_kundali" language="en" title="Asha" letterhead={lh} showLetterhead={false} verificationUrl="https://tarayantra.local" chart={chart} aiConfigured aiSummary="Jupiter supports House 9." />,
    );
    expect(confSheet).toContain('data-section="pdf-ai-summary"');
    expect(confSheet).toContain("Jupiter supports House 9.");

    expect(resolvePdfAiSummaryText(null, false)).toBe("");
    const lines = chartToPdfLines(chart, "Summary", "en", null, "single_kundali", false);
    expect(lines.some((l) => l.includes("API key not configured") || l.includes("AI Summary:"))).toBe(false);
    const pdfBytes = buildPdfDocument({ title: "Asha", subtitle: "Kundali", language: "en", lines: ["DOB: 14/05/1994"], aiConfigured: false, aiSummary: null });
    const pdfText = new TextDecoder().decode(pdfBytes);
    expect(pdfText).not.toContain("API key not configured");
    expect(pdfText).not.toContain("AI Summary:");
  });
});

describe("Phase 8.7 — Custom Astrologer Remedy & Non-Blocking Guardrail", () => {
  it("renders localized custom remedy section with non-blocking Lagna/Maraka/Badhaka advisory", () => {
    const html = renderToStaticMarkup(
      <PrashnaAndRectifyBench
        language="en" horaryScheme="Kp249" horarySeed={108} queryHouse={7} significatorFilter="all"
        arudhaSignLabel="Pisces" applyingAspect="Itthasala" rpFlags={[]} rectifyScanMs={null}
        rectifyOffsetSec={0} candidates={[]} selectedGraha="Mars" remedyClass="Maraka" housesRuled={[2, 7]}
        requestedRemedyKind="StrengtheningRatna" customRemedyNote="Light ghee lamp on Tuesdays."
        onHoraryChange={() => undefined} onFilterChange={() => undefined} onNudge={() => undefined}
        onRunBacktest={() => undefined} onRemedyChange={() => undefined}
        onSaveCustomRemedy={() => undefined} onClearCustomRemedy={() => undefined}
      />,
    );
    expect(html).toContain(en.remedy.customTitle);
    expect(html).toContain(en.remedy.saveButton);
    expect(html).toContain(en.remedy.clearButton);
    expect(html).toContain("Light ghee lamp on Tuesdays.");
    expect(html).toContain('data-advisory="non-blocking"');
    expect(html).toContain("Maraka");

    const knHtml = renderToStaticMarkup(
      <PrashnaAndRectifyBench
        language="kn" horaryScheme="Kp249" horarySeed={108} queryHouse={7} significatorFilter="all"
        arudhaSignLabel="Pisces" applyingAspect="Itthasala" rpFlags={[]} rectifyScanMs={null}
        rectifyOffsetSec={0} candidates={[]} selectedGraha="Saturn" remedyClass="Badhaka" housesRuled={[11]}
        requestedRemedyKind="Daana" customRemedyNote=""
        onHoraryChange={() => undefined} onFilterChange={() => undefined} onNudge={() => undefined}
        onRunBacktest={() => undefined} onRemedyChange={() => undefined}
      />,
    );
    expect(knHtml).toContain(kn.remedy.customTitle);
    expect(knHtml).toContain(kn.remedy.saveButton);
  });

  it("persists custom remedy per profile and includes it in PDF only when non-empty", () => {
    const storage = makeMemoryStorage();
    const store = createConsultationStore(createInitialConsultationState("2026-12-29"), storage);
    store.setCustomRemedyNote("Offer yellow flowers on Thursdays.");
    expect(store.getState().customRemedyNote).toBe("Offer yellow flowers on Thursdays.");
    expect(loadPersistedCustomRemedy(storage, store.getState().primaryProfileId)).toBe("Offer yellow flowers on Thursdays.");

    savePersistedCustomRemedy("other-profile", "Other note", storage);
    expect(loadPersistedCustomRemedy(storage, "default")).toBe("Offer yellow flowers on Thursdays.");

    const lh = { clinicName: "Clinic", titleQualifications: "", phoneWhatsapp: "", addressCity: "Bengaluru", emblem: "om" as const, logoPath: "/logo.svg" as const, updatedAtIso: "" };
    const withRemedy = renderToStaticMarkup(
      <PrintReportSheet preset="single_kundali" language="en" title="Asha" letterhead={lh} showLetterhead={false} verificationUrl="https://tarayantra.local" customRemedyNote="Offer yellow flowers on Thursdays." />,
    );
    expect(withRemedy).toContain('data-section="pdf-custom-remedy"');
    expect(withRemedy).toContain("Offer yellow flowers on Thursdays.");

    store.clearCustomRemedyNote();
    expect(store.getState().customRemedyNote).toBe("");
    const withoutRemedy = renderToStaticMarkup(
      <PrintReportSheet preset="single_kundali" language="en" title="Asha" letterhead={lh} showLetterhead={false} verificationUrl="https://tarayantra.local" customRemedyNote="" storage={storage} />,
    );
    expect(withoutRemedy).not.toContain('data-section="pdf-custom-remedy"');
  });
});
