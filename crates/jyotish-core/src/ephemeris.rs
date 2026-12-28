//! Stateless, zero-I/O Moshier astronomical engine (`swisseph-rs 0.4.1`).
//! Rejects `EphemerisBackend::Se1Memory` with `DomainErrorCode::EphemerisUnavailable`.

use crate::contracts::{
    AlertSeverity, Ayanamsha, CalculationBadge, ChartInput, ChartOutput, DomainError,
    DomainErrorCode, EphemerisBackend, GrahaId, GrahaPosition, HouseCusp, HouseSystem, Language,
    NodeId, NodeMode, NodeMotionFlag, SandhiAlert, SandhiBoundaryKind,
};
use swisseph::constants::{MOSHPLEPH_END, MOSHPLEPH_START};
use swisseph::date::{date_conversion, julday, revjul};
use swisseph::{
    Body, CalcFlags, CalendarType, Ephemeris, EphemerisConfig, EphemerisSource,
    HouseSystem as SweHouseSystem, SiderealMode,
};

/// Provenance version string stamped onto `CalculationBadge::ephemeris_version`.
pub const EPHEMERIS_VERSION: &str = "swisseph-rs 0.4.1 (Moshier)";
/// Inclusive Sandhi orb from sign boundaries (`<= 2.5°` or `>= 27.5°`).
pub const SANDHI_ORB_DEG: f64 = 2.5;
const BODY_FLAGS: CalcFlags = CalcFlags::MOSEPH.union(CalcFlags::SIDEREAL).union(CalcFlags::SPEED);
const PLANET_BODIES: [(GrahaId, Body); 7] = [
    (GrahaId::Sun, Body::Sun), (GrahaId::Moon, Body::Moon), (GrahaId::Mars, Body::Mars),
    (GrahaId::Mercury, Body::Mercury), (GrahaId::Jupiter, Body::Jupiter),
    (GrahaId::Venus, Body::Venus), (GrahaId::Saturn, Body::Saturn),
];
const SANDHI_GRAHAS: [GrahaId; 3] = [GrahaId::Mars, GrahaId::Jupiter, GrahaId::Saturn];

/// Maps a contract ayanamsha to the Swiss Ephemeris sidereal mode integer ID.
pub fn sidereal_mode_id(ayanamsha: Ayanamsha) -> i32 {
    match ayanamsha {
        Ayanamsha::Lahiri => SiderealMode::Lahiri as i32,
        Ayanamsha::Kp => SiderealMode::Krishnamurti as i32,
        Ayanamsha::Raman => SiderealMode::Raman as i32,
    }
}

/// Maps a contract house system to the aliased `swisseph::HouseSystem`.
pub fn to_swe_house_system(house_system: HouseSystem) -> SweHouseSystem {
    match house_system {
        HouseSystem::WholeSign => SweHouseSystem::WholeSign,
        HouseSystem::Sripati => SweHouseSystem::Sripati,
        HouseSystem::Placidus => SweHouseSystem::Placidus,
    }
}

/// Builds a stateless Moshier-only `EphemerisConfig` with `ephe_path = None`.
pub fn build_moshier_config(ayanamsha: Ayanamsha) -> EphemerisConfig {
    let mut cfg = EphemerisConfig { ephemeris_source: EphemerisSource::Moshier, ephe_path: None, ..Default::default() };
    cfg.set_sidereal_mode(sidereal_mode_id(ayanamsha), 0.0, 0.0);
    cfg
}

/// Formats the Drik Ganita transparency badge label (with Kannada `ದೃಕ್ ಗಣಿತ` hook).
pub fn drik_ganita_label(ayanamsha: Ayanamsha, language: Language) -> String {
    let prefix = match language { Language::Kn => "ದೃಕ್ ಗಣಿತ", Language::En | Language::Hi => "Drik Ganita" };
    let aya = match ayanamsha { Ayanamsha::Lahiri => "Lahiri", Ayanamsha::Kp => "KP", Ayanamsha::Raman => "Raman" };
    format!("{prefix} • Swiss Ephemeris • {aya}")
}

