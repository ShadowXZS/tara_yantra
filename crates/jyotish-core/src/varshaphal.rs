//! Pure, zero-I/O Tajika Varshaphal engine (solar-return root-finding, Muntha, Varshesh, Mudda).
//! Uses Moshier-only `swisseph-rs` calls (`ephe_path = None`, `set_sidereal_mode`).

use crate::contracts::{Ayanamsha, ChartOutput, DomainError, DomainErrorCode, GrahaId, HouseSystem};
use crate::dashas::{compute_mudda_dashas, DashaPeriod};
use crate::ephemeris::{build_moshier_config, to_swe_house_system};
use crate::houses::{normalize_deg, rashi_house, sign_index};
use crate::kp::sign_lord;
use serde::{Deserialize, Serialize};
use swisseph::constants::{MOSHPLEPH_END, MOSHPLEPH_START};
use swisseph::date::revjul;
use swisseph::{Body, CalcFlags, CalendarType, Ephemeris};

/// Mean sidereal year used for initial solar-return bracketing (days).
pub const SIDEREAL_YEAR_DAYS: f64 = 365.256363;
/// Convergence tolerance for solar-return longitude matching (degrees).
pub const SOLAR_RETURN_TOL_DEG: f64 = 1e-7;
const MEAN_SUN_SPEED_DEG_DAY: f64 = 0.985609;
const MAX_SOLVER_ITERS: usize = 64;
const SUN_FLAGS: CalcFlags = CalcFlags::MOSEPH.union(CalcFlags::SIDEREAL);

/// One of the 5 Pancha-Adhikari office-bearers evaluated for Varshesh eligibility.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PanchaAdhikariEntry {
    pub role: AdhikariRole,
    pub graha: GrahaId,
    pub sign_index: u8,
    pub house_from_varsha_lagna: u8,
    pub aspects_varsha_lagna: bool,
}

/// Classical Tajika Pancha-Adhikari roles.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum AdhikariRole { MunthaLord, JanmaLagnaLord, VarshaLagnaLord, TriRashiPati, DinaRatriPati }

/// Complete annual Tajika Varshaphal chart summary.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VarshaphalReport {
    pub target_year: i32,
    pub completed_years: i32,
    pub solar_return_jd_ut: f64,
    pub solar_return_error_deg: f64,
    pub varsha_ascendant_deg: f64,
    pub varsha_ascendant_sign_index: u8,
    pub varsha_moon_lon_deg: f64,
    pub is_day_return: bool,
    pub muntha_sign_index: u8,
    pub muntha_house: u8,
    pub pancha_adhikaris: Vec<PanchaAdhikariEntry>,
    pub varshesh: GrahaId,
    pub mudda_dashas: Vec<DashaPeriod>,
}

/// Computes shortest signed angular difference `a - b` wrapped into `[-180.0, 180.0)`.
#[inline]
pub fn signed_angle_diff(a: f64, b: f64) -> f64 {
    let mut d = (a - b).rem_euclid(360.0);
    if d >= 180.0 { d -= 360.0; }
    d
}

/// Computes the Moshier sidereal Sun longitude (`[0.0, 360.0)`) at `jd_ut`.
pub fn solar_sidereal_lon(jd_ut: f64, ayanamsha: Ayanamsha) -> Result<f64, DomainError> {
    if !jd_ut.is_finite() { return Err(invalid_err("jd_ut must be finite", "julianDayUt")); }
    let eph = Ephemeris::new(build_moshier_config(ayanamsha)).map_err(swe_err)?;
    sun_lon_with(&eph, jd_ut)
}

/// Advances the Muntha sign (`0..12`) by one sign per completed year from natal Ascendant.
#[inline]
pub fn compute_muntha_sign(natal_asc_sign_index: u8, completed_years: i32) -> u8 {
    (i32::from(natal_asc_sign_index % 12) + completed_years).rem_euclid(12) as u8
}

/// Solves for the exact sidereal solar-return `JD_UT` in `target_year` via safeguarded secant/bisection.
pub fn find_solar_return_jd(
    natal_jd_ut: f64, natal_sun_lon_deg: f64, target_year: i32, ayanamsha: Ayanamsha,
) -> Result<f64, DomainError> {
    if !natal_jd_ut.is_finite() || !natal_sun_lon_deg.is_finite() {
        return Err(invalid_err("natal JD and Sun longitude must be finite", "natalSunLon"));
    }
    let (birth_year, _, _, _) = revjul(natal_jd_ut, CalendarType::Gregorian);
    let age_years = target_year - birth_year;
    let guess = natal_jd_ut + f64::from(age_years) * SIDEREAL_YEAR_DAYS;
    if !guess.is_finite() || !(MOSHPLEPH_START..=MOSHPLEPH_END).contains(&guess) {
        return Err(derr(DomainErrorCode::OutOfRangeDate, "target year outside Moshier range", "targetYear"));
    }
    let eph = Ephemeris::new(build_moshier_config(ayanamsha)).map_err(swe_err)?;
    let target = normalize_deg(natal_sun_lon_deg);
    let (lo, hi, f_lo, f_hi) = bracket_root(&eph, guess, target)?;
    solve_bracketed(&eph, target, lo, hi, f_lo, f_hi)
}

