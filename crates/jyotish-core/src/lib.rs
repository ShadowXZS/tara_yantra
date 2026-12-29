#![forbid(unsafe_code)]

pub mod contracts; pub mod dasha_engine; pub mod dasha_jaimini; pub mod dasha_nakshatra; pub mod dasha_special;
pub mod dashas; pub mod ephemeris; pub mod houses; pub mod jaimini; pub mod metadata;
pub mod kp; pub mod kutumba; pub mod matching; pub mod muhurta; pub mod numerology;
pub mod panchang; pub mod prashna; pub mod rectify; pub mod remedies; pub mod shadbala_summary; pub mod strengths;
pub mod vargas; pub mod varshaphal; pub mod yogas;

use wasm_bindgen::prelude::{wasm_bindgen, JsValue};

/// Returns the bootstrap readiness sentinel for the Tara Yantra WASM core.
#[wasm_bindgen]
pub fn ready() -> String { "tara-yantra-core-ready".to_string() }
/// Computes a sidereal Moshier-only Vedic chart with attached `calculationMetadata`.
#[wasm_bindgen]
pub fn compute_chart(input: JsValue) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartInput = from_js(input)?;
    let chart = ephemeris::compute_chart(&parsed).map_err(domain_result_err)?;
    let ser = serde_wasm_bindgen::Serializer::new().serialize_maps_as_objects(true);
    serde::Serialize::serialize(&metadata::attach_calculation_metadata(chart), &ser).map_err(|e| domain_err_js(contracts::DomainErrorCode::SerializationError, e.to_string()))
}
/// Computes Bhava Chalit placements and Rashi divergence records from `ChartOutput`.
#[wasm_bindgen]
pub fn compute_bhava_chalit(chart: JsValue) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    to_js(&houses::compute_bhava_chalit_from_chart(&parsed).map_err(domain_result_err)?)
}
/// Computes all 16 Shodashavarga (`D1`–`D60`) summaries from `ChartOutput`.
#[wasm_bindgen]
pub fn compute_all_vargas(chart: JsValue) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    to_js(&vargas::compute_all_vargas(parsed.ascendant_deg, &parsed.grahas).map_err(domain_result_err)?)
}
/// Computes the active 5-level Vimshottari Dasha stack at `target_jd`.
#[wasm_bindgen]
pub fn lookup_vimshottari_at(moon_lon_deg: f64, birth_jd: f64, target_jd: f64) -> Result<JsValue, JsValue> {
    to_js(&dashas::lookup_vimshottari_at(moon_lon_deg, birth_jd, target_jd).map_err(domain_result_err)?)
}
/// Computes Yogini Dasha intervals (36-year cycle) from natal Moon longitude and `birth_jd`.
#[wasm_bindgen]
pub fn compute_yogini_dashas(moon_lon_deg: f64, birth_jd: f64) -> Result<JsValue, JsValue> {
    to_js(&dashas::compute_yogini_dashas(moon_lon_deg, birth_jd).map_err(domain_result_err)?)
}
/// Computes Mudda Dasha intervals (1-year Tajika cycle) from Moon longitude and `varsha_start_jd`.
#[wasm_bindgen]
pub fn compute_mudda_dashas(moon_lon_deg: f64, varsha_start_jd: f64) -> Result<JsValue, JsValue> {
    to_js(&dashas::compute_mudda_dashas(moon_lon_deg, varsha_start_jd).map_err(domain_result_err)?)
}
/// Computes Jaimini Chara Dasha intervals from a serialized `ChartOutput`.
#[wasm_bindgen]
pub fn compute_chara_dashas(chart: JsValue) -> Result<JsValue, JsValue> {
    let p: contracts::ChartOutput = from_js(chart)?;
    to_js(&dashas::compute_chara_dashas(houses::sign_index(p.ascendant_deg), &p.grahas, p.julian_day_ut).map_err(domain_result_err)?)
}
/// Resolves KP 249 division, Star Lord, Sub-Lord, and Sub-Sub-Lord for a longitude.
#[wasm_bindgen]
pub fn resolve_kp_point(longitude_deg: f64) -> Result<JsValue, JsValue> {
    to_js(&kp::resolve_kp_point(longitude_deg).map_err(domain_result_err)?)
}
/// Computes live KP Ruling Planets from UT Julian Day, Moon longitude, and Lagna longitude.
#[wasm_bindgen]
pub fn compute_kp_ruling_planets(jd_ut: f64, moon_lon_deg: f64, lagna_lon_deg: f64) -> Result<JsValue, JsValue> {
    to_js(&kp::compute_ruling_planets(jd_ut, moon_lon_deg, lagna_lon_deg).map_err(domain_result_err)?)
}
/// Computes full KP report (with optional `horary_number` 1–249 and `query_house` 1–12).
#[wasm_bindgen]
pub fn compute_kp_report(chart: JsValue, horary_number: Option<u16>, query_house: Option<u8>) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    to_js(&kp::compute_kp_report(&parsed, horary_number, query_house).map_err(domain_result_err)?)
}
/// Computes full Jaimini report (7/8 Chara Karakas, Karakamsha, Arudha Padas, Lagna Argala).
#[wasm_bindgen]
pub fn compute_jaimini_report(chart: JsValue, eight_karaka_mode: bool) -> Result<JsValue, JsValue> {
    let p: contracts::ChartOutput = from_js(chart)?;
    let scheme = if eight_karaka_mode { jaimini::KarakaScheme::Eight } else { jaimini::KarakaScheme::Seven };
    to_js(&jaimini::compute_jaimini_report(houses::sign_index(p.ascendant_deg), &p.grahas, scheme).map_err(domain_result_err)?)
}
/// Computes Tajika Varshaphal annual solar-return report for `target_year`.
#[wasm_bindgen]
pub fn compute_varshaphal(chart: JsValue, target_year: i32) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    to_js(&varshaphal::compute_varshaphal(&parsed, target_year).map_err(domain_result_err)?)
}
/// Computes 6-fold Shadbala strength report for all 7 classical grahas from `ChartOutput`.
#[wasm_bindgen] pub fn compute_shadbala(chart: JsValue) -> Result<JsValue, JsValue> { let p: contracts::ChartOutput = from_js(chart)?; to_js(&strengths::compute_shadbala(p.julian_day_ut, p.ascendant_deg, &p.grahas).map_err(domain_result_err)?) }
/// Computes ranked 6-fold Shadbala summary report for all 7 classical grahas.
#[wasm_bindgen] pub fn compute_shadbala_summary(chart: JsValue) -> Result<JsValue, JsValue> { let p: contracts::ChartOutput = from_js(chart)?; to_js(&shadbala_summary::compute_shadbala_summary(p.julian_day_ut, p.ascendant_deg, &p.grahas).map_err(domain_result_err)?) }
/// Computes Bhinnashtakavarga (BAV) and Sarvashtakavarga (SAV) tables from `ChartOutput`.
#[wasm_bindgen]
pub fn compute_ashtakavarga(chart: JsValue) -> Result<JsValue, JsValue> {
    let p: contracts::ChartOutput = from_js(chart)?;
    to_js(&strengths::compute_ashtakavarga(houses::sign_index(p.ascendant_deg), &p.grahas).map_err(domain_result_err)?)
}
/// Evaluates sign-level and Kakshya-level (`3°45'`) transit bindu support for a graha.
#[wasm_bindgen]
pub fn query_transit_bindu(chart: JsValue, graha: JsValue, transit_lon_deg: f64) -> Result<JsValue, JsValue> {
    let (p, g): (contracts::ChartOutput, contracts::GrahaId) = (from_js(chart)?, from_js(graha)?);
    let table = strengths::compute_ashtakavarga(houses::sign_index(p.ascendant_deg), &p.grahas).map_err(domain_result_err)?;
    to_js(&strengths::query_transit_bindu(&table, g, transit_lon_deg).map_err(domain_result_err)?)
}
/// Scans Yogas and Doshas with mandatory explicit Bhanga cancellation checks.
#[wasm_bindgen]
pub fn evaluate_yogas_and_doshas(chart: JsValue) -> Result<JsValue, JsValue> {
    let p: contracts::ChartOutput = from_js(chart)?;
    to_js(&yogas::evaluate_yogas_and_doshas(houses::sign_index(p.ascendant_deg), &p.grahas).map_err(domain_result_err)?)
}
/// Evaluates Lagna-based remedy guardrails and trilingual Parihara alternatives for all 9 grahas.
#[wasm_bindgen]
pub fn evaluate_all_remedies(asc_sign_index: u8) -> Result<JsValue, JsValue> {
    to_js(&remedies::evaluate_all_remedies(asc_sign_index).map_err(domain_result_err)?)
}
/// Evaluates a single `(asc_sign_index, graha, requested_kind)` remedy safety check.
#[wasm_bindgen]
pub fn evaluate_remedy(asc_sign_index: u8, graha: JsValue, requested_kind: JsValue) -> Result<JsValue, JsValue> {
    let (g, k): (contracts::GrahaId, remedies::RemedyKind) = (from_js(graha)?, from_js(requested_kind)?);
    to_js(&remedies::evaluate_remedy(asc_sign_index, g, k).map_err(domain_result_err)?)
}
/// Evaluates 36-point Ashtakoota compatibility with Parihara cancellations.
#[wasm_bindgen]
pub fn compute_ashtakoota(g_sign: u8, g_nak: u8, g_pada: u8, b_sign: u8, b_nak: u8, b_pada: u8) -> Result<JsValue, JsValue> {
    to_js(&matching::compute_ashtakoota(g_sign, g_nak, g_pada, b_sign, b_nak, b_pada).map_err(domain_result_err)?)
}
/// Evaluates 10-point Dashakoota (Porutham), Rajju, and Vedha compatibility.
#[wasm_bindgen]
pub fn compute_dashakoota(g_sign: u8, g_nak: u8, b_sign: u8, b_nak: u8) -> Result<JsValue, JsValue> {
    to_js(&matching::compute_dashakoota(g_sign, g_nak, b_sign, b_nak).map_err(domain_result_err)?)
}
/// Computes a full Vivaha Milan Pro pair report comparing `primary` and `candidate` at `target_jd`.
#[wasm_bindgen]
pub fn match_pair(primary: JsValue, candidate: JsValue, target_jd: f64) -> Result<JsValue, JsValue> {
    let (p, c): (contracts::ChartOutput, contracts::ChartOutput) = (from_js(primary)?, from_js(candidate)?);
    to_js(&matching::match_pair(&p, &c, target_jd).map_err(domain_result_err)?)
}
/// Matches 1 `primary` chart against 1..=10 `candidates` and returns ranked reports.
#[wasm_bindgen]
pub fn match_batch(primary: JsValue, candidates: JsValue, target_jd: f64) -> Result<JsValue, JsValue> {
    let (p, list): (contracts::ChartOutput, Vec<contracts::ChartOutput>) = (from_js(primary)?, from_js(candidates)?);
    to_js(&matching::match_batch(&p, &list, target_jd).map_err(domain_result_err)?)
}
/// Computes location-aware Panchang anchored at local Sunrise.
#[wasm_bindgen]
pub fn compute_panchang(input: JsValue) -> Result<JsValue, JsValue> {
    let parsed: panchang::PanchangInput = from_js(input)?;
    to_js(&panchang::compute_panchang(&parsed).map_err(domain_result_err)?)
}
/// Computes timeline overlay markers (eclipses, Sankranti, stations, Panchaka, Gandanta).
#[wasm_bindgen]
pub fn compute_timeline_markers(start_jd_ut: f64, days: u16, ayanamsha: JsValue) -> Result<JsValue, JsValue> {
    let aya: contracts::Ayanamsha = from_js(ayanamsha)?;
    to_js(&panchang::compute_timeline_markers(start_jd_ut, days, aya).map_err(domain_result_err)?)
}
/// Computes a full 10-year timeline span (capped at `2040-12-31`) with ISO and `DD/MM/YYYY` dates.
#[wasm_bindgen]
pub fn compute_decade_timeline(anchor_iso: &str, natal_moon_sign: u8, moon_lon_deg: f64, birth_jd: f64, ayanamsha: JsValue) -> Result<JsValue, JsValue> {
    let aya: contracts::Ayanamsha = from_js(ayanamsha)?;
    to_js(&panchang::compute_decade_timeline(anchor_iso, natal_moon_sign, moon_lon_deg, birth_jd, aya).map_err(domain_result_err)?)
}
/// Runs the three-stage multi-member Kutumba Muhurta reverse-finder.
#[wasm_bindgen]
pub fn find_kutumba_muhurtas(request: JsValue) -> Result<JsValue, JsValue> {
    let parsed: muhurta::MuhurtaRequest = from_js(request)?;
    to_js(&muhurta::find_kutumba_muhurtas(&parsed).map_err(domain_result_err)?)
}
/// Computes Mulank, Bhagyank, Kua, and Personal Year/Month/Day from explicit dates.
#[wasm_bindgen]
pub fn compute_core_numbers(birth: JsValue, target: JsValue, gender: JsValue, preserve_master: bool) -> Result<JsValue, JsValue> {
    let (b, t, g): (numerology::CalendarDate, numerology::CalendarDate, numerology::Gender) = (from_js(birth)?, from_js(target)?, from_js(gender)?);
    to_js(&numerology::compute_core_numbers(b, t, g, preserve_master).map_err(domain_result_err)?)
}
/// Plots birth-date digits `1–9` onto the canonical `3×3` Lo Shu grid.
#[wasm_bindgen]
pub fn compute_lo_shu_grid(birth: JsValue) -> Result<JsValue, JsValue> {
    let b: numerology::CalendarDate = from_js(birth)?;
    to_js(&numerology::compute_lo_shu_grid(b).map_err(domain_result_err)?)
}
/// Evaluates Chaldean & Pythagorean totals for a name against Mulank and Bhagyank.
#[wasm_bindgen]
pub fn evaluate_name_compatibility(name: &str, mulank: u8, bhagyank: u8, preserve_master: bool) -> Result<JsValue, JsValue> {
    to_js(&numerology::evaluate_name_compatibility(name, mulank, bhagyank, preserve_master).map_err(domain_result_err)?)
}
/// Evaluates a formatted 10-digit phone number against Mulank and Bhagyank.
#[wasm_bindgen]
pub fn evaluate_phone_compatibility(phone: &str, mulank: u8, bhagyank: u8, preserve_master: bool) -> Result<JsValue, JsValue> {
    to_js(&numerology::evaluate_phone_compatibility(phone, mulank, bhagyank, preserve_master).map_err(domain_result_err)?)
}
/// Evaluates a vehicle registration plate (e.g. `KA-01-XX-1234`) against Mulank and Bhagyank.
#[wasm_bindgen]
pub fn evaluate_plate_compatibility(plate: &str, mulank: u8, bhagyank: u8, preserve_master: bool) -> Result<JsValue, JsValue> {
    to_js(&numerology::evaluate_plate_compatibility(plate, mulank, bhagyank, preserve_master).map_err(domain_result_err)?)
}