/// Returns the cusp orb when `deg_in_sign <= 2.5` or `>= 27.5` (planets & Ascendant).
pub fn compute_sandhi_orb(longitude_deg: f64) -> Option<f64> {
    let d = longitude_deg.rem_euclid(30.0);
    (d <= SANDHI_ORB_DEG || d >= 30.0 - SANDHI_ORB_DEG).then(|| d.min(30.0 - d))
}

/// Builds a `SandhiAlert` when a graha falls within the `2.5°` rashi-boundary orb.
pub fn build_sandhi_alert(graha: GrahaId, longitude_deg: f64) -> Option<SandhiAlert> {
    let orb_degrees = compute_sandhi_orb(longitude_deg)?;
    let severity = if orb_degrees <= 1.0 { AlertSeverity::Warning } else { AlertSeverity::Info };
    Some(SandhiAlert {
        graha, boundary_kind: SandhiBoundaryKind::Rashi,
        degree_in_sign: longitude_deg.rem_euclid(30.0), orb_degrees, severity,
    })
}

/// Builds a `NodeMotionFlag` preserving `is_direct == (speed_deg_per_day > 0.0)`.
pub fn build_node_motion_flag(graha: NodeId, speed_deg_per_day: f64, mode: NodeMode) -> NodeMotionFlag {
    NodeMotionFlag { graha, speed_deg_per_day, is_direct: speed_deg_per_day > 0.0, mode }
}

/// Computes sidereal positions, cusps, Sandhi alerts (Saturn/Jupiter/Mars), and node flags.
/// `contracts::GrahaId` lacks an Ascendant variant; check Ascendant via `compute_sandhi_orb(out.ascendant_deg)`.
pub fn compute_chart(input: &ChartInput) -> Result<ChartOutput, DomainError> {
    if input.backend == EphemerisBackend::Se1Memory {
        return Err(domain_err(
            DomainErrorCode::EphemerisUnavailable,
            "Se1Memory is unavailable in swisseph-rs 0.4.1 Moshier-only WASM builds",
            Some("backend"),
        ));
    }
    let jd_ut = parse_and_validate_input(input)?;
    let eph = Ephemeris::new(build_moshier_config(input.ayanamsha)).map_err(map_swe_err)?;
    let ayanamsha_deg = eph.get_ayanamsa_ut(jd_ut, CalcFlags::empty()).map_err(map_swe_err)?;
    let (ascendant_deg, houses) = compute_houses(&eph, jd_ut, input)?;
    let (grahas, node_motion_flags) = compute_grahas(&eph, jd_ut, input, ascendant_deg, &houses)?;
    let sandhi_alerts = grahas.iter()
        .filter(|g| SANDHI_GRAHAS.contains(&g.graha))
        .filter_map(|g| build_sandhi_alert(g.graha, g.longitude_deg))
        .collect();
    let badge = CalculationBadge {
        ayanamsha: input.ayanamsha, node_mode: input.node_mode, house_system: input.house_system,
        backend: EphemerisBackend::Moshier, ephemeris_version: EPHEMERIS_VERSION.to_string(),
        computed_at_iso: format_utc_iso(jd_ut), birth_time_approximate: input.birth_time_approximate,
    };
    Ok(ChartOutput {
        chart_id: format!("{}-{jd_ut:.5}", input.client_id), input: input.clone(), badge,
        julian_day_ut: jd_ut, ayanamsha_deg, ascendant_deg, grahas, houses,
        vargas: Vec::new(), sandhi_alerts, node_motion_flags, remedy_guardrails: Vec::new(),
    })
}

