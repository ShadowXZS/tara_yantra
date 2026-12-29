//! Low-allocation birth-time rectification stepper (`±5s` / `±1m`) and `1-minute` Event Back-Tester.
//! Precomputes planetary longitudes once and uses stack bitmasks in the hot loop (`~1–10 ms` budget).

use crate::contracts::{Ayanamsha, DomainError, DomainErrorCode, GrahaId, HouseSystem, VargaId};
use crate::dashas::lookup_vimshottari_at;
use crate::ephemeris::{build_moshier_config, to_swe_house_system};
use crate::houses::{normalize_deg, sign_index};
use crate::kp::{resolve_kp_point, sign_lord};
use crate::vargas::map_varga_sign;
use serde::{Deserialize, Serialize};
use swisseph::constants::{MOSHPLEPH_END, MOSHPLEPH_START};
use swisseph::{Body, CalcFlags, Ephemeris};

const MAX_WINDOW_MIN: u16 = 180;
const MAX_EVENTS: usize = 10;
const MAX_RESULTS: usize = 20;
const BODY_FLAGS: CalcFlags = CalcFlags::MOSEPH.union(CalcFlags::SIDEREAL).union(CalcFlags::SPEED);
const GRAHAS: [(GrahaId, Body); 7] = [
    (GrahaId::Sun, Body::Sun), (GrahaId::Moon, Body::Moon), (GrahaId::Mars, Body::Mars),
    (GrahaId::Mercury, Body::Mercury), (GrahaId::Jupiter, Body::Jupiter),
    (GrahaId::Venus, Body::Venus), (GrahaId::Saturn, Body::Saturn),
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum NudgeStep { MinusOneMinute, MinusFiveSeconds, PlusFiveSeconds, PlusOneMinute }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum LifeEventKind { Marriage, Career, Childbirth, Relocation, Property, Education, Health, Custom }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LifeEvent { pub event_id: String, pub event_jd_ut: f64, pub kind: LifeEventKind, pub primary_house: u8 }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NudgePreview {
    pub jd_ut: f64, pub ascendant_deg: f64, pub d1_lagna_sign: u8,
    pub d9_lagna_sign: u8, pub d10_lagna_sign: u8, pub lagna_sub_lord: GrahaId,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RectifyRequest {
    pub base_jd_ut: f64, pub window_before_min: u16, pub window_after_min: u16, pub latitude_deg: f64,
    pub longitude_deg: f64, pub ayanamsha: Ayanamsha, pub house_system: HouseSystem,
    pub events: Vec<LifeEvent>, pub max_results: u8,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EventScoreBreakdown { pub event_id: String, pub dasha_score: f64, pub varga_score: f64, pub kp_score: f64, pub total: f64 }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RectifyCandidate {
    pub offset_minutes: i16, pub candidate_jd_ut: f64, pub ascendant_deg: f64, pub d9_lagna_sign: u8,
    pub d10_lagna_sign: u8, pub dasha_score: f64, pub varga_score: f64, pub kp_score: f64,
    pub total_score: f64, pub event_scores: Vec<EventScoreBreakdown>,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RectifyReport { pub minutes_scanned: u16, pub best_offset_minutes: i16, pub best_jd_ut: f64, pub candidates: Vec<RectifyCandidate> }

struct NatalCache { lons: [f64; 9], moon_speed: f64, star_lords: [u8; 9] }
struct PreEvent { targets: [u8; 4], target_len: usize, primary_house: u8, event_jd_ut: f64, kind: LifeEventKind }
#[derive(Clone, Copy)]
struct RawCand { offset_min: i16, jd_ut: f64, asc_deg: f64, d9_sign: u8, d10_sign: u8, dasha: f64, varga: f64, kp: f64, total: f64 }

/// Nudges a UT Julian Day by a discrete `±5 sec` or `±1 min` rectification step.
pub fn nudge_jd(jd_ut: f64, step: NudgeStep) -> Result<f64, DomainError> {
    let secs = match step {
        NudgeStep::MinusOneMinute => -60.0, NudgeStep::MinusFiveSeconds => -5.0,
        NudgeStep::PlusFiveSeconds => 5.0, NudgeStep::PlusOneMinute => 60.0,
    };
    nudge_jd_seconds(jd_ut, secs)
}

/// Nudges a UT Julian Day by an arbitrary finite second offset.
pub fn nudge_jd_seconds(jd_ut: f64, delta_seconds: f64) -> Result<f64, DomainError> {
    if !jd_ut.is_finite() || !delta_seconds.is_finite() { return Err(err_with(DomainErrorCode::InvalidInput, "jd_ut and delta_seconds must be finite", "jdUt")); }
    let next = jd_ut + delta_seconds / 86_400.0;
    if !(MOSHPLEPH_START..=MOSHPLEPH_END).contains(&next) { return Err(err_with(DomainErrorCode::OutOfRangeDate, "nudged date outside Moshier range", "jdUt")); }
    Ok(next)
}

/// Returns fast live Lagna, `D9`/`D10` signs, and KP Sub-Lord preview at `jd_ut`.
pub fn nudge_preview(jd_ut: f64, lat: f64, lon: f64, ayanamsha: Ayanamsha, house_system: HouseSystem) -> Result<NudgePreview, DomainError> {
    validate_geo(jd_ut, lat, lon)?;
    let eph = Ephemeris::new(build_moshier_config(ayanamsha)).map_err(swe_err)?;
    let asc = normalize_deg(eph.houses_ex(jd_ut, CalcFlags::SIDEREAL, lat, lon, to_swe_house_system(house_system)).map_err(swe_err)?.ascmc.ascendant);
    Ok(NudgePreview {
        jd_ut, ascendant_deg: asc, d1_lagna_sign: sign_index(asc),
        d9_lagna_sign: map_varga_sign(VargaId::D9, asc)?, d10_lagna_sign: map_varga_sign(VargaId::D10, asc)?,
        lagna_sub_lord: resolve_kp_point(asc)?.sub_lord,
    })
}

/// Scans `[base - before, base + after]` in `1-minute` steps and ranks candidates deterministically.
pub fn scan_rectification(req: &RectifyRequest) -> Result<RectifyReport, DomainError> {
    validate_request(req)?;
    let eph = Ephemeris::new(build_moshier_config(req.ayanamsha)).map_err(swe_err)?;
    let cache = build_natal_cache(&eph, req.base_jd_ut)?;
    let pre_events: Vec<PreEvent> = req.events.iter().map(encode_event).collect();
    let hsys = to_swe_house_system(req.house_system);
    let total_steps = usize::from(req.window_before_min) + usize::from(req.window_after_min) + 1;
    let mut raws = Vec::with_capacity(total_steps);
    for step in -(req.window_before_min as i32)..=(req.window_after_min as i32) {
        let cand_jd = req.base_jd_ut + (step as f64) / 1440.0;
        let res = eph.houses_ex(cand_jd, CalcFlags::SIDEREAL, req.latitude_deg, req.longitude_deg, hsys).map_err(swe_err)?;
        raws.push(score_minute(&cache, &res.cusps, res.ascmc.ascendant, &pre_events, step as i16, cand_jd)?);
    }
    raws.sort_by(|a, b| b.total.total_cmp(&a.total).then_with(|| a.offset_min.abs().cmp(&b.offset_min.abs())).then_with(|| a.offset_min.cmp(&b.offset_min)));
    let cap = usize::from(req.max_results.clamp(1, MAX_RESULTS as u8)).min(raws.len());
    let mut candidates = Vec::with_capacity(cap);
    for raw in raws.into_iter().take(cap) { candidates.push(materialize_candidate(&eph, &cache, hsys, req, raw)?); }
    Ok(RectifyReport { minutes_scanned: total_steps as u16, best_offset_minutes: candidates[0].offset_minutes, best_jd_ut: candidates[0].candidate_jd_ut, candidates })
}

fn score_minute(cache: &NatalCache, cusps_raw: &[f64], asc_raw: f64, events: &[PreEvent], offset_min: i16, cand_jd: f64) -> Result<RawCand, DomainError> {
    let (cusps, cusp_signs) = extract_cusps(cusps_raw);
    let asc_deg = normalize_deg(asc_raw);
    let (d9_sign, d10_sign) = (map_varga_sign(VargaId::D9, asc_deg)?, map_varga_sign(VargaId::D10, asc_deg)?);
    let moon_lon = normalize_deg(cache.lons[1] + cache.moon_speed * (f64::from(offset_min) / 1440.0));
    let sig_masks = build_sig_masks(cache, &cusps, &cusp_signs);
    let (mut sd, mut sv, mut sk) = (0.0_f64, 0.0_f64, 0.0_f64);
    for ev in events {
        let (d, v, k) = score_single_event(ev, moon_lon, cand_jd, d9_sign, d10_sign, &cusps, &sig_masks)?;
        sd += d; sv += v; sk += k;
    }
    let inv = 1.0 / (events.len() as f64);
    let (dasha, varga, kp) = (sd * inv, sv * inv, sk * inv);
    Ok(RawCand { offset_min, jd_ut: cand_jd, asc_deg, d9_sign, d10_sign, dasha, varga, kp, total: dasha + varga + kp })
}

fn score_single_event(
    ev: &PreEvent, moon_lon: f64, birth_jd: f64, d9_sign: u8, d10_sign: u8, cusps: &[f64; 12], sig_masks: &[u16; 12],
) -> Result<(f64, f64, f64), DomainError> {
    let mut target_mask = 0_u16;
    for &h in &ev.targets[..ev.target_len] { target_mask |= sig_masks[usize::from(h - 1)]; }
    let (mut d_pts, mut v_pts, mut k_pts) = (0.0_f64, 0.0_f64, 0.0_f64);
    if let Ok(st) = lookup_vimshottari_at(moon_lon, birth_jd, ev.event_jd_ut) {
        let (md, ad, pd) = (st.mahadasha.lord.map_or(0, graha_bit), st.antardasha.lord.map_or(0, graha_bit), st.pratyantardasha.lord.map_or(0, graha_bit));
        if (target_mask & (1_u16 << md)) != 0 { d_pts += 22.0; }
        if (target_mask & (1_u16 << ad)) != 0 { d_pts += 18.0; }
        let pm = sig_masks[usize::from(ev.primary_house - 1)];
        if (pm & (1_u16 << md)) != 0 { k_pts += 8.0; }
        if (pm & (1_u16 << ad)) != 0 { k_pts += 7.0; }
        if (pm & (1_u16 << pd)) != 0 { k_pts += 5.0; }
        if let (Some(ml), Some(al)) = (st.mahadasha.lord, st.antardasha.lord) { v_pts = score_vargas(ev.kind, d9_sign, d10_sign, ml, al); }
    }
    let cusp_sub = resolve_kp_point(cusps[usize::from(ev.primary_house - 1)])?.sub_lord;
    if (target_mask & (1_u16 << graha_bit(cusp_sub))) != 0 { k_pts += 10.0; }
    Ok((d_pts.min(40.0), v_pts.min(30.0), k_pts.min(30.0)))
}

fn score_vargas(kind: LifeEventKind, d9: u8, d10: u8, md: GrahaId, ad: GrahaId) -> f64 {
    let (h9, h10) = ([sign_lord(d9), sign_lord((d9 + 6) % 12)], [sign_lord(d10), sign_lord((d10 + 9) % 12)]);
    let (w9, w10) = match kind { LifeEventKind::Marriage => (20.0, 10.0), LifeEventKind::Career => (10.0, 20.0), _ => (15.0, 15.0) };
    let mut pts = 0.0_f64;
    if h9.contains(&md) { pts += w9 * 0.6; }
    if h9.contains(&ad) { pts += w9 * 0.4; }
    if h10.contains(&md) { pts += w10 * 0.6; }
    if h10.contains(&ad) { pts += w10 * 0.4; }
    pts
}

fn build_sig_masks(cache: &NatalCache, cusps: &[f64; 12], cusp_signs: &[u8; 12]) -> [u16; 12] {
    let mut occ = [0_u16; 12];
    for i in 0..9 { occ[usize::from(find_house_stack(cache.lons[i], cusps) - 1)] |= 1_u16 << i; }
    let mut masks = [0_u16; 12];
    for h in 0..12 {
        let owner_bit = graha_bit(sign_lord(cusp_signs[h]));
        let mut m = occ[h] | (1_u16 << owner_bit);
        for g in 0..9 {
            let star = cache.star_lords[g];
            if (occ[h] & (1_u16 << star)) != 0 || star == owner_bit { m |= 1_u16 << g; }
        }
        masks[h] = m;
    }
    masks
}

fn extract_cusps(raw: &[f64]) -> ([f64; 12], [u8; 12]) {
    let (mut cusps, mut signs) = ([0.0_f64; 12], [0_u8; 12]);
    for i in 0..12 { cusps[i] = normalize_deg(raw[i + 1]); signs[i] = sign_index(cusps[i]); }
    (cusps, signs)
}

fn find_house_stack(lon: f64, cusps: &[f64; 12]) -> u8 {
    for i in 0..12 {
        let (start, span) = (cusps[i], normalize_deg(cusps[(i + 1) % 12] - cusps[i]));
        if span > 0.0 && normalize_deg(lon - start) < span { return (i + 1) as u8; }
    }
    1
}

fn build_natal_cache(eph: &Ephemeris, jd_ut: f64) -> Result<NatalCache, DomainError> {
    let (mut lons, mut moon_speed) = ([0.0_f64; 9], 13.1764);
    for (idx, (_, body)) in GRAHAS.iter().enumerate() {
        let p = eph.calc_ut(jd_ut, *body, BODY_FLAGS).map_err(swe_err)?;
        lons[idx] = normalize_deg(p.data[0]);
        if idx == 1 { moon_speed = p.data[3]; }
    }
    let r = eph.calc_ut(jd_ut, Body::TrueNode, BODY_FLAGS).map_err(swe_err)?;
    lons[7] = normalize_deg(r.data[0]); lons[8] = normalize_deg(r.data[0] + 180.0);
    let mut star_lords = [0_u8; 9];
    for i in 0..9 { star_lords[i] = graha_bit(resolve_kp_point(lons[i])?.star_lord); }
    Ok(NatalCache { lons, moon_speed, star_lords })
}

fn materialize_candidate(eph: &Ephemeris, cache: &NatalCache, hsys: swisseph::HouseSystem, req: &RectifyRequest, raw: RawCand) -> Result<RectifyCandidate, DomainError> {
    let res = eph.houses_ex(raw.jd_ut, CalcFlags::SIDEREAL, req.latitude_deg, req.longitude_deg, hsys).map_err(swe_err)?;
    let (cusps, cusp_signs) = extract_cusps(&res.cusps);
    let sig_masks = build_sig_masks(cache, &cusps, &cusp_signs);
    let moon_lon = normalize_deg(cache.lons[1] + cache.moon_speed * (f64::from(raw.offset_min) / 1440.0));
    let mut event_scores = Vec::with_capacity(req.events.len());
    for ev in &req.events {
        let (d, v, k) = score_single_event(&encode_event(ev), moon_lon, raw.jd_ut, raw.d9_sign, raw.d10_sign, &cusps, &sig_masks)?;
        event_scores.push(EventScoreBreakdown { event_id: ev.event_id.clone(), dasha_score: d, varga_score: v, kp_score: k, total: d + v + k });
    }
    Ok(RectifyCandidate {
        offset_minutes: raw.offset_min, candidate_jd_ut: raw.jd_ut, ascendant_deg: raw.asc_deg, d9_lagna_sign: raw.d9_sign,
        d10_lagna_sign: raw.d10_sign, dasha_score: raw.dasha, varga_score: raw.varga, kp_score: raw.kp, total_score: raw.total, event_scores,
    })
}

fn encode_event(ev: &LifeEvent) -> PreEvent {
    let (targets, target_len) = match ev.kind {
        LifeEventKind::Marriage => ([7, 2, 11, 0], 3), LifeEventKind::Career => ([10, 2, 6, 11], 4),
        LifeEventKind::Childbirth => ([5, 2, 11, 0], 3), LifeEventKind::Relocation => ([3, 9, 12, 0], 3),
        LifeEventKind::Property => ([4, 11, 12, 0], 3), LifeEventKind::Education => ([4, 5, 9, 0], 3),
        LifeEventKind::Health => ([1, 6, 8, 12], 4), LifeEventKind::Custom => ([ev.primary_house, 0, 0, 0], 1),
    };
    PreEvent { targets, target_len, primary_house: ev.primary_house, event_jd_ut: ev.event_jd_ut, kind: ev.kind }
}

fn validate_request(req: &RectifyRequest) -> Result<(), DomainError> {
    validate_geo(req.base_jd_ut, req.latitude_deg, req.longitude_deg)?;
    if req.window_before_min > MAX_WINDOW_MIN || req.window_after_min > MAX_WINDOW_MIN { return Err(err_with(DomainErrorCode::InvalidInput, "scan window exceeds 180 minutes", "window")); }
    if req.events.is_empty() || req.events.len() > MAX_EVENTS { return Err(err_with(DomainErrorCode::InvalidInput, "events must contain 1..=10 items", "events")); }
    if req.events.iter().any(|ev| !(1..=12).contains(&ev.primary_house) || !ev.event_jd_ut.is_finite()) { return Err(err_with(DomainErrorCode::InvalidInput, "invalid event house or timestamp", "events")); }
    Ok(())
}

fn validate_geo(jd_ut: f64, lat: f64, lon: f64) -> Result<(), DomainError> {
    if !jd_ut.is_finite() || !(MOSHPLEPH_START..=MOSHPLEPH_END).contains(&jd_ut) { return Err(err_with(DomainErrorCode::OutOfRangeDate, "jd_ut outside Moshier range", "jdUt")); }
    if !lat.is_finite() || !(-90.0..=90.0).contains(&lat) || !lon.is_finite() || !(-180.0..=180.0).contains(&lon) { return Err(err_with(DomainErrorCode::InvalidInput, "invalid coordinates", "coords")); }
    Ok(())
}
fn graha_bit(g: GrahaId) -> u8 { match g { GrahaId::Sun => 0, GrahaId::Moon => 1, GrahaId::Mars => 2, GrahaId::Mercury => 3, GrahaId::Jupiter => 4, GrahaId::Venus => 5, GrahaId::Saturn => 6, GrahaId::Rahu => 7, GrahaId::Ketu => 8 } }
fn swe_err(e: swisseph::Error) -> DomainError { err_with(DomainErrorCode::InternalError, e.to_string(), "ephemeris") }
fn err_with(code: DomainErrorCode, msg: impl Into<String>, field: &'static str) -> DomainError { DomainError { code, message: msg.into(), field: Some(field.to_string()) } }
