#![forbid(unsafe_code)]

pub mod contracts;
pub mod dashas;
pub mod ephemeris;
pub mod houses;
pub mod jaimini;
pub mod kp;
pub mod kutumba;
pub mod matching;
pub mod muhurta;
pub mod numerology;
pub mod panchang;
pub mod prashna;
pub mod rectify;
pub mod remedies;
pub mod strengths;
pub mod vargas;
pub mod varshaphal;
pub mod yogas;

use wasm_bindgen::prelude::{wasm_bindgen, JsValue};

/// Returns the bootstrap readiness sentinel for the Tara Yantra WASM core.
#[wasm_bindgen]
pub fn ready() -> String {
    "tara-yantra-core-ready".to_string()
}

/// Computes a sidereal Moshier-only Vedic chart from a serialized `ChartInput` JS value.
#[wasm_bindgen]
pub fn compute_chart(input: JsValue) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartInput = from_js(input)?;
    let output = ephemeris::compute_chart(&parsed).map_err(domain_result_err)?;
    to_js(&output)
}

/// Computes Bhava Chalit placements and Rashi divergence records from a `ChartOutput` JS value.
#[wasm_bindgen]
pub fn compute_bhava_chalit(chart: JsValue) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    let report = houses::compute_bhava_chalit_from_chart(&parsed).map_err(domain_result_err)?;
    to_js(&report)
}

/// Computes all 16 Shodashavarga (`D1`–`D60`) summaries from a `ChartOutput` JS value.
#[wasm_bindgen]
pub fn compute_all_vargas(chart: JsValue) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    let summaries = vargas::compute_all_vargas(parsed.ascendant_deg, &parsed.grahas).map_err(domain_result_err)?;
    to_js(&summaries)
}

/// Computes the active 5-level Vimshottari Dasha stack at `target_jd`.
#[wasm_bindgen]
pub fn lookup_vimshottari_at(moon_lon_deg: f64, birth_jd: f64, target_jd: f64) -> Result<JsValue, JsValue> {
    let stack = dashas::lookup_vimshottari_at(moon_lon_deg, birth_jd, target_jd).map_err(domain_result_err)?;
    to_js(&stack)
}

/// Computes Yogini Dasha intervals (36-year cycle) from natal Moon longitude and `birth_jd`.
#[wasm_bindgen]
pub fn compute_yogini_dashas(moon_lon_deg: f64, birth_jd: f64) -> Result<JsValue, JsValue> {
    let periods = dashas::compute_yogini_dashas(moon_lon_deg, birth_jd).map_err(domain_result_err)?;
    to_js(&periods)
}

/// Computes Mudda Dasha intervals (1-year Tajika cycle) from Moon longitude and `varsha_start_jd`.
#[wasm_bindgen]
pub fn compute_mudda_dashas(moon_lon_deg: f64, varsha_start_jd: f64) -> Result<JsValue, JsValue> {
    let periods = dashas::compute_mudda_dashas(moon_lon_deg, varsha_start_jd).map_err(domain_result_err)?;
    to_js(&periods)
}

/// Computes Jaimini Chara Dasha intervals from a serialized `ChartOutput` JS value.
#[wasm_bindgen]
pub fn compute_chara_dashas(chart: JsValue) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    let asc_sign = houses::sign_index(parsed.ascendant_deg);
    let periods = dashas::compute_chara_dashas(asc_sign, &parsed.grahas, parsed.julian_day_ut)
        .map_err(domain_result_err)?;
    to_js(&periods)
}

/// Resolves KP 249 division, Star Lord, Sub-Lord, and Sub-Sub-Lord for a longitude.
#[wasm_bindgen]
pub fn resolve_kp_point(longitude_deg: f64) -> Result<JsValue, JsValue> {
    let pt = kp::resolve_kp_point(longitude_deg).map_err(domain_result_err)?;
    to_js(&pt)
}

