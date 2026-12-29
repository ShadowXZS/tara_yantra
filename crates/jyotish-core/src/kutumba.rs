//! Pure, zero-I/O Kutumba immediate-family bidirectional impact & household analysis.
//! Enforces strict 6-role cap (`Father | Mother | Son | Daughter | Wife | Sister`) and `from_id != to_id`.

use crate::contracts::{Ayanamsha, ChartOutput, DomainError, DomainErrorCode, FamilyImpactEdge, GrahaId, ImmediateRelation};
use crate::dashas::{lookup_vimshottari_at, DAYS_PER_YEAR};
use crate::ephemeris::build_moshier_config;
use crate::houses::{rashi_house, sign_index};
use crate::kp::sign_lord;
use crate::numerology::{compute_lo_shu_grid, CalendarDate, LO_SHU_GRID};
use serde::{Deserialize, Serialize};
use swisseph::{Body, CalcFlags, Ephemeris};

const CONJ_ORB_DEG: f64 = 5.0;
const HEATMAP_YEARS: usize = 20;
const SID_FLAGS: CalcFlags = CalcFlags::MOSEPH.union(CalcFlags::SIDEREAL);
const PLANES: [(&str, [u8; 3]); 8] = [
    ("4-9-2", [4, 9, 2]), ("3-5-7", [3, 5, 7]), ("8-1-6", [8, 1, 6]), ("4-3-8", [4, 3, 8]),
    ("9-5-1", [9, 5, 1]), ("2-7-6", [2, 7, 6]), ("4-5-6", [4, 5, 6]), ("2-5-8", [2, 5, 8]),
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum SaturnTransitPhase { SadeSatiRising, SadeSatiPeak, SadeSatiSetting, AshtamaShani }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum HeatmapWindow { Golden, Pressure, Balanced, Mixed }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct RoleConflictWarning { pub relation: ImmediateRelation, pub existing_id: String, pub duplicate_id: String, pub message: String }
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct GrahaOverlay { pub graha: GrahaId, pub from_sign: u8, pub into_target_house: u8 }
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct TightConjunction { pub from_graha: GrahaId, pub to_graha: GrahaId, pub orb_deg: f64 }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct DashaRipple { pub from_md: GrahaId, pub to_md: GrahaId, pub shared_md_lord: bool, pub cross_md_ad: bool, pub active_signal: bool }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct DirectedImpactEdge {
    pub from_id: String, pub to_id: String, #[serde(skip_serializing_if = "Option::is_none")] pub relation: Option<ImmediateRelation>,
    pub house_overlays: Vec<GrahaOverlay>, pub tight_conjunctions: Vec<TightConjunction>,
    #[serde(skip_serializing_if = "Option::is_none")] pub dasha_ripple: Option<DashaRipple>, pub mutual_impact_score: f64,
}
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct MemberSaturnStatus { pub member_id: String, pub moon_sign_index: u8, pub saturn_sign_index: u8, #[serde(skip_serializing_if = "Option::is_none")] pub phase: Option<SaturnTransitPhase> }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct HeatmapBucket {
    pub year_offset: u8, pub start_jd_ut: f64, pub end_jd_ut: f64, pub saturn_sign_index: u8,
    pub golden_aligned: u8, pub pressure_aligned: u8, pub saturn_overlap_ids: Vec<String>, pub window_kind: HeatmapWindow,
}
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct ParentalCrossCheck {
    pub relation: ImmediateRelation, pub parent_id: String, pub reference_house: u8,
    pub house_lord: GrahaId, pub karaka: GrahaId, pub karaka_sign_match: bool, pub lord_to_parent_lagna_match: bool,
}
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct CombinedLoShu { pub grid_layout: [[u8; 3]; 3], pub digit_counts: [u16; 9], pub total_digits: u32, pub missing_digits: Vec<u8>, pub completed_plane_ids: Vec<String> }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct KutumbaRequest { pub primary_id: String, pub members: Vec<ChartOutput>, pub edges: Vec<FamilyImpactEdge>, pub target_jd_ut: f64, pub ayanamsha: Ayanamsha }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct KutumbaReport {
    pub role_warnings: Vec<RoleConflictWarning>, pub matrix: Vec<DirectedImpactEdge>, pub heatmap: Vec<HeatmapBucket>,
    pub saturn_statuses: Vec<MemberSaturnStatus>, pub saturn_overlap_ids: Vec<String>,
    pub parental_cross_checks: Vec<ParentalCrossCheck>, pub combined_lo_shu: CombinedLoShu,
}

/// Strictly parses the 6 allowed immediate-family roles; rejects any other label.
pub fn parse_immediate_relation(raw: &str) -> Result<ImmediateRelation, DomainError> {
    match raw.trim() {
        "Father" => Ok(ImmediateRelation::Father), "Mother" => Ok(ImmediateRelation::Mother),
        "Son" => Ok(ImmediateRelation::Son), "Daughter" => Ok(ImmediateRelation::Daughter),
        "Wife" => Ok(ImmediateRelation::Wife), "Sister" => Ok(ImmediateRelation::Sister),
        _ => Err(err_with(DomainErrorCode::InvalidFamilyEdge, "relation must be Father|Mother|Son|Daughter|Wife|Sister", "relation")),
    }
}
/// Returns the compact chart initial for an immediate-family role (`F | M | So | Da | W | Si`).
pub fn relation_initial(relation: ImmediateRelation) -> &'static str {
    match relation {
        ImmediateRelation::Father => "F", ImmediateRelation::Mother => "M", ImmediateRelation::Son => "So",
        ImmediateRelation::Daughter => "Da", ImmediateRelation::Wife => "W", ImmediateRelation::Sister => "Si",
    }
}
/// Formats compact chart overlay initials such as `Si:Ju` or `F:Su`.
pub fn format_compact_relation_graha(relation: ImmediateRelation, graha: GrahaId) -> String {
    let g = match graha {
        GrahaId::Sun => "Su", GrahaId::Moon => "Mo", GrahaId::Mars => "Ma", GrahaId::Mercury => "Me",
        GrahaId::Jupiter => "Ju", GrahaId::Venus => "Ve", GrahaId::Saturn => "Sa", GrahaId::Rahu => "Ra", GrahaId::Ketu => "Ke",
    };
    format!("{}:{g}", relation_initial(relation))
}

