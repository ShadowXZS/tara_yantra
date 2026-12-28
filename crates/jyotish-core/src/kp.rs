//! Pure, zero-I/O Krishnamurti Paddhati (KP) engine (`249` Sub-Lords, Ruling Planets, ABCD).
//! Uses compile-time integer arcseconds (`1_296_000"`) for exact, gap-free boundaries.

use crate::contracts::{ChartOutput, DomainError, DomainErrorCode, GrahaId, GrahaPosition, HouseCusp};
use crate::houses::{bhava_house, normalize_deg};
use serde::{Deserialize, Serialize};

/// Total count of KP horary/sub divisions covering `[0.0, 360.0)`.
pub const KP_DIVISION_COUNT: usize = 249;
const CIRCLE_ARCSEC: u32 = 1_296_000;
const SIGN_ARCSEC: u32 = 108_000;
const NAK_ARCSEC: u32 = 48_000;
const VIM_YEARS: [u32; 9] = [7, 20, 6, 10, 7, 18, 16, 19, 17];
const VIM_LORDS: [GrahaId; 9] = [
    GrahaId::Ketu, GrahaId::Venus, GrahaId::Sun, GrahaId::Moon, GrahaId::Mars,
    GrahaId::Rahu, GrahaId::Jupiter, GrahaId::Saturn, GrahaId::Mercury,
];
const SIGN_LORDS: [GrahaId; 12] = [
    GrahaId::Mars, GrahaId::Venus, GrahaId::Mercury, GrahaId::Moon, GrahaId::Sun, GrahaId::Mercury,
    GrahaId::Venus, GrahaId::Mars, GrahaId::Jupiter, GrahaId::Saturn, GrahaId::Saturn, GrahaId::Jupiter,
];
const WEEKDAY_LORDS: [GrahaId; 7] = [
    GrahaId::Sun, GrahaId::Moon, GrahaId::Mars, GrahaId::Mercury, GrahaId::Jupiter, GrahaId::Venus, GrahaId::Saturn,
];

/// Single proportional KP sub-lord division (`1..=249`) split across sign boundaries.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KpDivision {
    pub number: u16, pub sign_index: u8, pub nakshatra_index: u8, pub sign_lord: GrahaId,
    pub star_lord: GrahaId, pub sub_lord: GrahaId, pub start_arcsec: u32, pub end_arcsec: u32,
    pub start_deg: f64, pub end_deg: f64,
}

/// Complete KP hierarchy resolved for an ecliptic longitude.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KpPoint {
    pub longitude_deg: f64, pub horary_number: u16, pub sign_index: u8, pub sign_lord: GrahaId,
    pub nakshatra_index: u8, pub star_lord: GrahaId, pub sub_lord: GrahaId, pub sub_sub_lord: GrahaId,
}

/// Typed KP placement entry for one graha (`graha`, resolved `point`).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KpGrahaEntry { pub graha: GrahaId, pub point: KpPoint }

/// Typed KP placement entry for one house cusp (`1..=12`).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KpCuspEntry { pub house_number: u8, pub point: KpPoint }

/// Live KP Ruling Planets (Day Lord + Moon/Lagna Sign, Star, and Sub Lords).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KpRulingPlanets {
    pub day_lord: GrahaId, pub moon_sign_lord: GrahaId, pub moon_star_lord: GrahaId,
    pub moon_sub_lord: GrahaId, pub lagna_sign_lord: GrahaId, pub lagna_star_lord: GrahaId,
    pub lagna_sub_lord: GrahaId, pub unique_rulers: Vec<GrahaId>,
}

/// 4-Step ABCD KP Significators for one house (`1..=12`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KpHouseSignificators {
    pub house_number: u8, pub grade_a: Vec<GrahaId>, pub grade_b: Vec<GrahaId>,
    pub grade_c: Vec<GrahaId>, pub grade_d: Vec<GrahaId>, pub all_significators: Vec<GrahaId>,
}

/// Complete KP evaluation bundle with optional horary lock and query-house highlight.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KpReport {
    #[serde(skip_serializing_if = "Option::is_none")] pub horary_number: Option<u16>,
    pub grahas: Vec<KpGrahaEntry>, pub cusps: Vec<KpCuspEntry>, pub ruling_planets: KpRulingPlanets,
    pub significators: Vec<KpHouseSignificators>,
    #[serde(skip_serializing_if = "Option::is_none")] pub query_house: Option<u8>,
    pub highlighted_significators: Vec<GrahaId>,
}

/// Compile-time static table of all `249` KP Vimshottari sub-divisions (`0°00'` to `360°00'`).
pub const KP_DIVISIONS: [KpDivision; KP_DIVISION_COUNT] = build_kp_divisions();

