//! Pure, zero-I/O Shadbala summary helper producing ranked 7-graha totals and grades.
//! Pure WASM-safe module with no filesystem, wall-clock, panic unwrap, or inline tests.

use crate::contracts::{
    DomainError, DomainErrorCode, GrahaPosition, ShadbalaGrade, ShadbalaSummaryEntry,
    ShadbalaSummaryReport,
};
use crate::strengths::{compute_shadbala, ShadbalaEntry, ShadbalaReport};

const STRONG_RATIO_THRESHOLD: f64 = 1.15;
const BALANCED_RATIO_THRESHOLD: f64 = 0.9;

/// Classifies a planet's Shadbala ratio into a deterministic consultation strength grade.
pub fn grade_from_ratio(ratio: f64) -> ShadbalaGrade {
    if ratio >= STRONG_RATIO_THRESHOLD {
        ShadbalaGrade::Strong
    } else if ratio >= BALANCED_RATIO_THRESHOLD {
        ShadbalaGrade::Balanced
    } else {
        ShadbalaGrade::NeedsSupport
    }
}

fn to_summary_entry(entry: &ShadbalaEntry, rank: u8) -> ShadbalaSummaryEntry {
    ShadbalaSummaryEntry {
        graha: entry.graha,
        sthana_bala: entry.sthana_bala,
        dig_bala: entry.dig_bala,
        kala_bala: entry.kala_bala,
        chesta_bala: entry.chesta_bala,
        naisargika_bala: entry.naisargika_bala,
        drik_bala: entry.drik_bala,
        total_shashtiamsa: entry.total_shashtiamsa,
        total_rupas: entry.total_rupas,
        required_rupas: entry.required_rupas,
        shadbala_ratio: entry.shadbala_ratio,
        rank,
        is_strong: entry.is_strong,
        grade: grade_from_ratio(entry.shadbala_ratio),
    }
}

fn rank_indices(entries: &[ShadbalaEntry]) -> Vec<usize> {
    let mut order: Vec<usize> = (0..entries.len()).collect();
    order.sort_by(|&a, &b| {
        entries[b]
            .shadbala_ratio
            .total_cmp(&entries[a].shadbala_ratio)
            .then_with(|| entries[b].total_rupas.total_cmp(&entries[a].total_rupas))
    });
    order
}

/// Summarizes a computed `ShadbalaReport` into ranked entries, strongest/weakest, and averages.
pub fn summarize_shadbala(report: &ShadbalaReport) -> Result<ShadbalaSummaryReport, DomainError> {
    if report.entries.is_empty() {
        return Err(invalid_err("shadbala report contains no entries", "entries"));
    }
    for e in &report.entries {
        if !e.total_rupas.is_finite() || !e.shadbala_ratio.is_finite() {
            return Err(invalid_err("shadbala values must be finite", "entries"));
        }
    }
    let order = rank_indices(&report.entries);
    let mut ranks = vec![0_u8; report.entries.len()];
    for (pos, &idx) in order.iter().enumerate() {
        ranks[idx] = (pos + 1).min(u8::MAX as usize) as u8;
    }
    let entries: Vec<ShadbalaSummaryEntry> = report
        .entries
        .iter()
        .enumerate()
        .map(|(i, e)| to_summary_entry(e, ranks[i]))
        .collect();
    let count = entries.len() as f64;
    let sum_rupas: f64 = entries.iter().map(|e| e.total_rupas).sum();
    let sum_ratio: f64 = entries.iter().map(|e| e.shadbala_ratio).sum();
    let strong_count = entries.iter().filter(|e| e.is_strong).count().min(u8::MAX as usize) as u8;
    let strongest_graha = report.entries[order[0]].graha;
    let weakest_graha = report.entries[order[order.len() - 1]].graha;
    Ok(ShadbalaSummaryReport {
        entries,
        strongest_graha,
        weakest_graha,
        average_rupas: sum_rupas / count,
        average_ratio: sum_ratio / count,
        strong_count,
    })
}

/// Computes 6-fold Shadbala and summarizes it for all 7 classical grahas.
pub fn compute_shadbala_summary(
    jd_ut: f64,
    asc_deg: f64,
    grahas: &[GrahaPosition],
) -> Result<ShadbalaSummaryReport, DomainError> {
    let report = compute_shadbala(jd_ut, asc_deg, grahas)?;
    summarize_shadbala(&report)
}

fn invalid_err(message: &'static str, field: &'static str) -> DomainError {
    DomainError {
        code: DomainErrorCode::InvalidInput,
        message: message.to_string(),
        field: Some(field.to_string()),
    }
}
