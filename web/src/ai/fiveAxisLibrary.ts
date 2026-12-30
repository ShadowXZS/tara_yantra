/**
 * Deterministic Five-Axis Diverse Synthesis Library (zero random selection).
 * Axes: (1) Shastric Systems, (2) Life Domains, (3) Chart-Driven Conditions,
 * (4) Dual Audience Clarity + Safe Remedies, (5) Module & Horizon Scope.
 */
import { getNakshatraName, getRashiName, translate } from "../i18n/i18n";
import type { ChartOutput, GrahaId, Language, RemedyGuardrailEntry } from "../types/contracts";
import { formatDDMMYYYY, getLocalTodayIso } from "../utils/dateFormat";

export const SHASTRIC_SYSTEMS = ["Parashari", "KP", "Jaimini", "DashaGochara", "NumerologyLoShu"] as const;
export type ShastricSystem = (typeof SHASTRIC_SYSTEMS)[number];

export const LIFE_DOMAINS = [
  "decisionExecution",
  "workCraftAuthority",
  "financesRiskBuffers",
  "familyRelationships",
  "mentalBandwidthRecovery",
] as const;
export type LifeDomainId = (typeof LIFE_DOMAINS)[number];

export const MODULE_SCOPES = [
  "kundali",
  "milan",
  "kutumba",
  "numerology",
  "panchang",
  "ai_summaries",
  "vault_pdf",
] as const;
export type FiveAxisModuleScope = (typeof MODULE_SCOPES)[number];

export const HORIZON_SCOPES = ["current", "upcoming_10yr"] as const;
export type FiveAxisHorizonScope = (typeof HORIZON_SCOPES)[number];

export interface FiveAxisInput {
  readonly module: FiveAxisModuleScope;
  readonly horizon: FiveAxisHorizonScope;
  readonly language: Language;
  readonly chart?: ChartOutput | null;
  readonly cursorDateIso?: string;
  readonly activeDasha?: string;
  readonly sadeSatiPhase?: string;
  readonly mulank?: number;
  readonly bhagyank?: number;
  readonly missingDigits?: readonly number[];
  readonly householdMemberCount?: number;
}

export interface FiveAxisConditions {
  readonly lagnaSignIndex: number | null;
  readonly lagnaLabel: string;
  readonly moonSignIndex: number | null;
  readonly moonLabel: string;
  readonly moonNakshatraIndex: number | null;
  readonly moonNakshatraLabel: string;
  readonly moonPada: number | null;
  readonly houseLords: Readonly<Record<number, GrahaId>>;
  readonly exaltedGrahas: readonly GrahaId[];
  readonly debilitatedGrahas: readonly GrahaId[];
  readonly retrogradeGrahas: readonly GrahaId[];
  readonly tightConjunctions: readonly string[];
  readonly riskGrahas: readonly RemedyGuardrailEntry[];
  readonly activeDasha: string;
  readonly sadeSatiPhase: string;
  readonly numerologyNote: string;
}

export interface FiveAxisDomainGuidance {
  readonly domain: LifeDomainId;
  readonly title: string;
  readonly systems: readonly ShastricSystem[];
  readonly conditionSummary: string;
  readonly technical: string;
  readonly plainLanguage: string;
  readonly remedyHabit: string;
  readonly safeGuardrail: string;
}

export interface FiveAxisLibraryEntry {
  readonly signatureKey: string;
  readonly module: FiveAxisModuleScope;
  readonly horizon: FiveAxisHorizonScope;
  readonly language: Language;
  readonly systems: readonly ShastricSystem[];
  readonly conditions: FiveAxisConditions;
  readonly domains: readonly FiveAxisDomainGuidance[];
  readonly horizonSummary: string;
}

const SIGN_LORDS: readonly GrahaId[] = [
  "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
  "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
];
const EXALT_SIGN: Readonly<Partial<Record<GrahaId, number>>> = { Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6 };
const DEBIL_SIGN: Readonly<Partial<Record<GrahaId, number>>> = { Sun: 6, Moon: 7, Mars: 3, Mercury: 11, Jupiter: 9, Venus: 5, Saturn: 0 };

const DOMAIN_META: Readonly<Record<LifeDomainId, { readonly title: string; readonly houses: readonly [number, number]; readonly systems: readonly ShastricSystem[]; readonly plainFocus: string }>> = {
  decisionExecution: { title: "Decision & Execution Style", houses: [1, 3], systems: ["Parashari", "Jaimini", "NumerologyLoShu"], plainFocus: "pacing choices, initiative, and follow-through" },
  workCraftAuthority: { title: "Work, Craft & Authority", houses: [10, 6], systems: ["Parashari", "KP", "DashaGochara"], plainFocus: "career craft, responsibility, and steady reputation" },
  financesRiskBuffers: { title: "Finances, Risk & Buffers", houses: [2, 11], systems: ["Parashari", "KP", "DashaGochara"], plainFocus: "cashflow steadiness, savings cushions, and avoiding excess leverage" },
  familyRelationships: { title: "Family & Relationships", houses: [4, 7], systems: ["Parashari", "Jaimini", "NumerologyLoShu"], plainFocus: "home harmony, mutual listening, and shared expectations" },
  mentalBandwidthRecovery: { title: "Mental Bandwidth & Recovery", houses: [12, 8], systems: ["DashaGochara", "Jaimini", "NumerologyLoShu"], plainFocus: "sleep quality, emotional resets, and manageable workload" },
};