fn parse_and_validate_input(input: &ChartInput) -> Result<f64, DomainError> {
    if !input.latitude_deg.is_finite() || !(-90.0..=90.0).contains(&input.latitude_deg) {
        return Err(invalid_input("latitude_deg must be within [-90, 90]", "latitudeDeg"));
    }
    if !input.longitude_deg.is_finite() || !(-180.0..=180.0).contains(&input.longitude_deg) {
        return Err(invalid_input("longitude_deg must be within [-180, 180]", "longitudeDeg"));
    }
    if !(-840..=840).contains(&input.timezone_offset_minutes) {
        return Err(invalid_input("timezone_offset_minutes must be within [-840, 840]", "timezoneOffsetMinutes"));
    }
    let (y, m, d) = parse_iso_date(&input.birth_date_iso)?;
    let (h, min, sec) = parse_local_time(&input.birth_time_local)?;
    // Validate local date at noon so negative UT rollbacks across midnight do not false-fail.
    date_conversion(y, m, d, 12.0, CalendarType::Gregorian)
        .map_err(|_| invalid_input("invalid calendar date", "birthDateIso"))?;
    let ut_h = h as f64 + min as f64 / 60.0 + sec / 3600.0 - input.timezone_offset_minutes as f64 / 60.0;
    let jd_ut = julday(y, m, d, ut_h, CalendarType::Gregorian);
    if !jd_ut.is_finite() || !(MOSHPLEPH_START..=MOSHPLEPH_END).contains(&jd_ut) {
        return Err(domain_err(DomainErrorCode::OutOfRangeDate, "date outside Moshier range", Some("birthDateIso")));
    }
    Ok(jd_ut)
}

fn parse_iso_date(raw: &str) -> Result<(i32, i32, i32), DomainError> {
    let trimmed = raw.trim();
    let (neg, rest) = trimmed.strip_prefix('-').map_or((false, trimmed), |t| (true, t));
    let mut p = rest.split('-');
    let (Some(ys), Some(ms), Some(ds), None) = (p.next(), p.next(), p.next(), p.next()) else {
        return Err(invalid_input("expected YYYY-MM-DD", "birthDateIso"));
    };
    let y = parse_num::<i32>(ys, "invalid year", "birthDateIso")?;
    let m = parse_num::<i32>(ms, "invalid month", "birthDateIso")?;
    let d = parse_num::<i32>(ds, "invalid day", "birthDateIso")?;
    Ok((if neg { -y } else { y }, m, d))
}

fn parse_local_time(raw: &str) -> Result<(u32, u32, f64), DomainError> {
    let mut p = raw.trim().split(':');
    let (Some(hs), Some(ms)) = (p.next(), p.next()) else {
        return Err(invalid_input("expected HH:MM[:SS]", "birthTimeLocal"));
    };
    let ss = p.next();
    if p.next().is_some() {
        return Err(invalid_input("expected HH:MM[:SS]", "birthTimeLocal"));
    }
    let h = parse_num::<u32>(hs, "invalid hour", "birthTimeLocal")?;
    let m = parse_num::<u32>(ms, "invalid minute", "birthTimeLocal")?;
    let s = ss.map_or(Ok(0.0), |v| parse_num::<f64>(v, "invalid second", "birthTimeLocal"))?;
    if h >= 24 || m >= 60 || !s.is_finite() || !(0.0..60.0).contains(&s) {
        return Err(invalid_input("time out of range", "birthTimeLocal"));
    }
    Ok((h, m, s))
}

fn format_utc_iso(jd_ut: f64) -> String {
    let (y, m, d, hour_f) = revjul(jd_ut + 0.5 / 86400.0, CalendarType::Gregorian);
    let secs = (hour_f * 3600.0).floor().clamp(0.0, 86399.0) as u32;
    format!("{y:04}-{m:02}-{d:02}T{:02}:{:02}:{:02}Z", secs / 3600, (secs % 3600) / 60, secs % 60)
}

fn compute_houses(eph: &Ephemeris, jd_ut: f64, input: &ChartInput) -> Result<(f64, Vec<HouseCusp>), DomainError> {
    let res = eph
        .houses_ex(jd_ut, CalcFlags::SIDEREAL, input.latitude_deg, input.longitude_deg, to_swe_house_system(input.house_system))
        .map_err(map_swe_err)?;
    let houses = (1..=12)
        .map(|i| {
            let lon = res.cusps[i].rem_euclid(360.0);
            HouseCusp { house_number: i as u8, longitude_deg: lon, sign_index: (lon / 30.0).floor().min(11.0) as u8 }
        })
        .collect();
    Ok((res.ascmc.ascendant.rem_euclid(360.0), houses))
}