/// Computes live KP Ruling Planets from UT Julian Day, Moon longitude, and Lagna longitude.
#[wasm_bindgen]
pub fn compute_kp_ruling_planets(jd_ut: f64, moon_lon_deg: f64, lagna_lon_deg: f64) -> Result<JsValue, JsValue> {
    let rp = kp::compute_ruling_planets(jd_ut, moon_lon_deg, lagna_lon_deg).map_err(domain_result_err)?;
    to_js(&rp)
}

/// Computes full KP report (with optional `horary_number` 1–249 and `query_house` 1–12).
#[wasm_bindgen]
pub fn compute_kp_report(chart: JsValue, horary_number: Option<u16>, query_house: Option<u8>) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    let report = kp::compute_kp_report(&parsed, horary_number, query_house).map_err(domain_result_err)?;
    to_js(&report)
}

/// Computes full Jaimini report (7/8 Chara Karakas, Karakamsha, Arudha Padas, Lagna Argala).
#[wasm_bindgen]
pub fn compute_jaimini_report(chart: JsValue, eight_karaka_mode: bool) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    let asc_sign = houses::sign_index(parsed.ascendant_deg);
    let scheme = if eight_karaka_mode { jaimini::KarakaScheme::Eight } else { jaimini::KarakaScheme::Seven };
    let report = jaimini::compute_jaimini_report(asc_sign, &parsed.grahas, scheme).map_err(domain_result_err)?;
    to_js(&report)
}

/// Computes Tajika Varshaphal annual solar-return report for `target_year`.
#[wasm_bindgen]
pub fn compute_varshaphal(chart: JsValue, target_year: i32) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    let report = varshaphal::compute_varshaphal(&parsed, target_year).map_err(domain_result_err)?;
    to_js(&report)
}

/// Computes 6-fold Shadbala strength report for all 7 classical grahas from `ChartOutput`.
#[wasm_bindgen]
pub fn compute_shadbala(chart: JsValue) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    let report = strengths::compute_shadbala(parsed.julian_day_ut, parsed.ascendant_deg, &parsed.grahas)
        .map_err(domain_result_err)?;
    to_js(&report)
}

/// Computes Bhinnashtakavarga (BAV) and Sarvashtakavarga (SAV) tables from `ChartOutput`.
#[wasm_bindgen]
pub fn compute_ashtakavarga(chart: JsValue) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    let asc_sign = houses::sign_index(parsed.ascendant_deg);
    let table = strengths::compute_ashtakavarga(asc_sign, &parsed.grahas).map_err(domain_result_err)?;
    to_js(&table)
}

/// Evaluates sign-level and Kakshya-level (`3°45'`) transit bindu support for a graha longitude.
#[wasm_bindgen]
pub fn query_transit_bindu(chart: JsValue, graha: JsValue, transit_lon_deg: f64) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    let parsed_graha: contracts::GrahaId = from_js(graha)?;
    let asc_sign = houses::sign_index(parsed.ascendant_deg);
    let table = strengths::compute_ashtakavarga(asc_sign, &parsed.grahas).map_err(domain_result_err)?;
    let check = strengths::query_transit_bindu(&table, parsed_graha, transit_lon_deg).map_err(domain_result_err)?;
    to_js(&check)
}

/// Scans Yogas and Doshas with mandatory explicit Bhanga cancellation checks from `ChartOutput`.
#[wasm_bindgen]
pub fn evaluate_yogas_and_doshas(chart: JsValue) -> Result<JsValue, JsValue> {
    let parsed: contracts::ChartOutput = from_js(chart)?;
    let asc_sign = houses::sign_index(parsed.ascendant_deg);
    let report = yogas::evaluate_yogas_and_doshas(asc_sign, &parsed.grahas).map_err(domain_result_err)?;
    to_js(&report)
}

/// Evaluates Lagna-based remedy guardrails and trilingual Parihara alternatives for all 9 grahas.
#[wasm_bindgen]
pub fn evaluate_all_remedies(asc_sign_index: u8) -> Result<JsValue, JsValue> {
    let results = remedies::evaluate_all_remedies(asc_sign_index).map_err(domain_result_err)?;
    to_js(&results)
}

