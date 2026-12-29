//! WASM-safe integration tests for deterministic Shadbala Summary computation.
//! Zero `std::fs`, zero `std::time`, zero extra crate dependencies.

use jyotish_core::contracts::{
    Ayanamsha, ChartInput, DomainErrorCode, EphemerisBackend, GrahaId, HouseSystem, Language,
    NodeMode, ShadbalaGrade,
};
use jyotish_core::ephemeris::compute_chart;
use jyotish_core::shadbala_summary::{compute_shadbala_summary, summarize_shadbala};
use jyotish_core::strengths::compute_shadbala;

fn sample_chart_input() -> ChartInput {
    ChartInput {
        client_id: "shadbala-test".to_string(),
        birth_date_iso: "1992-07-15".to_string(),
        birth_time_local: "06:30:00".to_string(),
        timezone_offset_minutes: 330,
        latitude_deg: 12.9716,
        longitude_deg: 77.5946,
        place_label: "Bengaluru".to_string(),
        birth_time_approximate: false,
        ayanamsha: Ayanamsha::Lahiri,
        node_mode: NodeMode::TrueNode,
        house_system: HouseSystem::WholeSign,
        backend: EphemerisBackend::Moshier,
        language: Language::En,
    }
}

#[test]
fn compute_shadbala_summary_produces_ranked_seven_grahas_for_real_chart() {
    let chart = compute_chart(&sample_chart_input()).expect("chart computes");
    let summary = compute_shadbala_summary(chart.julian_day_ut, chart.ascendant_deg, &chart.grahas)
        .expect("shadbala summary computes");

    assert_eq!(summary.entries.len(), 7);
    assert!(summary.average_rupas.is_finite() && summary.average_rupas > 0.0);
    assert!(summary.average_ratio.is_finite() && summary.average_ratio > 0.0);
    assert!(summary.strong_count <= 7);

    let ranks: Vec<u8> = summary.entries.iter().map(|e| e.rank).collect();
    for expected in 1..=7_u8 {
        assert!(ranks.contains(&expected), "missing rank {expected}");
    }

    let strongest = summary
        .entries
        .iter()
        .find(|e| e.graha == summary.strongest_graha)
        .expect("strongest graha present");
    let weakest = summary
        .entries
        .iter()
        .find(|e| e.graha == summary.weakest_graha)
        .expect("weakest graha present");
    assert_eq!(strongest.rank, 1);
    assert_eq!(weakest.rank, 7);
    assert!(strongest.shadbala_ratio >= weakest.shadbala_ratio);
    assert_eq!(
        summary.strong_count as usize,
        summary.entries.iter().filter(|e| e.is_strong).count()
    );
}

#[test]
fn summarize_shadbala_matches_raw_report_and_assigns_deterministic_grades() {
    let chart = compute_chart(&sample_chart_input()).expect("chart computes");
    let raw = compute_shadbala(chart.julian_day_ut, chart.ascendant_deg, &chart.grahas)
        .expect("raw shadbala computes");
    let summary = summarize_shadbala(&raw).expect("summarize succeeds");

    for entry in &summary.entries {
        let orig = raw
            .entries
            .iter()
            .find(|r| r.graha == entry.graha)
            .expect("raw entry matches");
        assert!((entry.total_rupas - orig.total_rupas).abs() < 1e-9);
        assert!((entry.required_rupas - orig.required_rupas).abs() < 1e-9);
        assert!((entry.shadbala_ratio - orig.shadbala_ratio).abs() < 1e-9);
        assert!((entry.total_shashtiamsa - orig.total_shashtiamsa).abs() < 1e-9);
        assert_eq!(entry.is_strong, orig.is_strong);

        let expected_grade = if entry.shadbala_ratio >= 1.15 {
            ShadbalaGrade::Strong
        } else if entry.shadbala_ratio >= 0.9 {
            ShadbalaGrade::Balanced
        } else {
            ShadbalaGrade::NeedsSupport
        };
        assert_eq!(entry.grade, expected_grade);
        assert!(matches!(
            entry.graha,
            GrahaId::Sun
                | GrahaId::Moon
                | GrahaId::Mars
                | GrahaId::Mercury
                | GrahaId::Jupiter
                | GrahaId::Venus
                | GrahaId::Saturn
        ));
    }
}

#[test]
fn compute_shadbala_summary_rejects_non_finite_and_missing_grahas() {
    let chart = compute_chart(&sample_chart_input()).expect("chart computes");
    let nan_err = compute_shadbala_summary(f64::NAN, chart.ascendant_deg, &chart.grahas)
        .expect_err("NaN jd rejected");
    assert_eq!(nan_err.code, DomainErrorCode::InvalidInput);

    let short = &chart.grahas[..3];
    let missing_err = compute_shadbala_summary(chart.julian_day_ut, chart.ascendant_deg, short)
        .expect_err("incomplete grahas rejected");
    assert_eq!(missing_err.code, DomainErrorCode::InvalidInput);
}

#[test]
fn shadbala_summary_module_is_wasm_safe_without_fs_or_time() {
    let src = include_str!("../src/shadbala_summary.rs");
    assert!(!src.contains("std::fs"), "must not use std::fs");
    assert!(!src.contains("std::time"), "must not use std::time");
    assert!(!src.contains("#[cfg(test)]"), "no inline test module");
    assert!(!src.contains(".unwrap("), "no .unwrap() calls");
}
