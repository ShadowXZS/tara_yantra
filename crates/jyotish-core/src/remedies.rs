//! Pure, zero-I/O Lagna-based remedy guardrail engine with trilingual Parihara alternatives.
//! Blocks strengthening remedies (Ratna/gemstones) on FunctionalMalefic, Maraka, Badhaka, or 6/8/12 lords.

use crate::contracts::{DomainError, DomainErrorCode, GrahaId, RemedyGuardrailClass, RemedyGuardrailEntry};
use crate::kp::sign_lord;
use serde::{Deserialize, Serialize};

const ALL_GRAHAS: [GrahaId; 9] = [
    GrahaId::Sun, GrahaId::Moon, GrahaId::Mars, GrahaId::Mercury,
    GrahaId::Jupiter, GrahaId::Venus, GrahaId::Saturn, GrahaId::Rahu, GrahaId::Ketu,
];

/// Requested remedy category evaluated by the safety guardrail.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum RemedyKind { StrengtheningRatna, Daana, NakshatraDevata, WeekdayCharity, MantraPacification }

/// Structured machine-readable reason why strengthening a graha is blocked.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum RemedyBlockReason { FunctionalMalefic, MarakaLord, BadhakaLord, DusthanaLord, NodalRisk }

/// Trilingual safe pacification / Daana option returned with every evaluation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PariharaOption {
    pub kind: RemedyKind,
    pub parihara_key: String,
    pub label_en: String,
    pub label_kn: String,
    pub label_hi: String,
}

/// Deterministic guardrail decision for one `(asc_sign_index, graha, kind)` request.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemedyEvaluation {
    pub asc_sign_index: u8,
    pub graha: GrahaId,
    pub requested_kind: RemedyKind,
    pub classification: RemedyGuardrailClass,
    pub houses_ruled: Vec<u8>,
    pub allowed: bool,
    pub block_reasons: Vec<RemedyBlockReason>,
    pub guidance: String,
    pub safe_alternatives: Vec<PariharaOption>,
}

/// Returns the Badhaka house (`11` movable, `9` fixed, `7` dual) for an Ascendant sign (`0..12`).
#[inline]
pub fn badhaka_house(asc_sign_index: u8) -> u8 {
    match asc_sign_index % 3 { 0 => 11, 1 => 9, _ => 7 }
}

/// Returns the 1-based houses ruled by `graha` for the given Ascendant sign (`0..12`).
pub fn houses_ruled_by(asc_sign_index: u8, graha: GrahaId) -> Vec<u8> {
    if matches!(graha, GrahaId::Rahu | GrahaId::Ketu) { return Vec::new(); }
    (1..=12_u8).filter(|&h| sign_lord((asc_sign_index + h - 1) % 12) == graha).collect()
}

/// Classifies one graha for a given Ascendant sign into its contract `RemedyGuardrailClass`.
pub fn classify_graha_for_lagna(asc_sign_index: u8, graha: GrahaId) -> Result<RemedyGuardrailEntry, DomainError> {
    validate_lagna(asc_sign_index)?;
    let houses = houses_ruled_by(asc_sign_index, graha);
    if matches!(graha, GrahaId::Rahu | GrahaId::Ketu) {
        return Ok(RemedyGuardrailEntry {
            graha, classification: RemedyGuardrailClass::FunctionalMalefic, houses_ruled: houses,
            notes: Some("Shadow node: pacification only; never strengthen with Ratna".into()),
        });
    }
    let bh = badhaka_house(asc_sign_index);
    let is_kendra = houses.iter().any(|h| matches!(h, 4 | 7 | 10));
    let is_trikona = houses.iter().any(|h| matches!(h, 5 | 9));
    let is_lagna = houses.contains(&1);
    let is_badhaka = houses.contains(&bh);
    let is_maraka = houses.iter().any(|h| matches!(h, 2 | 7));
    let is_dusthana = houses.iter().any(|h| matches!(h, 6 | 8 | 12));
    let (classification, notes) = if is_kendra && is_trikona {
        let note = is_badhaka.then(|| format!("Yogakaraka also ruling fixed-sign Badhaka house {bh}"));
        (RemedyGuardrailClass::Yogakaraka, note)
    } else if is_badhaka {
        (RemedyGuardrailClass::Badhaka, Some(format!("Rules Badhaka house {bh}")))
    } else if is_maraka && !is_lagna {
        (RemedyGuardrailClass::Maraka, Some("Rules Maraka house (2nd/7th)".into()))
    } else if is_dusthana && !is_lagna {
        (RemedyGuardrailClass::FunctionalMalefic, Some("Rules dusthana house (6th/8th/12th)".into()))
    } else if is_lagna || is_trikona {
        (RemedyGuardrailClass::FunctionalBenefic, None)
    } else {
        (RemedyGuardrailClass::FunctionalMalefic, Some("Neutral/malefic lordship for this Lagna".into()))
    };
    Ok(RemedyGuardrailEntry { graha, classification, houses_ruled: houses, notes })
}

