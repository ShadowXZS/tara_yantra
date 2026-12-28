//! Pure, zero-I/O 1-click Prashna horary engine (`1..=249` / `1..=108` lock, Arudha,
//! Moon's nearest Tajika Itthasala/Easarpha aspect, live KP Ruling Planets & ABCD match).

use crate::contracts::{Ayanamsha, DomainError, DomainErrorCode, GrahaId, GrahaPosition, HouseCusp, HouseSystem, NodeMode};
use crate::ephemeris::{build_moshier_config, to_swe_house_system};
use crate::houses::{bhava_house, normalize_deg, rashi_house, sign_index};
use crate::kp::{compute_ruling_planets, compute_significators, kp_horary_division, KpHouseSignificators, KpRulingPlanets};
use crate::varshaphal::signed_angle_diff;
use serde::{Deserialize, Serialize};
use swisseph::constants::{MOSHPLEPH_END, MOSHPLEPH_START};
use swisseph::{Body, CalcFlags, Ephemeris};

/// Default Bengaluru clinic latitude (`12.9716° N`).
pub const DEFAULT_CLINIC_LAT_DEG: f64 = 12.9716;
/// Default Bengaluru clinic longitude (`77.5946° E`).
pub const DEFAULT_CLINIC_LON_DEG: f64 = 77.5946;
/// Default clinic display label.
pub const DEFAULT_CLINIC_LABEL: &str = "Bengaluru Clinic";
const BODY_FLAGS: CalcFlags = CalcFlags::MOSEPH.union(CalcFlags::SIDEREAL).union(CalcFlags::SPEED);
const TAJIKA_ANGLES: [f64; 8] = [0.0, 60.0, 90.0, 120.0, 180.0, 240.0, 270.0, 300.0];
const PLANET_BODIES: [(GrahaId, Body); 7] = [
    (GrahaId::Sun, Body::Sun), (GrahaId::Moon, Body::Moon), (GrahaId::Mars, Body::Mars),
    (GrahaId::Mercury, Body::Mercury), (GrahaId::Jupiter, Body::Jupiter),
    (GrahaId::Venus, Body::Venus), (GrahaId::Saturn, Body::Saturn),
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(tag = "scheme", content = "number")]
pub enum HorarySeed { Kp249(u16), Kp108(u16) }

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum TajikaAspectKind { Itthasala, Easarpha }

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoonTajikaAspect {
    pub kind: TajikaAspectKind, pub partner: GrahaId, pub aspect_angle_deg: f64,
    pub angular_delta_deg: f64, pub signed_delta_deg: f64, pub is_applying: bool,
    #[serde(skip_serializing_if = "Option::is_none")] pub estimated_days_to_exact: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RpAbcdFlag {
    pub graha: GrahaId, pub in_ruling_planets: bool, pub in_abcd: bool, pub abcd_grades: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrashnaRequest {
    pub jd_ut: f64, pub latitude_deg: f64, pub longitude_deg: f64,
    pub ayanamsha: Ayanamsha, pub node_mode: NodeMode, pub house_system: HouseSystem,
    #[serde(skip_serializing_if = "Option::is_none")] pub horary_seed: Option<HorarySeed>,
    #[serde(skip_serializing_if = "Option::is_none")] pub query_house: Option<u8>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrashnaReport {
    pub jd_ut: f64, pub latitude_deg: f64, pub longitude_deg: f64, pub lagna_deg: f64,
    pub lagna_sign_index: u8, pub horary_locked: bool,
    #[serde(skip_serializing_if = "Option::is_none")] pub arudha_seed_mod12: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")] pub arudha_sign_index: Option<u8>,
    pub grahas: Vec<GrahaPosition>, pub cusps: Vec<HouseCusp>,
    #[serde(skip_serializing_if = "Option::is_none")] pub nearest_applying_aspect: Option<MoonTajikaAspect>,
    #[serde(skip_serializing_if = "Option::is_none")] pub nearest_separating_aspect: Option<MoonTajikaAspect>,
    pub ruling_planets: KpRulingPlanets,
    #[serde(skip_serializing_if = "Option::is_none")] pub query_house: Option<u8>,
    pub query_house_abcd: Vec<GrahaId>, pub rp_abcd_matches: Vec<GrahaId>, pub ruling_planet_flags: Vec<RpAbcdFlag>,
}

/// Computes Prashna Arudha `(seed % 12, sign_index_0_to_11)` where remainder `0` maps to Pisces (`11`).
#[inline]
pub fn compute_prashna_arudha(seed: u32) -> (u8, u8) {
    ((seed % 12) as u8, ((seed.saturating_add(11)) % 12) as u8)
}

/// Casts a stateless 1-click Prashna horary chart from explicit `jd_ut` and coordinates.
pub fn cast_prashna(req: &PrashnaRequest) -> Result<PrashnaReport, DomainError> {
    validate_request(req)?;
    let (seed_num, locked_lagna) = match req.horary_seed {
        Some(seed) => { let (n, deg) = resolve_horary_seed(seed)?; (Some(n), Some(deg)) }
        None => (None, None),
    };
    let eph = Ephemeris::new(build_moshier_config(req.ayanamsha)).map_err(swe_err)?;
    let res = eph.houses_ex(req.jd_ut, CalcFlags::SIDEREAL, req.latitude_deg, req.longitude_deg, to_swe_house_system(req.house_system)).map_err(swe_err)?;
    let lagna_deg = locked_lagna.unwrap_or_else(|| normalize_deg(res.ascmc.ascendant));
    let cusps: Vec<HouseCusp> = (1..=12).map(|i| {
        let lon = if i == 1 && locked_lagna.is_some() { lagna_deg } else { normalize_deg(res.cusps[i]) };
        HouseCusp { house_number: i as u8, longitude_deg: lon, sign_index: sign_index(lon) }
    }).collect();
    let grahas = compute_bodies(&eph, req.jd_ut, req.node_mode, req.house_system, lagna_deg, &cusps)?;
    let moon_lon = grahas.iter().find(|g| g.graha == GrahaId::Moon).map_or(0.0, |g| g.longitude_deg);
    let (nearest_applying_aspect, nearest_separating_aspect) = compute_moon_tajika_aspects(&grahas);
    let ruling_planets = compute_ruling_planets(req.jd_ut, moon_lon, lagna_deg)?;
    let sigs = compute_significators(&grahas, &cusps)?;
    let (query_house_abcd, rp_abcd_matches, ruling_planet_flags) = evaluate_rp_abcd(&ruling_planets, &sigs, req.query_house);
    let (arudha_seed_mod12, arudha_sign_index) = match seed_num {
        Some(n) => { let (m, s) = compute_prashna_arudha(n); (Some(m), Some(s)) }
        None => (None, None),
    };
    Ok(PrashnaReport {
        jd_ut: req.jd_ut, latitude_deg: req.latitude_deg, longitude_deg: req.longitude_deg,
        lagna_deg, lagna_sign_index: sign_index(lagna_deg), horary_locked: locked_lagna.is_some(),
        arudha_seed_mod12, arudha_sign_index, grahas, cusps, nearest_applying_aspect,
        nearest_separating_aspect, ruling_planets, query_house: req.query_house,
        query_house_abcd, rp_abcd_matches, ruling_planet_flags,
    })
}

/// Validates and maps a KP `1..=249` or `1..=108` horary number to `(raw_seed, lagna_deg)`.
pub fn resolve_horary_seed(seed: HorarySeed) -> Result<(u32, f64), DomainError> {
    match seed {
        HorarySeed::Kp249(num) => Ok((u32::from(num), kp_horary_division(num)?.start_deg)),
        HorarySeed::Kp108(num) => {
            if !(1..=108).contains(&num) {
                return Err(err_with(DomainErrorCode::InvalidInput, "KP 108 horary number must be in 1..=108", "horarySeed"));
            }
            Ok((u32::from(num), normalize_deg(f64::from(num - 1) * (360.0 / 108.0))))
        }
    }
}

fn validate_request(req: &PrashnaRequest) -> Result<(), DomainError> {
    if !req.jd_ut.is_finite() || !(MOSHPLEPH_START..=MOSHPLEPH_END).contains(&req.jd_ut) {
        return Err(err_with(DomainErrorCode::OutOfRangeDate, "jd_ut outside Moshier range", "jdUt"));
    }
    if !req.latitude_deg.is_finite() || !(-90.0..=90.0).contains(&req.latitude_deg) {
        return Err(err_with(DomainErrorCode::InvalidInput, "latitude must be in [-90, 90]", "latitudeDeg"));
    }
    if !req.longitude_deg.is_finite() || !(-180.0..=180.0).contains(&req.longitude_deg) {
        return Err(err_with(DomainErrorCode::InvalidInput, "longitude must be in [-180, 180]", "longitudeDeg"));
    }
    if let Some(q) = req.query_house {
        if !(1..=12).contains(&q) { return Err(err_with(DomainErrorCode::InvalidInput, "query_house must be in 1..=12", "queryHouse")); }
    }
    Ok(())
}

fn compute_bodies(
    eph: &Ephemeris, jd_ut: f64, node_mode: NodeMode, hsys: HouseSystem, lagna_deg: f64, cusps: &[HouseCusp],
) -> Result<Vec<GrahaPosition>, DomainError> {
    let mut out = Vec::with_capacity(9);
    for (graha, body) in PLANET_BODIES {
        let p = eph.calc_ut(jd_ut, body, BODY_FLAGS).map_err(swe_err)?;
        out.push(make_pos(graha, p.data[0], p.data[3], hsys, lagna_deg, cusps));
    }
    let nb = match node_mode { NodeMode::MeanNode => Body::MeanNode, NodeMode::TrueNode => Body::TrueNode };
    let r = eph.calc_ut(jd_ut, nb, BODY_FLAGS).map_err(swe_err)?;
    out.push(make_pos(GrahaId::Rahu, r.data[0], r.data[3], hsys, lagna_deg, cusps));
    out.push(make_pos(GrahaId::Ketu, r.data[0] + 180.0, r.data[3], hsys, lagna_deg, cusps));
    Ok(out)
}

fn make_pos(graha: GrahaId, lon_raw: f64, speed: f64, hsys: HouseSystem, lagna_deg: f64, cusps: &[HouseCusp]) -> GrahaPosition {
    let longitude_deg = normalize_deg(lon_raw);
    let padas = ((longitude_deg * 3.0) / 10.0).floor().min(107.0) as u8;
    let house_number = if hsys == HouseSystem::WholeSign { rashi_house(longitude_deg, lagna_deg) } else { bhava_house(longitude_deg, cusps).unwrap_or_else(|_| rashi_house(longitude_deg, lagna_deg)) };
    GrahaPosition {
        graha, longitude_deg, sign_index: sign_index(longitude_deg), degree_in_sign: longitude_deg.rem_euclid(30.0),
        nakshatra_index: padas / 4, pada: (padas % 4) + 1, house_number, speed_deg_per_day: speed,
        is_retrograde: speed < 0.0, is_combust: false,
    }
}

fn compute_moon_tajika_aspects(grahas: &[GrahaPosition]) -> (Option<MoonTajikaAspect>, Option<MoonTajikaAspect>) {
    let Some(moon) = grahas.iter().find(|g| g.graha == GrahaId::Moon) else { return (None, None); };
    let (mut best_app, mut best_sep): (Option<MoonTajikaAspect>, Option<MoonTajikaAspect>) = (None, None);
    for p in grahas {
        if matches!(p.graha, GrahaId::Moon | GrahaId::Rahu | GrahaId::Ketu) { continue; }
        let sep = normalize_deg(moon.longitude_deg - p.longitude_deg);
        let rel_speed = moon.speed_deg_per_day - p.speed_deg_per_day;
        let (angle, signed_d) = TAJIKA_ANGLES.iter().map(|&a| (a, signed_angle_diff(sep, a)))
            .min_by(|a, b| a.1.abs().total_cmp(&b.1.abs())).unwrap_or((0.0, 0.0));
        let is_applying = signed_d * rel_speed < 0.0;
        let abs_d = signed_d.abs();
        let days = (is_applying && rel_speed.abs() > 1e-6).then(|| abs_d / rel_speed.abs());
        let asp = MoonTajikaAspect {
            kind: if is_applying { TajikaAspectKind::Itthasala } else { TajikaAspectKind::Easarpha },
            partner: p.graha, aspect_angle_deg: if angle > 180.0 { 360.0 - angle } else { angle },
            angular_delta_deg: abs_d, signed_delta_deg: signed_d, is_applying, estimated_days_to_exact: days,
        };
        let slot = if is_applying { &mut best_app } else { &mut best_sep };
        if slot.is_none_or(|cur| asp.angular_delta_deg < cur.angular_delta_deg) { *slot = Some(asp); }
    }
    (best_app, best_sep)
}

fn evaluate_rp_abcd(rp: &KpRulingPlanets, sigs: &[KpHouseSignificators], query_house: Option<u8>) -> (Vec<GrahaId>, Vec<GrahaId>, Vec<RpAbcdFlag>) {
    let Some(house_sig) = query_house.and_then(|q| sigs.get(usize::from(q - 1))) else {
        let flags = rp.unique_rulers.iter().map(|&g| RpAbcdFlag { graha: g, in_ruling_planets: true, in_abcd: false, abcd_grades: Vec::new() }).collect();
        return (Vec::new(), Vec::new(), flags);
    };
    let matches: Vec<GrahaId> = rp.unique_rulers.iter().copied().filter(|g| house_sig.all_significators.contains(g)).collect();
    let flags = rp.unique_rulers.iter().map(|&g| {
        let mut grades = Vec::new();
        if house_sig.grade_a.contains(&g) { grades.push("A".into()); }
        if house_sig.grade_b.contains(&g) { grades.push("B".into()); }
        if house_sig.grade_c.contains(&g) { grades.push("C".into()); }
        if house_sig.grade_d.contains(&g) { grades.push("D".into()); }
        RpAbcdFlag { graha: g, in_ruling_planets: true, in_abcd: !grades.is_empty(), abcd_grades: grades }
    }).collect();
    (house_sig.all_significators.clone(), matches, flags)
}

fn swe_err(e: swisseph::Error) -> DomainError { err_with(DomainErrorCode::InternalError, e.to_string(), "ephemeris") }
fn err_with(code: DomainErrorCode, msg: impl Into<String>, field: &'static str) -> DomainError { DomainError { code, message: msg.into(), field: Some(field.to_string()) } }
