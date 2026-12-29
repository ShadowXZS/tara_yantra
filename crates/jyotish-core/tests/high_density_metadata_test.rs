//! WASM-safe integration tests for structured Calculation Metadata (`jyotish-core`).
//! Zero `std::fs`, zero `std::time`, zero extra crate dependencies.

use jyotish_core::contracts::{
    Ayanamsha, ChartInput, EphemerisBackend, HouseSystem, Language, NodeMode,
};
use jyotish_core::ephemeris::compute_chart;
use jyotish_core::metadata::{
    attach_calculation_metadata, build_calculation_metadata, ephemeris_capabilities,
    format_timezone_offset, metadata_from_chart, COORDINATE_CONVENTION,
};
use serde::ser::{Impossible, Serialize, SerializeStruct, Serializer};
use std::fmt;

#[derive(Debug)]
struct CapErr(String);
impl fmt::Display for CapErr {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result { f.write_str(&self.0) }
}
impl std::error::Error for CapErr {}
impl serde::ser::Error for CapErr {
    fn custom<T: fmt::Display>(msg: T) -> Self { Self(msg.to_string()) }
}

struct FieldListCapture(Vec<&'static str>);
impl SerializeStruct for FieldListCapture {
    type Ok = Vec<&'static str>;
    type Error = CapErr;
    fn serialize_field<T: ?Sized + Serialize>(&mut self, key: &'static str, _value: &T) -> Result<(), CapErr> {
        self.0.push(key);
        Ok(())
    }
    fn end(self) -> Result<Vec<&'static str>, CapErr> { Ok(self.0) }
}

struct StructFieldSer;
impl Serializer for StructFieldSer {
    type Ok = Vec<&'static str>;
    type Error = CapErr;
    type SerializeSeq = Impossible<Self::Ok, CapErr>;
    type SerializeTuple = Impossible<Self::Ok, CapErr>;
    type SerializeTupleStruct = Impossible<Self::Ok, CapErr>;
    type SerializeTupleVariant = Impossible<Self::Ok, CapErr>;
    type SerializeMap = Impossible<Self::Ok, CapErr>;
    type SerializeStruct = FieldListCapture;
    type SerializeStructVariant = Impossible<Self::Ok, CapErr>;
    fn serialize_bool(self, _: bool) -> Result<Self::Ok, CapErr> { Err(CapErr("bool".into())) }
    fn serialize_i8(self, _: i8) -> Result<Self::Ok, CapErr> { Err(CapErr("i8".into())) }
    fn serialize_i16(self, _: i16) -> Result<Self::Ok, CapErr> { Err(CapErr("i16".into())) }
    fn serialize_i32(self, _: i32) -> Result<Self::Ok, CapErr> { Err(CapErr("i32".into())) }
    fn serialize_i64(self, _: i64) -> Result<Self::Ok, CapErr> { Err(CapErr("i64".into())) }
    fn serialize_u8(self, _: u8) -> Result<Self::Ok, CapErr> { Err(CapErr("u8".into())) }
    fn serialize_u16(self, _: u16) -> Result<Self::Ok, CapErr> { Err(CapErr("u16".into())) }
    fn serialize_u32(self, _: u32) -> Result<Self::Ok, CapErr> { Err(CapErr("u32".into())) }
    fn serialize_u64(self, _: u64) -> Result<Self::Ok, CapErr> { Err(CapErr("u64".into())) }
    fn serialize_f32(self, _: f32) -> Result<Self::Ok, CapErr> { Err(CapErr("f32".into())) }
    fn serialize_f64(self, _: f64) -> Result<Self::Ok, CapErr> { Err(CapErr("f64".into())) }
    fn serialize_char(self, _: char) -> Result<Self::Ok, CapErr> { Err(CapErr("char".into())) }
    fn serialize_str(self, _: &str) -> Result<Self::Ok, CapErr> { Err(CapErr("str".into())) }
    fn serialize_bytes(self, _: &[u8]) -> Result<Self::Ok, CapErr> { Err(CapErr("bytes".into())) }
    fn serialize_none(self) -> Result<Self::Ok, CapErr> { Err(CapErr("none".into())) }
    fn serialize_some<T: ?Sized + Serialize>(self, _: &T) -> Result<Self::Ok, CapErr> { Err(CapErr("some".into())) }
    fn serialize_unit(self) -> Result<Self::Ok, CapErr> { Err(CapErr("unit".into())) }
    fn serialize_unit_struct(self, _: &'static str) -> Result<Self::Ok, CapErr> { Err(CapErr("unit_s".into())) }
    fn serialize_unit_variant(self, _: &'static str, _: u32, _: &'static str) -> Result<Self::Ok, CapErr> { Err(CapErr("uv".into())) }
    fn serialize_newtype_struct<T: ?Sized + Serialize>(self, _: &'static str, _: &T) -> Result<Self::Ok, CapErr> { Err(CapErr("ns".into())) }
    fn serialize_newtype_variant<T: ?Sized + Serialize>(self, _: &'static str, _: u32, _: &'static str, _: &T) -> Result<Self::Ok, CapErr> { Err(CapErr("nv".into())) }
    fn serialize_seq(self, _: Option<usize>) -> Result<Self::SerializeSeq, CapErr> { Err(CapErr("seq".into())) }
    fn serialize_tuple(self, _: usize) -> Result<Self::SerializeTuple, CapErr> { Err(CapErr("tup".into())) }
    fn serialize_tuple_struct(self, _: &'static str, _: usize) -> Result<Self::SerializeTupleStruct, CapErr> { Err(CapErr("ts".into())) }
    fn serialize_tuple_variant(self, _: &'static str, _: u32, _: &'static str, _: usize) -> Result<Self::SerializeTupleVariant, CapErr> { Err(CapErr("tv".into())) }
    fn serialize_map(self, _: Option<usize>) -> Result<Self::SerializeMap, CapErr> { Err(CapErr("map".into())) }
    fn serialize_struct(self, _: &'static str, _: usize) -> Result<Self::SerializeStruct, CapErr> { Ok(FieldListCapture(Vec::new())) }
    fn serialize_struct_variant(self, _: &'static str, _: u32, _: &'static str, _: usize) -> Result<Self::SerializeStructVariant, CapErr> { Err(CapErr("sv".into())) }
}

fn sample_input(ayanamsha: Ayanamsha, node_mode: NodeMode, tz_min: i32) -> ChartInput {
    ChartInput {
        client_id: "meta-test".to_string(),
        birth_date_iso: "1992-07-15".to_string(),
        birth_time_local: "06:30:00".to_string(),
        timezone_offset_minutes: tz_min,
        latitude_deg: 12.9716,
        longitude_deg: 77.5946,
        place_label: "Bengaluru".to_string(),
        birth_time_approximate: false,
        ayanamsha,
        node_mode,
        house_system: HouseSystem::Sripati,
        backend: EphemerisBackend::Moshier,
        language: Language::En,
    }
}

#[test]
fn compute_chart_populates_structured_calculation_metadata() {
    let chart = compute_chart(&sample_input(Ayanamsha::Lahiri, NodeMode::TrueNode, 330))
        .expect("Moshier chart should compute");
    let wrapped = attach_calculation_metadata(chart.clone());
    let meta = &wrapped.calculation_metadata;

    assert_eq!(meta.ayanamsha_mode, Ayanamsha::Lahiri);
    assert!((meta.ayanamsha_deg - chart.ayanamsha_deg).abs() < 1e-9);
    assert!(meta.ayanamsha_deg > 20.0 && meta.ayanamsha_deg < 26.0);
    assert_eq!(meta.node_mode, NodeMode::TrueNode);
    assert_eq!(meta.coordinate_convention, COORDINATE_CONVENTION);
    assert_eq!(meta.house_system, HouseSystem::Sripati);
    assert_eq!(meta.ephemeris_backend, EphemerisBackend::Moshier);
    assert!(!meta.uses_se1_data);
    assert!(meta.ephemeris_source_label.contains("Moshier"));
    assert_eq!(meta.local_display_date, "15/07/1992");
    assert_eq!(meta.local_timestamp_iso, "1992-07-15T06:30:00");
    assert_eq!(meta.timezone_offset_minutes, 330);
    assert_eq!(meta.timezone_label, "UTC+05:30");
    assert!((meta.julian_day_ut - chart.julian_day_ut).abs() < 1e-9);
    assert!(!meta.birth_time_approximate);
}

#[test]
fn metadata_reflects_ayanamsha_node_and_negative_timezone() {
    let chart = compute_chart(&sample_input(Ayanamsha::Kp, NodeMode::MeanNode, -300))
        .expect("KP MeanNode chart should compute");
    let meta = metadata_from_chart(&chart);

    assert_eq!(meta.ayanamsha_mode, Ayanamsha::Kp);
    assert_eq!(meta.node_mode, NodeMode::MeanNode);
    assert_eq!(meta.timezone_offset_minutes, -300);
    assert_eq!(meta.timezone_label, "UTC-05:00");
    assert_eq!(format_timezone_offset(0), "UTC+00:00");
    assert_eq!(format_timezone_offset(345), "UTC+05:45");
    assert_eq!(format_timezone_offset(-210), "UTC-03:30");
}

#[test]
fn metadata_distinguishes_moshier_and_optional_se1_indicator() {
    let caps = ephemeris_capabilities();
    assert_eq!(caps.default_backend, EphemerisBackend::Moshier);
    assert!(!caps.se1_loaded_in_wasm);
    assert!(caps.se1_optional_supported_note.contains(".se1"));

    let chart = compute_chart(&sample_input(Ayanamsha::Raman, NodeMode::TrueNode, 330))
        .expect("Raman chart should compute");
    let se1_meta = build_calculation_metadata(&chart, EphemerisBackend::Se1Memory);
    assert_eq!(se1_meta.ephemeris_backend, EphemerisBackend::Se1Memory);
    assert!(se1_meta.uses_se1_data);
    assert!(se1_meta.ephemeris_source_label.contains(".se1"));

    let moshier_meta = build_calculation_metadata(&chart, EphemerisBackend::Moshier);
    assert!(!moshier_meta.uses_se1_data);
    assert!(moshier_meta.ephemeris_source_label.contains("Moshier"));
}

#[test]
fn chart_and_metadata_wire_field_names_match_camel_case_contract() {
    let chart = compute_chart(&sample_input(Ayanamsha::Lahiri, NodeMode::MeanNode, 330))
        .expect("chart computes");
    let wrapped = attach_calculation_metadata(chart.clone());
    let meta_fields = wrapped
        .calculation_metadata
        .serialize(StructFieldSer)
        .expect("meta fields");
    for key in [
        "ayanamshaMode", "ayanamshaDeg", "nodeMode", "coordinateConvention",
        "houseSystem", "ephemerisBackend", "ephemerisSourceLabel", "usesSe1Data",
        "timestampUtIso", "localTimestampIso", "localDisplayDate",
        "timezoneOffsetMinutes", "timezoneLabel", "julianDayUt", "birthTimeApproximate",
    ] {
        assert!(meta_fields.contains(&key), "missing wire field: {key}");
    }

    let fallback_meta = metadata_from_chart(&chart);
    assert_eq!(fallback_meta.local_display_date, "15/07/1992");
    assert_eq!(fallback_meta.timezone_label, "UTC+05:30");
}
