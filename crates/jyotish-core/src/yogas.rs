//! Pure, zero-I/O Yogas & Doshas scanner with mandatory explicit Bhanga cancellation checks.

use crate::contracts::{DomainError, DomainErrorCode, GrahaId, GrahaPosition};
use crate::houses::normalize_deg;
use crate::kp::sign_lord;
use serde::{Deserialize, Serialize};

/// Canonical Yogas and Doshas evaluated by this scanner.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum YogaKind {
    Gajakesari, PanchaMahapurusha, VipareetaRajaYoga, NeechaBhanga,
    KujaDosha, Kalasarpa, Kemadruma, PitruDosha,
}

/// High-level polarity of a finding.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum FindingCategory { Yoga, Dosha }

/// Effective status after running the explicit Bhanga/cancellation predicate.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum FindingStatus { Active, Cancelled, Absent }

/// Structured evaluation record for one Yoga or Dosha with mandatory `bhanga_checked == true`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YogaFinding {
    pub kind: YogaKind, pub name: String, pub category: FindingCategory,
    pub involved_grahas: Vec<GrahaId>, pub raw_present: bool, pub status: FindingStatus,
    pub bhanga_checked: bool, pub cancellation_reasons: Vec<String>, pub summary: String,
}
/// Complete Yoga & Dosha scan report for a chart.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct YogaScanReport { pub asc_sign_index: u8, pub findings: Vec<YogaFinding> }

/// Evaluates all supported Yogas and Doshas, running explicit Bhanga predicates on every entry.
pub fn evaluate_yogas_and_doshas(asc_sign_index: u8, grahas: &[GrahaPosition]) -> Result<YogaScanReport, DomainError> {
    if asc_sign_index >= 12 {
        return Err(invalid_err("asc_sign_index must be in 0..12", "ascSignIndex"));
    }
    if grahas.iter().any(|g| !g.longitude_deg.is_finite()) {
        return Err(invalid_err("all graha longitudes must be finite", "grahas"));
    }
    let mut findings = vec![detect_gajakesari(asc_sign_index, grahas)?];
    findings.extend(detect_pancha_mahapurusha(asc_sign_index, grahas));
    findings.extend(detect_vipareeta_raja_yogas(asc_sign_index, grahas));
    findings.extend(detect_neecha_bhangas(asc_sign_index, grahas));
    findings.push(detect_kuja_dosha(asc_sign_index, grahas)?);
    findings.push(detect_kalasarpa(grahas)?);
    findings.push(detect_kemadruma(asc_sign_index, grahas)?);
    findings.push(detect_pitru_dosha(asc_sign_index, grahas)?);
    Ok(YogaScanReport { asc_sign_index, findings })
}

fn detect_gajakesari(asc: u8, gs: &[GrahaPosition]) -> Result<YogaFinding, DomainError> {
    let (moon, jup) = (req(gs, GrahaId::Moon)?, req(gs, GrahaId::Jupiter)?);
    let raw = is_kendra_dist(sign_dist(moon.sign_index, jup.sign_index));
    let mut cancels = Vec::new();
    if raw {
        if jup.is_combust { cancels.push("Jupiter is combust".into()); }
        if jup.sign_index == 9 && !is_debil_cancelled(asc, jup, gs) { cancels.push("Jupiter debilitated without Neecha Bhanga".into()); }
        if is_dusthana(house_of(asc, jup.sign_index)) && is_dusthana(house_of(asc, moon.sign_index)) {
            cancels.push("Both Jupiter and Moon in dusthana (6/8/12)".into());
        }
    }
    Ok(finding(YogaKind::Gajakesari, "Gajakesari Yoga", FindingCategory::Yoga, vec![GrahaId::Jupiter, GrahaId::Moon], raw, cancels, "Jupiter in Kendra from Moon"))
}
fn detect_pancha_mahapurusha(asc: u8, gs: &[GrahaPosition]) -> Vec<YogaFinding> {
    const SPECS: [(GrahaId, &str); 5] = [
        (GrahaId::Mars, "Ruchaka (Pancha Mahapurusha)"), (GrahaId::Mercury, "Bhadra (Pancha Mahapurusha)"),
        (GrahaId::Jupiter, "Hamsa (Pancha Mahapurusha)"), (GrahaId::Venus, "Malavya (Pancha Mahapurusha)"),
        (GrahaId::Saturn, "Shasha (Pancha Mahapurusha)"),
    ];
    let mut out = Vec::new();
    for (g_id, name) in SPECS {
        let Some(p) = find(gs, g_id) else { continue; };
        let in_k = is_kendra_house(house_of(asc, p.sign_index));
        let raw = in_k && (is_own_sign(g_id, p.sign_index) || is_exalted(g_id, p.sign_index));
        let cancels = if raw && p.is_combust { vec![format!("{g_id:?} is combust")] } else { Vec::new() };
        if raw || in_k {
            out.push(finding(YogaKind::PanchaMahapurusha, name, FindingCategory::Yoga, vec![g_id], raw, cancels, "Own/exalted planet in Kendra"));
        }
    }
    out
}