const norm360 = (deg: number): number => ((deg % 360) + 360) % 360;
const circularDiff = (a: number, b: number): number => {
  const d = Math.abs(norm360(a) - norm360(b));
  return Math.min(d, 360 - d);
};

function computeHouseLords(lagnaIdx: number | null): Readonly<Record<number, GrahaId>> {
  const out: Record<number, GrahaId> = {};
  const base = lagnaIdx ?? 0;
  for (let h = 1; h <= 12; h += 1) {
    out[h] = SIGN_LORDS[(base + h - 1) % 12] ?? "Mars";
  }
  return out;
}

function extractConjunctions(chart: ChartOutput): readonly string[] {
  const pairs: string[] = [];
  const gs = chart.grahas;
  for (let i = 0; i < gs.length; i += 1) {
    for (let j = i + 1; j < gs.length; j += 1) {
      const a = gs[i];
      const b = gs[j];
      if (!a || !b) continue;
      const orb = circularDiff(a.longitudeDeg, b.longitudeDeg);
      if (orb <= 5.0) pairs.push(`${a.graha}+${b.graha} (${orb.toFixed(1)}°)`);
    }
  }
  return pairs;
}

function extractConditions(input: FiveAxisInput): FiveAxisConditions {
  const ch = input.chart;
  const lagnaIdx = ch && !ch.input.birthTimeApproximate ? Math.floor(norm360(ch.ascendantDeg) / 30) : null;
  const moon = ch?.grahas.find((g) => g.graha === "Moon");
  const moonIdx = moon ? moon.signIndex % 12 : null;
  const nakIdx = moon ? moon.nakshatraIndex : null;
  const exalted = ch ? ch.grahas.filter((g) => EXALT_SIGN[g.graha] === g.signIndex).map((g) => g.graha) : [];
  const debilitated = ch ? ch.grahas.filter((g) => DEBIL_SIGN[g.graha] === g.signIndex).map((g) => g.graha) : [];
  const retro = ch ? ch.grahas.filter((g) => g.isRetrograde).map((g) => g.graha) : [];
  const riskGrahas = ch ? ch.remedyGuardrails.filter((r) => r.classification === "Maraka" || r.classification === "Badhaka" || r.classification === "FunctionalMalefic") : [];
  const numParts = [
    input.mulank !== undefined ? `Mulank ${input.mulank}` : "",
    input.bhagyank !== undefined ? `Bhagyank ${input.bhagyank}` : "",
    input.missingDigits?.length ? `Missing [${input.missingDigits.join(",")}]` : "",
  ].filter(Boolean);
  return {
    lagnaSignIndex: lagnaIdx,
    lagnaLabel: lagnaIdx !== null ? getRashiName(lagnaIdx, input.language) : translate("ui.memberKundaliFallback", input.language),
    moonSignIndex: moonIdx,
    moonLabel: moonIdx !== null ? getRashiName(moonIdx, input.language) : "-",
    moonNakshatraIndex: nakIdx,
    moonNakshatraLabel: nakIdx !== null ? getNakshatraName(nakIdx, input.language) : "-",
    moonPada: moon ? moon.pada : null,
    houseLords: computeHouseLords(lagnaIdx),
    exaltedGrahas: exalted,
    debilitatedGrahas: debilitated,
    retrogradeGrahas: retro,
    tightConjunctions: ch ? extractConjunctions(ch) : [],
    riskGrahas,
    activeDasha: input.activeDasha?.trim() || "Baseline",
    sadeSatiPhase: input.sadeSatiPhase?.trim() || "Clear",
    numerologyNote: numParts.join(" · ") || "Balanced",
  };
}

function buildSafeRemedy(domain: LifeDomainId, cond: FiveAxisConditions, lang: Language, missingDigits: readonly number[]): string {
  const firstMiss = missingDigits[0];
  const chip = firstMiss !== undefined && firstMiss >= 1 && firstMiss <= 9
    ? `${translate(`numerology.remedyChips.${firstMiss}.a`, lang)} / ${translate(`numerology.remedyChips.${firstMiss}.b`, lang)}`
    : "Steady Morning Routine / Mindful Service";
  const risky = cond.riskGrahas.map((r) => `${r.graha} (${r.classification})`).join(", ");
  const habitMap: Record<LifeDomainId, string> = {
    decisionExecution: "Write top 3 priorities before noon; review before acting.",
    workCraftAuthority: "Protect focused deep-work blocks and document decisions clearly.",
    financesRiskBuffers: "Maintain an emergency reserve and pause leveraged bets during retrograde shifts.",
    familyRelationships: "Keep predictable weekly check-ins and calm speech during Saturn phases.",
    mentalBandwidthRecovery: "Anchor consistent sleep hours and quiet screen-free wind-downs.",
  };
  return risky
    ? `Non-invasive habit: ${habitMap[domain]} Support: ${chip}. Avoid strengthening gemstones for ${risky}.`
    : `Non-invasive habit: ${habitMap[domain]} Support: ${chip}.`;
}