/// Evaluates a single `(asc_sign_index, graha, requested_kind)` remedy safety check.
#[wasm_bindgen]
pub fn evaluate_remedy(asc_sign_index: u8, graha: JsValue, requested_kind: JsValue) -> Result<JsValue, JsValue> {
    let parsed_graha: contracts::GrahaId = from_js(graha)?;
    let parsed_kind: remedies::RemedyKind = from_js(requested_kind)?;
    let result = remedies::evaluate_remedy(asc_sign_index, parsed_graha, parsed_kind).map_err(domain_result_err)?;
    to_js(&result)
}

/// Evaluates 36-point Ashtakoota compatibility with Parihara cancellations.
#[wasm_bindgen]
pub fn compute_ashtakoota(
    g_sign: u8, g_nak: u8, g_pada: u8, b_sign: u8, b_nak: u8, b_pada: u8,
) -> Result<JsValue, JsValue> {
    let report = matching::compute_ashtakoota(g_sign, g_nak, g_pada, b_sign, b_nak, b_pada)
        .map_err(domain_result_err)?;
    to_js(&report)
}

/// Evaluates 10-point Dashakoota (Porutham), Rajju, and Vedha compatibility.
#[wasm_bindgen]
pub fn compute_dashakoota(g_sign: u8, g_nak: u8, b_sign: u8, b_nak: u8) -> Result<JsValue, JsValue> {
    let report = matching::compute_dashakoota(g_sign, g_nak, b_sign, b_nak)
        .map_err(domain_result_err)?;
    to_js(&report)
}

/// Computes a full Vivaha Milan Pro pair report comparing `primary` and `candidate` at `target_jd`.
#[wasm_bindgen]
pub fn match_pair(primary: JsValue, candidate: JsValue, target_jd: f64) -> Result<JsValue, JsValue> {
    let p: contracts::ChartOutput = from_js(primary)?;
    let c: contracts::ChartOutput = from_js(candidate)?;
    let report = matching::match_pair(&p, &c, target_jd).map_err(domain_result_err)?;
    to_js(&report)
}

/// Matches 1 `primary` chart against 1..=10 `candidates` and returns ranked compatibility reports.
#[wasm_bindgen]
pub fn match_batch(primary: JsValue, candidates: JsValue, target_jd: f64) -> Result<JsValue, JsValue> {
    let p: contracts::ChartOutput = from_js(primary)?;
    let list: Vec<contracts::ChartOutput> = from_js(candidates)?;
    let report = matching::match_batch(&p, &list, target_jd).map_err(domain_result_err)?;
    to_js(&report)
}

/// Computes location-aware Panchang anchored at local Sunrise from a `PanchangInput` JS value.
#[wasm_bindgen]
pub fn compute_panchang(input: JsValue) -> Result<JsValue, JsValue> {
    let parsed: panchang::PanchangInput = from_js(input)?;
    let out = panchang::compute_panchang(&parsed).map_err(domain_result_err)?;
    to_js(&out)
}

/// Computes timeline overlay markers (eclipses, Sankranti, stations, Panchaka, Gandanta).
#[wasm_bindgen]
pub fn compute_timeline_markers(start_jd_ut: f64, days: u16, ayanamsha: JsValue) -> Result<JsValue, JsValue> {
    let parsed_aya: contracts::Ayanamsha = from_js(ayanamsha)?;
    let markers = panchang::compute_timeline_markers(start_jd_ut, days, parsed_aya).map_err(domain_result_err)?;
    to_js(&markers)
}

/// Runs the three-stage multi-member Kutumba Muhurta reverse-finder from a `MuhurtaRequest` JS value.
#[wasm_bindgen]
pub fn find_kutumba_muhurtas(request: JsValue) -> Result<JsValue, JsValue> {
    let parsed: muhurta::MuhurtaRequest = from_js(request)?;
    let report = muhurta::find_kutumba_muhurtas(&parsed).map_err(domain_result_err)?;
    to_js(&report)
}