/// Rejects self-referential edges and flags duplicate sole roles lacking `alternate_note`.
pub fn validate_family_edges(edges: &[FamilyImpactEdge]) -> Result<Vec<RoleConflictWarning>, DomainError> {
    let (mut warnings, mut seen) = (Vec::new(), Vec::<(&str, ImmediateRelation, &str)>::new());
    for edge in edges {
        if edge.from_id.trim().is_empty() || edge.to_id.trim().is_empty() || edge.from_id == edge.to_id {
            return Err(err_with(DomainErrorCode::InvalidFamilyEdge, "family edge requires distinct non-empty endpoints", "edges"));
        }
        let is_sole = matches!(edge.relation, ImmediateRelation::Father | ImmediateRelation::Mother | ImmediateRelation::Wife);
        let is_alt = edge.alternate_note.as_deref().is_some_and(|s| !s.trim().is_empty());
        if !is_sole { continue; }
        match seen.iter().find(|(to, r, _)| *to == edge.to_id && *r == edge.relation) {
            Some((_, _, ex)) if !is_alt => warnings.push(RoleConflictWarning {
                relation: edge.relation, existing_id: (*ex).into(), duplicate_id: edge.from_id.clone(),
                message: format!("duplicate {:?} role without alternate_note", edge.relation),
            }),
            None => seen.push((&edge.to_id, edge.relation, &edge.from_id)),
            _ => {}
        }
    }
    Ok(warnings)
}

