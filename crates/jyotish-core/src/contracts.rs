//! Canonical, zero-I/O domain contracts shared across `jyotish-core` and `web/src/`.
//! Dependency rule: depends ONLY on `serde` (no `swisseph-rs`, `wasm-bindgen`, or I/O).

use serde::{Deserialize, Serialize};

/// Strict 8-value immediate family cap. Step/alternate flags use `alternate_note`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ImmediateRelation { Father, Mother, Son, Daughter, Wife, Husband, Sister, Brother }
/// Supported sidereal ayanamsha systems.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Ayanamsha { Lahiri, Kp, Raman }
/// Lunar node calculation mode (mean vs. true osculating node).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum NodeMode { MeanNode, TrueNode }
/// Supported Bhava / house cusp division systems.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum HouseSystem { WholeSign, Sripati, Placidus }
/// Ephemeris backend (`Moshier` default; `Se1Memory` uses in-memory `.se1` buffers).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum EphemerisBackend { Moshier, Se1Memory }
/// Supported consultation languages (`"en" | "kn" | "hi"`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Language { En, Kn, Hi }
/// Canonical Shodashavarga divisional chart identifiers (`D1`..`D60`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)] pub enum VargaId { D1, D2, D3, D4, D7, D9, D10, D12, D16, D20, D24, D27, D30, D40, D45, D60 }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)] pub enum RemedyGuardrailClass { Yogakaraka, FunctionalBenefic, FunctionalMalefic, Maraka, Badhaka }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)] pub enum GrahaId { Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)] pub enum NodeId { Rahu, Ketu }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)] pub enum SandhiBoundaryKind { Rashi, Nakshatra, Gandanta }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)] pub enum AlertSeverity { Info, Warning }
/// Event category inside the 10-year decade timeline span (`<= 2040-12-31`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum TimelineBoundaryKind {
    TransitShift, RetrogradeStation, SadeSatiPhase, AshtamaShaniPhase,
    MahadashaBoundary, AntardashaBoundary, PratyantardashaBoundary,
}
/// Title Case time-step unit metadata exported across the WASM boundary.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum TimelineStepUnit { Day, Week, Month, Year }
/// Title Case trait keywords for a Vedic graha (e.g., `Wisdom, Dharma, Growth`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrahaKeywordEntry { pub graha: GrahaId, pub keywords: String }
/// Single decade timeline event carrying internal ISO math date and `DD/MM/YYYY` display date.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TimelineBoundaryEvent {
    pub kind: TimelineBoundaryKind, pub iso_date: String, pub display_date: String, pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub graha: Option<GrahaId>,
    #[serde(skip_serializing_if = "Option::is_none")] pub sign_index: Option<u8>,
}
/// Decade-long timeline span anchored to an explicit evaluation date (`<= 2040-12-31`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DecadeTimelineSpan {
    pub anchor_iso_date: String, pub anchor_display_date: String,
    pub end_iso_date: String, pub end_display_date: String,
    pub capped_at_max: bool, pub step_labels: Vec<String>,
    pub graha_keywords: Vec<GrahaKeywordEntry>, pub events: Vec<TimelineBoundaryEvent>,
}