fn detect_vipareeta_raja_yogas(asc: u8, gs: &[GrahaPosition]) -> Vec<YogaFinding> {
    let mut out = Vec::new();
    for (h, name) in [(6_u8, "Harsha (Vipareeta Raja)"), (8, "Sarala (Vipareeta Raja)"), (12, "Vimala (Vipareeta Raja)")] {
        let lord = sign_lord((asc + h - 1) % 12);
        let Some(lp) = find(gs, lord) else { continue; };
        let raw = is_dusthana(house_of(asc, lp.sign_index));
        let mut cancels = Vec::new();
        if raw && lp.is_combust { cancels.push(format!("{lord:?} is combust")); }
        if raw && lp.sign_index == debil_sign(lord).unwrap_or(99) && !is_debil_cancelled(asc, lp, gs) {
            cancels.push(format!("{lord:?} debilitated without relief"));
        }
        out.push(finding(YogaKind::VipareetaRajaYoga, name, FindingCategory::Yoga, vec![lord], raw, cancels, "Dusthana lord placed in 6/8/12"));
    }
    out
}

fn detect_neecha_bhangas(asc: u8, gs: &[GrahaPosition]) -> Vec<YogaFinding> {
    let mut out = Vec::new();
    for p in gs {
        let Some(d_sign) = debil_sign(p.graha) else { continue; };
        if p.sign_index != d_sign { continue; }
        let reasons = neecha_bhanga_reasons(asc, p, gs);
        let status = if reasons.is_empty() { FindingStatus::Cancelled } else { FindingStatus::Active };
        out.push(YogaFinding {
            kind: YogaKind::NeechaBhanga, name: format!("Neecha Bhanga ({:?})", p.graha),
            category: FindingCategory::Yoga, involved_grahas: vec![p.graha], raw_present: true,
            status, bhanga_checked: true,
            summary: "Debilitation cancellation check".into(),
            cancellation_reasons: if reasons.is_empty() { vec!["No Neecha Bhanga condition met".into()] } else { reasons },
        });
    }
    out
}