fn bracket_root(eph: &Ephemeris, guess: f64, target: f64) -> Result<(f64, f64, f64, f64), DomainError> {
    let err0 = signed_angle_diff(sun_lon_with(eph, guess)?, target);
    let center = guess - err0 / MEAN_SUN_SPEED_DEG_DAY;
    for half_width in [2.0_f64, 5.0, 10.0] {
        let (lo, hi) = (center - half_width, center + half_width);
        let f_lo = signed_angle_diff(sun_lon_with(eph, lo)?, target);
        let f_hi = signed_angle_diff(sun_lon_with(eph, hi)?, target);
        if f_lo <= 0.0 && f_hi >= 0.0 {
            return Ok((lo, hi, f_lo, f_hi));
        }
    }
    Err(derr(DomainErrorCode::InternalError, "failed to bracket solar return root", "targetYear"))
}

fn solve_bracketed(
    eph: &Ephemeris, target: f64, mut lo: f64, mut hi: f64, mut f_lo: f64, mut f_hi: f64,
) -> Result<f64, DomainError> {
    for _ in 0..MAX_SOLVER_ITERS {
        let denom = f_hi - f_lo;
        let secant = if denom.abs() > 1e-14 { lo - f_lo * (hi - lo) / denom } else { 0.5 * (lo + hi) };
        let mid = if secant > lo && secant < hi { secant } else { 0.5 * (lo + hi) };
        let f_mid = signed_angle_diff(sun_lon_with(eph, mid)?, target);
        if f_mid.abs() <= SOLAR_RETURN_TOL_DEG || (hi - lo) <= 1e-10 {
            return Ok(mid);
        }
        if f_mid < 0.0 {
            (lo, f_lo) = (mid, f_mid);
        } else {
            (hi, f_hi) = (mid, f_mid);
        }
    }
    Ok(0.5 * (lo + hi))
}

/// Computes the full Tajika Varshaphal report for `target_year` from a natal `ChartOutput`.
pub fn compute_varshaphal(natal: &ChartOutput, target_year: i32) -> Result<VarshaphalReport, DomainError> {
    let natal_sun = natal.grahas.iter().find(|g| g.graha == GrahaId::Sun)
        .ok_or_else(|| invalid_err("natal chart requires Sun longitude", "grahas"))?.longitude_deg;
    let sr_jd = find_solar_return_jd(natal.julian_day_ut, natal_sun, target_year, natal.badge.ayanamsha)?;
    let (birth_year, _, _, _) = revjul(natal.julian_day_ut, CalendarType::Gregorian);
    let completed_years = target_year - birth_year;
    let eph = Ephemeris::new(build_moshier_config(natal.badge.ayanamsha)).map_err(swe_err)?;
    let ret_sun = sun_lon_with(&eph, sr_jd)?;
    let varsha_moon_lon = body_lon_with(&eph, sr_jd, Body::Moon)?;
    let varsha_asc = compute_asc_deg(&eph, sr_jd, natal.input.latitude_deg, natal.input.longitude_deg, natal.badge.house_system)?;
    let (natal_asc_sign, varsha_asc_sign) = (sign_index(natal.ascendant_deg), sign_index(varsha_asc));
    let sun_house = rashi_house(ret_sun, varsha_asc);
    let is_day_return = (7..=12).contains(&sun_house);
    let muntha_sign = compute_muntha_sign(natal_asc_sign, completed_years);
    let muntha_house = ((i32::from(muntha_sign) - i32::from(varsha_asc_sign)).rem_euclid(12) + 1) as u8;
    let pancha_adhikaris = build_pancha_adhikaris(&eph, sr_jd, natal_asc_sign, varsha_asc_sign, ret_sun, varsha_moon_lon, muntha_sign, is_day_return)?;
    let varshesh = select_varshesh(&pancha_adhikaris, sign_lord(varsha_asc_sign));
    let mudda_dashas = compute_mudda_dashas(varsha_moon_lon, sr_jd)?;
    Ok(VarshaphalReport {
        target_year, completed_years, solar_return_jd_ut: sr_jd,
        solar_return_error_deg: signed_angle_diff(ret_sun, natal_sun),
        varsha_ascendant_deg: varsha_asc, varsha_ascendant_sign_index: varsha_asc_sign,
        varsha_moon_lon_deg: varsha_moon_lon, is_day_return, muntha_sign_index: muntha_sign,
        muntha_house, pancha_adhikaris, varshesh, mudda_dashas,
    })
}

