//! Pure, zero-I/O Vivaha Milan Pro engine (Ashtakoota, Dashakoota, Rajju/Vedha,
//! Kuja Dosha, Dasha Sandhi, Papa Samya, and 1-to-10 batch candidate ranking).

use crate::contracts::{ChartOutput, DomainError, DomainErrorCode, GrahaId, GrahaPosition};
use crate::dashas::{lookup_vimshottari_at, DAYS_PER_YEAR};
use crate::houses::sign_index;
use crate::kp::sign_lord;
use serde::{Deserialize, Serialize};

/// Maximum number of candidates permitted in a single batch match call.
pub const MAX_BATCH_CANDIDATES: usize = 10;
const VARNA_RANK: [u8; 12] = [2, 1, 0, 3, 2, 1, 0, 3, 2, 1, 0, 3];
const VASHYA_GRP: [u8; 12] = [0, 0, 1, 2, 3, 1, 1, 4, 1, 0, 1, 2];
const YONI_ID: [u8; 27] = [0,1,2,3,3,4,5,2,5,6,6,7,8,9,8,9,10,10,4,11,12,11,13,0,13,7,1];
const YONI_ENEMIES: [(u8, u8); 7] = [(0,8),(1,13),(2,11),(3,12),(4,10),(5,6),(7,9)];
const GANA_ID: [u8; 27] = [0,1,2,1,0,1,0,0,2,2,1,1,0,2,0,2,0,2,2,1,1,0,2,2,1,1,0];
const NADI_CYCLE: [u8; 6] = [0, 1, 2, 2, 1, 0];
const VIM_ORDER: [GrahaId; 9] = [GrahaId::Ketu, GrahaId::Venus, GrahaId::Sun, GrahaId::Moon, GrahaId::Mars, GrahaId::Rahu, GrahaId::Jupiter, GrahaId::Saturn, GrahaId::Mercury];
const RAJJU_CYCLE: [RajjuGroup; 9] = [RajjuGroup::Pada, RajjuGroup::Kati, RajjuGroup::Nabhi, RajjuGroup::Kantha, RajjuGroup::Shiro, RajjuGroup::Kantha, RajjuGroup::Nabhi, RajjuGroup::Kati, RajjuGroup::Pada];
const VEDHA_PAIRS: [(u8, u8); 12] = [(0,17),(1,16),(2,15),(3,14),(5,21),(6,20),(7,19),(8,18),(9,26),(10,25),(11,24),(12,23)];
const PAPA_WEIGHTS: [(GrahaId, f64); 5] = [(GrahaId::Mars, 1.0), (GrahaId::Saturn, 0.75), (GrahaId::Sun, 0.5), (GrahaId::Rahu, 0.75), (GrahaId::Ketu, 0.75)];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum RajjuGroup { Pada, Kati, Nabhi, Kantha, Shiro }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum MatchSeverity { Clear, Warning, Critical }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KootaScore { pub name: String, pub max_points: f64, pub raw_points: f64, pub adjusted_points: f64, pub parihara_applied: bool, pub note: String }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AshtakootaReport { pub kootas: Vec<KootaScore>, pub raw_total: f64, pub adjusted_total: f64, pub bhakoot_parihara: bool, pub nadi_parihara: bool, pub parihara_reasons: Vec<String> }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PoruthamResult { pub name: String, pub passed: bool, pub critical: bool, pub detail: String }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashakootaReport { pub nakshatra_count: u8, pub girl_rajju: RajjuGroup, pub boy_rajju: RajjuGroup, pub poruthams: Vec<PoruthamResult>, pub passed_count: u8, pub rajju_warning: MatchSeverity, pub vedha_afflicted: bool, pub warnings: Vec<String> }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KujaDoshaEval { pub from_lagna: bool, pub from_moon: bool, pub from_venus: bool, pub raw_present: bool, pub cancelled: bool, pub active: bool, pub reasons: Vec<String> }
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KujaComparison { pub primary: KujaDoshaEval, pub candidate: KujaDoshaEval, pub compatible: bool, pub note: String }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashaSandhiInfo { pub active_lord: GrahaId, pub next_lord: GrahaId, pub transition_jd: f64, pub months_to_transition: f64, pub in_sandhi_window: bool, pub severity: MatchSeverity }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashaSandhiReport { pub primary: DashaSandhiInfo, pub candidate: DashaSandhiInfo, pub overlapping_sandhi: bool, #[serde(skip_serializing_if = "Option::is_none")] pub warning: Option<String> }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PapaSamyaSide { pub lagna_score: f64, pub moon_score: f64, pub venus_score: f64, pub total_score: f64 }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PapaSamyaReport { pub primary: PapaSamyaSide, pub candidate: PapaSamyaSide, pub difference: f64, pub balanced: bool, pub summary: String }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchPairReport { pub primary_id: String, pub candidate_id: String, pub ashtakoota: AshtakootaReport, pub dashakoota: DashakootaReport, pub kuja_dosha: KujaComparison, pub dasha_sandhi: DashaSandhiReport, pub papa_samya: PapaSamyaReport, pub composite_score: f64, pub critical_warnings: Vec<String> }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchMatchEntry { pub rank: u8, pub report: MatchPairReport }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchMatchReport { pub primary_id: String, pub target_jd: f64, pub evaluated_count: u8, pub rankings: Vec<BatchMatchEntry> }

/// Computes `count = ((B_nak - G_nak + 27) % 27) + 1` for `0..=26` Nakshatra indices.
pub fn compute_nak_count(girl_nak: u8, boy_nak: u8) -> Result<u8, DomainError> {
    if girl_nak >= 27 || boy_nak >= 27 { return Err(invalid_err("nakshatra indices must be in 0..=26", "nakshatraIndex")); }
    Ok((((i32::from(boy_nak) - i32::from(girl_nak) + 27) % 27) + 1) as u8)
}

/// Scores 36-point Ashtakoota compatibility with explicit Bhakoot and Nadi Parihara checks.
pub fn compute_ashtakoota(g_sign: u8, g_nak: u8, g_pada: u8, b_sign: u8, b_nak: u8, b_pada: u8) -> Result<AshtakootaReport, DomainError> {
    validate_lunar_inputs(g_sign, g_nak, g_pada, b_sign, b_nak, b_pada)?;
    let (gl, bl) = (sign_lord(g_sign), sign_lord(b_sign));
    let (same_lord, mutual_fr) = (gl == bl, is_friend(gl, bl) && is_friend(bl, gl));
    let varna = if VARNA_RANK[usize::from(b_sign)] >= VARNA_RANK[usize::from(g_sign)] { 1.0 } else { 0.0 };
    let (vashya, tara, yoni) = (vashya_score(g_sign, b_sign), tara_score(g_nak, b_nak), yoni_score(g_nak, b_nak));
    let (maitri, gana) = (maitri_score(gl, bl), gana_score(g_nak, b_nak));
    let (bh_raw, bh_par, bh_reason) = bhakoot_eval(g_sign, b_sign, same_lord, mutual_fr);
    let (na_raw, na_par, na_reason) = nadi_eval(g_sign, g_nak, g_pada, b_sign, b_nak, b_pada, same_lord || mutual_fr);
    let mut parihara_reasons = Vec::new();
    if let Some(r) = bh_reason { parihara_reasons.push(r); }
    if let Some(r) = na_reason { parihara_reasons.push(r); }
    let kootas = vec![
        koota("Varna", 1.0, varna, varna, false, "Temperament"),
        koota("Vashya", 2.0, vashya, vashya, false, "Mutual attraction"),
        koota("Tara", 3.0, tara, tara, false, "Destiny harmony"),
        koota("Yoni", 4.0, yoni, yoni, false, "Instinctive rapport"),
        koota("Graha Maitri", 5.0, maitri, maitri, false, "Rashi lord friendship"),
        koota("Gana", 6.0, gana, gana, false, "Nature alignment"),
        koota("Bhakoot", 7.0, bh_raw, if bh_par { 7.0 } else { bh_raw }, bh_par, "Emotional & prosperity axis"),
        koota("Nadi", 8.0, na_raw, if na_par { 8.0 } else { na_raw }, na_par, "Vitality & heredity"),
    ];
    let raw_total: f64 = kootas.iter().map(|k| k.raw_points).sum();
    let adjusted_total: f64 = kootas.iter().map(|k| k.adjusted_points).sum();
    Ok(AshtakootaReport { kootas, raw_total, adjusted_total, bhakoot_parihara: bh_par, nadi_parihara: na_par, parihara_reasons })
}

/// Evaluates 10-point Dashakoota (Porutham), Rajju serpentine cycle, and Vedha pairs.
pub fn compute_dashakoota(g_sign: u8, g_nak: u8, b_sign: u8, b_nak: u8) -> Result<DashakootaReport, DomainError> {
    if g_sign >= 12 || b_sign >= 12 { return Err(invalid_err("sign indices must be in 0..=11", "signIndex")); }
    let count = compute_nak_count(g_nak, b_nak)?;
    let rashi_count = (((i32::from(b_sign) - i32::from(g_sign) + 12) % 12) + 1) as u8;
    let (g_rajju, b_rajju) = (RAJJU_CYCLE[usize::from(g_nak) % 9], RAJJU_CYCLE[usize::from(b_nak) % 9]);
    let same_rajju = g_rajju == b_rajju;
    let critical_rajju = same_rajju && matches!(g_rajju, RajjuGroup::Shiro | RajjuGroup::Kantha);
    let rajju_warning = if critical_rajju { MatchSeverity::Critical } else if same_rajju { MatchSeverity::Warning } else { MatchSeverity::Clear };
    let vedha_afflicted = is_vedha_pair(g_nak, b_nak);
    let (gl, bl) = (sign_lord(g_sign), sign_lord(b_sign));
    let (gg, bg) = (GANA_ID[usize::from(g_nak)], GANA_ID[usize::from(b_nak)]);
    let rajju_note = if same_rajju { format!("Same Rajju ({g_rajju:?})") } else { "Distinct Rajju groups".to_string() };
    let vedha_note = if vedha_afflicted { "Mutually afflicted Vedha pair" } else { "No Vedha affliction" };
    let poruthams = vec![
        por("Dina", matches!(count, 2|4|6|8|9|11|13|15|18|20|24|26), false, "Daily harmony".into()),
        por("Gana", gg == bg || matches!((gg, bg), (0, 1) | (1, 0)), false, "Temperament match".into()),
        por("Mahendra", matches!(count, 4|7|10|13|16|19|22|25), false, "Progeny & longevity".into()),
        por("Stree Deergha", count >= 13, false, "Well-being & prosperity".into()),
        por("Yoni", yoni_score(g_nak, b_nak) >= 2.0, false, "Mutual compatibility".into()),
        por("Rashi", rashi_count == 1 || rashi_count >= 7, false, "Sign distance harmony".into()),
        por("Rashyadhipati", gl == bl || maitri_score(gl, bl) >= 3.0, false, "Rashi lord friendship".into()),
        por("Vasya", vashya_score(g_sign, b_sign) >= 1.0, false, "Mutual affinity".into()),
        por("Rajju", !same_rajju, critical_rajju, rajju_note),
        por("Vedha", !vedha_afflicted, false, vedha_note.into()),
    ];
    let mut warnings = Vec::new();
    if critical_rajju { warnings.push(format!("CRITICAL Rajju Dosha: both charts share {g_rajju:?} Rajju")); }
    else if same_rajju { warnings.push(format!("Rajju Dosha warning: both charts share {g_rajju:?} Rajju")); }
    if vedha_afflicted { warnings.push(format!("Vedha Dosha: nakshatra pair ({g_nak}, {b_nak}) is mutually afflicted")); }
    let passed_count = poruthams.iter().filter(|p| p.passed).count() as u8;
    Ok(DashakootaReport { nakshatra_count: count, girl_rajju: g_rajju, boy_rajju: b_rajju, poruthams, passed_count, rajju_warning, vedha_afflicted, warnings })
}

/// Evaluates Kuja Dosha from Lagna, Moon, and Venus with explicit cancellation checks.
pub fn evaluate_kuja_dosha(chart: &ChartOutput) -> Result<KujaDoshaEval, DomainError> {
    let asc_sign = sign_index(chart.ascendant_deg);
    let (mars, moon, venus) = (req_graha(chart, GrahaId::Mars)?, req_graha(chart, GrahaId::Moon)?, req_graha(chart, GrahaId::Venus)?);
    let (fl, fm, fv) = (is_dosha_house(house_dist(asc_sign, mars.sign_index)), is_dosha_house(house_dist(moon.sign_index, mars.sign_index)), is_dosha_house(house_dist(venus.sign_index, mars.sign_index)));
    let raw_present = fl || fm || fv;
    let mut reasons = Vec::new();
    if raw_present {
        if matches!(mars.sign_index, 0 | 7 | 9) { reasons.push("Mars in own or exalted sign".into()); }
        if matches!(mars.sign_index, 4 | 10) { reasons.push("Mars in Leo or Aquarius".into()); }
        if has_aspect_or_conj(chart, GrahaId::Jupiter, mars.sign_index) { reasons.push("Mars conjunct or aspected by Jupiter".into()); }
        if has_aspect_or_conj(chart, GrahaId::Moon, mars.sign_index) { reasons.push("Mars conjunct or aspected by Moon".into()); }
    }
    let cancelled = raw_present && !reasons.is_empty();
    Ok(KujaDoshaEval { from_lagna: fl, from_moon: fm, from_venus: fv, raw_present, cancelled, active: raw_present && !cancelled, reasons })
}

/// Checks if a Mahadasha transition falls within the 6–12 month Dasha Sandhi window.
pub fn evaluate_dasha_sandhi(chart: &ChartOutput, target_jd: f64) -> Result<DashaSandhiInfo, DomainError> {
    let moon = req_graha(chart, GrahaId::Moon)?;
    let stack = lookup_vimshottari_at(moon.longitude_deg, chart.julian_day_ut, target_jd)?;
    let active_lord = stack.mahadasha.lord.ok_or_else(|| invalid_err("missing mahadasha lord", "lord"))?;
    let next_idx = VIM_ORDER.iter().position(|&l| l == active_lord).map_or(0, |i| (i + 1) % 9);
    let months = ((stack.mahadasha.end_jd - target_jd) / (DAYS_PER_YEAR / 12.0)).max(0.0);
    let severity = if months <= 6.0 { MatchSeverity::Critical } else if months <= 12.0 { MatchSeverity::Warning } else { MatchSeverity::Clear };
    Ok(DashaSandhiInfo { active_lord, next_lord: VIM_ORDER[next_idx], transition_jd: stack.mahadasha.end_jd, months_to_transition: months, in_sandhi_window: months <= 12.0, severity })
}

/// Computes weighted Papa Samya balance for Mars, Saturn, Sun, Rahu, and Ketu.
pub fn compute_papa_samya(primary: &ChartOutput, candidate: &ChartOutput) -> Result<PapaSamyaReport, DomainError> {
    let (p, c) = (papa_side(primary)?, papa_side(candidate)?);
    let difference = (p.total_score - c.total_score).abs();
    let balanced = difference <= 1.5;
    let summary = if balanced { "Malefic load balanced".into() } else { format!("Papa Samya imbalance of {difference:.2}") };
    Ok(PapaSamyaReport { primary: p, candidate: c, difference, balanced, summary })
}

/// Evaluates a full Vivaha Milan Pro pair comparison (`primary` = G, `candidate` = B).
pub fn match_pair(primary: &ChartOutput, candidate: &ChartOutput, target_jd: f64) -> Result<MatchPairReport, DomainError> {
    let (pm, cm) = (req_graha(primary, GrahaId::Moon)?, req_graha(candidate, GrahaId::Moon)?);
    let ashtakoota = compute_ashtakoota(pm.sign_index, pm.nakshatra_index, pm.pada, cm.sign_index, cm.nakshatra_index, cm.pada)?;
    let dashakoota = compute_dashakoota(pm.sign_index, pm.nakshatra_index, cm.sign_index, cm.nakshatra_index)?;
    let (kp, kc) = (evaluate_kuja_dosha(primary)?, evaluate_kuja_dosha(candidate)?);
    let compatible = kp.active == kc.active;
    let note = if !kp.active && !kc.active { "Both free of active Kuja Dosha" } else if compatible { "Mutual Kuja Dosha cancellation" } else { "Single-sided active Kuja Dosha" };
    let kuja_dosha = KujaComparison { primary: kp, candidate: kc, compatible, note: note.into() };
    let (sp, sc) = (evaluate_dasha_sandhi(primary, target_jd)?, evaluate_dasha_sandhi(candidate, target_jd)?);
    let overlapping_sandhi = sp.in_sandhi_window && sc.in_sandhi_window;
    let dasha_sandhi = DashaSandhiReport { primary: sp, candidate: sc, overlapping_sandhi, warning: overlapping_sandhi.then(|| "Overlapping Mahadasha transition window (<= 12 months)".into()) };
    let papa_samya = compute_papa_samya(primary, candidate)?;
    let mut critical_warnings: Vec<String> = dashakoota.warnings.iter().filter(|w| w.contains("CRITICAL")).cloned().collect();
    if let Some(ref w) = dasha_sandhi.warning { critical_warnings.push(w.clone()); }
    let base = (ashtakoota.adjusted_total / 36.0) * 50.0 + (f64::from(dashakoota.passed_count) / 10.0) * 25.0 + if compatible { 10.0 } else { 0.0 } + if papa_samya.balanced { 10.0 } else { 0.0 } + if !overlapping_sandhi { 5.0 } else { 0.0 };
    let composite_score = (base - if dashakoota.rajju_warning == MatchSeverity::Critical { 15.0 } else { 0.0 }).clamp(0.0, 100.0);
    Ok(MatchPairReport { primary_id: primary.chart_id.clone(), candidate_id: candidate.chart_id.clone(), ashtakoota, dashakoota, kuja_dosha, dasha_sandhi, papa_samya, composite_score, critical_warnings })
}

/// Evaluates 1 primary chart against 1..=10 candidates and returns them ranked descending.
pub fn match_batch(primary: &ChartOutput, candidates: &[ChartOutput], target_jd: f64) -> Result<BatchMatchReport, DomainError> {
    if candidates.is_empty() || candidates.len() > MAX_BATCH_CANDIDATES { return Err(invalid_err("candidates length must be between 1 and 10", "candidates")); }
    let mut reports = Vec::with_capacity(candidates.len());
    for cand in candidates { reports.push(match_pair(primary, cand, target_jd)?); }
    reports.sort_by(|a, b| b.composite_score.total_cmp(&a.composite_score).then_with(|| a.candidate_id.cmp(&b.candidate_id)));
    let rankings = reports.into_iter().enumerate().map(|(i, report)| BatchMatchEntry { rank: (i + 1) as u8, report }).collect();
    Ok(BatchMatchReport { primary_id: primary.chart_id.clone(), target_jd, evaluated_count: candidates.len() as u8, rankings })
}

fn papa_side(chart: &ChartOutput) -> Result<PapaSamyaSide, DomainError> {
    let (asc, moon, venus) = (sign_index(chart.ascendant_deg), req_graha(chart, GrahaId::Moon)?.sign_index, req_graha(chart, GrahaId::Venus)?.sign_index);
    let score_from = |r: u8| -> f64 { PAPA_WEIGHTS.iter().filter_map(|&(g, w)| chart.grahas.iter().find(|x| x.graha == g).map(|p| w * match house_dist(r, p.sign_index) { 7 | 8 => 1.0, 1 | 4 | 12 => 0.75, 2 => 0.5, _ => 0.0 })).sum() };
    let (l, m, v) = (score_from(asc), score_from(moon), score_from(venus));
    Ok(PapaSamyaSide { lagna_score: l, moon_score: m, venus_score: v, total_score: l + m + v })
}
fn bhakoot_eval(gs: u8, bs: u8, same_lord: bool, mutual_fr: bool) -> (f64, bool, Option<String>) {
    if !matches!((i32::from(bs) - i32::from(gs) + 12) % 12, 1 | 4 | 5 | 7 | 8 | 11) { return (7.0, false, None); }
    if same_lord { (0.0, true, Some("Bhakoot Parihara: same Rashi lord".into())) }
    else if mutual_fr { (0.0, true, Some("Bhakoot Parihara: mutual natural friends".into())) } else { (0.0, false, None) }
}
fn nadi_eval(gs: u8, gn: u8, gp: u8, bs: u8, bn: u8, bp: u8, friendly: bool) -> (f64, bool, Option<String>) {
    if NADI_CYCLE[usize::from(gn) % 6] != NADI_CYCLE[usize::from(bn) % 6] { return (8.0, false, None); }
    if gs == bs && gn != bn { (0.0, true, Some("Nadi Parihara: same Rashi, different Nakshatra".into())) }
    else if gn == bn && gs != bs { (0.0, true, Some("Nadi Parihara: same Nakshatra, different Rashi".into())) }
    else if gn == bn && gp != bp { (0.0, true, Some("Nadi Parihara: same Nakshatra, different Pada".into())) }
    else if friendly && (gn != bn || gp != bp) { (0.0, true, Some("Nadi Parihara: friendly Rashi lords with distinct star/pada".into())) } else { (0.0, false, None) }
}
fn vashya_score(gs: u8, bs: u8) -> f64 { let (a, b) = (VASHYA_GRP[usize::from(gs)], VASHYA_GRP[usize::from(bs)]); if a == b { 2.0 } else if a == 3 || b == 3 { 0.0 } else if a == 4 || b == 4 { 0.5 } else { 1.0 } }
fn tara_score(gn: u8, bn: u8) -> f64 { let ok = |t: i32| !matches!(t, 2 | 4 | 6); match (ok(((i32::from(bn) - i32::from(gn) + 27) % 27) % 9), ok(((i32::from(gn) - i32::from(bn) + 27) % 27) % 9)) { (true, true) => 3.0, (true, false) | (false, true) => 1.5, _ => 0.0 } }
fn yoni_score(gn: u8, bn: u8) -> f64 { let (a, b) = (YONI_ID[usize::from(gn)], YONI_ID[usize::from(bn)]); if a == b { 4.0 } else if YONI_ENEMIES.iter().any(|&(x, y)| (x == a && y == b) || (x == b && y == a)) { 0.0 } else { 2.0 } }
fn gana_score(gn: u8, bn: u8) -> f64 { match (GANA_ID[usize::from(gn)], GANA_ID[usize::from(bn)]) { (a, b) if a == b => 6.0, (0, 1) => 6.0, (1, 0) => 5.0, (2, 0) => 1.0, _ => 0.0 } }
fn maitri_score(a: GrahaId, b: GrahaId) -> f64 { if a == b { return 5.0; } match (natural_rel(a, b), natural_rel(b, a)) { (1, 1) => 5.0, (1, 0) | (0, 1) => 4.0, (0, 0) => 3.0, (1, -1) | (-1, 1) => 1.0, (0, -1) | (-1, 0) => 0.5, _ => 0.0 } }
fn is_friend(a: GrahaId, b: GrahaId) -> bool { natural_rel(a, b) == 1 }
fn natural_rel(a: GrahaId, b: GrahaId) -> i8 {
    use GrahaId::{Jupiter as Ju, Mars as Ma, Mercury as Me, Moon as Mo, Saturn as Sa, Sun as Su, Venus as Ve};
    let (f, e): (&[GrahaId], &[GrahaId]) = match a { Su => (&[Mo,Ma,Ju], &[Ve,Sa]), Mo => (&[Su,Me], &[]), Ma => (&[Su,Mo,Ju], &[Me]), Me => (&[Su,Ve], &[Mo]), Ju => (&[Su,Mo,Ma], &[Me,Ve]), Ve => (&[Me,Sa], &[Su,Mo]), Sa => (&[Me,Ve], &[Su,Mo,Ma]), _ => (&[], &[]) };
    if f.contains(&b) { 1 } else if e.contains(&b) { -1 } else { 0 }
}
fn is_vedha_pair(a: u8, b: u8) -> bool { (a != b && matches!(a, 4|13|22) && matches!(b, 4|13|22)) || VEDHA_PAIRS.iter().any(|&(x, y)| (x == a && y == b) || (x == b && y == a)) }
fn has_aspect_or_conj(chart: &ChartOutput, actor: GrahaId, target: u8) -> bool { chart.grahas.iter().find(|g| g.graha == actor).is_some_and(|a| { let d = (i32::from(target) - i32::from(a.sign_index)).rem_euclid(12); d == 0 || d == 6 || (actor == GrahaId::Jupiter && matches!(d, 4 | 8)) }) }
fn validate_lunar_inputs(gs: u8, gn: u8, gp: u8, bs: u8, bn: u8, bp: u8) -> Result<(), DomainError> {
    if gs >= 12 || bs >= 12 { Err(invalid_err("sign index must be in 0..=11", "signIndex")) }
    else if gn >= 27 || bn >= 27 { Err(invalid_err("nakshatra index must be in 0..=26", "nakshatraIndex")) }
    else if !(1..=4).contains(&gp) || !(1..=4).contains(&bp) { Err(invalid_err("pada must be in 1..=4", "pada")) } else { Ok(()) }
}
fn house_dist(from_sign: u8, to_sign: u8) -> u8 { ((i32::from(to_sign) - i32::from(from_sign)).rem_euclid(12) + 1) as u8 }
fn is_dosha_house(h: u8) -> bool { matches!(h, 1 | 2 | 4 | 7 | 8 | 12) }
fn req_graha(chart: &ChartOutput, g: GrahaId) -> Result<&GrahaPosition, DomainError> { chart.grahas.iter().find(|p| p.graha == g).ok_or_else(|| invalid_err("required graha missing", "grahas")) }
fn koota(name: &str, max_points: f64, raw_points: f64, adjusted_points: f64, parihara_applied: bool, note: &str) -> KootaScore { KootaScore { name: name.into(), max_points, raw_points, adjusted_points, parihara_applied, note: note.into() } }
fn por(name: &str, passed: bool, critical: bool, detail: String) -> PoruthamResult { PoruthamResult { name: name.into(), passed, critical, detail } }
fn invalid_err(message: &'static str, field: &'static str) -> DomainError { DomainError { code: DomainErrorCode::InvalidInput, message: message.to_string(), field: Some(field.to_string()) } }
