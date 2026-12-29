//! Pure, zero-I/O Jaimini Sutras engine (7/8 Chara Karakas, Karakamsha, Arudhas, Argala).

use crate::contracts::{DomainError, DomainErrorCode, GrahaId, GrahaPosition, VargaId};
use crate::houses::degree_in_sign;
use crate::kp::sign_lord;
use crate::vargas::map_varga_sign;
use serde::{Deserialize, Serialize};

const SEVEN_ROLES: [KarakaRole; 7] = [
    KarakaRole::AK, KarakaRole::AmK, KarakaRole::BK, KarakaRole::MK,
    KarakaRole::PK, KarakaRole::GK, KarakaRole::DK,
];
const EIGHT_ROLES: [KarakaRole; 8] = [
    KarakaRole::AK, KarakaRole::AmK, KarakaRole::BK, KarakaRole::MK,
    KarakaRole::PiK, KarakaRole::PK, KarakaRole::GK, KarakaRole::DK,
];
const ARGALA_PAIRS: [(u8, u8); 4] = [(2, 12), (4, 10), (11, 3), (5, 8)];

/// Chara Karaka calculation scheme (`Seven` excludes nodes; `Eight` includes reversed Rahu).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum KarakaScheme { Seven, Eight }

/// Classical Jaimini Chara Karaka role ordered from highest to lowest degree in sign.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum KarakaRole { AK, AmK, BK, MK, PiK, PK, GK, DK }

/// Net strength status of an Argala intervention against its paired Virodhargala.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum ArgalaStatus { Inactive, Unobstructed, Prevails, Balanced, Obstructed }

/// Ranked Chara Karaka assignment for one graha.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CharaKaraka {
    pub role: KarakaRole,
    pub graha: GrahaId,
    pub sign_index: u8,
    pub degree_in_sign: f64,
    pub effective_degree: f64,
}

/// Arudha Pada (`AL`, `A2`–`A11`, `UL`) computed with Jaimini exception rules.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArudhaPada {
    pub house_number: u8,
    pub label: String,
    pub house_sign_index: u8,
    pub lord: GrahaId,
    pub lord_sign_index: u8,
    pub sign_index: u8,
    pub is_odd_sign: bool,
    pub exception_applied: bool,
}

/// Argala vs. Virodhargala evaluation for one intervention offset from a reference house.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArgalaEntry {
    pub reference_house: u8,
    pub argala_offset: u8,
    pub argala_sign_index: u8,
    pub argala_grahas: Vec<GrahaId>,
    pub virodha_offset: u8,
    pub virodha_sign_index: u8,
    pub virodha_grahas: Vec<GrahaId>,
    pub status: ArgalaStatus,
}

/// Complete Jaimini Sutras analysis report for a chart.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JaiminiReport {
    pub scheme: KarakaScheme,
    pub karakas: Vec<CharaKaraka>,
    pub karakamsha_sign_index: u8,
    pub arudha_padas: Vec<ArudhaPada>,
    pub lagna_argala: Vec<ArgalaEntry>,
}

/// Ranks 7 or 8 Chara Karakas descending by effective degree within sign.
/// In `KarakaScheme::Eight`, Rahu uses `30.0 - degree_in_sign`.
pub fn compute_chara_karakas(grahas: &[GrahaPosition], scheme: KarakaScheme) -> Result<Vec<CharaKaraka>, DomainError> {
    let mut candidates = Vec::with_capacity(8);
    for g in grahas {
        if !g.longitude_deg.is_finite() {
            return Err(invalid_err("graha longitude must be finite", "grahas"));
        }
        if g.graha == GrahaId::Ketu || (scheme == KarakaScheme::Seven && g.graha == GrahaId::Rahu) {
            continue;
        }
        let deg = degree_in_sign(g.longitude_deg);
        let eff = if g.graha == GrahaId::Rahu { 30.0 - deg } else { deg };
        candidates.push((g.graha, g.sign_index % 12, deg, eff));
    }
    let required = match scheme { KarakaScheme::Seven => 7, KarakaScheme::Eight => 8 };
    if candidates.len() < required {
        return Err(invalid_err("insufficient grahas for selected Karaka scheme", "grahas"));
    }
    candidates.sort_by(|a, b| b.3.total_cmp(&a.3).then_with(|| graha_rank(a.0).cmp(&graha_rank(b.0))));
    let roles: &[KarakaRole] = match scheme { KarakaScheme::Seven => &SEVEN_ROLES, KarakaScheme::Eight => &EIGHT_ROLES };
    Ok(roles.iter().enumerate().map(|(i, &role)| {
        let (graha, sign_index, degree_in_sign, effective_degree) = candidates[i];
        CharaKaraka { role, graha, sign_index, degree_in_sign, effective_degree }
    }).collect())
}

/// Computes the Karakamsha sign index (`0..12`, `AK` mapped into Navamsha `D9`).
pub fn compute_karakamsha(grahas: &[GrahaPosition], scheme: KarakaScheme) -> Result<u8, DomainError> {
    let karakas = compute_chara_karakas(grahas, scheme)?;
    let ak_graha = karakas[0].graha;
    let ak_lon = grahas.iter().find(|g| g.graha == ak_graha)
        .ok_or_else(|| invalid_err("Atmakaraka graha missing", "grahas"))?.longitude_deg;
    map_varga_sign(VargaId::D9, ak_lon)
}