/// Classifies all 9 grahas for the specified Ascendant sign (`0..12`).
pub fn classify_all_grahas(asc_sign_index: u8) -> Result<Vec<RemedyGuardrailEntry>, DomainError> {
    validate_lagna(asc_sign_index)?;
    ALL_GRAHAS.into_iter().map(|g| classify_graha_for_lagna(asc_sign_index, g)).collect()
}

/// Evaluates whether `requested_kind` is safe for `(asc_sign_index, graha)` and emits Pariharas.
pub fn evaluate_remedy(
    asc_sign_index: u8, graha: GrahaId, requested_kind: RemedyKind,
) -> Result<RemedyEvaluation, DomainError> {
    let entry = classify_graha_for_lagna(asc_sign_index, graha)?;
    let safe_alternatives = build_parihara_options(graha);
    if requested_kind != RemedyKind::StrengtheningRatna {
        return Ok(RemedyEvaluation {
            asc_sign_index, graha, requested_kind, classification: entry.classification,
            houses_ruled: entry.houses_ruled, allowed: true, block_reasons: Vec::new(),
            guidance: "Pacification/Daana remedy is safe for all Lagnas".into(), safe_alternatives,
        });
    }
    let block_reasons = collect_block_reasons(asc_sign_index, &entry);
    let allowed = block_reasons.is_empty();
    let guidance = if allowed {
        format!("{graha:?} is safe for measured strengthening under Lagna sign {asc_sign_index}")
    } else {
        format!("Blocked Ratna amplification for {graha:?}; use Daana, Nakshatra Devata, or weekday charity")
    };
    Ok(RemedyEvaluation {
        asc_sign_index, graha, requested_kind, classification: entry.classification,
        houses_ruled: entry.houses_ruled, allowed, block_reasons, guidance, safe_alternatives,
    })
}

/// Evaluates `StrengtheningRatna` safety guardrails across all 9 grahas for a Lagna.
pub fn evaluate_all_remedies(asc_sign_index: u8) -> Result<Vec<RemedyEvaluation>, DomainError> {
    validate_lagna(asc_sign_index)?;
    ALL_GRAHAS.into_iter().map(|g| evaluate_remedy(asc_sign_index, g, RemedyKind::StrengtheningRatna)).collect()
}

fn collect_block_reasons(asc: u8, entry: &RemedyGuardrailEntry) -> Vec<RemedyBlockReason> {
    let mut reasons = Vec::new();
    if matches!(entry.graha, GrahaId::Rahu | GrahaId::Ketu) { reasons.push(RemedyBlockReason::NodalRisk); }
    if entry.classification == RemedyGuardrailClass::FunctionalMalefic { reasons.push(RemedyBlockReason::FunctionalMalefic); }
    if entry.classification == RemedyGuardrailClass::Maraka || entry.houses_ruled.iter().any(|h| matches!(h, 2 | 7)) {
        reasons.push(RemedyBlockReason::MarakaLord);
    }
    if entry.classification == RemedyGuardrailClass::Badhaka || entry.houses_ruled.contains(&badhaka_house(asc)) {
        reasons.push(RemedyBlockReason::BadhakaLord);
    }
    if entry.houses_ruled.iter().any(|h| matches!(h, 6 | 8 | 12)) {
        reasons.push(RemedyBlockReason::DusthanaLord);
    }
    reasons
}

fn build_parihara_options(g: GrahaId) -> Vec<PariharaOption> {
    let (slug, daana_en, daana_kn, daana_hi, dev_en, dev_kn, dev_hi, day_en, day_kn, day_hi) = parihara_strings(g);
    vec![
        PariharaOption {
            kind: RemedyKind::Daana, parihara_key: format!("parihara.{slug}.daana"),
            label_en: daana_en.into(), label_kn: daana_kn.into(), label_hi: daana_hi.into(),
        },
        PariharaOption {
            kind: RemedyKind::NakshatraDevata, parihara_key: format!("parihara.{slug}.devata"),
            label_en: dev_en.into(), label_kn: dev_kn.into(), label_hi: dev_hi.into(),
        },
        PariharaOption {
            kind: RemedyKind::WeekdayCharity, parihara_key: format!("parihara.{slug}.weekday"),
            label_en: day_en.into(), label_kn: day_kn.into(), label_hi: day_hi.into(),
        },
    ]
}