fn detect_kuja_dosha(asc: u8, gs: &[GrahaPosition]) -> Result<YogaFinding, DomainError> {
    let (mars, moon) = (req(gs, GrahaId::Mars)?, req(gs, GrahaId::Moon)?);
    let (h_lagna, h_moon) = (house_of(asc, mars.sign_index), sign_dist(moon.sign_index, mars.sign_index) + 1);
    let raw = matches!(h_lagna, 1 | 2 | 4 | 7 | 8 | 12) || matches!(h_moon, 1 | 2 | 4 | 7 | 8 | 12);
    let mut cancels = Vec::new();
    if raw {
        if is_own_sign(GrahaId::Mars, mars.sign_index) || is_exalted(GrahaId::Mars, mars.sign_index) { cancels.push("Mars in own or exalted sign".into()); }
        if matches!(mars.sign_index, 4 | 10) { cancels.push("Mars in Leo or Aquarius".into()); }
        if is_aspected_or_conjunct(gs, GrahaId::Jupiter, mars.sign_index) { cancels.push("Mars conjunct or aspected by Jupiter".into()); }
        if is_aspected_or_conjunct(gs, GrahaId::Moon, mars.sign_index) { cancels.push("Mars conjunct or aspected by Moon".into()); }
    }
    Ok(finding(YogaKind::KujaDosha, "Kuja Dosha", FindingCategory::Dosha, vec![GrahaId::Mars], raw, cancels, "Mars in 1/2/4/7/8/12 from Lagna or Moon"))
}
fn detect_kalasarpa(gs: &[GrahaPosition]) -> Result<YogaFinding, DomainError> {
    let (rahu, ketu_lon) = (req(gs, GrahaId::Rahu)?, normalize_deg(req(gs, GrahaId::Rahu)?.longitude_deg + 180.0));
    let cl: Vec<&GrahaPosition> = gs.iter().filter(|g| !matches!(g.graha, GrahaId::Rahu | GrahaId::Ketu)).collect();
    let raw = cl.len() == 7 && (cl.iter().all(|g| normalize_deg(g.longitude_deg - rahu.longitude_deg) < 180.0)
        || cl.iter().all(|g| normalize_deg(g.longitude_deg - ketu_lon) < 180.0));
    let cancels = if raw && cl.iter().any(|g| arc_sep(g.longitude_deg, rahu.longitude_deg) <= 1.0 || arc_sep(g.longitude_deg, ketu_lon) <= 1.0) {
        vec!["Classical planet closely conjunct nodal cusp (<= 1°)".into()]
    } else { Vec::new() };
    Ok(finding(YogaKind::Kalasarpa, "Kalasarpa Dosha", FindingCategory::Dosha, vec![GrahaId::Rahu, GrahaId::Ketu], raw, cancels, "All 7 classical planets hemmed between Rahu and Ketu"))
}
fn detect_kemadruma(asc: u8, gs: &[GrahaPosition]) -> Result<YogaFinding, DomainError> {
    let moon = req(gs, GrahaId::Moon)?;
    let others: Vec<&GrahaPosition> = gs.iter().filter(|g| !matches!(g.graha, GrahaId::Sun | GrahaId::Moon | GrahaId::Rahu | GrahaId::Ketu)).collect();
    let (s2, s12) = ((moon.sign_index + 1) % 12, (moon.sign_index + 11) % 12);
    let raw = !others.iter().any(|g| g.sign_index == s2 || g.sign_index == s12);
    let mut cancels = Vec::new();
    if raw {
        if others.iter().any(|g| is_kendra_house(house_of(asc, g.sign_index))) { cancels.push("Planet in Kendra from Lagna".into()); }
        if others.iter().any(|g| is_kendra_dist(sign_dist(moon.sign_index, g.sign_index))) { cancels.push("Planet in Kendra from Moon".into()); }
        if others.iter().any(|g| g.sign_index == moon.sign_index) { cancels.push("Moon conjunct a non-luminary planet".into()); }
        if is_aspected_or_conjunct(gs, GrahaId::Jupiter, moon.sign_index) { cancels.push("Moon aspected or conjunct Jupiter".into()); }
    }
    Ok(finding(YogaKind::Kemadruma, "Kemadruma Dosha", FindingCategory::Dosha, vec![GrahaId::Moon], raw, cancels, "No non-luminary planet flanking Moon in 2nd or 12th"))
}
fn detect_pitru_dosha(asc: u8, gs: &[GrahaPosition]) -> Result<YogaFinding, DomainError> {
    let (sun, rahu, ketu, s9) = (req(gs, GrahaId::Sun)?, req(gs, GrahaId::Rahu)?, req(gs, GrahaId::Ketu)?, (asc + 8) % 12);
    let raw = sun.sign_index == rahu.sign_index || sun.sign_index == ketu.sign_index || rahu.sign_index == s9 || ketu.sign_index == s9;
    let cancels = if raw && is_aspected_or_conjunct(gs, GrahaId::Jupiter, sun.sign_index) && is_aspected_or_conjunct(gs, GrahaId::Jupiter, s9) {
        vec!["Jupiter aspects/conjuncts both Sun and 9th house".into()]
    } else { Vec::new() };
    Ok(finding(YogaKind::PitruDosha, "Pitru Dosha", FindingCategory::Dosha, vec![GrahaId::Sun, GrahaId::Rahu, GrahaId::Ketu], raw, cancels, "Sun or 9th house afflicted by Rahu/Ketu axis"))
}