/// Classifies Saturn's sign position relative to natal Moon (`12th/1st/2nd` Sade Sati, `8th` Ashtama).
pub fn evaluate_saturn_phase(moon_sign_index: u8, saturn_sign_index: u8) -> Option<SaturnTransitPhase> {
    match (i32::from(saturn_sign_index % 12) - i32::from(moon_sign_index % 12)).rem_euclid(12) {
        11 => Some(SaturnTransitPhase::SadeSatiRising), 0 => Some(SaturnTransitPhase::SadeSatiPeak),
        1 => Some(SaturnTransitPhase::SadeSatiSetting), 7 => Some(SaturnTransitPhase::AshtamaShani), _ => None,
    }
}

/// Aggregates Lo Shu `1..=9` digit counts across all household member birth dates.
pub fn compute_combined_lo_shu(members: &[ChartOutput]) -> Result<CombinedLoShu, DomainError> {
    let mut counts = [0_u16; 9];
    for m in members {
        let rep = compute_lo_shu_grid(parse_cal_date(&m.input.birth_date_iso)?)?;
        for (slot, &val) in counts.iter_mut().zip(rep.digit_counts.iter()) { *slot = slot.saturating_add(u16::from(val)); }
    }
    let total_digits = counts.iter().map(|&c| u32::from(c)).sum();
    let missing_digits = (1_u8..=9).filter(|&d| counts[usize::from(d - 1)] == 0).collect();
    let completed_plane_ids = PLANES.iter().filter(|(_, ds)| ds.iter().all(|&d| counts[usize::from(d - 1)] > 0))
        .map(|(id, _)| (*id).to_string()).collect();
    Ok(CombinedLoShu { grid_layout: LO_SHU_GRID, digit_counts: counts, total_digits, missing_digits, completed_plane_ids })
}

/// Runs full Kutumba bidirectional impact, 20-year heatmap, Saturn overlaps, cross-checks, and Lo Shu.
pub fn analyze_kutumba(req: &KutumbaRequest) -> Result<KutumbaReport, DomainError> {
    if !req.target_jd_ut.is_finite() { return Err(err_with(DomainErrorCode::InvalidInput, "target_jd_ut must be finite", "targetJdUt")); }
    for i in 0..req.members.len() {
        if req.members[i + 1..].iter().any(|m| m.input.client_id == req.members[i].input.client_id) {
            return Err(err_with(DomainErrorCode::InvalidInput, "duplicate member client_id", "members"));
        }
    }
    let role_warnings = validate_family_edges(&req.edges)?;
    let eph = Ephemeris::new(build_moshier_config(req.ayanamsha)).map_err(|e| err_with(DomainErrorCode::InternalError, e.to_string(), "ephemeris"))?;
    let saturn_now = saturn_sign_at(&eph, req.target_jd_ut)?;
    let saturn_statuses: Vec<MemberSaturnStatus> = req.members.iter().map(|m| {
        let ms = moon_sign(m);
        MemberSaturnStatus { member_id: m.input.client_id.clone(), moon_sign_index: ms, saturn_sign_index: saturn_now, phase: evaluate_saturn_phase(ms, saturn_now) }
    }).collect();
    let saturn_overlap_ids: Vec<String> = saturn_statuses.iter().filter(|s| s.phase.is_some()).map(|s| s.member_id.clone()).collect();
    let saturn_overlap_ids = if saturn_overlap_ids.len() >= 2 { saturn_overlap_ids } else { Vec::new() };
    Ok(KutumbaReport {
        role_warnings, matrix: build_matrix(req), heatmap: compute_heatmap(&eph, &req.members, req.target_jd_ut)?,
        saturn_statuses, saturn_overlap_ids, parental_cross_checks: compute_parental_checks(req),
        combined_lo_shu: compute_combined_lo_shu(&req.members)?,
    })
}

fn build_matrix(req: &KutumbaRequest) -> Vec<DirectedImpactEdge> {
    let n = req.members.len();
    let mut out = Vec::with_capacity(n.saturating_mul(n.saturating_sub(1)));
    for a in &req.members {
        for b in &req.members {
            if a.input.client_id == b.input.client_id { continue; }
            let rel = req.edges.iter().find(|e| e.from_id == a.input.client_id && e.to_id == b.input.client_id).map(|e| e.relation);
            out.push(build_directed_edge(a, b, rel, req.target_jd_ut));
        }
    }
    out
}