fn parihara_strings(g: GrahaId) -> (&'static str, &'static str, &'static str, &'static str, &'static str, &'static str, &'static str, &'static str, &'static str, &'static str) {
    match g {
        GrahaId::Sun => ("sun", "Wheat & jaggery donation", "ಗೋಧಿ ಮತ್ತು ಬೆಲ್ಲ ದಾನ", "गेहूं व गुड़ दान", "Surya / Agni prayer", "ಸೂರ್ಯ / ಅಗ್ನಿ ಉಪಾಸನೆ", "सूर्य / अग्नि उपासना", "Sunday charity", "ಭಾನುವಾರ ದಾನ", "रविवार दान"),
        GrahaId::Moon => ("moon", "Rice & milk donation", "ಅಕ್ಕಿ ಮತ್ತು ಹಾಲು ದಾನ", "चावल व दूध दान", "Shiva / Parvati prayer", "ಶಿವ / ಪಾರ್ವತಿ ಉಪಾಸನೆ", "शिव / पार्वती उपासना", "Monday charity", "ಸೋಮವಾರ ದಾನ", "सोमवार दान"),
        GrahaId::Mars => ("mars", "Red lentil (masoor) donation", "ತೊಗರಿ / ಮಸೂರ್ ದಾನ", "मसूर दाल दान", "Subrahmanya / Hanuman prayer", "ಸುಬ್ರಹ್ಮಣ್ಯ / ಹನುಮಾನ್ ಉಪಾಸನೆ", "सुब्रह्मण्य / हनुमान उपासना", "Tuesday charity", "ಮಂಗಳವಾರ ದಾನ", "मंगलवार दान"),
        GrahaId::Mercury => ("mercury", "Green moong donation", "ಹೆಸರು ಕಾಳು ದಾನ", "हरी मूंग दान", "Vishnu / Narayana prayer", "ವಿಷ್ಣು / ನಾರಾಯಣ ಉಪಾಸನೆ", "विष्णु / नारायण उपासना", "Wednesday charity", "ಬುಧವಾರ ದಾನ", "बुधवार दान"),
        GrahaId::Jupiter => ("jupiter", "Chana dal & turmeric donation", "ಕಡಲೆ ಬೇಳೆ ಮತ್ತು ಅರಿಶಿನ ದಾನ", "चना दाल व हल्दी दान", "Dakshinamurthy / Guru prayer", "ದಕ್ಷಿಣಾಮೂರ್ತಿ / ಗುರು ಉಪಾಸನೆ", "दक्षिणामूर्ति / गुरु उपासना", "Thursday charity", "ಗುರುವಾರ ದಾನ", "गुरुवार दान"),
        GrahaId::Venus => ("venus", "White grain & curd donation", "ಬಿಳಿ ಧಾನ್ಯ ಮತ್ತು ಮೊಸರು ದಾನ", "सफेद अन्न व दही दान", "Lakshmi / Devi prayer", "ಲಕ್ಷ್ಮಿ / ದೇವಿ ಉಪಾಸನೆ", "लक्ष्मी / देवी उपासना", "Friday charity", "ಶುಕ್ರವಾರ ದಾನ", "शुक्रवार दान"),
        GrahaId::Saturn => ("saturn", "Black sesame & oil donation", "ಕಪ್ಪು ಎಳ್ಳು ಮತ್ತು ಎಣ್ಣೆ ದಾನ", "काला तिल व तेल दान", "Shani / Hanuman prayer", "ಶನಿ / ಹನುಮಾನ್ ಉಪಾಸನೆ", "शनि / हनुमान उपासना", "Saturday charity", "ಶನಿವಾರ ದಾನ", "शनिवार दान"),
        GrahaId::Rahu => ("rahu", "Urad dal & blanket donation", "ಉದ್ದಿನ ಬೇಳೆ ಮತ್ತು ಕಂಬಳಿ ದಾನ", "उड़द दाल व कंबल दान", "Durga / Saraswati prayer", "ದುರ್ಗಾ / ಸರಸ್ವತಿ ಉಪಾಸನೆ", "दुर्गा / सरस्वती उपासना", "Saturday dusk charity", "ಶನಿವಾರ ಸಂಜೆ ದಾನ", "शनिवार संध्या दान"),
        GrahaId::Ketu => ("ketu", "Horse gram & multi-grain donation", "ಹುರುಳಿ ಮತ್ತು ನವಧಾನ್ಯ ದಾನ", "कुलथी व सप्तधान्य दान", "Ganesha / Chamundi prayer", "ಗಣೇಶ / ಚಾಮುಂಡಿ ಉಪಾಸನೆ", "गणेश / चामुंडी उपासना", "Tuesday dawn charity", "ಮಂಗಳವಾರ ಪ್ರಾತಃ ದಾನ", "मंगलवार प्रातः दान"),
    }
}

fn validate_lagna(asc_sign_index: u8) -> Result<(), DomainError> {
    if asc_sign_index < 12 { Ok(()) } else {
        Err(DomainError {
            code: DomainErrorCode::InvalidInput,
            message: "asc_sign_index must be in 0..12".into(),
            field: Some("ascSignIndex".into()),
        })
    }
}