fn compute_grahas(
    eph: &Ephemeris, jd_ut: f64, input: &ChartInput, asc_deg: f64, houses: &[HouseCusp],
) -> Result<(Vec<GrahaPosition>, Vec<NodeMotionFlag>), DomainError> {
    let mut grahas = Vec::with_capacity(9);
    for (graha, body) in PLANET_BODIES {
        let pos = eph.calc_ut(jd_ut, body, BODY_FLAGS).map_err(map_swe_err)?;
        grahas.push(make_graha_pos(graha, pos.data[0], pos.data[3], input.house_system, asc_deg, houses));
    }
    let node_body = match input.node_mode { NodeMode::MeanNode => Body::MeanNode, NodeMode::TrueNode => Body::TrueNode };
    let rahu = eph.calc_ut(jd_ut, node_body, BODY_FLAGS).map_err(map_swe_err)?;
    let rahu_lon = rahu.data[0].rem_euclid(360.0);
    grahas.push(make_graha_pos(GrahaId::Rahu, rahu_lon, rahu.data[3], input.house_system, asc_deg, houses));
    grahas.push(make_graha_pos(GrahaId::Ketu, (rahu_lon + 180.0).rem_euclid(360.0), rahu.data[3], input.house_system, asc_deg, houses));
    let flags = vec![
        build_node_motion_flag(NodeId::Rahu, rahu.data[3], input.node_mode),
        build_node_motion_flag(NodeId::Ketu, rahu.data[3], input.node_mode),
    ];
    Ok((grahas, flags))
}

fn make_graha_pos(
    graha: GrahaId, lon_raw: f64, speed: f64, hsys: HouseSystem, asc_deg: f64, houses: &[HouseCusp],
) -> GrahaPosition {
    let longitude_deg = lon_raw.rem_euclid(360.0);
    let total_padas = ((longitude_deg * 3.0) / 10.0).floor().min(107.0) as u8;
    GrahaPosition {
        graha, longitude_deg, sign_index: (longitude_deg / 30.0).floor().min(11.0) as u8,
        degree_in_sign: longitude_deg.rem_euclid(30.0), nakshatra_index: total_padas / 4,
        pada: (total_padas % 4) + 1, house_number: resolve_house_number(longitude_deg, hsys, asc_deg, houses),
        speed_deg_per_day: speed, is_retrograde: speed < 0.0, is_combust: false,
    }
}

fn resolve_house_number(lon: f64, hsys: HouseSystem, asc_deg: f64, houses: &[HouseCusp]) -> u8 {
    if hsys != HouseSystem::WholeSign && houses.len() == 12 {
        for idx in 0..12 {
            let start = houses[idx].longitude_deg;
            let span = (houses[(idx + 1) % 12].longitude_deg - start).rem_euclid(360.0);
            if span > 0.0 && (lon - start).rem_euclid(360.0) < span { return (idx + 1) as u8; }
        }
    }
    let asc_sign = (asc_deg.rem_euclid(360.0) / 30.0).floor().min(11.0) as i32;
    let body_sign = (lon.rem_euclid(360.0) / 30.0).floor().min(11.0) as i32;
    ((body_sign - asc_sign).rem_euclid(12) + 1) as u8
}

fn parse_num<T: std::str::FromStr>(s: &str, msg: &str, field: &'static str) -> Result<T, DomainError> {
    s.parse::<T>().map_err(|_| invalid_input(msg, field))
}

fn invalid_input(msg: &str, field: &'static str) -> DomainError {
    domain_err(DomainErrorCode::InvalidInput, msg, Some(field))
}

fn map_swe_err(err: swisseph::Error) -> DomainError {
    domain_err(DomainErrorCode::InternalError, err.to_string(), None)
}

fn domain_err(code: DomainErrorCode, message: impl Into<String>, field: Option<&'static str>) -> DomainError {
    DomainError { code, message: message.into(), field: field.map(str::to_string) }
}