/// Computes Mulank, Bhagyank, Kua, and Personal Year/Month/Day from explicit `birth` and `target` dates.
#[wasm_bindgen]
pub fn compute_core_numbers(birth: JsValue, target: JsValue, gender: JsValue, preserve_master: bool) -> Result<JsValue, JsValue> {
    let b: numerology::CalendarDate = from_js(birth)?;
    let t: numerology::CalendarDate = from_js(target)?;
    let g: numerology::Gender = from_js(gender)?;
    let report = numerology::compute_core_numbers(b, t, g, preserve_master).map_err(domain_result_err)?;
    to_js(&report)
}

/// Plots birth-date digits `1–9` onto the canonical `3×3` Lo Shu grid with plane detections.
#[wasm_bindgen]
pub fn compute_lo_shu_grid(birth: JsValue) -> Result<JsValue, JsValue> {
    let b: numerology::CalendarDate = from_js(birth)?;
    let report = numerology::compute_lo_shu_grid(b).map_err(domain_result_err)?;
    to_js(&report)
}

/// Evaluates Chaldean & Pythagorean totals for a name against Mulank and Bhagyank.
#[wasm_bindgen]
pub fn evaluate_name_compatibility(name: &str, mulank: u8, bhagyank: u8, preserve_master: bool) -> Result<JsValue, JsValue> {
    let check = numerology::evaluate_name_compatibility(name, mulank, bhagyank, preserve_master).map_err(domain_result_err)?;
    to_js(&check)
}

/// Evaluates a formatted 10-digit phone number against Mulank and Bhagyank.
#[wasm_bindgen]
pub fn evaluate_phone_compatibility(phone: &str, mulank: u8, bhagyank: u8, preserve_master: bool) -> Result<JsValue, JsValue> {
    let check = numerology::evaluate_phone_compatibility(phone, mulank, bhagyank, preserve_master).map_err(domain_result_err)?;
    to_js(&check)
}

/// Evaluates a vehicle registration plate (e.g. `KA-01-XX-1234`) against Mulank and Bhagyank.
#[wasm_bindgen]
pub fn evaluate_plate_compatibility(plate: &str, mulank: u8, bhagyank: u8, preserve_master: bool) -> Result<JsValue, JsValue> {
    let check = numerology::evaluate_plate_compatibility(plate, mulank, bhagyank, preserve_master).map_err(domain_result_err)?;
    to_js(&check)
}

/// Strictly parses an immediate-family role string (`Father | Mother | Son | Daughter | Wife`).
#[wasm_bindgen]
pub fn parse_immediate_relation(raw: &str) -> Result<JsValue, JsValue> {
    let rel = kutumba::parse_immediate_relation(raw).map_err(domain_result_err)?;
    to_js(&rel)
}

/// Validates family edges for distinct endpoints and flags duplicate sole roles lacking `alternateNote`.
#[wasm_bindgen]
pub fn validate_family_edges(edges: JsValue) -> Result<JsValue, JsValue> {
    let parsed: Vec<contracts::FamilyImpactEdge> = from_js(edges)?;
    let warnings = kutumba::validate_family_edges(&parsed).map_err(domain_result_err)?;
    to_js(&warnings)
}

/// Runs Kutumba bidirectional impact, 20-year heatmap, Saturn overlaps, cross-checks, and combined Lo Shu.
#[wasm_bindgen]
pub fn analyze_kutumba(request: JsValue) -> Result<JsValue, JsValue> {
    let parsed: kutumba::KutumbaRequest = from_js(request)?;
    let report = kutumba::analyze_kutumba(&parsed).map_err(domain_result_err)?;
    to_js(&report)
}

/// Casts a stateless 1-click Prashna horary chart with optional `1..=249` / `1..=108` lock.
#[wasm_bindgen]
pub fn cast_prashna(request: JsValue) -> Result<JsValue, JsValue> {
    let parsed: prashna::PrashnaRequest = from_js(request)?;
    let report = prashna::cast_prashna(&parsed).map_err(domain_result_err)?;
    to_js(&report)
}

