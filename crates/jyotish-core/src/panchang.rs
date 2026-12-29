//! Pure, zero-I/O location-aware Panchang & timeline marker engine (`swisseph-rs` Moshier).
//! Zero `std::fs` or `std::time`; anchored at local Sunrise via `rise_trans`.

use crate::contracts::{Ayanamsha, DecadeTimelineSpan, DomainError, DomainErrorCode, GrahaId, TimelineBoundaryEvent, TimelineBoundaryKind};
use crate::dashas::{all_graha_keywords, cap_decade_range, compute_decade_dasha_boundaries, format_display_date, iso_to_jd, jd_to_iso_date, step_unit_labels};
use crate::ephemeris::build_moshier_config;
use crate::houses::{degree_in_sign, normalize_deg, sign_index};
use serde::{Deserialize, Serialize};
use swisseph::constants::{MOSHPLEPH_END, MOSHPLEPH_START};
use swisseph::date::day_of_week;
use swisseph::{Body, CalcFlags, EclipseFlags, Ephemeris, RiseSetFlags};

pub const BENGALURU_LAT_DEG: f64 = 12.9716; pub const BENGALURU_LON_DEG: f64 = 77.5946;
pub const IST_OFFSET_MINUTES: i32 = 330; pub const PANCHAKA_START_DEG: f64 = 293.0 + 1.0 / 3.0;
pub const MUHURTA_DEFAULT_WINDOW_DAYS: u16 = 60; pub const MUHURTA_MAX_HORIZON_DAYS: u16 = 1825;
const SID_FLAGS: CalcFlags = CalcFlags::MOSEPH.union(CalcFlags::SIDEREAL).union(CalcFlags::SPEED);
const NAK_SPAN: f64 = 360.0 / 27.0;
const RAHU_OCT: [u8; 7] = [7, 1, 6, 4, 5, 3, 2]; const YAMA_OCT: [u8; 7] = [4, 3, 2, 1, 0, 6, 5]; const GULIKA_OCT: [u8; 7] = [6, 5, 4, 3, 2, 1, 0];
const STATION_BODIES: [(GrahaId, Body); 5] = [(GrahaId::Mars, Body::Mars), (GrahaId::Mercury, Body::Mercury), (GrahaId::Jupiter, Body::Jupiter), (GrahaId::Venus, Body::Venus), (GrahaId::Saturn, Body::Saturn)];
const SIGN_NAMES: [&str; 12] = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const DECADE_BODIES: [(GrahaId, Body); 3] = [(GrahaId::Saturn, Body::Saturn), (GrahaId::Jupiter, Body::Jupiter), (GrahaId::Mars, Body::Mars)];
const VARA_NAMES: [&str; 7] = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const NAK_NAMES: [&str; 27] = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"];
const KARANA_KINDS: [KaranaKind; 11] = [KaranaKind::Bava, KaranaKind::Balava, KaranaKind::Kaulava, KaranaKind::Taitila, KaranaKind::Garaja, KaranaKind::Vanija, KaranaKind::Vishti, KaranaKind::Kimstughna, KaranaKind::Shakuni, KaranaKind::Chatushpada, KaranaKind::Naga];
const TARABALA_KINDS: [TarabalaKind; 9] = [TarabalaKind::Janma, TarabalaKind::Sampat, TarabalaKind::Vipat, TarabalaKind::Kshema, TarabalaKind::Pratyari, TarabalaKind::Sadhana, TarabalaKind::Vadha, TarabalaKind::Mitra, TarabalaKind::ParamaMitra];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Paksha { Shukla, Krishna }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum KaranaKind { Bava, Balava, Kaulava, Taitila, Garaja, Vanija, Vishti, Kimstughna, Shakuni, Chatushpada, Naga }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum TarabalaKind { Janma, Sampat, Vipat, Kshema, Pratyari, Sadhana, Vadha, Mitra, ParamaMitra }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum TimelineMarkerKind { SolarEclipse, LunarEclipse, Sankranti, StationRetrograde, StationDirect, Panchaka, Gandanta }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct PanchangInput { pub jd_ut: f64, pub latitude_deg: f64, pub longitude_deg: f64, pub timezone_offset_minutes: i32, pub ayanamsha: Ayanamsha }
impl PanchangInput {
    pub fn bengaluru(jd_ut: f64, ayanamsha: Ayanamsha) -> Self { Self { jd_ut, latitude_deg: BENGALURU_LAT_DEG, longitude_deg: BENGALURU_LON_DEG, timezone_offset_minutes: IST_OFFSET_MINUTES, ayanamsha } }
}
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct TimeWindow { pub start_jd_ut: f64, pub end_jd_ut: f64 }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct VaraInfo { pub index: u8, pub name: String }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct TithiInfo { pub index: u8, pub paksha: Paksha, pub is_rikta: bool, pub is_amavasya: bool, pub progress: f64 }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct NakshatraInfo { pub index: u8, pub name: String, pub pada: u8, pub progress: f64 }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct YogaInfo { pub index: u8, pub progress: f64 }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct KaranaInfo { pub slot: u8, pub kind: KaranaKind, pub is_vishti_bhadra: bool }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct TarabalaResult { pub count: u8, pub kind: TarabalaKind, pub is_favorable: bool }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct ChandrabalaResult { pub house_from_natal: u8, pub is_ashtama_chandra: bool, pub is_favorable: bool }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct MuhurtaWindowBounds { pub baseline_iso: String, pub start_iso: String, pub end_iso: String, pub horizon_end_iso: String, pub days: u16, pub clamped_min: bool, pub clamped_max: bool, pub is_at_min: bool, pub is_at_max: bool }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct TimelineMarker { pub kind: TimelineMarkerKind, pub jd_ut: f64, #[serde(skip_serializing_if = "Option::is_none")] pub graha: Option<GrahaId>, #[serde(skip_serializing_if = "Option::is_none")] pub sign_index: Option<u8>, #[serde(skip_serializing_if = "Option::is_none")] pub degree_in_sign: Option<f64>, pub label: String }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct PanchangOutput {
    pub latitude_deg: f64, pub longitude_deg: f64, pub timezone_offset_minutes: i32, pub sunrise_jd_ut: f64, pub sunset_jd_ut: f64, pub day_length_hours: f64,
    pub sun_lon_deg: f64, pub moon_lon_deg: f64, pub vara: VaraInfo, pub tithi: TithiInfo, pub nakshatra: NakshatraInfo, pub yoga: YogaInfo, pub karana: KaranaInfo,
    pub rahu_kalam: TimeWindow, pub yamaganda: TimeWindow, pub gulika_kalam: TimeWindow, pub abhijit_muhurta: TimeWindow, pub is_panchaka: bool, pub moon_gandanta_sign: Option<u8>,
}
/// Computes full location-aware Panchang anchored at local Sunrise.
pub fn compute_panchang(input: &PanchangInput) -> Result<PanchangOutput, DomainError> {
    validate_geo(input.latitude_deg, input.longitude_deg, input.timezone_offset_minutes)?; ensure_jd(input.jd_ut, "jdUt")?;
    let eph = Ephemeris::new(build_moshier_config(input.ayanamsha)).map_err(swe_err)?;
    let (sr, ss) = compute_sunrise_sunset(&eph, input.jd_ut, input.latitude_deg, input.longitude_deg, input.timezone_offset_minutes)?;
    let (sun, moon) = compute_sun_moon_lon(&eph, sr)?; let vara_idx = vedic_weekday(sr, input.timezone_offset_minutes); let (rahu_kalam, yamaganda, gulika_kalam, abhijit_muhurta) = build_kala_windows(sr, ss, vara_idx);
    Ok(PanchangOutput {
        latitude_deg: input.latitude_deg, longitude_deg: input.longitude_deg, timezone_offset_minutes: input.timezone_offset_minutes, sunrise_jd_ut: sr, sunset_jd_ut: ss, day_length_hours: (ss - sr) * 24.0, sun_lon_deg: sun, moon_lon_deg: moon,
        vara: VaraInfo { index: vara_idx, name: VARA_NAMES[usize::from(vara_idx)].to_string() }, tithi: build_tithi(sun, moon), nakshatra: build_nakshatra(moon), yoga: build_yoga(sun, moon), karana: build_karana(sun, moon),
        rahu_kalam, yamaganda, gulika_kalam, abhijit_muhurta, is_panchaka: is_panchaka_longitude(moon), moon_gandanta_sign: is_gandanta_degree(moon),
    })
}
/// Computes Tarabala (`1..=9` cyclic count) for a transit Nakshatra against natal Nakshatra.
pub fn compute_tarabala(natal_nak: u8, transit_nak: u8) -> Result<TarabalaResult, DomainError> {
    if natal_nak >= 27 || transit_nak >= 27 { return Err(invalid_err("nakshatra index must be in 0..=26", "nakshatraIndex")); }
    let rem = (i32::from(transit_nak) - i32::from(natal_nak)).rem_euclid(27) % 9; let kind = TARABALA_KINDS[rem as usize];
    Ok(TarabalaResult { count: (rem + 1) as u8, kind, is_favorable: matches!(kind, TarabalaKind::Sampat | TarabalaKind::Kshema | TarabalaKind::Sadhana | TarabalaKind::Mitra | TarabalaKind::ParamaMitra) })
}
/// Computes Chandrabala house offset (`1..=12`) and flags Ashtama Chandra (8th house).
pub fn compute_chandrabala(natal_sign: u8, transit_sign: u8) -> Result<ChandrabalaResult, DomainError> {
    if natal_sign >= 12 || transit_sign >= 12 { return Err(invalid_err("sign index must be in 0..=11", "signIndex")); }
    let house = ((i32::from(transit_sign) - i32::from(natal_sign)).rem_euclid(12) + 1) as u8;
    Ok(ChandrabalaResult { house_from_natal: house, is_ashtama_chandra: house == 8, is_favorable: matches!(house, 1 | 3 | 6 | 7 | 10 | 11) })
}
/// Returns `Some(sign_index)` when `lon_deg` falls in a `0°–2°30'` or `27°30'–30°` Gandanta zone.
pub fn is_gandanta_degree(lon_deg: f64) -> Option<u8> {
    let (s, d) = (sign_index(lon_deg), degree_in_sign(lon_deg));
    ((matches!(s, 0 | 4 | 8) && d <= 2.5) || (matches!(s, 3 | 7 | 11) && d >= 27.5)).then_some(s)
}
/// Returns `true` when sidereal Moon falls in the Panchaka span (Dhanishta 3rd pada – Revati).
#[inline] pub fn is_panchaka_longitude(moon_lon_deg: f64) -> bool { normalize_deg(moon_lon_deg) >= PANCHAKA_START_DEG }
/// Clamps a Muhurta scan window within `[baseline_iso, baseline_iso + 1825d]` (5-year horizon).
pub fn clamp_muhurta_window(baseline_iso: &str, start_iso: &str, window_days: u16) -> Result<MuhurtaWindowBounds, DomainError> {
    if window_days == 0 || window_days > MUHURTA_MAX_HORIZON_DAYS { return Err(invalid_err("window_days must be in 1..=1825", "windowDays")); }
    let (base_jd, raw_jd) = (iso_to_jd(baseline_iso)?, iso_to_jd(start_iso)?); ensure_jd(base_jd, "baselineIso")?; ensure_jd(raw_jd, "startIso")?;
    let (horizon_end_jd, span) = (base_jd + f64::from(MUHURTA_MAX_HORIZON_DAYS), f64::from(window_days.saturating_sub(1)));
    let max_start_jd = (horizon_end_jd - span).max(base_jd); let start_jd = raw_jd.clamp(base_jd, max_start_jd); let end_jd = (start_jd + span).min(horizon_end_jd);
    Ok(MuhurtaWindowBounds { baseline_iso: jd_to_iso_date(base_jd), start_iso: jd_to_iso_date(start_jd), end_iso: jd_to_iso_date(end_jd), horizon_end_iso: jd_to_iso_date(horizon_end_jd), days: ((end_jd - start_jd).round() as u16) + 1, clamped_min: raw_jd < base_jd, clamped_max: raw_jd > max_start_jd, is_at_min: (start_jd - base_jd).abs() < 0.5, is_at_max: (max_start_jd - start_jd).abs() < 0.5 })
}
/// Filters `TimelineMarker` entries strictly to the clamped 5-year Muhurta window bounds.
pub fn filter_markers_for_muhurta_window(markers: &[TimelineMarker], baseline_iso: &str, start_iso: &str, window_days: u16) -> Result<Vec<TimelineMarker>, DomainError> {
    let bounds = clamp_muhurta_window(baseline_iso, start_iso, window_days)?;
    let (lo, hi) = (iso_to_jd(&bounds.start_iso)?, iso_to_jd(&bounds.end_iso)? + 1.0);
    Ok(markers.iter().filter(|m| m.jd_ut >= lo && m.jd_ut < hi).cloned().collect())
}
/// Scans `[start_jd_ut, start_jd_ut + days]` for eclipses, Sankranti, stations, Panchaka, and Gandanta.
pub fn compute_timeline_markers(start_jd_ut: f64, days: u16, ayanamsha: Ayanamsha) -> Result<Vec<TimelineMarker>, DomainError> {
    ensure_jd(start_jd_ut, "startJdUt")?; if days == 0 || days > 370 { return Err(invalid_err("days must be in 1..=370", "days")); }
    let end_jd = start_jd_ut + f64::from(days); ensure_jd(end_jd, "days")?;
    let eph = Ephemeris::new(build_moshier_config(ayanamsha)).map_err(swe_err)?; let mut out = Vec::new();
    collect_eclipses(&eph, start_jd_ut, end_jd, &mut out)?; collect_daily_markers(&eph, start_jd_ut, days, &mut out)?;
    out.sort_by(|a, b| a.jd_ut.total_cmp(&b.jd_ut)); Ok(out)
}