/// Alert emitted when a graha or lagna falls close to a sign, nakshatra, or gandanta cusp.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SandhiAlert { pub graha: GrahaId, pub boundary_kind: SandhiBoundaryKind, pub degree_in_sign: f64, pub orb_degrees: f64, pub severity: AlertSeverity }
/// Direct-motion flag for lunar nodes. Invariant: `is_direct == (speed_deg_per_day > 0.0)`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NodeMotionFlag { pub graha: NodeId, pub speed_deg_per_day: f64, pub is_direct: bool, pub mode: NodeMode }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct CalculationBadge {
    pub ayanamsha: Ayanamsha, pub node_mode: NodeMode, pub house_system: HouseSystem,
    pub backend: EphemerisBackend, pub ephemeris_version: String,
    pub computed_at_iso: String, pub birth_time_approximate: bool,
}
/// Transparent astronomical calculation metadata attached to every chart evaluation.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct CalculationMetadata {
    pub ayanamsha_mode: Ayanamsha, pub ayanamsha_deg: f64, pub node_mode: NodeMode,
    pub coordinate_convention: String, pub house_system: HouseSystem, pub ephemeris_backend: EphemerisBackend,
    pub ephemeris_source_label: String, pub uses_se1_data: bool, pub timestamp_ut_iso: String,
    pub local_timestamp_iso: String, pub local_display_date: String, pub timezone_offset_minutes: i32,
    pub timezone_label: String, pub julian_day_ut: f64, pub birth_time_approximate: bool,
}
/// Static ephemeris backend capability descriptor exposed to the client UI.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct EphemerisCapabilities {
    pub default_backend: EphemerisBackend, pub se1_loaded_in_wasm: bool,
    pub engine_version: String, pub se1_optional_supported_note: String,
}
/// Input specification for computing a natal/divisional Vedic chart.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChartInput {
    pub client_id: String, pub birth_date_iso: String, pub birth_time_local: String,
    /// Signed minutes east of UTC (e.g., IST `+05:30` = `330`).
    pub timezone_offset_minutes: i32, pub latitude_deg: f64, pub longitude_deg: f64,
    pub place_label: String, pub birth_time_approximate: bool,
    pub ayanamsha: Ayanamsha, pub node_mode: NodeMode, pub house_system: HouseSystem,
    pub backend: EphemerisBackend, pub language: Language,
}
/// Sidereal placement for one graha in the natal chart.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrahaPosition {
    pub graha: GrahaId, pub longitude_deg: f64, pub sign_index: u8, pub degree_in_sign: f64,
    pub nakshatra_index: u8, pub pada: u8, pub house_number: u8,
    pub speed_deg_per_day: f64, pub is_retrograde: bool, pub is_combust: bool,
}
/// Single house cusp entry (`house_number` in `1..=12`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HouseCusp { pub house_number: u8, pub longitude_deg: f64, pub sign_index: u8 }
/// Typed graha-to-sign mapping entry within a divisional chart.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GrahaSignEntry { pub graha: GrahaId, pub sign_index: u8 }
/// Compact divisional chart placement summary (`D1`..`D60`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VargaSummary { pub varga: VargaId, pub ascendant_sign_index: u8, pub graha_signs: Vec<GrahaSignEntry> }
/// Functional remedy classification record for a graha in a given lagna.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemedyGuardrailEntry {
    pub graha: GrahaId, pub classification: RemedyGuardrailClass, pub houses_ruled: Vec<u8>,
    #[serde(skip_serializing_if = "Option::is_none")] pub notes: Option<String>,
}
/// Complete stateless calculation result returned from `jyotish-core`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChartOutput {
    pub chart_id: String, pub input: ChartInput, pub badge: CalculationBadge,
    pub julian_day_ut: f64, pub ayanamsha_deg: f64, pub ascendant_deg: f64,
    pub grahas: Vec<GrahaPosition>, pub houses: Vec<HouseCusp>, pub vargas: Vec<VargaSummary>,
    pub sandhi_alerts: Vec<SandhiAlert>, pub node_motion_flags: Vec<NodeMotionFlag>,
    pub remedy_guardrails: Vec<RemedyGuardrailEntry>,
}
/// Directed edge between two distinct client profiles (`from_id != to_id`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FamilyImpactEdge {
    pub edge_id: String, pub from_id: String, pub to_id: String, pub relation: ImmediateRelation,
    #[serde(skip_serializing_if = "Option::is_none")] pub alternate_note: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub shared_axis_note: Option<String>,
}
/// Immutable point-in-time consultation snapshot stored locally in IndexedDB.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConsultationSnapshot {
    pub snapshot_id: String, pub client_id: String, pub chart_id: String,
    pub created_at_iso: String, pub language: Language, pub badge: CalculationBadge,
    pub chart: ChartOutput, pub family_edges: Vec<FamilyImpactEdge>,
    #[serde(skip_serializing_if = "Option::is_none")] pub practitioner_summary: Option<String>,
}
/// Structured cross-boundary error taxonomy.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum DomainErrorCode {
    InvalidInput, OutOfRangeDate, InvalidFamilyEdge,
    EphemerisUnavailable, SerializationError, InternalError,
}
/// Serializable error payload returned across the WASM boundary.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DomainError {
    pub code: DomainErrorCode, pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub field: Option<String>,
}
/// Direction of a bidirectional Kutumba House Mesh projection.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum HouseMeshDirection { ClientToMember, MemberToClient }
/// Single graha projected into a target chart's house (`target_house` in `1..=12`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MeshGrahaHouse { pub graha: GrahaId, pub sign_index: u8, pub target_house: u8 }
/// Structured Cause & Effect descriptor linking astrological trigger to plain-language meaning.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CauseEffectEntry {
    pub direction: HouseMeshDirection, pub cause_kind: String, pub astrological_cause: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub target_house: Option<u8>,
    pub target_relation: ImmediateRelation, pub plain_meaning: String,
}
/// Bidirectional `(Client <-> Member)` House Mesh pair with TOB-unknown safety.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HouseMeshPair {
    pub member_id: String, pub relation: ImmediateRelation,
    pub client_lagna_known: bool, pub member_lagna_known: bool,
    #[serde(skip_serializing_if = "Option::is_none")] pub client_to_member_moon_house: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")] pub member_to_client_moon_house: Option<u8>,
    pub client_to_member_overlays: Vec<MeshGrahaHouse>,
    pub member_to_client_overlays: Vec<MeshGrahaHouse>,
    pub tight_conjunction_count: u8, pub drishti_count: u8, pub active_dasha_ripple: bool,
    #[serde(skip_serializing_if = "Option::is_none")] pub client_saturn_phase: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub member_saturn_phase: Option<String>,
    pub cause_effects: Vec<CauseEffectEntry>,
}
/// Unified multi-system Dasha category and system identifiers (19 systems).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum DashaCategory { Nakshatra, RashiJaimini, KalachakraSpecial }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum MultiDashaSystemId {
    Vimshottari, Ashtottari, Yogini, Shodashottari, Dwadashottari, Panchottari, Shatabdi, ChaturashitiSama, DwisaptatiSama,
    Chara, Narayana, Sthira, Mandooka, Shoola, NirayanaShoola, Drig, Trikona, Kalachakra, SudarshanaChakra,
}
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum UnifiedDashaLevel { Mahadasha, Antardasha, Pratyantardasha, Sookshma, Prana }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct DashaSystemMeta { pub system: MultiDashaSystemId, pub category: DashaCategory, pub cycle_years: f64, pub max_depth: u8 }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct DashaMeta {
    pub system: MultiDashaSystemId, pub category: DashaCategory, pub cycle_years: f64, pub max_depth: u8,
    #[serde(skip_serializing_if = "Option::is_none")] pub kala_mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")] pub deha_sign_index: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")] pub jeeva_sign_index: Option<u8>,
    pub starting_identifier: String, #[serde(skip_serializing_if = "Option::is_none")] pub balance_years: Option<f64>,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct UnifiedDashaPeriod {
    pub system: MultiDashaSystemId, pub category: DashaCategory, pub level: UnifiedDashaLevel,
    pub label: String, pub identifier: String, #[serde(skip_serializing_if = "Option::is_none")] pub lord: Option<GrahaId>,
    #[serde(skip_serializing_if = "Option::is_none")] pub sign_index: Option<u8>, pub start_jd: f64, pub end_jd: f64, pub duration_days: f64,
    pub start_iso: String, pub end_iso: String, pub start_display: String, pub end_display: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub sub_periods: Vec<UnifiedDashaPeriod>,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct ActiveDashaLookup {
    pub target_iso: String, pub target_display: String, pub target_jd: f64, pub mahadasha: UnifiedDashaPeriod,
    #[serde(skip_serializing_if = "Option::is_none")] pub antardasha: Option<UnifiedDashaPeriod>,
    #[serde(skip_serializing_if = "Option::is_none")] pub pratyantardasha: Option<UnifiedDashaPeriod>,
    #[serde(skip_serializing_if = "Option::is_none")] pub sookshma: Option<UnifiedDashaPeriod>,
    #[serde(skip_serializing_if = "Option::is_none")] pub prana: Option<UnifiedDashaPeriod>,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct MultiDashaRequest { pub system: MultiDashaSystemId, pub chart: ChartOutput, #[serde(skip_serializing_if = "Option::is_none")] pub target_iso_date: Option<String>, #[serde(skip_serializing_if = "Option::is_none")] pub depth: Option<u8> }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct MultiDashaResult { pub meta: DashaMeta, pub mahadashas: Vec<UnifiedDashaPeriod>, #[serde(skip_serializing_if = "Option::is_none")] pub active: Option<ActiveDashaLookup> }
/// Deterministic Shadbala consultation grade derived from `shadbala_ratio`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ShadbalaGrade { Strong, Balanced, NeedsSupport }
/// Ranked 6-fold Shadbala summary record for one classical graha.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct ShadbalaSummaryEntry { pub graha: GrahaId, pub sthana_bala: f64, pub dig_bala: f64, pub kala_bala: f64, pub chesta_bala: f64, pub naisargika_bala: f64, pub drik_bala: f64, pub total_shashtiamsa: f64, pub total_rupas: f64, pub required_rupas: f64, pub shadbala_ratio: f64, pub rank: u8, pub is_strong: bool, pub grade: ShadbalaGrade }
/// Ranked Shadbala summary across all 7 classical grahas for consultation views.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct ShadbalaSummaryReport { pub entries: Vec<ShadbalaSummaryEntry>, pub strongest_graha: GrahaId, pub weakest_graha: GrahaId, pub average_rupas: f64, pub average_ratio: f64, pub strong_count: u8 }