const fn build_kp_divisions() -> [KpDivision; KP_DIVISION_COUNT] {
    let zero = KpDivision {
        number: 0, sign_index: 0, nakshatra_index: 0, sign_lord: GrahaId::Mars, star_lord: GrahaId::Ketu,
        sub_lord: GrahaId::Ketu, start_arcsec: 0, end_arcsec: 0, start_deg: 0.0, end_deg: 0.0,
    };
    let (mut out, mut idx, mut nak) = ([zero; KP_DIVISION_COUNT], 0_usize, 0_usize);
    while nak < 27 {
        let (mut cur, mut step) = (nak as u32 * NAK_ARCSEC, 0_usize);
        while step < 9 {
            let sub_idx = (nak + step) % 9;
            let end = cur + VIM_YEARS[sub_idx] * 400;
            let (s_sign, e_sign) = (cur / SIGN_ARCSEC, (end - 1) / SIGN_ARCSEC);
            if s_sign == e_sign {
                out[idx] = make_div(idx, s_sign as u8, nak as u8, sub_idx, cur, end); idx += 1;
            } else {
                let split = e_sign * SIGN_ARCSEC;
                out[idx] = make_div(idx, s_sign as u8, nak as u8, sub_idx, cur, split);
                out[idx + 1] = make_div(idx + 1, e_sign as u8, nak as u8, sub_idx, split, end); idx += 2;
            }
            cur = end; step += 1;
        }
        nak += 1;
    }
    out
}

/// Returns the classical ruling planet for zodiac sign index `0..12`.
#[inline]
pub fn sign_lord(sign_index: u8) -> GrahaId { SIGN_LORDS[usize::from(sign_index % 12)] }

/// Looks up one of the `249` KP Horary divisions by 1-based number (`1..=249`).
pub fn kp_horary_division(number: u16) -> Result<KpDivision, DomainError> {
    if !(1..=KP_DIVISION_COUNT as u16).contains(&number) {
        return Err(invalid_err("horary number must be in 1..=249", "horaryNumber"));
    }
    Ok(KP_DIVISIONS[usize::from(number - 1)])
}

/// Resolves the KP weekday lord (`Sun..Saturn`) from a UT Julian Day.
pub fn weekday_lord(jd_ut: f64) -> Result<GrahaId, DomainError> {
    if !jd_ut.is_finite() { return Err(invalid_err("jd_ut must be finite", "julianDayUt")); }
    let idx = (jd_ut + 1.5).floor() as i64;
    Ok(WEEKDAY_LORDS[idx.rem_euclid(7) as usize])
}

/// Resolves KP Sign, Star, Sub, Sub-Sub Lords and `1..=249` division for any longitude.
pub fn resolve_kp_point(longitude_deg: f64) -> Result<KpPoint, DomainError> {
    if !longitude_deg.is_finite() { return Err(invalid_err("longitude must be finite", "longitudeDeg")); }
    let lon = normalize_deg(longitude_deg);
    let arcsec_f = lon * 3600.0;
    let arcsec = (arcsec_f.floor() as u32).min(CIRCLE_ARCSEC - 1);
    let div_idx = KP_DIVISIONS.partition_point(|d| d.end_arcsec <= arcsec).min(KP_DIVISION_COUNT - 1);
    let div = KP_DIVISIONS[div_idx];
    let sub_sub_lord = resolve_sub_sub_lord(arcsec_f, div.nakshatra_index);
    Ok(KpPoint {
        longitude_deg: lon, horary_number: div.number, sign_index: div.sign_index,
        sign_lord: div.sign_lord, nakshatra_index: div.nakshatra_index,
        star_lord: div.star_lord, sub_lord: div.sub_lord, sub_sub_lord,
    })
}

fn resolve_sub_sub_lord(arcsec_f: f64, nak_idx: u8) -> GrahaId {
    let nak_start = f64::from(nak_idx) * f64::from(NAK_ARCSEC);
    let mut sub_start = 0_u32;
    let mut sub_idx = usize::from(nak_idx) % 9;
    let mut sub_width = VIM_YEARS[sub_idx] * 400;
    for step in 0..9_usize {
        let idx = (usize::from(nak_idx) + step) % 9;
        let width = VIM_YEARS[idx] * 400;
        if arcsec_f - nak_start < f64::from(sub_start + width) || step == 8 {
            (sub_idx, sub_width) = (idx, width);
            break;
        }
        sub_start += width;
    }
    let scaled = ((arcsec_f - nak_start - f64::from(sub_start)) / f64::from(sub_width)).clamp(0.0, 1.0 - 1e-12) * 120.0;
    let mut acc = 0.0;
    for step in 0..9_usize {
        let ss = (sub_idx + step) % 9;
        acc += f64::from(VIM_YEARS[ss]);
        if scaled < acc || step == 8 { return VIM_LORDS[ss]; }
    }
    VIM_LORDS[sub_idx]
}

