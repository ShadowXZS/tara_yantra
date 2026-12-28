//! Pure, zero-I/O house cusp division & Bhava Chalit divergence module.
//! Supports `WholeSign`, `Sripati`, and `Placidus` using sidereal cusp inputs.

use crate::contracts::{
    ChartOutput, DomainError, DomainErrorCode, GrahaId, GrahaPosition, HouseCusp, HouseSystem,
};
use serde::{Deserialize, Serialize};

/// Graha placement comparing Rashi (sign-based) house vs. Bhava (cusp-based) house.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BhavaPlacement {
    pub graha: GrahaId,
    pub longitude_deg: f64,
    pub rashi_sign_index: u8,
    pub rashi_house: u8,
    pub bhava_house: u8,
    pub degree_in_sign: f64,
}

/// Explicit divergence record emitted when a graha's Bhava house differs from its Rashi house.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChalitShift {
    pub graha: GrahaId,
    pub rashi_sign_index: u8,
    pub rashi_house: u8,
    pub bhava_house: u8,
    /// Shortest signed house shift (`-6..=6`), e.g. `-1` (prev Bhava) or `+1` (next Bhava).
    pub shift_delta: i8,
    pub crossed_cusp_deg: f64,
}

/// Full Bhava Chalit analysis report for a chart under the selected house system.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BhavaChalitReport {
    pub house_system: HouseSystem,
    pub ascendant_deg: f64,
    pub ascendant_sign_index: u8,
    pub cusps: Vec<HouseCusp>,
    pub placements: Vec<BhavaPlacement>,
    pub shifts: Vec<ChalitShift>,
}

/// Normalizes an ecliptic angle into `[0.0, 360.0)`.
#[inline]
pub fn normalize_deg(deg: f64) -> f64 {
    let n = deg.rem_euclid(360.0);
    if n >= 360.0 { 0.0 } else { n }
}

/// Computes zodiac sign index (`0..12`, Aries=0 .. Pisces=11).
#[inline]
pub fn sign_index(lon_deg: f64) -> u8 {
    (normalize_deg(lon_deg) / 30.0).floor().min(11.0) as u8
}

/// Computes degree offset within sign in `[0.0, 30.0)`.
#[inline]
pub fn degree_in_sign(lon_deg: f64) -> f64 {
    let d = normalize_deg(lon_deg).rem_euclid(30.0);
    if d >= 30.0 { 0.0 } else { d }
}

/// Computes the Whole Sign house number (`1..=12`) for a longitude given the Ascendant.
#[inline]
pub fn rashi_house(lon_deg: f64, asc_deg: f64) -> u8 {
    let diff = (i32::from(sign_index(lon_deg)) - i32::from(sign_index(asc_deg))).rem_euclid(12);
    (diff + 1) as u8
}

/// Builds 12 Whole Sign house cusps starting from the Ascendant's sign (`0°` of that sign).
pub fn whole_sign_cusps(asc_deg: f64) -> [HouseCusp; 12] {
    let base_sign = sign_index(asc_deg);
    core::array::from_fn(|i| {
        let s = (base_sign + i as u8) % 12;
        HouseCusp { house_number: (i + 1) as u8, longitude_deg: f64::from(s) * 30.0, sign_index: s }
    })
}

/// Computes classical Sripati (Porphyry-midpoint) Bhava Sandhi start cusps from sidereal ASC & MC.
pub fn sripati_cusps_from_midpoints(asc_deg: f64, mc_deg: f64) -> Result<[HouseCusp; 12], DomainError> {
    ensure_finite(asc_deg, "ascendantDeg")?;
    ensure_finite(mc_deg, "mcDeg")?;
    let mut madhya = [0.0_f64; 12];
    madhya[0] = normalize_deg(asc_deg);
    madhya[9] = normalize_deg(mc_deg);
    madhya[6] = normalize_deg(madhya[0] + 180.0);
    madhya[3] = normalize_deg(madhya[9] + 180.0);
    let q1 = normalize_deg(madhya[3] - madhya[0]);
    let q2 = normalize_deg(madhya[6] - madhya[3]);
    if q1 <= 0.0 || q2 <= 0.0 {
        return Err(invalid_err("degenerate ASC/MC geometry for Sripati cusps", "mcDeg"));
    }
    for step in 1..=2 {
        madhya[step] = normalize_deg(madhya[0] + q1 * (step as f64 / 3.0));
        madhya[step + 3] = normalize_deg(madhya[3] + q2 * (step as f64 / 3.0));
        madhya[step + 6] = normalize_deg(madhya[step] + 180.0);
        madhya[step + 9] = normalize_deg(madhya[step + 3] + 180.0);
    }
    Ok(core::array::from_fn(|i| {
        let prev = madhya[(i + 11) % 12];
        let lon = normalize_deg(prev + normalize_deg(madhya[i] - prev) * 0.5);
        HouseCusp { house_number: (i + 1) as u8, longitude_deg: lon, sign_index: sign_index(lon) }
    }))
}