/// Computes Arudha Padas (`AL`, `A2`–`A11`, `UL`) applying Jaimini same/7th-sign exceptions.
///
/// Exception rule: when the projected pada lands in the 1st (`house_sign`) or 7th
/// (`house_sign + 6`) from the reference house, shift 10th from that projected sign (`+9 mod 12`).
pub fn compute_arudha_padas(asc_sign_index: u8, grahas: &[GrahaPosition]) -> Result<Vec<ArudhaPada>, DomainError> {
    if asc_sign_index >= 12 {
        return Err(invalid_err("asc_sign_index must be in 0..12", "ascSignIndex"));
    }
    let mut out = Vec::with_capacity(12);
    for h in 1..=12_u8 {
        let house_sign = (asc_sign_index + h - 1) % 12;
        let lord = sign_lord(house_sign);
        let lord_sign = grahas.iter().find(|g| g.graha == lord)
            .ok_or_else(|| invalid_err("sign lord missing from grahas", "grahas"))?.sign_index % 12;
        let dist = (i32::from(lord_sign) - i32::from(house_sign)).rem_euclid(12) as u8;
        let raw = (lord_sign + dist) % 12;
        let (sign_index, exception_applied) = if raw == house_sign || raw == (house_sign + 6) % 12 {
            ((raw + 9) % 12, true)
        } else {
            (raw, false)
        };
        out.push(ArudhaPada {
            house_number: h,
            label: pada_label(h),
            house_sign_index: house_sign,
            lord,
            lord_sign_index: lord_sign,
            sign_index,
            is_odd_sign: house_sign.is_multiple_of(2),
            exception_applied,
        });
    }
    Ok(out)
}

/// Evaluates `2nd/4th/11th` (and `5th`) Argala vs. `12th/10th/3rd` (and `8th`) Virodhargala.
pub fn compute_argala(
    asc_sign_index: u8,
    reference_house: u8,
    grahas: &[GrahaPosition],
) -> Result<Vec<ArgalaEntry>, DomainError> {
    if asc_sign_index >= 12 || !(1..=12).contains(&reference_house) {
        return Err(invalid_err("invalid sign or reference house", "referenceHouse"));
    }
    let ref_sign = (asc_sign_index + reference_house - 1) % 12;
    let mut out = Vec::with_capacity(ARGALA_PAIRS.len());
    for (arg_off, vir_off) in ARGALA_PAIRS {
        let arg_sign = (ref_sign + arg_off - 1) % 12;
        let vir_sign = (ref_sign + vir_off - 1) % 12;
        let argala_grahas = grahas_in_sign(grahas, arg_sign);
        let virodha_grahas = grahas_in_sign(grahas, vir_sign);
        let status = evaluate_argala_status(argala_grahas.len(), virodha_grahas.len());
        out.push(ArgalaEntry {
            reference_house,
            argala_offset: arg_off,
            argala_sign_index: arg_sign,
            argala_grahas,
            virodha_offset: vir_off,
            virodha_sign_index: vir_sign,
            virodha_grahas,
            status,
        });
    }
    Ok(out)
}

/// Computes a complete Jaimini report (Karakas, Karakamsha, Arudha Padas, Lagna Argala).
pub fn compute_jaimini_report(
    asc_sign_index: u8,
    grahas: &[GrahaPosition],
    scheme: KarakaScheme,
) -> Result<JaiminiReport, DomainError> {
    let karakas = compute_chara_karakas(grahas, scheme)?;
    let karakamsha_sign_index = compute_karakamsha(grahas, scheme)?;
    let arudha_padas = compute_arudha_padas(asc_sign_index, grahas)?;
    let lagna_argala = compute_argala(asc_sign_index, 1, grahas)?;
    Ok(JaiminiReport { scheme, karakas, karakamsha_sign_index, arudha_padas, lagna_argala })
}

fn grahas_in_sign(grahas: &[GrahaPosition], sign_index: u8) -> Vec<GrahaId> {
    grahas.iter().filter(|g| g.sign_index % 12 == sign_index).map(|g| g.graha).collect()
}

fn evaluate_argala_status(arg_count: usize, vir_count: usize) -> ArgalaStatus {
    if arg_count == 0 {
        ArgalaStatus::Inactive
    } else if vir_count == 0 {
        ArgalaStatus::Unobstructed
    } else if arg_count > vir_count {
        ArgalaStatus::Prevails
    } else if arg_count == vir_count {
        ArgalaStatus::Balanced
    } else {
        ArgalaStatus::Obstructed
    }
}

fn pada_label(house: u8) -> String {
    match house {
        1 => "AL".to_string(),
        12 => "UL".to_string(),
        n => format!("A{n}"),
    }
}

fn graha_rank(g: GrahaId) -> u8 {
    match g {
        GrahaId::Sun => 0, GrahaId::Moon => 1, GrahaId::Mars => 2,
        GrahaId::Mercury => 3, GrahaId::Jupiter => 4, GrahaId::Venus => 5,
        GrahaId::Saturn => 6, GrahaId::Rahu => 7, GrahaId::Ketu => 8,
    }
}

fn invalid_err(message: &'static str, field: &'static str) -> DomainError {
    DomainError { code: DomainErrorCode::InvalidInput, message: message.to_string(), field: Some(field.to_string()) }
}