/// Strictly parses an immediate-family role (`Father | Mother | Son | Daughter | Wife | Husband | Sister | Brother`).
#[wasm_bindgen]
pub fn parse_immediate_relation(raw: &str) -> Result<JsValue, JsValue> {
    to_js(&kutumba::parse_immediate_relation(raw).map_err(domain_result_err)?)
}
/// Validates family edges for distinct endpoints and duplicate sole roles lacking `alternateNote`.
#[wasm_bindgen]
pub fn validate_family_edges(edges: JsValue) -> Result<JsValue, JsValue> {
    let parsed: Vec<contracts::FamilyImpactEdge> = from_js(edges)?;
    to_js(&kutumba::validate_family_edges(&parsed).map_err(domain_result_err)?)
}
/// Runs Kutumba bidirectional impact, 20-year heatmap, Saturn overlaps, and combined Lo Shu.
#[wasm_bindgen]
pub fn analyze_kutumba(request: JsValue) -> Result<JsValue, JsValue> {
    let parsed: kutumba::KutumbaRequest = from_js(request)?;
    to_js(&kutumba::analyze_kutumba(&parsed).map_err(domain_result_err)?)
}
/// Computes bidirectional `Client <-> Member` Kutumba House Mesh co-relation and Cause & Effect entries.
#[wasm_bindgen]
pub fn compute_kutumba_house_mesh(request: JsValue) -> Result<JsValue, JsValue> {
    let parsed: kutumba::KutumbaRequest = from_js(request)?;
    to_js(&kutumba::compute_kutumba_house_mesh(&parsed).map_err(domain_result_err)?)
}
/// Casts a stateless 1-click Prashna horary chart with optional `1..=249` / `1..=108` lock.
#[wasm_bindgen]
pub fn cast_prashna(request: JsValue) -> Result<JsValue, JsValue> {
    let parsed: prashna::PrashnaRequest = from_js(request)?;
    to_js(&prashna::cast_prashna(&parsed).map_err(domain_result_err)?)
}
/// Nudges a birth UT Julian Day by `±5 sec` / `±1 min` and returns live Lagna/Sub-Lord preview.
#[wasm_bindgen]
pub fn nudge_birth_preview(jd_ut: f64, step: JsValue, lat_deg: f64, lon_deg: f64, ayanamsha: JsValue, house_system: JsValue) -> Result<JsValue, JsValue> {
    let (s, aya, hsys): (rectify::NudgeStep, contracts::Ayanamsha, contracts::HouseSystem) = (from_js(step)?, from_js(ayanamsha)?, from_js(house_system)?);
    let next_jd = rectify::nudge_jd(jd_ut, s).map_err(domain_result_err)?;
    to_js(&rectify::nudge_preview(next_jd, lat_deg, lon_deg, aya, hsys).map_err(domain_result_err)?)
}
/// Runs the 1-minute birth-time rectification Event Back-Tester across `1..=10` life events.
#[wasm_bindgen]
pub fn scan_rectification(request: JsValue) -> Result<JsValue, JsValue> {
    let parsed: rectify::RectifyRequest = from_js(request)?;
    to_js(&rectify::scan_rectification(&parsed).map_err(domain_result_err)?)
}