fn build_directed_edge(a: &ChartOutput, b: &ChartOutput, relation: Option<ImmediateRelation>, target_jd: f64) -> DirectedImpactEdge {
    let house_overlays: Vec<GrahaOverlay> = a.grahas.iter().map(|g| GrahaOverlay {
        graha: g.graha, from_sign: g.sign_index, into_target_house: rashi_house(g.longitude_deg, b.ascendant_deg),
    }).collect();
    let mut tight_conjunctions = Vec::new();
    for ga in &a.grahas {
        for gb in &b.grahas {
            let orb = shortest_sep(ga.longitude_deg, gb.longitude_deg);
            if orb <= CONJ_ORB_DEG { tight_conjunctions.push(TightConjunction { from_graha: ga.graha, to_graha: gb.graha, orb_deg: orb }); }
        }
    }
    let dasha_ripple = dasha_ripple_opt(a, b, target_jd);
    let ang_hits = house_overlays.iter().filter(|o| matches!(o.into_target_house, 1 | 4 | 5 | 7 | 9 | 10)).count() as f64;
    let conj_pts: f64 = tight_conjunctions.iter().map(|c| (CONJ_ORB_DEG - c.orb_deg + 1.0) * 3.0).sum();
    let dasha_pts = dasha_ripple.as_ref().map_or(0.0, |r| if r.shared_md_lord { 20.0 } else if r.cross_md_ad { 12.0 } else { 0.0 });
    DirectedImpactEdge {
        from_id: a.input.client_id.clone(), to_id: b.input.client_id.clone(), relation, house_overlays,
        tight_conjunctions, dasha_ripple, mutual_impact_score: (ang_hits * 4.5 + conj_pts + dasha_pts).min(100.0),
    }
}

fn dasha_ripple_opt(a: &ChartOutput, b: &ChartOutput, target_jd: f64) -> Option<DashaRipple> {
    let (sa, sb) = (lookup_vimshottari_at(graha_lon(a, GrahaId::Moon)?, a.julian_day_ut, target_jd).ok()?, lookup_vimshottari_at(graha_lon(b, GrahaId::Moon)?, b.julian_day_ut, target_jd).ok()?);
    let (from_md, to_md) = (sa.mahadasha.lord?, sb.mahadasha.lord?);
    let (shared_md_lord, cross_md_ad) = (from_md == to_md, Some(from_md) == sb.antardasha.lord || Some(to_md) == sa.antardasha.lord);
    Some(DashaRipple { from_md, to_md, shared_md_lord, cross_md_ad, active_signal: shared_md_lord || cross_md_ad })
}

fn compute_heatmap(eph: &Ephemeris, members: &[ChartOutput], start_jd: f64) -> Result<Vec<HeatmapBucket>, DomainError> {
    let mut out = Vec::with_capacity(HEATMAP_YEARS);
    for y in 0..HEATMAP_YEARS {
        let (s_jd, e_jd) = (start_jd + (y as f64) * DAYS_PER_YEAR, start_jd + ((y + 1) as f64) * DAYS_PER_YEAR);
        let sat = saturn_sign_at(eph, 0.5 * (s_jd + e_jd))?;
        let (mut golden, mut pressure, mut overlap) = (0_u8, 0_u8, Vec::new());
        for m in members {
            let phase = evaluate_saturn_phase(moon_sign(m), sat);
            if phase.is_some() { overlap.push(m.input.client_id.clone()); }
            let val = graha_lon(m, GrahaId::Moon)
                .and_then(|lon| lookup_vimshottari_at(lon, m.julian_day_ut, 0.5 * (s_jd + e_jd)).ok())
                .and_then(|st| st.mahadasha.lord).map_or(0, dasha_valence);
            if phase.is_some() || val < 0 { pressure += 1; } else if val > 0 { golden += 1; }
        }
        let saturn_overlap_ids = if overlap.len() >= 2 { overlap } else { Vec::new() };
        let window_kind = match (golden >= 3, pressure >= 3) {
            (true, true) => HeatmapWindow::Mixed, (true, false) => HeatmapWindow::Golden,
            (false, true) => HeatmapWindow::Pressure, _ => HeatmapWindow::Balanced,
        };
        out.push(HeatmapBucket { year_offset: y as u8, start_jd_ut: s_jd, end_jd_ut: e_jd, saturn_sign_index: sat, golden_aligned: golden, pressure_aligned: pressure, saturn_overlap_ids, window_kind });
    }
    Ok(out)
}