#[allow(clippy::too_many_arguments)]
fn build_pancha_adhikaris(
    eph: &Ephemeris, sr_jd: f64, natal_asc_sign: u8, varsha_asc_sign: u8,
    ret_sun: f64, varsha_moon: f64, muntha_sign: u8, is_day: bool,
) -> Result<Vec<PanchaAdhikariEntry>, DomainError> {
    let roles = [
        (AdhikariRole::MunthaLord, sign_lord(muntha_sign)),
        (AdhikariRole::JanmaLagnaLord, sign_lord(natal_asc_sign)),
        (AdhikariRole::VarshaLagnaLord, sign_lord(varsha_asc_sign)),
        (AdhikariRole::TriRashiPati, tri_rashi_pati(varsha_asc_sign, is_day)),
        (AdhikariRole::DinaRatriPati, sign_lord(sign_index(if is_day { ret_sun } else { varsha_moon }))),
    ];
    let mut out = Vec::with_capacity(5);
    for (role, graha) in roles {
        let lon = body_lon_with(eph, sr_jd, graha_to_body(graha))?;
        let s_idx = sign_index(lon);
        let house = ((i32::from(s_idx) - i32::from(varsha_asc_sign)).rem_euclid(12) + 1) as u8;
        let aspects_varsha_lagna = matches!(house, 1 | 3 | 5 | 7 | 9 | 11);
        out.push(PanchaAdhikariEntry { role, graha, sign_index: s_idx, house_from_varsha_lagna: house, aspects_varsha_lagna });
    }
    Ok(out)
}

fn select_varshesh(adhikaris: &[PanchaAdhikariEntry], fallback: GrahaId) -> GrahaId {
    let mut best: Option<(GrahaId, usize)> = None;
    for entry in adhikaris.iter().filter(|e| e.aspects_varsha_lagna) {
        let count = adhikaris.iter().filter(|e| e.graha == entry.graha).count();
        if best.map_or(true, |(_, c)| count > c) {
            best = Some((entry.graha, count));
        }
    }
    best.map_or(fallback, |(g, _)| g)
}

fn tri_rashi_pati(varsha_asc_sign: u8, is_day: bool) -> GrahaId {
    match (varsha_asc_sign % 4, is_day) {
        (0, true) => GrahaId::Sun,     (0, false) => GrahaId::Jupiter,
        (1, true) => GrahaId::Venus,   (1, false) => GrahaId::Moon,
        (2, true) => GrahaId::Saturn,  (2, false) => GrahaId::Mercury,
        (_, true) => GrahaId::Venus,   (_, false) => GrahaId::Mars,
    }
}

fn graha_to_body(graha: GrahaId) -> Body {
    match graha {
        GrahaId::Sun => Body::Sun, GrahaId::Moon => Body::Moon, GrahaId::Mars => Body::Mars,
        GrahaId::Mercury => Body::Mercury, GrahaId::Jupiter => Body::Jupiter,
        GrahaId::Venus => Body::Venus, _ => Body::Saturn,
    }
}

fn sun_lon_with(eph: &Ephemeris, jd_ut: f64) -> Result<f64, DomainError> {
    body_lon_with(eph, jd_ut, Body::Sun)
}

fn body_lon_with(eph: &Ephemeris, jd_ut: f64, body: Body) -> Result<f64, DomainError> {
    Ok(normalize_deg(eph.calc_ut(jd_ut, body, SUN_FLAGS).map_err(swe_err)?.data[0]))
}

fn compute_asc_deg(
    eph: &Ephemeris, jd_ut: f64, lat: f64, lon: f64, hsys: HouseSystem,
) -> Result<f64, DomainError> {
    let res = eph.houses_ex(jd_ut, CalcFlags::SIDEREAL, lat, lon, to_swe_house_system(hsys)).map_err(swe_err)?;
    Ok(normalize_deg(res.ascmc.ascendant))
}

fn swe_err(err: swisseph::Error) -> DomainError {
    DomainError { code: DomainErrorCode::InternalError, message: err.to_string(), field: None }
}

fn invalid_err(message: &'static str, field: &'static str) -> DomainError {
    derr(DomainErrorCode::InvalidInput, message, field)
}

fn derr(code: DomainErrorCode, message: &'static str, field: &'static str) -> DomainError {
    DomainError { code, message: message.to_string(), field: Some(field.to_string()) }
}