/// Lists static metadata for all 19 unified Dasha systems without computing charts.
#[wasm_bindgen] pub fn list_dasha_systems() -> Result<JsValue, JsValue> { to_js(&dasha_engine::list_dasha_system_metas()) }
/// Returns structured calculation metadata for any `ChartOutput`.
#[wasm_bindgen] pub fn get_calculation_metadata(chart: JsValue) -> Result<JsValue, JsValue> { let p: contracts::ChartOutput = from_js(chart)?; to_js(&metadata::metadata_from_chart(&p)) }
/// Returns static ephemeris backend capability metadata (Moshier default vs optional `.se1`).
#[wasm_bindgen] pub fn get_ephemeris_capabilities() -> Result<JsValue, JsValue> { to_js(&metadata::ephemeris_capabilities()) }
/// Computes the requested multi-system Dasha hierarchy and active lookup on demand.
#[wasm_bindgen] pub fn compute_multi_dasha(request: JsValue) -> Result<JsValue, JsValue> { let p: contracts::MultiDashaRequest = from_js(request)?; to_js(&dasha_engine::compute_multi_dasha(&p).map_err(domain_result_err)?) }
/// Looks up the active multi-system Dasha stack at `target_iso_date`.
#[wasm_bindgen] pub fn lookup_multi_dasha_at(system: JsValue, chart: JsValue, target_iso_date: &str) -> Result<JsValue, JsValue> { let (s, c): (contracts::MultiDashaSystemId, contracts::ChartOutput) = (from_js(system)?, from_js(chart)?); to_js(&dasha_engine::lookup_multi_dasha_at(s, &c, target_iso_date).map_err(domain_result_err)?) }
fn from_js<T: serde::de::DeserializeOwned>(value: JsValue) -> Result<T, JsValue> { serde_wasm_bindgen::from_value(value).map_err(|e| domain_err_js(contracts::DomainErrorCode::SerializationError, e.to_string())) }
fn to_js<T: serde::Serialize>(value: &T) -> Result<JsValue, JsValue> { serde_wasm_bindgen::to_value(value).map_err(|e| domain_err_js(contracts::DomainErrorCode::SerializationError, e.to_string())) }
fn domain_result_err(err: contracts::DomainError) -> JsValue { serde_wasm_bindgen::to_value(&err).unwrap_or_else(|e| JsValue::from_str(&e.to_string())) }
fn domain_err_js(code: contracts::DomainErrorCode, message: String) -> JsValue { domain_result_err(contracts::DomainError { code, message, field: None }) }