/// Resolves and validates 12 ordered house cusps for the requested `HouseSystem`.
pub fn build_cusps(
    house_system: HouseSystem,
    asc_deg: f64,
    sidereal_cusps: Option<&[HouseCusp]>,
) -> Result<Vec<HouseCusp>, DomainError> {
    ensure_finite(asc_deg, "ascendantDeg")?;
    if house_system == HouseSystem::WholeSign {
        return Ok(whole_sign_cusps(asc_deg).to_vec());
    }
    let raw = sidereal_cusps.ok_or_else(|| {
        invalid_err("12 sidereal cusps are required for Sripati/Placidus", "houses")
    })?;
    if raw.len() != 12 {
        return Err(invalid_err("expected exactly 12 house cusps", "houses"));
    }
    let mut normalized = Vec::with_capacity(12);
    for (idx, c) in raw.iter().enumerate() {
        ensure_finite(c.longitude_deg, "houses")?;
        let lon = normalize_deg(c.longitude_deg);
        normalized.push(HouseCusp {
            house_number: (idx + 1) as u8,
            longitude_deg: lon,
            sign_index: sign_index(lon),
        });
    }
    validate_cusp_spans(&normalized)?;
    Ok(normalized)
}

/// Finds the Bhava house (`1..=12`) containing `lon_deg` using half-open cusp intervals.
pub fn bhava_house(lon_deg: f64, cusps: &[HouseCusp]) -> Result<u8, DomainError> {
    ensure_finite(lon_deg, "longitudeDeg")?;
    if cusps.len() != 12 {
        return Err(invalid_err("expected exactly 12 house cusps", "houses"));
    }
    let lon = normalize_deg(lon_deg);
    for idx in 0..12 {
        let start = normalize_deg(cusps[idx].longitude_deg);
        let span = normalize_deg(cusps[(idx + 1) % 12].longitude_deg - start);
        if span > 0.0 && normalize_deg(lon - start) < span {
            return Ok((idx + 1) as u8);
        }
    }
    Err(invalid_err("longitude could not be assigned to non-degenerate cusps", "houses"))
}

/// Computes Bhava placements and explicit Rashi-vs-Bhava Chalit shift records.
pub fn compute_bhava_chalit(
    house_system: HouseSystem,
    asc_deg: f64,
    cusps: &[HouseCusp],
    grahas: &[GrahaPosition],
) -> Result<BhavaChalitReport, DomainError> {
    let passed = (house_system != HouseSystem::WholeSign).then_some(cusps);
    let resolved = build_cusps(house_system, asc_deg, passed)?;
    let (mut placements, mut shifts) = (Vec::with_capacity(grahas.len()), Vec::new());
    for g in grahas {
        ensure_finite(g.longitude_deg, "longitudeDeg")?;
        let (r_sign, r_house) = (sign_index(g.longitude_deg), rashi_house(g.longitude_deg, asc_deg));
        let b_house = if house_system == HouseSystem::WholeSign { r_house } else { bhava_house(g.longitude_deg, &resolved)? };
        placements.push(BhavaPlacement {
            graha: g.graha, longitude_deg: normalize_deg(g.longitude_deg),
            rashi_sign_index: r_sign, rashi_house: r_house, bhava_house: b_house,
            degree_in_sign: degree_in_sign(g.longitude_deg),
        });
        if house_system != HouseSystem::WholeSign && b_house != r_house {
            shifts.push(build_chalit_shift(g.graha, r_sign, r_house, b_house, &resolved));
        }
    }
    Ok(BhavaChalitReport {
        house_system, ascendant_deg: normalize_deg(asc_deg), ascendant_sign_index: sign_index(asc_deg),
        cusps: resolved, placements, shifts,
    })
}

/// Convenience adapter computing the Bhava Chalit report directly from a `ChartOutput`.
pub fn compute_bhava_chalit_from_chart(chart: &ChartOutput) -> Result<BhavaChalitReport, DomainError> {
    compute_bhava_chalit(chart.badge.house_system, chart.ascendant_deg, &chart.houses, &chart.grahas)
}

fn build_chalit_shift(
    graha: GrahaId,
    rashi_sign_index: u8,
    rashi_house: u8,
    bhava_house: u8,
    cusps: &[HouseCusp],
) -> ChalitShift {
    let raw = bhava_house as i8 - rashi_house as i8;
    let shift_delta = if raw > 6 { raw - 12 } else if raw < -6 { raw + 12 } else { raw };
    let cusp_idx = if shift_delta > 0 { bhava_house - 1 } else { rashi_house - 1 };
    ChalitShift {
        graha,
        rashi_sign_index,
        rashi_house,
        bhava_house,
        shift_delta,
        crossed_cusp_deg: cusps[cusp_idx as usize].longitude_deg,
    }
}

fn validate_cusp_spans(cusps: &[HouseCusp]) -> Result<(), DomainError> {
    let mut sum = 0.0;
    for idx in 0..12 {
        let span = normalize_deg(cusps[(idx + 1) % 12].longitude_deg - cusps[idx].longitude_deg);
        if span <= 0.0 {
            return Err(invalid_err("house cusps must form strictly positive forward spans", "houses"));
        }
        sum += span;
    }
    if (sum - 360.0).abs() > 1e-4 {
        return Err(invalid_err("house cusps must span exactly 360 degrees once", "houses"));
    }
    Ok(())
}

fn ensure_finite(value: f64, field: &'static str) -> Result<(), DomainError> {
    if value.is_finite() { Ok(()) } else { Err(invalid_err("value must be finite", field)) }
}

fn invalid_err(message: &'static str, field: &'static str) -> DomainError {
    DomainError { code: DomainErrorCode::InvalidInput, message: message.to_string(), field: Some(field.to_string()) }
}