fn compute_parental_checks(req: &KutumbaRequest) -> Vec<ParentalCrossCheck> {
    let Some(primary) = req.members.iter().find(|m| m.input.client_id == req.primary_id) else { return Vec::new(); };
    let mut out = Vec::new();
    for (rel, house, karaka) in [(ImmediateRelation::Father, 9_u8, GrahaId::Sun), (ImmediateRelation::Mother, 4_u8, GrahaId::Moon)] {
        let Some(edge) = req.edges.iter().find(|e| e.to_id == req.primary_id && e.relation == rel) else { continue; };
        let Some(parent) = req.members.iter().find(|m| m.input.client_id == edge.from_id) else { continue; };
        let house_lord = sign_lord((sign_index(primary.ascendant_deg) + house - 1) % 12);
        let p_lagna = sign_index(parent.ascendant_deg);
        let karaka_sign_match = primary.grahas.iter().find(|g| g.graha == karaka)
            .is_some_and(|pk| parent.grahas.iter().any(|g| g.graha == karaka && g.sign_index == pk.sign_index));
        let lord_to_parent_lagna_match = primary.grahas.iter().find(|g| g.graha == house_lord)
            .is_some_and(|lg| lg.sign_index == p_lagna || lg.sign_index == (p_lagna + 6) % 12);
        out.push(ParentalCrossCheck { relation: rel, parent_id: parent.input.client_id.clone(), reference_house: house, house_lord, karaka, karaka_sign_match, lord_to_parent_lagna_match });
    }
    out
}

fn saturn_sign_at(eph: &Ephemeris, jd_ut: f64) -> Result<u8, DomainError> {
    Ok(sign_index(eph.calc_ut(jd_ut, Body::Saturn, SID_FLAGS).map_err(|e| err_with(DomainErrorCode::InternalError, e.to_string(), "ephemeris"))?.data[0]))
}
fn parse_cal_date(raw: &str) -> Result<CalendarDate, DomainError> {
    let mut p = raw.trim().split('-');
    let (Some(ys), Some(ms), Some(ds), None) = (p.next(), p.next(), p.next(), p.next()) else { return Err(err_with(DomainErrorCode::InvalidInput, "expected YYYY-MM-DD", "birthDateIso")); };
    let bad = |f| err_with(DomainErrorCode::InvalidInput, f, "birthDateIso");
    Ok(CalendarDate { year: ys.parse().map_err(|_| bad("bad year"))?, month: ms.parse().map_err(|_| bad("bad month"))?, day: ds.parse().map_err(|_| bad("bad day"))? })
}
fn dasha_valence(lord: GrahaId) -> i8 { match lord { GrahaId::Jupiter | GrahaId::Venus | GrahaId::Mercury | GrahaId::Moon => 1, GrahaId::Saturn | GrahaId::Mars | GrahaId::Rahu | GrahaId::Ketu => -1, GrahaId::Sun => 0 } }
fn moon_sign(chart: &ChartOutput) -> u8 { chart.grahas.iter().find(|g| g.graha == GrahaId::Moon).map_or(0, |g| g.sign_index % 12) }
fn graha_lon(chart: &ChartOutput, graha: GrahaId) -> Option<f64> { chart.grahas.iter().find(|g| g.graha == graha).map(|g| g.longitude_deg) }
fn shortest_sep(a: f64, b: f64) -> f64 { let d = (a - b).rem_euclid(360.0); d.min(360.0 - d) }
fn err_with(code: DomainErrorCode, msg: impl Into<String>, field: &'static str) -> DomainError { DomainError { code, message: msg.into(), field: Some(field.to_string()) } }
