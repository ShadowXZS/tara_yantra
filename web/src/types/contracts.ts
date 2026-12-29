/**
 * Canonical, zero-dependency TypeScript mirror of `crates/jyotish-core/src/contracts.rs`.
 * Wire: Rust `#[serde(rename_all = "camelCase")]`, `Option<T>` -> `?: T`. Zero React/DOM/I/O.
 */
export type ImmediateRelation = "Father" | "Mother" | "Son" | "Daughter" | "Wife" | "Husband" | "Sister" | "Brother";
export const IMMEDIATE_RELATIONS: readonly ImmediateRelation[] = ["Father", "Mother", "Son", "Daughter", "Wife", "Husband", "Sister", "Brother"] as const;
export type Ayanamsha = "Lahiri" | "Kp" | "Raman";
export type NodeMode = "MeanNode" | "TrueNode";
export type HouseSystem = "WholeSign" | "Sripati" | "Placidus";
export type EphemerisBackend = "Moshier" | "Se1Memory";
export type Language = "en" | "kn" | "hi";
export type VargaId = "D1" | "D2" | "D3" | "D4" | "D7" | "D9" | "D10" | "D12" | "D16" | "D20" | "D24" | "D27" | "D30" | "D40" | "D45" | "D60";
export type RemedyGuardrailClass = "Yogakaraka" | "FunctionalBenefic" | "FunctionalMalefic" | "Maraka" | "Badhaka";
export type GrahaId = "Sun" | "Moon" | "Mars" | "Mercury" | "Jupiter" | "Venus" | "Saturn" | "Rahu" | "Ketu";
export type NodeId = "Rahu" | "Ketu";
export type SandhiBoundaryKind = "Rashi" | "Nakshatra" | "Gandanta";
export type AlertSeverity = "Info" | "Warning";
export type DomainErrorCode = "InvalidInput" | "OutOfRangeDate" | "InvalidFamilyEdge" | "EphemerisUnavailable" | "SerializationError" | "InternalError";
export type TimelineBoundaryKind = "TransitShift" | "RetrogradeStation" | "SadeSatiPhase" | "AshtamaShaniPhase" | "MahadashaBoundary" | "AntardashaBoundary" | "PratyantardashaBoundary";
export type TimelineStepUnit = "Day" | "Week" | "Month" | "Year";
export type HouseMeshDirection = "ClientToMember" | "MemberToClient";