/// Computes live KP Ruling Planets from UT Julian Day, Moon longitude, and Lagna longitude.
pub fn compute_ruling_planets(jd_ut: f64, moon_lon_deg: f64, lagna_lon_deg: f64) -> Result<KpRulingPlanets, DomainError> {
    let day_lord = weekday_lord(jd_ut)?;
    let moon = resolve_kp_point(moon_lon_deg)?;
    let lagna = resolve_kp_point(lagna_lon_deg)?;
    let mut unique_rulers = Vec::with_capacity(7);
    for g in [day_lord, lagna.sign_lord, lagna.star_lord, lagna.sub_lord, moon.sign_lord, moon.star_lord, moon.sub_lord] {
        push_unique(&mut unique_rulers, g);
    }
    Ok(KpRulingPlanets {
        day_lord, moon_sign_lord: moon.sign_lord, moon_star_lord: moon.star_lord, moon_sub_lord: moon.sub_lord,
        lagna_sign_lord: lagna.sign_lord, lagna_star_lord: lagna.star_lord, lagna_sub_lord: lagna.sub_lord, unique_rulers,
    })
}

/// Computes the 4-Step ABCD KP Significator matrix across houses `1..=12`.
pub fn compute_significators(grahas: &[GrahaPosition], cusps: &[HouseCusp]) -> Result<Vec<KpHouseSignificators>, DomainError> {
    if cusps.len() != 12 { return Err(invalid_err("expected exactly 12 house cusps", "houses")); }
    let mut placed = Vec::with_capacity(grahas.len());
    for g in grahas {
        let pt = resolve_kp_point(g.longitude_deg)?;
        placed.push((g.graha, bhava_house(pt.longitude_deg, cusps)?, pt.star_lord));
    }
    let mut out = Vec::with_capacity(12);
    for (idx, cusp) in cusps.iter().enumerate() {
        let house_number = (idx + 1) as u8;
        let owner = sign_lord(cusp.sign_index);
        let grade_b: Vec<GrahaId> = placed.iter().filter(|(_, h, _)| *h == house_number).map(|(g, _, _)| *g).collect();
        let grade_a: Vec<GrahaId> = placed.iter().filter(|(_, _, s)| grade_b.contains(s)).map(|(g, _, _)| *g).collect();
        let grade_c: Vec<GrahaId> = placed.iter().filter(|(_, _, s)| *s == owner).map(|(g, _, _)| *g).collect();
        let grade_d = vec![owner];
        let mut all_significators = Vec::new();
        for g in grade_a.iter().chain(&grade_b).chain(&grade_c).chain(&grade_d) { push_unique(&mut all_significators, *g); }
        out.push(KpHouseSignificators { house_number, grade_a, grade_b, grade_c, grade_d, all_significators });
    }
    Ok(out)
}

/// Computes a full KP report with optional `1..=249` Horary lock and `1..=12` query-house highlight.
pub fn compute_kp_report(chart: &ChartOutput, horary_number: Option<u16>, query_house: Option<u8>) -> Result<KpReport, DomainError> {
    let lagna_lon = match horary_number { Some(num) => kp_horary_division(num)?.start_deg, None => chart.ascendant_deg };
    if let Some(q) = query_house { if !(1..=12).contains(&q) { return Err(invalid_err("query house must be in 1..=12", "queryHouse")); } }
    let moon_lon = chart.grahas.iter().find(|g| g.graha == GrahaId::Moon)
        .ok_or_else(|| invalid_err("chart requires Moon longitude", "grahas"))?.longitude_deg;
    let mut grahas = Vec::with_capacity(chart.grahas.len());
    for g in &chart.grahas { grahas.push(KpGrahaEntry { graha: g.graha, point: resolve_kp_point(g.longitude_deg)? }); }
    let mut cusps = Vec::with_capacity(chart.houses.len());
    for (i, c) in chart.houses.iter().enumerate() {
        let lon = if i == 0 && horary_number.is_some() { lagna_lon } else { c.longitude_deg };
        cusps.push(KpCuspEntry { house_number: c.house_number, point: resolve_kp_point(lon)? });
    }
    let ruling_planets = compute_ruling_planets(chart.julian_day_ut, moon_lon, lagna_lon)?;
    let significators = compute_significators(&chart.grahas, &chart.houses)?;
    let highlighted_significators = query_house
        .and_then(|q| significators.get(usize::from(q - 1)))
        .map(|s| s.all_significators.clone()).unwrap_or_default();
    Ok(KpReport { horary_number, grahas, cusps, ruling_planets, significators, query_house, highlighted_significators })
}

#[inline]
const fn make_div(num: usize, sign: u8, nak: u8, sub_idx: usize, s_arc: u32, e_arc: u32) -> KpDivision {
    KpDivision {
        number: (num + 1) as u16, sign_index: sign, nakshatra_index: nak,
        sign_lord: SIGN_LORDS[sign as usize], star_lord: VIM_LORDS[nak as usize % 9],
        sub_lord: VIM_LORDS[sub_idx], start_arcsec: s_arc, end_arcsec: e_arc,
        start_deg: s_arc as f64 / 3600.0, end_deg: e_arc as f64 / 3600.0,
    }
}

#[inline]
fn push_unique(list: &mut Vec<GrahaId>, g: GrahaId) { if !list.contains(&g) { list.push(g); } }

fn invalid_err(message: &'static str, field: &'static str) -> DomainError {
    DomainError { code: DomainErrorCode::InvalidInput, message: message.to_string(), field: Some(field.to_string()) }
}