fn neecha_bhanga_reasons(asc: u8, p: &GrahaPosition, gs: &[GrahaPosition]) -> Vec<String> {
    let moon_sign = find(gs, GrahaId::Moon).map(|m| m.sign_index);
    let in_kendra = |s: u8| is_kendra_house(house_of(asc, s)) || moon_sign.is_some_and(|ms| is_kendra_dist(sign_dist(ms, s)));
    let mut reasons = Vec::new();
    let d_lord = sign_lord(p.sign_index);
    if let Some(lp) = find(gs, d_lord) {
        if in_kendra(lp.sign_index) { reasons.push(format!("Debilitation lord {d_lord:?} in Kendra")); }
        if aspects(d_lord, lp.sign_index, p.sign_index) { reasons.push(format!("Debilitation lord {d_lord:?} aspects planet")); }
    }
    if let Some(ex_sign) = exalt_sign(p.graha) {
        let ex_lord = sign_lord(ex_sign);
        if find(gs, ex_lord).is_some_and(|ep| in_kendra(ep.sign_index)) {
            reasons.push(format!("Exaltation lord {ex_lord:?} in Kendra"));
        }
    }
    if let Some(exalted_here) = [GrahaId::Sun, GrahaId::Moon, GrahaId::Mars, GrahaId::Mercury, GrahaId::Jupiter, GrahaId::Venus, GrahaId::Saturn]
        .into_iter().find(|&g| exalt_sign(g) == Some(p.sign_index))
    {
        if find(gs, exalted_here).is_some_and(|ep| in_kendra(ep.sign_index)) {
            reasons.push(format!("{exalted_here:?} (exalted in this sign) in Kendra"));
        }
    }
    reasons
}

fn is_debil_cancelled(asc: u8, p: &GrahaPosition, gs: &[GrahaPosition]) -> bool { !neecha_bhanga_reasons(asc, p, gs).is_empty() }
fn is_aspected_or_conjunct(gs: &[GrahaPosition], actor: GrahaId, target_sign: u8) -> bool {
    find(gs, actor).is_some_and(|a| a.sign_index == target_sign || aspects(actor, a.sign_index, target_sign))
}
fn aspects(g: GrahaId, from: u8, to: u8) -> bool {
    let d = sign_dist(from, to);
    d == 6 || match g { GrahaId::Mars => matches!(d, 3 | 7), GrahaId::Jupiter => matches!(d, 4 | 8), GrahaId::Saturn => matches!(d, 2 | 9), _ => false }
}
fn exalt_sign(g: GrahaId) -> Option<u8> {
    match g { GrahaId::Sun => Some(0), GrahaId::Moon => Some(1), GrahaId::Mars => Some(9), GrahaId::Mercury => Some(5), GrahaId::Jupiter => Some(3), GrahaId::Venus => Some(11), GrahaId::Saturn => Some(6), _ => None }
}
fn debil_sign(g: GrahaId) -> Option<u8> { exalt_sign(g).map(|s| (s + 6) % 12) }
fn is_exalted(g: GrahaId, sign: u8) -> bool { exalt_sign(g) == Some(sign % 12) }
fn is_own_sign(g: GrahaId, sign: u8) -> bool { sign_lord(sign) == g && !matches!(g, GrahaId::Rahu | GrahaId::Ketu) }
fn house_of(asc: u8, sign: u8) -> u8 { sign_dist(asc, sign) + 1 }
fn sign_dist(from: u8, to: u8) -> u8 { (i32::from(to % 12) - i32::from(from % 12)).rem_euclid(12) as u8 }
fn is_kendra_house(h: u8) -> bool { matches!(h, 1 | 4 | 7 | 10) }
fn is_kendra_dist(d: u8) -> bool { matches!(d, 0 | 3 | 6 | 9) }
fn is_dusthana(h: u8) -> bool { matches!(h, 6 | 8 | 12) }
fn arc_sep(a: f64, b: f64) -> f64 { let d = normalize_deg(a - b); if d > 180.0 { 360.0 - d } else { d } }
fn find(gs: &[GrahaPosition], g: GrahaId) -> Option<&GrahaPosition> { gs.iter().find(|p| p.graha == g) }
fn req<'a>(gs: &'a [GrahaPosition], g: GrahaId) -> Result<&'a GrahaPosition, DomainError> {
    find(gs, g).ok_or_else(|| invalid_err("required graha missing from chart", "grahas"))
}
fn finding(kind: YogaKind, name: &str, category: FindingCategory, involved_grahas: Vec<GrahaId>, raw_present: bool, cancellation_reasons: Vec<String>, summary: &str) -> YogaFinding {
    let status = if !raw_present { FindingStatus::Absent } else if cancellation_reasons.is_empty() { FindingStatus::Active } else { FindingStatus::Cancelled };
    YogaFinding { kind, name: name.into(), category, involved_grahas, raw_present, status, bhanga_checked: true, cancellation_reasons, summary: summary.into() }
}
fn invalid_err(message: &'static str, field: &'static str) -> DomainError {
    DomainError { code: DomainErrorCode::InvalidInput, message: message.to_string(), field: Some(field.to_string()) }
}