export interface SandhiAlert {
  readonly graha: GrahaId; readonly boundaryKind: SandhiBoundaryKind;
  readonly degreeInSign: number; readonly orbDegrees: number; readonly severity: AlertSeverity;
}
export interface NodeMotionFlag {
  readonly graha: NodeId; readonly speedDegPerDay: number; readonly isDirect: boolean; readonly mode: NodeMode;
}
export interface CalculationBadge {
  readonly ayanamsha: Ayanamsha; readonly nodeMode: NodeMode; readonly houseSystem: HouseSystem;
  readonly backend: EphemerisBackend; readonly ephemerisVersion: string;
  readonly computedAtIso: string; readonly birthTimeApproximate: boolean;
}
/** Transparent astronomical calculation metadata attached to every chart evaluation. */
export interface CalculationMetadata {
  readonly ayanamshaMode: Ayanamsha; readonly ayanamshaDeg: number; readonly nodeMode: NodeMode;
  readonly coordinateConvention: string; readonly houseSystem: HouseSystem;
  readonly ephemerisBackend: EphemerisBackend; readonly ephemerisSourceLabel: string;
  readonly usesSe1Data: boolean; readonly timestampUtIso: string;
  readonly localTimestampIso: string; readonly localDisplayDate: string;
  readonly timezoneOffsetMinutes: number; readonly timezoneLabel: string;
  readonly julianDayUt: number; readonly birthTimeApproximate: boolean;
}
export interface EphemerisCapabilities {
  readonly defaultBackend: EphemerisBackend; readonly se1LoadedInWasm: boolean;
  readonly engineVersion: string; readonly se1OptionalSupportedNote: string;
}
export interface ChartInput {
  readonly clientId: string; readonly birthDateIso: string; readonly birthTimeLocal: string;
  readonly timezoneOffsetMinutes: number; readonly latitudeDeg: number; readonly longitudeDeg: number;
  readonly placeLabel: string; readonly birthTimeApproximate: boolean;
  readonly ayanamsha: Ayanamsha; readonly nodeMode: NodeMode; readonly houseSystem: HouseSystem;
  readonly backend: EphemerisBackend; readonly language: Language;
}
export interface GrahaPosition {
  readonly graha: GrahaId; readonly longitudeDeg: number; readonly signIndex: number;
  readonly degreeInSign: number; readonly nakshatraIndex: number; readonly pada: number;
  readonly houseNumber: number; readonly speedDegPerDay: number;
  readonly isRetrograde: boolean; readonly isCombust: boolean;
}
export interface HouseCusp { readonly houseNumber: number; readonly longitudeDeg: number; readonly signIndex: number; }
export interface GrahaSignEntry { readonly graha: GrahaId; readonly signIndex: number; }
export interface VargaSummary {
  readonly varga: VargaId; readonly ascendantSignIndex: number; readonly grahaSigns: readonly GrahaSignEntry[];
}
export interface RemedyGuardrailEntry {
  readonly graha: GrahaId; readonly classification: RemedyGuardrailClass;
  readonly housesRuled: readonly number[]; readonly notes?: string;
}
export interface ChartOutput {
  readonly chartId: string; readonly input: ChartInput; readonly badge: CalculationBadge;
  readonly julianDayUt: number; readonly ayanamshaDeg: number; readonly ascendantDeg: number;
  readonly grahas: readonly GrahaPosition[]; readonly houses: readonly HouseCusp[];
  readonly vargas: readonly VargaSummary[]; readonly sandhiAlerts: readonly SandhiAlert[];
  readonly nodeMotionFlags: readonly NodeMotionFlag[]; readonly remedyGuardrails: readonly RemedyGuardrailEntry[];
  readonly calculationMetadata?: CalculationMetadata;
}
export interface FamilyImpactEdge {
  readonly edgeId: string; readonly fromId: string; readonly toId: string;
  readonly relation: ImmediateRelation; readonly alternateNote?: string; readonly sharedAxisNote?: string;
}
export interface ConsultationSnapshot {
  readonly snapshotId: string; readonly clientId: string; readonly chartId: string;
  readonly createdAtIso: string; readonly language: Language; readonly badge: CalculationBadge;
  readonly chart: ChartOutput; readonly familyEdges: readonly FamilyImpactEdge[];
  readonly practitionerSummary?: string;
}
export interface DomainError { readonly code: DomainErrorCode; readonly message: string; readonly field?: string; }
export interface GrahaKeywordEntry { readonly graha: GrahaId; readonly keywords: string; }
export interface TimelineBoundaryEvent {
  readonly kind: TimelineBoundaryKind; readonly isoDate: string; readonly displayDate: string;
  readonly label: string; readonly graha?: GrahaId; readonly signIndex?: number;
}
export interface DecadeTimelineSpan {
  readonly anchorIsoDate: string; readonly anchorDisplayDate: string;
  readonly endIsoDate: string; readonly endDisplayDate: string; readonly cappedAtMax: boolean;
  readonly stepLabels: readonly TimelineStepUnit[];
  readonly grahaKeywords: readonly GrahaKeywordEntry[];
  readonly events: readonly TimelineBoundaryEvent[];
}
/** Single graha projected into a target chart's house (`targetHouse` in `1..=12`). */
export interface MeshGrahaHouse {
  readonly graha: GrahaId; readonly signIndex: number; readonly targetHouse: number;
}
/** Structured Cause & Effect descriptor linking astrological trigger to plain-language meaning. */
export interface CauseEffectEntry {
  readonly direction: HouseMeshDirection; readonly causeKind: string;
  readonly astrologicalCause: string; readonly targetHouse?: number;
  readonly targetRelation: ImmediateRelation; readonly plainMeaning: string;
}
/** Bidirectional `(Client <-> Member)` House Mesh pair with TOB-unknown safety. */
export interface HouseMeshPair {
  readonly memberId: string; readonly relation: ImmediateRelation;
  readonly clientLagnaKnown: boolean; readonly memberLagnaKnown: boolean;
  readonly clientToMemberMoonHouse: number | null; readonly memberToClientMoonHouse: number | null;
  readonly clientToMemberOverlays: readonly MeshGrahaHouse[];
  readonly memberToClientOverlays: readonly MeshGrahaHouse[];
  readonly tightConjunctionCount: number; readonly drishtiCount: number;
  readonly activeDashaRipple: boolean;
  readonly clientSaturnPhase?: string; readonly memberSaturnPhase?: string;
  readonly causeEffects: readonly CauseEffectEntry[];
}
export type DashaCategory = "Nakshatra" | "RashiJaimini" | "KalachakraSpecial";
export type MultiDashaSystemId =
  | "Vimshottari" | "Ashtottari" | "Yogini" | "Shodashottari" | "Dwadashottari" | "Panchottari"
  | "Shatabdi" | "ChaturashitiSama" | "DwisaptatiSama" | "Chara" | "Narayana" | "Sthira"
  | "Mandooka" | "Shoola" | "NirayanaShoola" | "Drig" | "Trikona" | "Kalachakra" | "SudarshanaChakra";
