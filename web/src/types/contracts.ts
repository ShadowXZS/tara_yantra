/**
 * Canonical, zero-dependency TypeScript mirror of `crates/jyotish-core/src/contracts.rs`.
 *
 * Wire convention:
 * - Rust structs use `#[serde(rename_all = "camelCase")]`.
 * - Rust `Option<T>` uses `skip_serializing_if = "Option::is_none"`, matching `?: T`
 *   under `exactOptionalPropertyTypes: true`.
 * - Zero React, DOM, storage, or network imports are permitted in this module.
 */

/** Strict 6-value immediate family cap. Step/alternate flags use `alternateNote`. */
export type ImmediateRelation =
  | "Father"
  | "Mother"
  | "Son"
  | "Daughter"
  | "Wife"
  | "Sister";

export const IMMEDIATE_RELATIONS: readonly ImmediateRelation[] = [
  "Father",
  "Mother",
  "Son",
  "Daughter",
  "Wife",
  "Sister",
] as const;

/** Supported sidereal ayanamsha systems. */
export type Ayanamsha = "Lahiri" | "Kp" | "Raman";

/** Lunar node calculation mode (mean vs. true osculating node). */
export type NodeMode = "MeanNode" | "TrueNode";

/** Supported Bhava / house cusp division systems. */
export type HouseSystem = "WholeSign" | "Sripati" | "Placidus";

/**
 * Ephemeris calculation backend.
 * `Moshier` is stateless default; `Se1Memory` reads user-selected in-memory `.se1` buffers.
 */
export type EphemerisBackend = "Moshier" | "Se1Memory";

/** Supported consultation languages (matches Rust `Language` lowercase serde tag). */
export type Language = "en" | "kn" | "hi";

/** Canonical Shodashavarga divisional chart identifiers (`D1` through `D60`). */
export type VargaId =
  | "D1"
  | "D2"
  | "D3"
  | "D4"
  | "D7"
  | "D9"
  | "D10"
  | "D12"
  | "D16"
  | "D20"
  | "D24"
  | "D27"
  | "D30"
  | "D40"
  | "D45"
  | "D60";

/** Functional role classification governing remedy safety guardrails. */
export type RemedyGuardrailClass =
  | "Yogakaraka"
  | "FunctionalBenefic"
  | "FunctionalMalefic"
  | "Maraka"
  | "Badhaka";

/** Nine Vedic grahas used across natal, divisional, and guardrail calculations. */
export type GrahaId =
  | "Sun"
  | "Moon"
  | "Mars"
  | "Mercury"
  | "Jupiter"
  | "Venus"
  | "Saturn"
  | "Rahu"
  | "Ketu";

/** Lunar node identifier restricted to the nodal axis (`Rahu | Ketu`). */
export type NodeId = "Rahu" | "Ketu";

/** Junction category for cusp/boundary alerts. */
export type SandhiBoundaryKind = "Rashi" | "Nakshatra" | "Gandanta";

/** Non-blocking alert severity emitted alongside chart outputs. */
export type AlertSeverity = "Info" | "Warning";

/** Alert emitted when a graha or lagna falls close to a sign, nakshatra, or gandanta cusp. */
export interface SandhiAlert {
  readonly graha: GrahaId;
  readonly boundaryKind: SandhiBoundaryKind;
  readonly degreeInSign: number;
  readonly orbDegrees: number;
  readonly severity: AlertSeverity;
}

/**
 * Direct-motion flag for lunar nodes.
 * Invariant: `isDirect === (speedDegPerDay > 0)`.
 */
export interface NodeMotionFlag {
  readonly graha: NodeId;
  readonly speedDegPerDay: number;
  readonly isDirect: boolean;
  readonly mode: NodeMode;
}

/** Provenance badge stamped onto every computed chart and consultation snapshot. */
export interface CalculationBadge {
  readonly ayanamsha: Ayanamsha;
  readonly nodeMode: NodeMode;
  readonly houseSystem: HouseSystem;
  readonly backend: EphemerisBackend;
  readonly ephemerisVersion: string;
  readonly computedAtIso: string;
  readonly birthTimeApproximate: boolean;
}

/** Input specification for computing a natal/divisional Vedic chart. */
export interface ChartInput {
  readonly clientId: string;
  readonly birthDateIso: string;
  readonly birthTimeLocal: string;
  /** Signed minutes east of UTC (e.g., IST `+05:30` = `330`). */
  readonly timezoneOffsetMinutes: number;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly placeLabel: string;
  readonly birthTimeApproximate: boolean;
  readonly ayanamsha: Ayanamsha;
  readonly nodeMode: NodeMode;
  readonly houseSystem: HouseSystem;
  readonly backend: EphemerisBackend;
  readonly language: Language;
}