/// Nudges a birth UT Julian Day by `±5 sec` / `±1 min` and returns live Lagna, `D9`/`D10`, and Sub-Lord preview.
#[wasm_bindgen]
pub fn nudge_birth_preview(
    jd_ut: f64, step: JsValue, lat_deg: f64, lon_deg: f64, ayanamsha: JsValue, house_system: JsValue,
) -> Result<JsValue, JsValue> {
    let s: rectify::NudgeStep = from_js(step)?;
    let aya: contracts::Ayanamsha = from_js(ayanamsha)?;
    let hsys: contracts::HouseSystem = from_js(house_system)?;
    let next_jd = rectify::nudge_jd(jd_ut, s).map_err(domain_result_err)?;
    let preview = rectify::nudge_preview(next_jd, lat_deg, lon_deg, aya, hsys).map_err(domain_result_err)?;
    to_js(&preview)
}

/// Runs the 1-minute birth-time rectification Event Back-Tester across `1..=10` verified life events.
#[wasm_bindgen]
pub fn scan_rectification(request: JsValue) -> Result<JsValue, JsValue> {
    let parsed: rectify::RectifyRequest = from_js(request)?;
    let report = rectify::scan_rectification(&parsed).map_err(domain_result_err)?;
    to_js(&report)
}

fn from_js<T: serde::de::DeserializeOwned>(value: JsValue) -> Result<T, JsValue> {
    serde_wasm_bindgen::from_value(value)
        .map_err(|err| domain_err_js(contracts::DomainErrorCode::SerializationError, err.to_string()))
}

fn to_js<T: serde::Serialize>(value: &T) -> Result<JsValue, JsValue> {
    serde_wasm_bindgen::to_value(value)
        .map_err(|err| domain_err_js(contracts::DomainErrorCode::SerializationError, err.to_string()))
}

fn domain_result_err(err: contracts::DomainError) -> JsValue {
    serde_wasm_bindgen::to_value(&err).unwrap_or_else(|e| JsValue::from_str(&e.to_string()))
}

fn domain_err_js(code: contracts::DomainErrorCode, message: String) -> JsValue {
    domain_result_err(contracts::DomainError { code, message, field: None })
}

#[cfg(test)]
mod tests {
    use super::contracts::{
        Ayanamsha, FamilyImpactEdge, HouseSystem, ImmediateRelation, Language, NodeMode,
    };
    use super::ready;
    use serde::de::value::{BorrowedStrDeserializer, Error as DeError};
    use serde::ser::{Impossible, Serialize, SerializeStruct, Serializer};
    use serde::Deserialize;
    use std::fmt;

    #[derive(Debug)]
    struct VariantErr(String);