export type UnifiedDashaLevel = "Mahadasha" | "Antardasha" | "Pratyantardasha" | "Sookshma" | "Prana";
export interface DashaSystemMeta {
  readonly system: MultiDashaSystemId; readonly category: DashaCategory;
  readonly cycleYears: number; readonly maxDepth: number;
}
export interface DashaMeta {
  readonly system: MultiDashaSystemId; readonly category: DashaCategory;
  readonly cycleYears: number; readonly maxDepth: number;
  readonly kalaMode?: string; readonly dehaSignIndex?: number; readonly jeevaSignIndex?: number;
  readonly startingIdentifier: string; readonly balanceYears?: number;
}
export interface UnifiedDashaPeriod {
  readonly system: MultiDashaSystemId; readonly category: DashaCategory; readonly level: UnifiedDashaLevel;
  readonly label: string; readonly identifier: string; readonly lord?: GrahaId; readonly signIndex?: number;
  readonly startJd: number; readonly endJd: number; readonly durationDays: number;
  readonly startIso: string; readonly endIso: string; readonly startDisplay: string; readonly endDisplay: string;
  readonly subPeriods: readonly UnifiedDashaPeriod[];
}
export interface ActiveDashaLookup {
  readonly targetIso: string; readonly targetDisplay: string; readonly targetJd: number;
  readonly mahadasha: UnifiedDashaPeriod; readonly antardasha?: UnifiedDashaPeriod;
  readonly pratyantardasha?: UnifiedDashaPeriod; readonly sookshma?: UnifiedDashaPeriod;
  readonly prana?: UnifiedDashaPeriod;
}
export interface MultiDashaRequest {
  readonly system: MultiDashaSystemId; readonly chart: ChartOutput;
  readonly targetIsoDate?: string; readonly depth?: number;
}
export interface MultiDashaResult {
  readonly meta: DashaMeta; readonly mahadashas: readonly UnifiedDashaPeriod[];
  readonly active?: ActiveDashaLookup;
}
/** Deterministic Shadbala consultation grade derived from `shadbalaRatio`. */
export type ShadbalaGrade = "Strong" | "Balanced" | "NeedsSupport";
export interface ShadbalaSummaryEntry {
  readonly graha: GrahaId; readonly sthanaBala: number; readonly digBala: number;
  readonly kalaBala: number; readonly chestaBala: number; readonly naisargikaBala: number;
  readonly drikBala: number; readonly totalShashtiamsa: number; readonly totalRupas: number;
  readonly requiredRupas: number; readonly shadbalaRatio: number; readonly rank: number;
  readonly isStrong: boolean; readonly grade: ShadbalaGrade;
}
export interface ShadbalaSummaryReport {
  readonly entries: readonly ShadbalaSummaryEntry[]; readonly strongestGraha: GrahaId;
  readonly weakestGraha: GrahaId; readonly averageRupas: number;
  readonly averageRatio: number; readonly strongCount: number;
}