/** Sidereal placement for one graha in the natal chart. */
export interface GrahaPosition {
  readonly graha: GrahaId;
  readonly longitudeDeg: number;
  /** 0-indexed sidereal sign (`0 = Aries` .. `11 = Pisces`). */
  readonly signIndex: number;
  readonly degreeInSign: number;
  /** 0-indexed nakshatra (`0 = Ashwini` .. `26 = Revati`). */
  readonly nakshatraIndex: number;
  /** 1-indexed pada (`1..=4`). */
  readonly pada: number;
  /** 1-indexed house number (`1..=12`). */
  readonly houseNumber: number;
  readonly speedDegPerDay: number;
  readonly isRetrograde: boolean;
  readonly isCombust: boolean;
}

/** Single house cusp entry (`houseNumber` in `1..=12`). */
export interface HouseCusp {
  readonly houseNumber: number;
  readonly longitudeDeg: number;
  readonly signIndex: number;
}

/** Typed graha-to-sign mapping entry within a divisional chart. */
export interface GrahaSignEntry {
  readonly graha: GrahaId;
  readonly signIndex: number;
}

/** Compact divisional chart placement summary (`D1`..`D60`). */
export interface VargaSummary {
  readonly varga: VargaId;
  readonly ascendantSignIndex: number;
  readonly grahaSigns: readonly GrahaSignEntry[];
}

/** Functional remedy classification record for a graha in a given lagna. */
export interface RemedyGuardrailEntry {
  readonly graha: GrahaId;
  readonly classification: RemedyGuardrailClass;
  readonly housesRuled: readonly number[];
  readonly notes?: string;
}

/** Complete stateless calculation result returned from `jyotish-core`. */
export interface ChartOutput {
  readonly chartId: string;
  readonly input: ChartInput;
  readonly badge: CalculationBadge;
  readonly julianDayUt: number;
  readonly ayanamshaDeg: number;
  readonly ascendantDeg: number;
  readonly grahas: readonly GrahaPosition[];
  readonly houses: readonly HouseCusp[];
  readonly vargas: readonly VargaSummary[];
  readonly sandhiAlerts: readonly SandhiAlert[];
  readonly nodeMotionFlags: readonly NodeMotionFlag[];
  readonly remedyGuardrails: readonly RemedyGuardrailEntry[];
}

/**
 * Directed edge between two distinct client profiles in the immediate family graph.
 * Invariant: `fromId !== toId` (self-referential edges are invalid).
 */
export interface FamilyImpactEdge {
  readonly edgeId: string;
  readonly fromId: string;
  readonly toId: string;
  readonly relation: ImmediateRelation;
  /** Optional flag for step/alternate roles during conflict-resolution checks. */
  readonly alternateNote?: string;
  readonly sharedAxisNote?: string;
}

/** Immutable point-in-time consultation snapshot stored locally in IndexedDB. */
export interface ConsultationSnapshot {
  readonly snapshotId: string;
  readonly clientId: string;
  readonly chartId: string;
  readonly createdAtIso: string;
  readonly language: Language;
  readonly badge: CalculationBadge;
  readonly chart: ChartOutput;
  readonly familyEdges: readonly FamilyImpactEdge[];
  readonly practitionerSummary?: string;
}

/** Structured cross-boundary error taxonomy. */
export type DomainErrorCode =
  | "InvalidInput"
  | "OutOfRangeDate"
  | "InvalidFamilyEdge"
  | "EphemerisUnavailable"
  | "SerializationError"
  | "InternalError";

/** Serializable error payload returned across the WASM boundary. */
export interface DomainError {
  readonly code: DomainErrorCode;
  readonly message: string;
  readonly field?: string;
}

/** Event category inside the 10-year decade timeline span (`<= 2040-12-31`). */
export type TimelineBoundaryKind =
  | "TransitShift"
  | "RetrogradeStation"
  | "SadeSatiPhase"
  | "AshtamaShaniPhase"
  | "MahadashaBoundary"
  | "AntardashaBoundary"
  | "PratyantardashaBoundary";

/** Title Case time-step unit metadata exported across the WASM boundary. */
export type TimelineStepUnit = "Day" | "Week" | "Month" | "Year";

/** Title Case trait keywords for a Vedic graha (e.g., `Wisdom, Dharma, Growth`). */
export interface GrahaKeywordEntry {
  readonly graha: GrahaId;
  readonly keywords: string;
}

/** Single decade timeline event carrying internal ISO math date and `DD/MM/YYYY` display date. */
export interface TimelineBoundaryEvent {
  readonly kind: TimelineBoundaryKind;
  readonly isoDate: string;
  readonly displayDate: string;
  readonly label: string;
  readonly graha?: GrahaId;
  readonly signIndex?: number;
}

/** Decade-long timeline span anchored to an explicit evaluation date (`<= 2040-12-31`). */
export interface DecadeTimelineSpan {
  readonly anchorIsoDate: string;
  readonly anchorDisplayDate: string;
  readonly endIsoDate: string;
  readonly endDisplayDate: string;
  readonly cappedAtMax: boolean;
  readonly stepLabels: readonly TimelineStepUnit[];
  readonly grahaKeywords: readonly GrahaKeywordEntry[];
  readonly events: readonly TimelineBoundaryEvent[];
}
