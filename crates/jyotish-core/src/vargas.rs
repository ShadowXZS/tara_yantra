//! Pure, zero-I/O Shodashvarga (`D1`–`D60`) divisional chart mapper.
//! Implements classical Parashara (BPHS) sign and degree formulas with zero heap churn.

use crate::contracts::{DomainError, DomainErrorCode, GrahaPosition, GrahaSignEntry, VargaId, VargaSummary};
use serde::{Deserialize, Serialize};

/// Canonical ordered array of all 16 Shodashavarga divisional charts.
pub const ALL_VARGAS: [VargaId; 16] = [
    VargaId::D1, VargaId::D2, VargaId::D3, VargaId::D4,
    VargaId::D7, VargaId::D9, VargaId::D10, VargaId::D12,
    VargaId::D16, VargaId::D20, VargaId::D24, VargaId::D27,
    VargaId::D30, VargaId::D40, VargaId::D45, VargaId::D60,
];

/// Divisional placement for a single longitude: `sign_index` in `0..12`, `degree_in_sign` in `[0, 30)`.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VargaPosition {
    pub varga: VargaId,
    pub sign_index: u8,
    pub degree_in_sign: f64,
}

/// Maps a sidereal longitude (`0..360`) into a Shodashavarga sign and normalized degree.
pub fn map_varga_position(varga: VargaId, longitude_deg: f64) -> Result<VargaPosition, DomainError> {
    if !longitude_deg.is_finite() {
        return Err(DomainError {
            code: DomainErrorCode::InvalidInput,
            message: "longitude_deg must be finite".to_string(),
            field: Some("longitudeDeg".to_string()),
        });
    }
    let norm = longitude_deg.rem_euclid(360.0);
    let safe_norm = if norm >= 360.0 { 0.0 } else { norm };
    let sign = (safe_norm / 30.0).floor().min(11.0) as u8;
    let deg = (safe_norm - f64::from(sign) * 30.0).clamp(0.0, 30.0 - 1e-12);
    let (sign_index, degree_in_sign) = map_varga_inner(varga, sign, deg);
    Ok(VargaPosition { varga, sign_index: sign_index % 12, degree_in_sign: clamp_deg30(degree_in_sign) })
}

/// Maps a sidereal longitude into its Shodashavarga sign index (`0..12`).
pub fn map_varga_sign(varga: VargaId, longitude_deg: f64) -> Result<u8, DomainError> {
    map_varga_position(varga, longitude_deg).map(|p| p.sign_index)
}

/// Computes all 16 Shodashavarga positions for a single longitude with zero heap allocation.
pub fn compute_all_varga_positions(longitude_deg: f64) -> Result<[VargaPosition; 16], DomainError> {
    if !longitude_deg.is_finite() {
        return Err(DomainError {
            code: DomainErrorCode::InvalidInput,
            message: "longitude_deg must be finite".to_string(),
            field: Some("longitudeDeg".to_string()),
        });
    }
    let mut out = [VargaPosition { varga: VargaId::D1, sign_index: 0, degree_in_sign: 0.0 }; 16];
    for (idx, varga) in ALL_VARGAS.iter().copied().enumerate() {
        out[idx] = map_varga_position(varga, longitude_deg)?;
    }
    Ok(out)
}

/// Builds a contract `VargaSummary` for one divisional chart.
pub fn compute_varga_summary(
    varga: VargaId,
    asc_deg: f64,
    grahas: &[GrahaPosition],
) -> Result<VargaSummary, DomainError> {
    let ascendant_sign_index = map_varga_sign(varga, asc_deg)?;
    let mut graha_signs = Vec::with_capacity(grahas.len());
    for g in grahas {
        graha_signs.push(GrahaSignEntry {
            graha: g.graha,
            sign_index: map_varga_sign(varga, g.longitude_deg)?,
        });
    }
    Ok(VargaSummary { varga, ascendant_sign_index, graha_signs })
}

/// Builds contract `VargaSummary` records for all 16 Shodashavarga charts (`D1`–`D60`).
pub fn compute_all_vargas(asc_deg: f64, grahas: &[GrahaPosition]) -> Result<Vec<VargaSummary>, DomainError> {
    let mut summaries = Vec::with_capacity(ALL_VARGAS.len());
    for varga in ALL_VARGAS {
        summaries.push(compute_varga_summary(varga, asc_deg, grahas)?);
    }
    Ok(summaries)
}

fn map_varga_inner(varga: VargaId, s: u8, d: f64) -> (u8, f64) {
    let odd = s.is_multiple_of(2); // Aries(0) is 1st (odd) sign; Taurus(1) is 2nd (even) sign.
    match varga {
        VargaId::D1 => (s, d),
        VargaId::D2 => uniform(d, 2, |p| match (odd, p) { (true, 0) | (false, 1) => 4, _ => 3 }),
        VargaId::D3 => uniform(d, 3, |p| s + p * 4),
        VargaId::D4 => uniform(d, 4, |p| s + p * 3),
        VargaId::D7 => uniform(d, 7, |p| if odd { s + p } else { s + 6 + p }),
        VargaId::D9 => uniform(d, 9, |p| s * 9 + p),
        VargaId::D10 => uniform(d, 10, |p| if odd { s + p } else { s + 8 + p }),
        VargaId::D12 => uniform(d, 12, |p| s + p),
        VargaId::D16 => uniform(d, 16, |p| (s % 3) * 4 + p),
        VargaId::D20 => uniform(d, 20, |p| match s % 3 { 0 => 0, 1 => 8, _ => 4 } + p),
        VargaId::D24 => uniform(d, 24, |p| if odd { 4 + p } else { 3 + p }),
        VargaId::D27 => uniform(d, 27, |p| (s % 4) * 3 + p),
        VargaId::D30 => map_trimshamsha(odd, d),
        VargaId::D40 => uniform(d, 40, |p| if odd { p } else { 6 + p }),
        VargaId::D45 => uniform(d, 45, |p| (s % 3) * 4 + p),
        VargaId::D60 => uniform(d, 60, |p| s + p),
    }
}

#[inline]
fn uniform<F: FnOnce(u8) -> u8>(deg: f64, parts: u8, sign_fn: F) -> (u8, f64) {
    let scaled = deg * f64::from(parts);
    let idx = (scaled / 30.0).floor().min(f64::from(parts - 1)) as u8;
    let rem = scaled - f64::from(idx) * 30.0;
    (sign_fn(idx) % 12, clamp_deg30(rem))
}

fn map_trimshamsha(odd: bool, deg: f64) -> (u8, f64) {
    const ODD_SEG: [(f64, u8); 5] = [(5.0, 0), (10.0, 10), (18.0, 8), (25.0, 2), (30.0, 6)];
    const EVEN_SEG: [(f64, u8); 5] = [(5.0, 1), (12.0, 5), (20.0, 11), (25.0, 9), (30.0, 7)];
    let table = if odd { ODD_SEG } else { EVEN_SEG };
    let mut start = 0.0;
    for (end, sign) in table {
        if deg < end || end == 30.0 {
            let norm = ((deg - start) / (end - start)) * 30.0;
            return (sign, clamp_deg30(norm));
        }
        start = end;
    }
    (table[4].1, 0.0)
}

#[inline]
fn clamp_deg30(deg: f64) -> f64 {
    if !deg.is_finite() || deg < 0.0 { 0.0 } else if deg >= 30.0 { 30.0 - 1e-12 } else { deg }
}