/// Computes a full 10-year timeline span (capped at `2040-12-31`) with dual ISO/display dates.
pub fn compute_decade_timeline(anchor_iso: &str, natal_moon_sign: u8, moon_lon_deg: f64, birth_jd: f64, ayanamsha: Ayanamsha) -> Result<DecadeTimelineSpan, DomainError> {
    if natal_moon_sign >= 12 { return Err(invalid_err("natal moon sign must be in 0..=11", "natalMoonSign")); }
    let (anchor, end_iso, capped_at_max) = cap_decade_range(anchor_iso)?; let (start_jd, end_jd) = (iso_to_jd(&anchor)?, iso_to_jd(&end_iso)?); ensure_jd(start_jd, "anchorIso")?; ensure_jd(end_jd, "endIso")?;
    let eph = Ephemeris::new(build_moshier_config(ayanamsha)).map_err(swe_err)?;
    let mut events = collect_decade_transits(&eph, start_jd, end_jd, natal_moon_sign, &anchor, &end_iso)?; events.extend(compute_decade_dasha_boundaries(moon_lon_deg, birth_jd, &anchor, &end_iso)?);
    events.sort_by(|a, b| a.iso_date.cmp(&b.iso_date).then_with(|| a.label.cmp(&b.label)));
    Ok(DecadeTimelineSpan { anchor_display_date: format_display_date(&anchor), end_display_date: format_display_date(&end_iso), anchor_iso_date: anchor, end_iso_date: end_iso, capped_at_max, step_labels: step_unit_labels(), graha_keywords: all_graha_keywords(), events })
}
fn collect_decade_transits(eph: &Ephemeris, start_jd: f64, end_jd: f64, moon_sign: u8, a_iso: &str, e_iso: &str) -> Result<Vec<TimelineBoundaryEvent>, DomainError> {
    let mut out = Vec::new();
    for (g, b) in DECADE_BODIES {
        let init = eph.calc_ut(start_jd, b, SID_FLAGS).map_err(swe_err)?;
        let (mut prev_s, mut prev_rx, mut jd) = (sign_index(init.data[0]), init.data[3] < 0.0, start_jd);
        if g == GrahaId::Saturn { push_saturn_phase(prev_s, moon_sign, a_iso, (a_iso, e_iso), &mut out); }
        while jd < end_jd {
            let next_jd = (jd + 10.0).min(end_jd); let cur = eph.calc_ut(next_jd, b, SID_FLAGS).map_err(swe_err)?;
            let (s, rx) = (sign_index(cur.data[0]), cur.data[3] < 0.0);
            if s != prev_s {
                let t_iso = jd_to_iso_date(bisect_crossing(eph, b, jd, next_jd, s, true)?);
                push_tl_ev(TimelineBoundaryKind::TransitShift, t_iso.clone(), Some(g), Some(s), format!("{g:?} Enters {}", SIGN_NAMES[usize::from(s)]), (a_iso, e_iso), &mut out);
                if g == GrahaId::Saturn { push_saturn_phase(s, moon_sign, &t_iso, (a_iso, e_iso), &mut out); }
            }
            if rx != prev_rx {
                let t_iso = jd_to_iso_date(bisect_crossing(eph, b, jd, next_jd, 0, false)?);
                push_tl_ev(TimelineBoundaryKind::RetrogradeStation, t_iso, Some(g), Some(s), format!("{g:?} {}", if rx { "Retrograde" } else { "Direct" }), (a_iso, e_iso), &mut out);
            }
            (jd, prev_s, prev_rx) = (next_jd, s, rx);
        }
    }
    Ok(out)
}
fn push_saturn_phase(sat_sign: u8, moon_sign: u8, iso: &str, bounds: (&str, &str), out: &mut Vec<TimelineBoundaryEvent>) {
    let hit = match (i32::from(sat_sign) - i32::from(moon_sign)).rem_euclid(12) {
        11 => Some((TimelineBoundaryKind::SadeSatiPhase, "Sade Sati: Rising")), 0 => Some((TimelineBoundaryKind::SadeSatiPhase, "Sade Sati: Peak")),
        1 => Some((TimelineBoundaryKind::SadeSatiPhase, "Sade Sati: Setting")), 7 => Some((TimelineBoundaryKind::AshtamaShaniPhase, "Ashtama Shani")), _ => None,
    };
    if let Some((kind, lbl)) = hit { push_tl_ev(kind, iso.to_string(), Some(GrahaId::Saturn), Some(sat_sign), lbl.to_string(), bounds, out); }
}
fn push_tl_ev(kind: TimelineBoundaryKind, iso_date: String, graha: Option<GrahaId>, sign_index: Option<u8>, label: String, bounds: (&str, &str), out: &mut Vec<TimelineBoundaryEvent>) {
    if iso_date.as_str() >= bounds.0 && iso_date.as_str() <= bounds.1 { let display_date = format_display_date(&iso_date); out.push(TimelineBoundaryEvent { kind, iso_date, display_date, label, graha, sign_index }); }
}
fn collect_eclipses(eph: &Ephemeris, start: f64, end: f64, out: &mut Vec<TimelineMarker>) -> Result<(), DomainError> {
    for (is_solar, kind, label) in [(true, TimelineMarkerKind::SolarEclipse, "Solar Eclipse"), (false, TimelineMarkerKind::LunarEclipse, "Lunar Eclipse")] {
        let mut cur = start;
        while cur <= end {
            let t = if is_solar { eph.sol_eclipse_when_glob(cur, CalcFlags::MOSEPH, EclipseFlags::empty(), false).map_err(swe_err)?.time_maximum }
                    else { eph.lun_eclipse_when(cur, CalcFlags::MOSEPH, EclipseFlags::empty(), false).map_err(swe_err)?.time_maximum };
            if t > end { break; }
            if t >= start { out.push(mk_marker(kind, t, None, None, None, label)); }
            cur = t + 20.0;
        }
    }
    Ok(())
}
fn collect_daily_markers(eph: &Ephemeris, start: f64, days: u16, out: &mut Vec<TimelineMarker>) -> Result<(), DomainError> {
    let (mut prev_sun, prev_moon) = compute_sun_moon_lon(eph, start)?;
    let (mut prev_pan, mut prev_sp) = (is_panchaka_longitude(prev_moon), [0.0_f64; 5]);
    for (i, &(_, b)) in STATION_BODIES.iter().enumerate() { prev_sp[i] = eph.calc_ut(start, b, SID_FLAGS).map_err(swe_err)?.data[3]; }
    if prev_pan { out.push(mk_marker(TimelineMarkerKind::Panchaka, start, Some(GrahaId::Moon), Some(sign_index(prev_moon)), Some(degree_in_sign(prev_moon)), "Panchaka Active")); }
    for day in 1..=days {
        let jd = start + f64::from(day); let (sun, moon) = compute_sun_moon_lon(eph, jd)?;
        if sign_index(sun) != sign_index(prev_sun) {
            out.push(mk_marker(TimelineMarkerKind::Sankranti, bisect_crossing(eph, Body::Sun, jd - 1.0, jd, sign_index(sun), true)?, Some(GrahaId::Sun), Some(sign_index(sun)), Some(0.0), "Sankranti"));
        }
        let pan = is_panchaka_longitude(moon);
        if pan && !prev_pan { out.push(mk_marker(TimelineMarkerKind::Panchaka, jd, Some(GrahaId::Moon), Some(sign_index(moon)), Some(degree_in_sign(moon)), "Panchaka Start")); }
        if let Some(s) = is_gandanta_degree(moon) { out.push(mk_marker(TimelineMarkerKind::Gandanta, jd, Some(GrahaId::Moon), Some(s), Some(degree_in_sign(moon)), "Moon Gandanta")); }
        check_stations(eph, jd, &mut prev_sp, out)?; (prev_sun, prev_pan) = (sun, pan);
    }
    Ok(())
}
fn check_stations(eph: &Ephemeris, jd: f64, prev_sp: &mut [f64; 5], out: &mut Vec<TimelineMarker>) -> Result<(), DomainError> {
    for (i, &(g, b)) in STATION_BODIES.iter().enumerate() {
        let sp = eph.calc_ut(jd, b, SID_FLAGS).map_err(swe_err)?.data[3];
        if (prev_sp[i] >= 0.0) != (sp >= 0.0) {
            let (kind, lbl) = if sp < 0.0 { (TimelineMarkerKind::StationRetrograde, "Vakra Station") } else { (TimelineMarkerKind::StationDirect, "Direct Station") };
            out.push(mk_marker(kind, bisect_crossing(eph, b, jd - 1.0, jd, 0, false)?, Some(g), None, None, lbl));
        }
        prev_sp[i] = sp;
    }
    Ok(())
}
fn bisect_crossing(eph: &Ephemeris, body: Body, mut lo: f64, mut hi: f64, target_sign: u8, sankranti: bool) -> Result<f64, DomainError> {
    let lo_nonneg = !sankranti && eph.calc_ut(lo, body, SID_FLAGS).map_err(swe_err)?.data[3] >= 0.0;
    for _ in 0..12 {
        let (mid, r) = (0.5 * (lo + hi), eph.calc_ut(0.5 * (lo + hi), body, SID_FLAGS).map_err(swe_err)?);
        if if sankranti { sign_index(r.data[0]) == target_sign } else { lo_nonneg != (r.data[3] >= 0.0) } { hi = mid; } else { lo = mid; }
    }
    Ok(0.5 * (lo + hi))
}
pub(crate) fn compute_sunrise_sunset(eph: &Ephemeris, jd_ut: f64, lat: f64, lon: f64, tz_min: i32) -> Result<(f64, f64), DomainError> {
    let tz_days = f64::from(tz_min) / 1440.0; let midnight_ut = (jd_ut + tz_days + 0.5).floor() - 0.5 - tz_days; let geo = [lon, lat, 0.0];
    let sr = eph.rise_trans(midnight_ut, Body::Sun, None, CalcFlags::MOSEPH, RiseSetFlags::RISE, geo, 1013.25, 15.0).map_err(swe_err)?.time;
    let ss = eph.rise_trans(sr, Body::Sun, None, CalcFlags::MOSEPH, RiseSetFlags::SET, geo, 1013.25, 15.0).map_err(swe_err)?.time;
    Ok((sr, ss))
}
pub(crate) fn compute_sun_moon_lon(eph: &Ephemeris, jd_ut: f64) -> Result<(f64, f64), DomainError> { Ok((normalize_deg(eph.calc_ut(jd_ut, Body::Sun, SID_FLAGS).map_err(swe_err)?.data[0]), normalize_deg(eph.calc_ut(jd_ut, Body::Moon, SID_FLAGS).map_err(swe_err)?.data[0]))) }
pub(crate) fn vedic_weekday(sr_jd: f64, tz_min: i32) -> u8 { (day_of_week(sr_jd + f64::from(tz_min) / 1440.0) + 1) % 7 }
pub(crate) fn build_tithi(sun: f64, moon: f64) -> TithiInfo {
    let q = normalize_deg(moon - sun) / 12.0; let idx = q.floor().min(29.0) as u8 + 1;
    TithiInfo { index: idx, paksha: if idx <= 15 { Paksha::Shukla } else { Paksha::Krishna }, is_rikta: matches!(idx, 4 | 9 | 14 | 19 | 24 | 29), is_amavasya: idx == 30, progress: q.fract() }
}
pub(crate) fn build_nakshatra(moon: f64) -> NakshatraInfo {
    let q = normalize_deg(moon) / NAK_SPAN; let idx = q.floor().min(26.0) as u8;
    NakshatraInfo { index: idx, name: NAK_NAMES[usize::from(idx)].to_string(), pada: (q.fract() * 4.0).floor().min(3.0) as u8 + 1, progress: q.fract() }
}
pub(crate) fn build_yoga(sun: f64, moon: f64) -> YogaInfo { let q = normalize_deg(sun + moon) / NAK_SPAN; YogaInfo { index: q.floor().min(26.0) as u8, progress: q.fract() } }
pub(crate) fn build_karana(sun: f64, moon: f64) -> KaranaInfo {
    let slot = (normalize_deg(moon - sun) / 6.0).floor().min(59.0) as u8;
    let kind = KARANA_KINDS[usize::from(match slot { 0 => 7, 57 => 8, 58 => 9, 59 => 10, s => (s - 1) % 7 })];
    KaranaInfo { slot, kind, is_vishti_bhadra: kind == KaranaKind::Vishti }
}
pub(crate) fn build_kala_windows(sr: f64, ss: f64, vara: u8) -> (TimeWindow, TimeWindow, TimeWindow, TimeWindow) {
    let (oct, noon, half, i) = ((ss - sr) / 8.0, 0.5 * (sr + ss), (ss - sr) / 30.0, usize::from(vara % 7));
    let w = |k: u8| TimeWindow { start_jd_ut: sr + f64::from(k) * oct, end_jd_ut: sr + f64::from(k + 1) * oct };
    (w(RAHU_OCT[i]), w(YAMA_OCT[i]), w(GULIKA_OCT[i]), TimeWindow { start_jd_ut: noon - half, end_jd_ut: noon + half })
}
pub(crate) fn validate_geo(lat: f64, lon: f64, tz_min: i32) -> Result<(), DomainError> {
    if !lat.is_finite() || !(-90.0..=90.0).contains(&lat) { Err(invalid_err("latitude must be in [-90, 90]", "latitudeDeg")) }
    else if !lon.is_finite() || !(-180.0..=180.0).contains(&lon) { Err(invalid_err("longitude must be in [-180, 180]", "longitudeDeg")) }
    else if !(-840..=840).contains(&tz_min) { Err(invalid_err("timezone offset must be in [-840, 840]", "timezoneOffsetMinutes")) } else { Ok(()) }
}
pub(crate) fn ensure_jd(jd: f64, field: &'static str) -> Result<(), DomainError> { if !jd.is_finite() || !(MOSHPLEPH_START..=MOSHPLEPH_END).contains(&jd) { Err(DomainError { code: DomainErrorCode::OutOfRangeDate, message: "date outside Moshier range".into(), field: Some(field.into()) }) } else { Ok(()) } }
fn mk_marker(kind: TimelineMarkerKind, jd_ut: f64, graha: Option<GrahaId>, sign_index: Option<u8>, degree_in_sign: Option<f64>, label: &str) -> TimelineMarker { TimelineMarker { kind, jd_ut, graha, sign_index, degree_in_sign, label: label.to_string() } }
pub(crate) fn swe_err(err: swisseph::Error) -> DomainError { DomainError { code: DomainErrorCode::InternalError, message: err.to_string(), field: None } }
pub(crate) fn invalid_err(msg: &'static str, field: &'static str) -> DomainError { DomainError { code: DomainErrorCode::InvalidInput, message: msg.into(), field: Some(field.into()) } }
