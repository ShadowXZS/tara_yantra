//! Pure, zero-I/O Kutumba bidirectional impact, Drishti, TOB-unknown safety & household analysis.
//! Enforces strict 8-role cap (`Father | Mother | Son | Daughter | Wife | Husband | Sister | Brother`) and `from_id != to_id`.
use crate::contracts::{Ayanamsha, CauseEffectEntry, ChartOutput, DomainError, DomainErrorCode, FamilyImpactEdge, GrahaId, GrahaSignEntry, HouseMeshDirection, HouseMeshPair, ImmediateRelation, MeshGrahaHouse};
use crate::dashas::{lookup_vimshottari_at, DAYS_PER_YEAR};
use crate::ephemeris::build_moshier_config; use crate::houses::sign_index; use crate::kp::sign_lord; use crate::numerology::{compute_lo_shu_grid, CalendarDate, LO_SHU_GRID};
use serde::{Deserialize, Serialize}; use swisseph::{Body, CalcFlags, Ephemeris};
const CONJ_ORB_DEG: f64 = 5.0; const HEATMAP_YEARS: usize = 20; const SID_FLAGS: CalcFlags = CalcFlags::MOSEPH.union(CalcFlags::SIDEREAL);
const PLANES: [(&str, [u8; 3]); 8] = [("4-9-2", [4, 9, 2]), ("3-5-7", [3, 5, 7]), ("8-1-6", [8, 1, 6]), ("4-3-8", [4, 3, 8]), ("9-5-1", [9, 5, 1]), ("2-7-6", [2, 7, 6]), ("4-5-6", [4, 5, 6]), ("2-5-8", [2, 5, 8])];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)] pub enum SaturnTransitPhase { SadeSatiRising, SadeSatiPeak, SadeSatiSetting, AshtamaShani }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)] pub enum HeatmapWindow { Golden, Pressure, Balanced, Mixed }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct RoleConflictWarning { pub relation: ImmediateRelation, pub existing_id: String, pub duplicate_id: String, pub message: String }
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct GrahaOverlay { pub graha: GrahaId, pub from_sign: u8, pub into_target_house: u8 }
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct TightConjunction { pub from_graha: GrahaId, pub to_graha: GrahaId, pub orb_deg: f64 }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct CrossChartDrishti { pub from_graha: GrahaId, pub from_sign: u8, pub aspect_house: u8, pub to_graha: GrahaId, pub to_sign: u8 }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct DashaRipple { pub from_md: GrahaId, pub to_md: GrahaId, pub shared_md_lord: bool, pub cross_md_ad: bool, pub active_signal: bool }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct MemberKundaliRecord {
    pub member_id: String, #[serde(skip_serializing_if = "Option::is_none")] pub relation: Option<ImmediateRelation>,
    pub is_primary: bool, pub tob_unknown: bool, #[serde(skip_serializing_if = "Option::is_none")] pub lagna_deg: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")] pub lagna_sign_index: Option<u8>, pub moon_sign_index: u8, pub sun_sign_index: u8,
    pub moon_nakshatra_index: u8, pub moon_pada: u8, pub rashi_nakshatra_fallback: bool,
    #[serde(skip_serializing_if = "Option::is_none")] pub active_md: Option<GrahaId>, #[serde(skip_serializing_if = "Option::is_none")] pub active_ad: Option<GrahaId>, pub graha_signs: Vec<GrahaSignEntry>,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")]
pub struct DirectedImpactEdge { pub from_id: String, pub to_id: String, #[serde(skip_serializing_if = "Option::is_none")] pub relation: Option<ImmediateRelation>, pub target_lagna_known: bool, pub house_overlays: Vec<GrahaOverlay>, pub tight_conjunctions: Vec<TightConjunction>, pub drishti_aspects: Vec<CrossChartDrishti>, #[serde(skip_serializing_if = "Option::is_none")] pub dasha_ripple: Option<DashaRipple>, pub mutual_impact_score: f64 }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct MemberSaturnStatus { pub member_id: String, pub moon_sign_index: u8, pub saturn_sign_index: u8, #[serde(skip_serializing_if = "Option::is_none")] pub phase: Option<SaturnTransitPhase> }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct HeatmapBucket { pub year_offset: u8, pub start_jd_ut: f64, pub end_jd_ut: f64, pub saturn_sign_index: u8, pub golden_aligned: u8, pub pressure_aligned: u8, pub saturn_overlap_ids: Vec<String>, pub window_kind: HeatmapWindow }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct PressureOverlapWindow { pub year_offset: u8, pub start_jd_ut: f64, pub end_jd_ut: f64, pub saturn_sign_index: u8, pub member_ids: Vec<String>, pub member_phases: Vec<MemberSaturnStatus> }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct ParentalCrossCheck { pub relation: ImmediateRelation, pub parent_id: String, pub reference_house: u8, #[serde(skip_serializing_if = "Option::is_none")] pub house_lord: Option<GrahaId>, pub karaka: GrahaId, pub karaka_sign_match: bool, #[serde(skip_serializing_if = "Option::is_none")] pub lord_to_parent_lagna_match: Option<bool>, pub tob_unknown_fallback: bool }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct SisterCrossCheck { pub sister_id: String, #[serde(skip_serializing_if = "Option::is_none")] pub house_3_lord: Option<GrahaId>, #[serde(skip_serializing_if = "Option::is_none")] pub house_11_lord: Option<GrahaId>, pub mars_sign_match: bool, pub mercury_sign_match: bool, pub mars_drishti_match: bool, pub mercury_drishti_match: bool, pub tob_unknown_fallback: bool }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct BrotherCrossCheck { pub brother_id: String, #[serde(skip_serializing_if = "Option::is_none")] pub house_3_lord: Option<GrahaId>, #[serde(skip_serializing_if = "Option::is_none")] pub house_11_lord: Option<GrahaId>, pub mars_sign_match: bool, pub mercury_sign_match: bool, pub mars_drishti_match: bool, pub mercury_drishti_match: bool, pub tob_unknown_fallback: bool }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct HusbandCrossCheck { pub husband_id: String, #[serde(skip_serializing_if = "Option::is_none")] pub house_7_lord: Option<GrahaId>, pub karaka: GrahaId, pub jupiter_sign_match: bool, pub jupiter_drishti_match: bool, #[serde(skip_serializing_if = "Option::is_none")] pub lord_to_husband_lagna_match: Option<bool>, pub tob_unknown_fallback: bool }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct CombinedLoShu { pub grid_layout: [[u8; 3]; 3], pub digit_counts: [u16; 9], pub total_digits: u32, pub missing_digits: Vec<u8>, pub completed_plane_ids: Vec<String> }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct KutumbaRequest { pub primary_id: String, pub members: Vec<ChartOutput>, pub edges: Vec<FamilyImpactEdge>, pub target_jd_ut: f64, pub ayanamsha: Ayanamsha }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)] #[serde(rename_all = "camelCase")] pub struct KutumbaReport { pub role_warnings: Vec<RoleConflictWarning>, pub member_kundalis: Vec<MemberKundaliRecord>, pub matrix: Vec<DirectedImpactEdge>, pub house_mesh: Vec<HouseMeshPair>, pub heatmap: Vec<HeatmapBucket>, pub saturn_statuses: Vec<MemberSaturnStatus>, pub saturn_overlap_ids: Vec<String>, pub saturn_overlap_windows: Vec<PressureOverlapWindow>, pub parental_cross_checks: Vec<ParentalCrossCheck>, pub sister_cross_checks: Vec<SisterCrossCheck>, #[serde(default)] pub brother_cross_checks: Vec<BrotherCrossCheck>, #[serde(default)] pub husband_cross_checks: Vec<HusbandCrossCheck>, pub combined_lo_shu: CombinedLoShu }

/// Strictly parses the 8 allowed immediate-family roles; rejects any other label.
pub fn parse_immediate_relation(raw: &str) -> Result<ImmediateRelation, DomainError> {
    match raw.trim() {
        "Father" => Ok(ImmediateRelation::Father), "Mother" => Ok(ImmediateRelation::Mother), "Son" => Ok(ImmediateRelation::Son), "Daughter" => Ok(ImmediateRelation::Daughter), "Wife" => Ok(ImmediateRelation::Wife), "Husband" => Ok(ImmediateRelation::Husband), "Sister" => Ok(ImmediateRelation::Sister), "Brother" => Ok(ImmediateRelation::Brother),
        _ => Err(err_with(DomainErrorCode::InvalidFamilyEdge, "relation must be Father|Mother|Son|Daughter|Wife|Husband|Sister|Brother", "relation")),
    }
}
/// Returns the compact chart initial for an immediate-family role (`F | M | So | Da | W | H | Si | Br`).
pub fn relation_initial(relation: ImmediateRelation) -> &'static str { match relation { ImmediateRelation::Father => "F", ImmediateRelation::Mother => "M", ImmediateRelation::Son => "So", ImmediateRelation::Daughter => "Da", ImmediateRelation::Wife => "W", ImmediateRelation::Husband => "H", ImmediateRelation::Sister => "Si", ImmediateRelation::Brother => "Br" } }
/// Formats compact chart overlay initials such as `Si:Ju` or `F:Su`.
pub fn format_compact_relation_graha(relation: ImmediateRelation, graha: GrahaId) -> String { format!("{}:{}", relation_initial(relation), match graha { GrahaId::Sun => "Su", GrahaId::Moon => "Mo", GrahaId::Mars => "Ma", GrahaId::Mercury => "Me", GrahaId::Jupiter => "Ju", GrahaId::Venus => "Ve", GrahaId::Saturn => "Sa", GrahaId::Rahu => "Ra", GrahaId::Ketu => "Ke" }) }
/// Computes asymmetric relative house overlay (`A -> B`): `((signA - lagnaB + 12) % 12) + 1`.
pub fn relative_house_overlay(sign_a: u8, lagna_b: u8) -> u8 { ((i32::from(sign_a % 12) - i32::from(lagna_b % 12) + 12).rem_euclid(12) + 1) as u8 }
/// Computes shortest circular angular separation in `[0, 180]` (wraparound across `359° <-> 0°`).
pub fn circular_orb_deg(lon_a: f64, lon_b: f64) -> f64 { let d = (lon_a.rem_euclid(360.0) - lon_b.rem_euclid(360.0)).abs(); d.min(360.0 - d) }
/// Returns Parashari Drishti house offsets: all planets `7th`; Mars `4/7/8`; Jupiter `5/7/9`; Saturn `3/7/10`.
pub fn parashari_aspect_offsets(graha: GrahaId) -> &'static [u8] { match graha { GrahaId::Mars => &[4, 7, 8], GrahaId::Jupiter => &[5, 7, 9], GrahaId::Saturn => &[3, 7, 10], _ => &[7] } }
/// Computes cross-chart Parashari Drishti aspects cast from chart `a`'s grahas onto chart `b`'s grahas.
pub fn cross_chart_drishti(a: &ChartOutput, b: &ChartOutput) -> Vec<CrossChartDrishti> {
    let mut out = Vec::new();
    for ga in &a.grahas {
        for &offset in parashari_aspect_offsets(ga.graha) {
            let target_sign = (ga.sign_index + offset - 1) % 12;
            for gb in b.grahas.iter().filter(|g| g.sign_index % 12 == target_sign) {
                out.push(CrossChartDrishti { from_graha: ga.graha, from_sign: ga.sign_index % 12, aspect_house: offset, to_graha: gb.graha, to_sign: gb.sign_index % 12 });
            }
        }
    }
    out
}
/// Rejects self-referential edges and flags duplicate sole roles lacking `alternate_note`.
pub fn validate_family_edges(edges: &[FamilyImpactEdge]) -> Result<Vec<RoleConflictWarning>, DomainError> {
    let (mut warnings, mut seen) = (Vec::new(), Vec::<(&str, ImmediateRelation, &str)>::new());
    for edge in edges {
        if edge.from_id.trim().is_empty() || edge.to_id.trim().is_empty() || edge.from_id == edge.to_id { return Err(err_with(DomainErrorCode::InvalidFamilyEdge, "family edge requires distinct non-empty endpoints", "edges")); }
        if !matches!(edge.relation, ImmediateRelation::Father | ImmediateRelation::Mother | ImmediateRelation::Wife | ImmediateRelation::Husband) { continue; }
        let is_alt = edge.alternate_note.as_deref().is_some_and(|s| !s.trim().is_empty());
        match seen.iter().find(|(to, r, _)| *to == edge.to_id && *r == edge.relation) {
            Some((_, _, ex)) if !is_alt => warnings.push(RoleConflictWarning { relation: edge.relation, existing_id: (*ex).into(), duplicate_id: edge.from_id.clone(), message: format!("duplicate {:?} role without alternate_note", edge.relation) }),
            None => seen.push((&edge.to_id, edge.relation, &edge.from_id)),
            _ => {}
        }
    }
    Ok(warnings)
}
/// Classifies Saturn's sign position relative to natal Moon (`11`/`0`/`1` Sade Sati, `7` Ashtama Shani).
pub fn evaluate_saturn_phase(moon_sign_index: u8, saturn_sign_index: u8) -> Option<SaturnTransitPhase> {
    match (i32::from(saturn_sign_index % 12) - i32::from(moon_sign_index % 12) + 12).rem_euclid(12) {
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
    let completed_plane_ids = PLANES.iter().filter(|(_, ds)| ds.iter().all(|&d| counts[usize::from(d - 1)] > 0)).map(|(id, _)| (*id).to_string()).collect();
    Ok(CombinedLoShu { grid_layout: LO_SHU_GRID, digit_counts: counts, total_digits, missing_digits, completed_plane_ids })
}
/// Runs full Kutumba analysis: Kundalis, Drishti, TOB-unknown fallback, overlaps, cross-checks & Lo Shu.
pub fn analyze_kutumba(req: &KutumbaRequest) -> Result<KutumbaReport, DomainError> {
    if !req.target_jd_ut.is_finite() { return Err(err_with(DomainErrorCode::InvalidInput, "target_jd_ut must be finite", "targetJdUt")); }
    for i in 0..req.members.len() { if req.members[i + 1..].iter().any(|m| m.input.client_id == req.members[i].input.client_id) { return Err(err_with(DomainErrorCode::InvalidInput, "duplicate member client_id", "members")); } }
    let (role_warnings, eph) = (validate_family_edges(&req.edges)?, Ephemeris::new(build_moshier_config(req.ayanamsha)).map_err(|e| err_with(DomainErrorCode::InternalError, e.to_string(), "ephemeris"))?);
    let saturn_now = saturn_sign_at(&eph, req.target_jd_ut)?;
    let saturn_statuses: Vec<MemberSaturnStatus> = req.members.iter().map(|m| { let ms = moon_sign(m); MemberSaturnStatus { member_id: m.input.client_id.clone(), moon_sign_index: ms, saturn_sign_index: saturn_now, phase: evaluate_saturn_phase(ms, saturn_now) } }).collect();
    let ov: Vec<String> = saturn_statuses.iter().filter(|s| s.phase.is_some()).map(|s| s.member_id.clone()).collect();
    let (heatmap, saturn_overlap_windows) = compute_heatmap(&eph, &req.members, req.target_jd_ut)?;
    Ok(KutumbaReport { role_warnings, member_kundalis: build_member_kundalis(req), matrix: build_matrix(req), house_mesh: build_house_mesh(req, saturn_now), heatmap, saturn_statuses, saturn_overlap_ids: if ov.len() >= 2 { ov } else { Vec::new() }, saturn_overlap_windows, parental_cross_checks: compute_parental_checks(req), sister_cross_checks: compute_sister_checks(req), brother_cross_checks: compute_brother_checks(req), husband_cross_checks: compute_husband_checks(req), combined_lo_shu: compute_combined_lo_shu(&req.members)? })
}
/// Computes bidirectional `Client <-> Member` House Mesh pairs directly for WASM callers.
pub fn compute_kutumba_house_mesh(req: &KutumbaRequest) -> Result<Vec<HouseMeshPair>, DomainError> {
    if !req.target_jd_ut.is_finite() { return Err(err_with(DomainErrorCode::InvalidInput, "target_jd_ut must be finite", "targetJdUt")); }
    let eph = Ephemeris::new(build_moshier_config(req.ayanamsha)).map_err(|e| err_with(DomainErrorCode::InternalError, e.to_string(), "ephemeris"))?;
    Ok(build_house_mesh(req, saturn_sign_at(&eph, req.target_jd_ut)?))
}
fn build_member_kundalis(req: &KutumbaRequest) -> Vec<MemberKundaliRecord> {
    req.members.iter().map(|m| {
        let (tob, mo) = (m.input.birth_time_approximate, m.grahas.iter().find(|g| g.graha == GrahaId::Moon));
        let (nak, pada) = mo.map_or((0, 1), |g| moon_nakshatra_pada(g.longitude_deg));
        let su_sign = m.grahas.iter().find(|g| g.graha == GrahaId::Sun).map_or(0, |g| g.sign_index % 12);
        let dasha = mo.and_then(|g| lookup_vimshottari_at(g.longitude_deg, m.julian_day_ut, req.target_jd_ut).ok());
        let relation = req.edges.iter().find(|e| e.from_id == m.input.client_id && e.to_id == req.primary_id).map(|e| e.relation);
        MemberKundaliRecord {
            member_id: m.input.client_id.clone(), relation, is_primary: m.input.client_id == req.primary_id, tob_unknown: tob,
            lagna_deg: (!tob).then_some(m.ascendant_deg), lagna_sign_index: (!tob).then(|| sign_index(m.ascendant_deg)),
            moon_sign_index: mo.map_or(0, |g| g.sign_index % 12), sun_sign_index: su_sign,
            moon_nakshatra_index: nak, moon_pada: pada, rashi_nakshatra_fallback: tob,
            active_md: dasha.as_ref().and_then(|d| d.mahadasha.lord), active_ad: dasha.as_ref().and_then(|d| d.antardasha.lord),
            graha_signs: m.grahas.iter().map(|g| GrahaSignEntry { graha: g.graha, sign_index: g.sign_index % 12 }).collect(),
        }
    }).collect()
}
fn build_house_mesh(req: &KutumbaRequest, saturn_now: u8) -> Vec<HouseMeshPair> {
    let Some(client) = req.members.iter().find(|m| m.input.client_id == req.primary_id) else { return Vec::new(); };
    let (c_known, c_lagna, c_moon) = (!client.input.birth_time_approximate, sign_index(client.ascendant_deg), moon_sign(client));
    let c_phase = evaluate_saturn_phase(c_moon, saturn_now).map(saturn_phase_name);
    req.members.iter().filter(|m| m.input.client_id != req.primary_id).map(|mem| {
        let rel = req.edges.iter().find(|e| e.from_id == mem.input.client_id && e.to_id == req.primary_id).map_or(ImmediateRelation::Sister, |e| e.relation);
        let (m_known, m_lagna, m_moon) = (!mem.input.birth_time_approximate, sign_index(mem.ascendant_deg), moon_sign(mem));
        let (c2m_moon, m2c_moon) = (m_known.then(|| relative_house_overlay(c_moon, m_lagna)), c_known.then(|| relative_house_overlay(m_moon, c_lagna)));
        let (c2m_ov, m2c_ov) = (if m_known { mesh_overlays(client, m_lagna) } else { Vec::new() }, if c_known { mesh_overlays(mem, c_lagna) } else { Vec::new() });
        let (conjs, dr_c2m, dr_m2c) = (find_tight_conj(client, mem), cross_chart_drishti(client, mem), cross_chart_drishti(mem, client));
        let (conj, dr_cnt) = (conjs.len().min(255) as u8, (dr_c2m.len() + dr_m2c.len()).min(255) as u8);
        let (ripple_opt, m_phase) = (dasha_ripple_opt(client, mem, req.target_jd_ut), evaluate_saturn_phase(m_moon, saturn_now).map(saturn_phase_name));
        let ripple = ripple_opt.as_ref().is_some_and(|r| r.active_signal);
        let h7_lord = c_known.then(|| sign_lord((c_lagna + 6) % 12));
        let cause_effects = build_cause_effects(rel, (c2m_moon, m2c_moon), &conjs, (&dr_c2m, &dr_m2c), ripple_opt.as_ref(), (c_phase, m_phase), h7_lord);
        HouseMeshPair { member_id: mem.input.client_id.clone(), relation: rel, client_lagna_known: c_known, member_lagna_known: m_known, client_to_member_moon_house: c2m_moon, member_to_client_moon_house: m2c_moon, client_to_member_overlays: c2m_ov, member_to_client_overlays: m2c_ov, tight_conjunction_count: conj, drishti_count: dr_cnt, active_dasha_ripple: ripple, client_saturn_phase: c_phase.map(str::to_string), member_saturn_phase: m_phase.map(str::to_string), cause_effects }
    }).collect()
}
fn mesh_overlays(from: &ChartOutput, to_lagna: u8) -> Vec<MeshGrahaHouse> { from.grahas.iter().map(|g| MeshGrahaHouse { graha: g.graha, sign_index: g.sign_index % 12, target_house: relative_house_overlay(g.sign_index, to_lagna) }).collect() }
fn find_tight_conj(a: &ChartOutput, b: &ChartOutput) -> Vec<TightConjunction> { let mut out = Vec::new(); for ga in &a.grahas { for gb in &b.grahas { let orb = circular_orb_deg(ga.longitude_deg, gb.longitude_deg); if orb <= CONJ_ORB_DEG { out.push(TightConjunction { from_graha: ga.graha, to_graha: gb.graha, orb_deg: orb }); } } } out.sort_by(|x, y| x.orb_deg.partial_cmp(&y.orb_deg).unwrap_or(std::cmp::Ordering::Equal)); out }
fn saturn_phase_name(p: SaturnTransitPhase) -> &'static str { match p { SaturnTransitPhase::SadeSatiRising => "SadeSatiRising", SaturnTransitPhase::SadeSatiPeak => "SadeSatiPeak", SaturnTransitPhase::SadeSatiSetting => "SadeSatiSetting", SaturnTransitPhase::AshtamaShani => "AshtamaShani" } }
fn build_cause_effects(rel: ImmediateRelation, moons: (Option<u8>, Option<u8>), conjs: &[TightConjunction], drs: (&[CrossChartDrishti], &[CrossChartDrishti]), ripple: Option<&DashaRipple>, phases: (Option<&str>, Option<&str>), h7_lord: Option<GrahaId>) -> Vec<CauseEffectEntry> {
    let mut out = Vec::new();
    let push = |out: &mut Vec<CauseEffectEntry>, dir, kind: &str, cause: String, h, meaning: String| out.push(CauseEffectEntry { direction: dir, cause_kind: kind.into(), astrological_cause: cause, target_house: h, target_relation: rel, plain_meaning: meaning });
    if rel == ImmediateRelation::Husband { match h7_lord { Some(lord) => push(&mut out, HouseMeshDirection::ClientToMember, "kalatraBhava", format!("7th House (Kalatra Bhava) · Jupiter (Guru) · 7th Lord {lord:?}"), Some(7), "7th House (Kalatra Bhava) with Jupiter (Guru) and 7th Lord guides partnership and shared dharma.".into()), None => push(&mut out, HouseMeshDirection::ClientToMember, "kalatraBhava", "7th House (Kalatra Bhava) · Jupiter (Guru) (Rashi / Nakshatra Only — TOB Unknown)".into(), None, "Jupiter (Guru) serves as primary Karaka while Lagna and 7th Lord stay paused for unknown birth time.".into()) } }
    if rel == ImmediateRelation::Brother { push(&mut out, HouseMeshDirection::ClientToMember, "bhratruBhava", "3rd/11th House (Bhratru Bhava) · Mars (Mangala) / Mercury (Budha)".into(), Some(3), "3rd/11th House (Bhratru Bhava) with Mars (Mangala) and Mercury (Budha) guides sibling courage, communication, and mutual gains.".into()); }
    if let Some(h) = moons.0 { push(&mut out, HouseMeshDirection::ClientToMember, "houseOverlay", format!("Client Moon -> H{h}"), Some(h), format!("Client Moon activates {rel:?}'s House {h} priorities.")); }
    if let Some(h) = moons.1 { push(&mut out, HouseMeshDirection::MemberToClient, "houseOverlay", format!("{rel:?} Moon -> H{h}"), Some(h), format!("{rel:?}'s Moon shapes Client's House {h} experience.")); }
    for c in conjs { push(&mut out, HouseMeshDirection::ClientToMember, "conjunction", format!("Client {:?} <-> {rel:?} {:?} ({:.1}° <= 5.0°)", c.from_graha, c.to_graha, c.orb_deg), None, "Close cross-chart planetary contact amplifies shared events.".into()); }
    for d in drs.0 { push(&mut out, HouseMeshDirection::ClientToMember, "drishti", format!("Client {:?} {}th Drishti -> {rel:?} {:?}", d.from_graha, d.aspect_house, d.to_graha), Some(d.aspect_house), "Parashari Drishti sustains active guidance and alignment.".into()); }
    for d in drs.1 { push(&mut out, HouseMeshDirection::MemberToClient, "drishti", format!("{rel:?} {:?} {}th Drishti -> Client {:?}", d.from_graha, d.aspect_house, d.to_graha), Some(d.aspect_house), "Parashari Drishti sustains mutual communication and support.".into()); }
    if let Some(r) = ripple.filter(|r| r.active_signal) { push(&mut out, HouseMeshDirection::ClientToMember, "dashaRipple", format!("Client {:?} MD <-> {rel:?} {:?} MD", r.from_md, r.to_md), None, "Synchronized life-chapter timing links decisions at home.".into()); }
    if let Some(p) = phases.0 { push(&mut out, HouseMeshDirection::ClientToMember, "saturnTransit", format!("Client {p}"), None, "Client's Saturn cycle requires steady family pacing.".into()); }
    if let Some(p) = phases.1 { push(&mut out, HouseMeshDirection::MemberToClient, "saturnTransit", format!("{rel:?} {p}"), None, format!("{rel:?}'s Saturn cycle invites calm household support.")); }
    out
}
fn build_matrix(req: &KutumbaRequest) -> Vec<DirectedImpactEdge> {
    let mut out = Vec::with_capacity(req.members.len().saturating_mul(req.members.len().saturating_sub(1)));
    for a in &req.members { for b in req.members.iter().filter(|b| b.input.client_id != a.input.client_id) {
        let rel = req.edges.iter().find(|e| e.from_id == a.input.client_id && e.to_id == b.input.client_id).map(|e| e.relation);
        out.push(build_directed_edge(a, b, rel, req.target_jd_ut));
    } }
    out
}
fn build_directed_edge(a: &ChartOutput, b: &ChartOutput, relation: Option<ImmediateRelation>, target_jd: f64) -> DirectedImpactEdge {
    let target_lagna_known = !b.input.birth_time_approximate;
    let house_overlays = if target_lagna_known { let lb = sign_index(b.ascendant_deg); a.grahas.iter().map(|g| GrahaOverlay { graha: g.graha, from_sign: g.sign_index % 12, into_target_house: relative_house_overlay(g.sign_index, lb) }).collect() } else { Vec::new() };
    let mut tight_conjunctions = Vec::new();
    for ga in &a.grahas { for gb in &b.grahas { let orb = circular_orb_deg(ga.longitude_deg, gb.longitude_deg); if orb <= CONJ_ORB_DEG { tight_conjunctions.push(TightConjunction { from_graha: ga.graha, to_graha: gb.graha, orb_deg: orb }); } } }
    let (drishti_aspects, dasha_ripple) = (cross_chart_drishti(a, b), dasha_ripple_opt(a, b, target_jd));
    let ang_hits = house_overlays.iter().filter(|o| matches!(o.into_target_house, 1 | 4 | 5 | 7 | 9 | 10)).count() as f64;
    let conj_pts: f64 = tight_conjunctions.iter().map(|c| (CONJ_ORB_DEG - c.orb_deg + 1.0) * 3.0).sum();
    let dasha_pts = dasha_ripple.as_ref().map_or(0.0, |r| if r.shared_md_lord { 20.0 } else if r.cross_md_ad { 12.0 } else { 0.0 });
    DirectedImpactEdge { from_id: a.input.client_id.clone(), to_id: b.input.client_id.clone(), relation, target_lagna_known, house_overlays, tight_conjunctions, drishti_aspects, dasha_ripple, mutual_impact_score: (ang_hits * 4.5 + conj_pts + dasha_pts).min(100.0) }
}
fn dasha_ripple_opt(a: &ChartOutput, b: &ChartOutput, target_jd: f64) -> Option<DashaRipple> {
    let (sa, sb) = (lookup_vimshottari_at(graha_lon(a, GrahaId::Moon)?, a.julian_day_ut, target_jd).ok()?, lookup_vimshottari_at(graha_lon(b, GrahaId::Moon)?, b.julian_day_ut, target_jd).ok()?);
    let (from_md, to_md) = (sa.mahadasha.lord?, sb.mahadasha.lord?);
    let (shared_md_lord, cross_md_ad) = (from_md == to_md, Some(from_md) == sb.antardasha.lord || Some(to_md) == sa.antardasha.lord);
    Some(DashaRipple { from_md, to_md, shared_md_lord, cross_md_ad, active_signal: shared_md_lord || cross_md_ad })
}
fn compute_heatmap(eph: &Ephemeris, members: &[ChartOutput], start_jd: f64) -> Result<(Vec<HeatmapBucket>, Vec<PressureOverlapWindow>), DomainError> {
    let (mut out, mut windows) = (Vec::with_capacity(HEATMAP_YEARS), Vec::new());
    for y in 0..HEATMAP_YEARS {
        let (s_jd, e_jd) = (start_jd + (y as f64) * DAYS_PER_YEAR, start_jd + ((y + 1) as f64) * DAYS_PER_YEAR);
        let sat = saturn_sign_at(eph, 0.5 * (s_jd + e_jd))?;
        let (mut golden, mut pressure, mut ov_phases) = (0_u8, 0_u8, Vec::new());
        for m in members {
            let (ms, phase) = (moon_sign(m), evaluate_saturn_phase(moon_sign(m), sat));
            if phase.is_some() { ov_phases.push(MemberSaturnStatus { member_id: m.input.client_id.clone(), moon_sign_index: ms, saturn_sign_index: sat, phase }); }
            let val = graha_lon(m, GrahaId::Moon).and_then(|l| lookup_vimshottari_at(l, m.julian_day_ut, 0.5 * (s_jd + e_jd)).ok()).and_then(|st| st.mahadasha.lord).map_or(0, dasha_valence);
            if phase.is_some() || val < 0 { pressure += 1; } else if val > 0 { golden += 1; }
        }
        let ids: Vec<String> = if ov_phases.len() >= 2 { ov_phases.iter().map(|s| s.member_id.clone()).collect() } else { Vec::new() };
        if ov_phases.len() >= 2 { windows.push(PressureOverlapWindow { year_offset: y as u8, start_jd_ut: s_jd, end_jd_ut: e_jd, saturn_sign_index: sat, member_ids: ids.clone(), member_phases: ov_phases }); }
        let window_kind = match (golden >= 3, pressure >= 3) { (true, true) => HeatmapWindow::Mixed, (true, false) => HeatmapWindow::Golden, (false, true) => HeatmapWindow::Pressure, _ => HeatmapWindow::Balanced };
        out.push(HeatmapBucket { year_offset: y as u8, start_jd_ut: s_jd, end_jd_ut: e_jd, saturn_sign_index: sat, golden_aligned: golden, pressure_aligned: pressure, saturn_overlap_ids: ids, window_kind });
    }
    Ok((out, windows))
}
fn lord_matches_lagna(p: &ChartOutput, other: &ChartOutput, hl: GrahaId) -> bool { let ol = sign_index(other.ascendant_deg); p.grahas.iter().find(|g| g.graha == hl).is_some_and(|lg| lg.sign_index % 12 == ol || lg.sign_index % 12 == (ol + 6) % 12) }
fn compute_parental_checks(req: &KutumbaRequest) -> Vec<ParentalCrossCheck> {
    let Some(p) = req.members.iter().find(|m| m.input.client_id == req.primary_id) else { return Vec::new(); };
    [(ImmediateRelation::Father, 9_u8, GrahaId::Sun), (ImmediateRelation::Mother, 4_u8, GrahaId::Moon)].into_iter().filter_map(|(rel, house, karaka)| {
        let edge = req.edges.iter().find(|e| e.to_id == req.primary_id && e.relation == rel)?; let parent = req.members.iter().find(|m| m.input.client_id == edge.from_id)?;
        let tob_fb = p.input.birth_time_approximate || parent.input.birth_time_approximate; let house_lord = (!p.input.birth_time_approximate).then(|| sign_lord((sign_index(p.ascendant_deg) + house - 1) % 12));
        Some(ParentalCrossCheck { relation: rel, parent_id: parent.input.client_id.clone(), reference_house: house, house_lord, karaka, karaka_sign_match: same_graha_sign(p, parent, karaka), lord_to_parent_lagna_match: house_lord.filter(|_| !tob_fb).map(|hl| lord_matches_lagna(p, parent, hl)), tob_unknown_fallback: tob_fb })
    }).collect()
}
fn compute_sister_checks(req: &KutumbaRequest) -> Vec<SisterCrossCheck> {
    let Some(p) = req.members.iter().find(|m| m.input.client_id == req.primary_id) else { return Vec::new(); };
    req.edges.iter().filter(|e| e.to_id == req.primary_id && e.relation == ImmediateRelation::Sister).filter_map(|edge| { let sis = req.members.iter().find(|m| m.input.client_id == edge.from_id)?; let (tob_fb, asp) = (p.input.birth_time_approximate || sis.input.birth_time_approximate, cross_chart_drishti(p, sis)); let (h3, h11) = if !p.input.birth_time_approximate { let l = sign_index(p.ascendant_deg); (Some(sign_lord((l + 2) % 12)), Some(sign_lord((l + 10) % 12))) } else { (None, None) }; Some(SisterCrossCheck { sister_id: sis.input.client_id.clone(), house_3_lord: h3, house_11_lord: h11, mars_sign_match: same_graha_sign(p, sis, GrahaId::Mars), mercury_sign_match: same_graha_sign(p, sis, GrahaId::Mercury), mars_drishti_match: asp.iter().any(|d| d.from_graha == GrahaId::Mars), mercury_drishti_match: asp.iter().any(|d| d.from_graha == GrahaId::Mercury), tob_unknown_fallback: tob_fb }) }).collect()
}
fn compute_brother_checks(req: &KutumbaRequest) -> Vec<BrotherCrossCheck> {
    let Some(p) = req.members.iter().find(|m| m.input.client_id == req.primary_id) else { return Vec::new(); };
    req.edges.iter().filter(|e| e.to_id == req.primary_id && e.relation == ImmediateRelation::Brother).filter_map(|edge| { let bro = req.members.iter().find(|m| m.input.client_id == edge.from_id)?; let (tob_fb, asp) = (p.input.birth_time_approximate || bro.input.birth_time_approximate, cross_chart_drishti(p, bro)); let (h3, h11) = if !p.input.birth_time_approximate { let l = sign_index(p.ascendant_deg); (Some(sign_lord((l + 2) % 12)), Some(sign_lord((l + 10) % 12))) } else { (None, None) }; Some(BrotherCrossCheck { brother_id: bro.input.client_id.clone(), house_3_lord: h3, house_11_lord: h11, mars_sign_match: same_graha_sign(p, bro, GrahaId::Mars), mercury_sign_match: same_graha_sign(p, bro, GrahaId::Mercury), mars_drishti_match: asp.iter().any(|d| d.from_graha == GrahaId::Mars), mercury_drishti_match: asp.iter().any(|d| d.from_graha == GrahaId::Mercury), tob_unknown_fallback: tob_fb }) }).collect()
}
fn compute_husband_checks(req: &KutumbaRequest) -> Vec<HusbandCrossCheck> {
    let Some(p) = req.members.iter().find(|m| m.input.client_id == req.primary_id) else { return Vec::new(); };
    req.edges.iter().filter(|e| e.to_id == req.primary_id && e.relation == ImmediateRelation::Husband).filter_map(|edge| { let hus = req.members.iter().find(|m| m.input.client_id == edge.from_id)?; let (tob_fb, asp) = (p.input.birth_time_approximate || hus.input.birth_time_approximate, cross_chart_drishti(p, hus)); let house_7_lord = (!p.input.birth_time_approximate).then(|| sign_lord((sign_index(p.ascendant_deg) + 6) % 12)); Some(HusbandCrossCheck { husband_id: hus.input.client_id.clone(), house_7_lord, karaka: GrahaId::Jupiter, jupiter_sign_match: same_graha_sign(p, hus, GrahaId::Jupiter), jupiter_drishti_match: asp.iter().any(|d| d.from_graha == GrahaId::Jupiter), lord_to_husband_lagna_match: house_7_lord.filter(|_| !tob_fb).map(|hl| lord_matches_lagna(p, hus, hl)), tob_unknown_fallback: tob_fb }) }).collect()
}
fn same_graha_sign(a: &ChartOutput, b: &ChartOutput, g: GrahaId) -> bool { a.grahas.iter().find(|x| x.graha == g).is_some_and(|xa| b.grahas.iter().any(|xb| xb.graha == g && xb.sign_index % 12 == xa.sign_index % 12)) }
fn saturn_sign_at(eph: &Ephemeris, jd_ut: f64) -> Result<u8, DomainError> { Ok(sign_index(eph.calc_ut(jd_ut, Body::Saturn, SID_FLAGS).map_err(|e| err_with(DomainErrorCode::InternalError, e.to_string(), "ephemeris"))?.data[0])) }
fn parse_cal_date(raw: &str) -> Result<CalendarDate, DomainError> { let mut p = raw.trim().split('-'); let (Some(ys), Some(ms), Some(ds), None) = (p.next(), p.next(), p.next(), p.next()) else { return Err(err_with(DomainErrorCode::InvalidInput, "expected YYYY-MM-DD", "birthDateIso")); }; let bad = |f| err_with(DomainErrorCode::InvalidInput, f, "birthDateIso"); Ok(CalendarDate { year: ys.parse().map_err(|_| bad("bad year"))?, month: ms.parse().map_err(|_| bad("bad month"))?, day: ds.parse().map_err(|_| bad("bad day"))? }) }
fn dasha_valence(lord: GrahaId) -> i8 { match lord { GrahaId::Jupiter | GrahaId::Venus | GrahaId::Mercury | GrahaId::Moon => 1, GrahaId::Saturn | GrahaId::Mars | GrahaId::Rahu | GrahaId::Ketu => -1, GrahaId::Sun => 0 } }
fn moon_nakshatra_pada(lon_deg: f64) -> (u8, u8) { let l = lon_deg.rem_euclid(360.0); (((l / (360.0 / 27.0)).floor() as u8) % 27, (((l / (360.0 / 108.0)).floor() as u8) % 4) + 1) }
fn moon_sign(chart: &ChartOutput) -> u8 { chart.grahas.iter().find(|g| g.graha == GrahaId::Moon).map_or(0, |g| g.sign_index % 12) }
fn graha_lon(chart: &ChartOutput, graha: GrahaId) -> Option<f64> { chart.grahas.iter().find(|g| g.graha == graha).map(|g| g.longitude_deg) }
fn err_with(code: DomainErrorCode, msg: impl Into<String>, field: &'static str) -> DomainError { DomainError { code, message: msg.into(), field: Some(field.to_string()) } }