function buildDomainEntry(domain: LifeDomainId, cond: FiveAxisConditions, input: FiveAxisInput): FiveAxisDomainGuidance {
  const meta = DOMAIN_META[domain];
  const [h1, h2] = meta.houses;
  const lord1 = cond.houseLords[h1] ?? "Mars";
  const lord2 = cond.houseLords[h2] ?? "Venus";
  const conjNote = cond.tightConjunctions.length > 0 ? cond.tightConjunctions.slice(0, 2).join(", ") : "no tight <=5° conjunction";
  const retroNote = cond.retrogradeGrahas.length > 0 ? `Rx: ${cond.retrogradeGrahas.join(", ")}` : "direct baseline";
  const dignity = cond.exaltedGrahas.length > 0 ? `Exalted: ${cond.exaltedGrahas.join("/")}` : cond.debilitatedGrahas.length > 0 ? `Debilitation review: ${cond.debilitatedGrahas.join("/")}` : "mixed dignity";
  const conditionSummary = `H${h1}(${lord1})/H${h2}(${lord2}) · ${dignity} · ${retroNote} · ${conjNote}`;
  const technical = `[${meta.systems.join("+")}] Lagna ${cond.lagnaLabel}, Moon ${cond.moonLabel} (${cond.moonNakshatraLabel}${cond.moonPada ? ` P${cond.moonPada}` : ""}). Active ${cond.activeDasha}; Saturn phase: ${cond.sadeSatiPhase}; ${conditionSummary}.`;
  const plainLanguage = `Focus on ${meta.plainFocus}. Current timing (${cond.activeDasha}) and ${cond.numerologyNote} shape how steady routines deliver results.`;
  const safeGuardrail = cond.riskGrahas.length > 0
    ? `Functional-benefic-safe: avoid gemstone amplification for ${cond.riskGrahas.map((r) => r.graha).join(", ")}; prefer non-invasive discipline and charity.`
    : "Functional-benefic-safe: non-invasive lifestyle, charity, and mantra practices preferred.";
  return {
    domain, title: meta.title, systems: meta.systems, conditionSummary, technical, plainLanguage,
    remedyHabit: buildSafeRemedy(domain, cond, input.language, input.missingDigits ?? []),
    safeGuardrail,
  };
}

function buildHorizonSummary(input: FiveAxisInput, cond: FiveAxisConditions, dateRef: string): string {
  const displayDate = formatDDMMYYYY(dateRef);
  if (input.horizon === "upcoming_10yr") {
    return `10-year horizon from ${displayDate} (${input.module}): tracks upcoming Saturn/Jupiter shifts, MD/AD/PD boundaries, and Sade Sati (${cond.sadeSatiPhase}) pacing across ${input.householdMemberCount ?? 1} chart(s).`;
  }
  return `Current window at ${displayDate} (${input.module}): active ${cond.activeDasha} under Saturn phase (${cond.sadeSatiPhase}) with Moon in ${cond.moonLabel} (${cond.moonNakshatraLabel}).`;
}

/** Builds a deterministic, chart-conditioned Five-Axis synthesis object with zero randomness. */
export function buildFiveAxisLibrary(input: FiveAxisInput): FiveAxisLibraryEntry {
  const cond = extractConditions(input);
  const dateRef = input.cursorDateIso?.trim() || getLocalTodayIso();
  const sigKey = [
    input.module, input.horizon, input.language,
    cond.lagnaSignIndex ?? "fb", cond.moonSignIndex ?? "na",
    cond.moonNakshatraIndex ?? "na", cond.moonPada ?? "na",
    cond.activeDasha, dateRef,
  ].join("|");
  return {
    signatureKey: sigKey,
    module: input.module,
    horizon: input.horizon,
    language: input.language,
    systems: SHASTRIC_SYSTEMS,
    conditions: cond,
    domains: LIFE_DOMAINS.map((domain) => buildDomainEntry(domain, cond, input)),
    horizonSummary: buildHorizonSummary(input, cond, dateRef),
  };
}

/** Formats a Five-Axis entry into compact, deterministic prompt context text. */
export function formatFiveAxisContext(entry: FiveAxisLibraryEntry): string {
  const lines = [
    `Scope: ${entry.module} | Horizon: ${entry.horizon} | Lang: ${entry.language}`,
    `Systems: ${entry.systems.join(", ")}`,
    entry.horizonSummary,
    ...entry.domains.map((d) => `- ${d.title}: ${d.technical} | Plain: ${d.plainLanguage} | Remedy: ${d.remedyHabit} | Guardrail: ${d.safeGuardrail}`),
  ];
  return lines.join("\n");
}
