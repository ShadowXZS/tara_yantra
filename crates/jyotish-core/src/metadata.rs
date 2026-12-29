//! Pure, zero-I/O calculation metadata & ephemeris capability descriptors.
//! Zero `std::fs`, zero `std::time`, zero `.unwrap()`, zero inline `#[cfg(test)]`.

use crate::contracts::{
    CalculationMetadata, ChartOutput, EphemerisBackend, EphemerisCapabilities,
};
use crate::dashas::format_display_date;
use crate::ephemeris::EPHEMERIS_VERSION;
use serde::{Deserialize, Serialize};

/// Wire envelope adding `calculationMetadata` onto `ChartOutput` without breaking Rust struct literals.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChartWithMetadata {
    #[serde(flatten)]
    pub chart: ChartOutput,
    pub calculation_metadata: CalculationMetadata,
}

/// Canonical coordinate frame used by Tara Yantra's sidereal engine.
pub const COORDINATE_CONVENTION: &str = "Sidereal / Geocentric";
/// Label reported when optional in-memory `.se1` ephemeris data is active.
pub const SE1_SOURCE_LABEL: &str = "swisseph-rs 0.4.1 (.se1)";

/// Formats signed minutes east of UTC into deterministic `UTC±HH:MM` notation.
pub fn format_timezone_offset(offset_minutes: i32) -> String {
    let clamped = offset_minutes.clamp(-840, 840);
    let sign = if clamped < 0 { '-' } else { '+' };
    let abs = clamped.abs();
    format!("UTC{sign}{:02}:{:02}", abs / 60, abs % 60)
}

/// Formats local birth/evaluation timestamp string as `YYYY-MM-DDTHH:MM[:SS]`.
pub fn format_local_timestamp_iso(date_iso: &str, time_local: &str) -> String {
    let d = date_iso.trim();
    let t = time_local.trim();
    if t.is_empty() {
        return d.to_string();
    }
    let norm_time = if t.len() == 5 {
        format!("{t}:00")
    } else {
        t.to_string()
    };
    format!("{d}T{norm_time}")
}

/// Resolves the human-readable backend label and `.se1` active flag.
pub fn ephemeris_source_descriptor(backend: EphemerisBackend) -> (&'static str, bool) {
    match backend {
        EphemerisBackend::Moshier => (EPHEMERIS_VERSION, false),
        EphemerisBackend::Se1Memory => (SE1_SOURCE_LABEL, true),
    }
}

/// Returns static WASM ephemeris backend capabilities (Moshier default, optional `.se1` note).
pub fn ephemeris_capabilities() -> EphemerisCapabilities {
    EphemerisCapabilities {
        default_backend: EphemerisBackend::Moshier,
        se1_loaded_in_wasm: false,
        engine_version: EPHEMERIS_VERSION.to_string(),
        se1_optional_supported_note:
            "Moshier default active; optional .se1 ephemeris files are not loaded in WASM."
                .to_string(),
    }
}

/// Builds structured `CalculationMetadata` from a `ChartOutput` and explicit backend mode.
pub fn build_calculation_metadata(
    chart: &ChartOutput,
    backend: EphemerisBackend,
) -> CalculationMetadata {
    let (label, uses_se1_data) = ephemeris_source_descriptor(backend);
    CalculationMetadata {
        ayanamsha_mode: chart.badge.ayanamsha,
        ayanamsha_deg: chart.ayanamsha_deg,
        node_mode: chart.badge.node_mode,
        coordinate_convention: COORDINATE_CONVENTION.to_string(),
        house_system: chart.badge.house_system,
        ephemeris_backend: backend,
        ephemeris_source_label: label.to_string(),
        uses_se1_data,
        timestamp_ut_iso: chart.badge.computed_at_iso.clone(),
        local_timestamp_iso: format_local_timestamp_iso(
            &chart.input.birth_date_iso,
            &chart.input.birth_time_local,
        ),
        local_display_date: format_display_date(&chart.input.birth_date_iso),
        timezone_offset_minutes: chart.input.timezone_offset_minutes,
        timezone_label: format_timezone_offset(chart.input.timezone_offset_minutes),
        julian_day_ut: chart.julian_day_ut,
        birth_time_approximate: chart.badge.birth_time_approximate,
    }
}

/// Derives deterministic `CalculationMetadata` from any `ChartOutput`.
pub fn metadata_from_chart(chart: &ChartOutput) -> CalculationMetadata {
    build_calculation_metadata(chart, chart.badge.backend)
}

/// Wraps a `ChartOutput` with its derived `CalculationMetadata` for WASM wire serialization.
pub fn attach_calculation_metadata(chart: ChartOutput) -> ChartWithMetadata {
    let calculation_metadata = metadata_from_chart(&chart);
    ChartWithMetadata { chart, calculation_metadata }
}