    impl fmt::Display for VariantErr {
        fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
            f.write_str(&self.0)
        }
    }

    impl std::error::Error for VariantErr {}

    impl serde::ser::Error for VariantErr {
        fn custom<T: fmt::Display>(msg: T) -> Self {
            Self(msg.to_string())
        }
    }

    /// Minimal pure-`serde` serializer that captures unit-variant names verbatim.
    struct UnitVariantCapture;

    impl Serializer for UnitVariantCapture {
        type Ok = String;
        type Error = VariantErr;
        type SerializeSeq = Impossible<String, VariantErr>;
        type SerializeTuple = Impossible<String, VariantErr>;
        type SerializeTupleStruct = Impossible<String, VariantErr>;
        type SerializeTupleVariant = Impossible<String, VariantErr>;
        type SerializeMap = Impossible<String, VariantErr>;
        type SerializeStruct = Impossible<String, VariantErr>;
        type SerializeStructVariant = Impossible<String, VariantErr>;

        fn serialize_bool(self, _: bool) -> Result<String, VariantErr> { Err(VariantErr("bool".into())) }
        fn serialize_i8(self, _: i8) -> Result<String, VariantErr> { Err(VariantErr("i8".into())) }
        fn serialize_i16(self, _: i16) -> Result<String, VariantErr> { Err(VariantErr("i16".into())) }
        fn serialize_i32(self, _: i32) -> Result<String, VariantErr> { Err(VariantErr("i32".into())) }
        fn serialize_i64(self, _: i64) -> Result<String, VariantErr> { Err(VariantErr("i64".into())) }
        fn serialize_u8(self, _: u8) -> Result<String, VariantErr> { Err(VariantErr("u8".into())) }
        fn serialize_u16(self, _: u16) -> Result<String, VariantErr> { Err(VariantErr("u16".into())) }
        fn serialize_u32(self, _: u32) -> Result<String, VariantErr> { Err(VariantErr("u32".into())) }
        fn serialize_u64(self, _: u64) -> Result<String, VariantErr> { Err(VariantErr("u64".into())) }
        fn serialize_f32(self, _: f32) -> Result<String, VariantErr> { Err(VariantErr("f32".into())) }
        fn serialize_f64(self, _: f64) -> Result<String, VariantErr> { Err(VariantErr("f64".into())) }
        fn serialize_char(self, _: char) -> Result<String, VariantErr> { Err(VariantErr("char".into())) }
        fn serialize_str(self, v: &str) -> Result<String, VariantErr> { Ok(v.to_string()) }
        fn serialize_bytes(self, _: &[u8]) -> Result<String, VariantErr> { Err(VariantErr("bytes".into())) }
        fn serialize_none(self) -> Result<String, VariantErr> { Err(VariantErr("none".into())) }
        fn serialize_some<T: ?Sized + Serialize>(self, _: &T) -> Result<String, VariantErr> { Err(VariantErr("some".into())) }
        fn serialize_unit(self) -> Result<String, VariantErr> { Err(VariantErr("unit".into())) }
        fn serialize_unit_struct(self, _: &'static str) -> Result<String, VariantErr> { Err(VariantErr("unit_struct".into())) }
        fn serialize_unit_variant(self, _: &'static str, _: u32, variant: &'static str) -> Result<String, VariantErr> {
            Ok(variant.to_string())
        }
        fn serialize_newtype_struct<T: ?Sized + Serialize>(self, _: &'static str, _: &T) -> Result<String, VariantErr> { Err(VariantErr("newtype_struct".into())) }
        fn serialize_newtype_variant<T: ?Sized + Serialize>(self, _: &'static str, _: u32, _: &'static str, _: &T) -> Result<String, VariantErr> { Err(VariantErr("newtype_variant".into())) }
        fn serialize_seq(self, _: Option<usize>) -> Result<Self::SerializeSeq, VariantErr> { Err(VariantErr("seq".into())) }
        fn serialize_tuple(self, _: usize) -> Result<Self::SerializeTuple, VariantErr> { Err(VariantErr("tuple".into())) }
        fn serialize_tuple_struct(self, _: &'static str, _: usize) -> Result<Self::SerializeTupleStruct, VariantErr> { Err(VariantErr("tuple_struct".into())) }
        fn serialize_tuple_variant(self, _: &'static str, _: u32, _: &'static str, _: usize) -> Result<Self::SerializeTupleVariant, VariantErr> { Err(VariantErr("tuple_variant".into())) }
        fn serialize_map(self, _: Option<usize>) -> Result<Self::SerializeMap, VariantErr> { Err(VariantErr("map".into())) }
        fn serialize_struct(self, _: &'static str, _: usize) -> Result<Self::SerializeStruct, VariantErr> { Err(VariantErr("struct".into())) }
        fn serialize_struct_variant(self, _: &'static str, _: u32, _: &'static str, _: usize) -> Result<Self::SerializeStructVariant, VariantErr> { Err(VariantErr("struct_variant".into())) }
    }

    /// Minimal pure-`serde` serializer that captures struct field keys to verify `camelCase`.
    struct StructKeyCapture(Vec<&'static str>);

    impl SerializeStruct for StructKeyCapture {
        type Ok = Vec<&'static str>;
        type Error = VariantErr;

        fn serialize_field<T: ?Sized + Serialize>(&mut self, key: &'static str, _: &T) -> Result<(), VariantErr> {
            self.0.push(key);
            Ok(())
        }

        fn end(self) -> Result<Vec<&'static str>, VariantErr> {
            Ok(self.0)
        }
    }

    struct FieldNameSerializer;

    impl Serializer for FieldNameSerializer {
        type Ok = Vec<&'static str>;
        type Error = VariantErr;
        type SerializeSeq = Impossible<Self::Ok, VariantErr>;
        type SerializeTuple = Impossible<Self::Ok, VariantErr>;
        type SerializeTupleStruct = Impossible<Self::Ok, VariantErr>;
        type SerializeTupleVariant = Impossible<Self::Ok, VariantErr>;
        type SerializeMap = Impossible<Self::Ok, VariantErr>;
        type SerializeStruct = StructKeyCapture;
        type SerializeStructVariant = Impossible<Self::Ok, VariantErr>;

        fn serialize_bool(self, _: bool) -> Result<Self::Ok, VariantErr> { Err(VariantErr("bool".into())) }
        fn serialize_i8(self, _: i8) -> Result<Self::Ok, VariantErr> { Err(VariantErr("i8".into())) }
        fn serialize_i16(self, _: i16) -> Result<Self::Ok, VariantErr> { Err(VariantErr("i16".into())) }
        fn serialize_i32(self, _: i32) -> Result<Self::Ok, VariantErr> { Err(VariantErr("i32".into())) }
        fn serialize_i64(self, _: i64) -> Result<Self::Ok, VariantErr> { Err(VariantErr("i64".into())) }
        fn serialize_u8(self, _: u8) -> Result<Self::Ok, VariantErr> { Err(VariantErr("u8".into())) }
        fn serialize_u16(self, _: u16) -> Result<Self::Ok, VariantErr> { Err(VariantErr("u16".into())) }
        fn serialize_u32(self, _: u32) -> Result<Self::Ok, VariantErr> { Err(VariantErr("u32".into())) }
        fn serialize_u64(self, _: u64) -> Result<Self::Ok, VariantErr> { Err(VariantErr("u64".into())) }
        fn serialize_f32(self, _: f32) -> Result<Self::Ok, VariantErr> { Err(VariantErr("f32".into())) }
        fn serialize_f64(self, _: f64) -> Result<Self::Ok, VariantErr> { Err(VariantErr("f64".into())) }
        fn serialize_char(self, _: char) -> Result<Self::Ok, VariantErr> { Err(VariantErr("char".into())) }
        fn serialize_str(self, _: &str) -> Result<Self::Ok, VariantErr> { Err(VariantErr("str".into())) }
        fn serialize_bytes(self, _: &[u8]) -> Result<Self::Ok, VariantErr> { Err(VariantErr("bytes".into())) }
        fn serialize_none(self) -> Result<Self::Ok, VariantErr> { Err(VariantErr("none".into())) }
        fn serialize_some<T: ?Sized + Serialize>(self, _: &T) -> Result<Self::Ok, VariantErr> { Err(VariantErr("some".into())) }
        fn serialize_unit(self) -> Result<Self::Ok, VariantErr> { Err(VariantErr("unit".into())) }
        fn serialize_unit_struct(self, _: &'static str) -> Result<Self::Ok, VariantErr> { Err(VariantErr("unit_struct".into())) }
        fn serialize_unit_variant(self, _: &'static str, _: u32, _: &'static str) -> Result<Self::Ok, VariantErr> { Err(VariantErr("unit_variant".into())) }
        fn serialize_newtype_struct<T: ?Sized + Serialize>(self, _: &'static str, _: &T) -> Result<Self::Ok, VariantErr> { Err(VariantErr("newtype_struct".into())) }
        fn serialize_newtype_variant<T: ?Sized + Serialize>(self, _: &'static str, _: u32, _: &'static str, _: &T) -> Result<Self::Ok, VariantErr> { Err(VariantErr("newtype_variant".into())) }
        fn serialize_seq(self, _: Option<usize>) -> Result<Self::SerializeSeq, VariantErr> { Err(VariantErr("seq".into())) }
        fn serialize_tuple(self, _: usize) -> Result<Self::SerializeTuple, VariantErr> { Err(VariantErr("tuple".into())) }
        fn serialize_tuple_struct(self, _: &'static str, _: usize) -> Result<Self::SerializeTupleStruct, VariantErr> { Err(VariantErr("tuple_struct".into())) }
        fn serialize_tuple_variant(self, _: &'static str, _: u32, _: &'static str, _: usize) -> Result<Self::SerializeTupleVariant, VariantErr> { Err(VariantErr("tuple_variant".into())) }
        fn serialize_map(self, _: Option<usize>) -> Result<Self::SerializeMap, VariantErr> { Err(VariantErr("map".into())) }
        fn serialize_struct(self, _: &'static str, _: usize) -> Result<Self::SerializeStruct, VariantErr> { Ok(StructKeyCapture(Vec::new())) }
        fn serialize_struct_variant(self, _: &'static str, _: u32, _: &'static str, _: usize) -> Result<Self::SerializeStructVariant, VariantErr> { Err(VariantErr("struct_variant".into())) }
    }

    fn roundtrip_enum<T>(value: T, expected: &str)
    where
        T: Serialize + for<'de> Deserialize<'de> + PartialEq + fmt::Debug,
    {
        let encoded = value.serialize(UnitVariantCapture).expect("serialize variant");
        assert_eq!(encoded, expected);
        let de: BorrowedStrDeserializer<'_, DeError> = BorrowedStrDeserializer::new(&encoded);
        let decoded = T::deserialize(de).expect("deserialize variant");
        assert_eq!(decoded, value);
    }

    #[test]
    fn ready_returns_bootstrap_sentinel() {
        assert_eq!(ready(), "tara-yantra-core-ready");
    }

    #[test]
    fn immediate_relation_roundtrips_all_five_variants() {
        roundtrip_enum(ImmediateRelation::Father, "Father");
        roundtrip_enum(ImmediateRelation::Mother, "Mother");
        roundtrip_enum(ImmediateRelation::Son, "Son");
        roundtrip_enum(ImmediateRelation::Daughter, "Daughter");
        roundtrip_enum(ImmediateRelation::Wife, "Wife");
    }

    #[test]
    fn core_enums_roundtrip_wire_names() {
        roundtrip_enum(Ayanamsha::Lahiri, "Lahiri");
        roundtrip_enum(Ayanamsha::Kp, "Kp");
        roundtrip_enum(Ayanamsha::Raman, "Raman");
        roundtrip_enum(NodeMode::MeanNode, "MeanNode");
        roundtrip_enum(NodeMode::TrueNode, "TrueNode");
        roundtrip_enum(HouseSystem::WholeSign, "WholeSign");
        roundtrip_enum(HouseSystem::Sripati, "Sripati");
        roundtrip_enum(HouseSystem::Placidus, "Placidus");
        roundtrip_enum(Language::En, "en");
        roundtrip_enum(Language::Kn, "kn");
        roundtrip_enum(Language::Hi, "hi");
    }

    #[test]
    fn family_impact_edge_emits_camel_case_keys_and_omits_none() {
        let edge = FamilyImpactEdge {
            edge_id: "e1".into(),
            from_id: "c1".into(),
            to_id: "c2".into(),
            relation: ImmediateRelation::Wife,
            alternate_note: None,
            shared_axis_note: Some("7th-house link".into()),
        };
        let keys = edge.serialize(FieldNameSerializer).expect("serialize keys");
        assert_eq!(keys, vec!["edgeId", "fromId", "toId", "relation", "sharedAxisNote"]);
    }
}
