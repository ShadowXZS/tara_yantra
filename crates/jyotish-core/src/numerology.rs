//! Pure, zero-I/O Numerology & Lo Shu Grid engine (Mulank, Bhagyank, Kua,
//! Personal Y/M/D, Lo Shu 3x3 planes, Chaldean/Pythagorean name, phone & plate checks).

use crate::contracts::{DomainError, DomainErrorCode};
use serde::{Deserialize, Serialize};

/// Canonical Lo Shu `3x3` layout ordered row-by-row from top-left to bottom-right.
pub const LO_SHU_GRID: [[u8; 3]; 3] = [[4, 9, 2], [3, 5, 7], [8, 1, 6]];

const PLANE_SPECS: [(&str, &str, PlaneKind, [u8; 3]); 8] = [
    ("4-9-2", "Mental", PlaneKind::Row, [4, 9, 2]),
    ("3-5-7", "Emotional", PlaneKind::Row, [3, 5, 7]),
    ("8-1-6", "Practical", PlaneKind::Row, [8, 1, 6]),
    ("4-3-8", "Thought", PlaneKind::Column, [4, 3, 8]),
    ("9-5-1", "Will", PlaneKind::Column, [9, 5, 1]),
    ("2-7-6", "Action", PlaneKind::Column, [2, 7, 6]),
    ("4-5-6", "Will/Golden", PlaneKind::Diagonal, [4, 5, 6]),
    ("2-5-8", "Emotional/Silver", PlaneKind::Diagonal, [2, 5, 8]),
];

const ELEMENTS: [&str; 9] = ["water", "earth", "wood", "wood", "earth", "metal", "metal", "earth", "fire"];
const REMEDY_KEYS: [&str; 9] = [
    "loshu.remedy.missing_1", "loshu.remedy.missing_2", "loshu.remedy.missing_3",
    "loshu.remedy.missing_4", "loshu.remedy.missing_5", "loshu.remedy.missing_6",
    "loshu.remedy.missing_7", "loshu.remedy.missing_8", "loshu.remedy.missing_9",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Gender { Male, Female }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum NumerologySystem { Chaldean, Pythagorean }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum PlaneKind { Row, Column, Diagonal }

/// Explicit calendar date avoiding any OS clock dependency.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarDate { pub year: i32, pub month: u8, pub day: u8 }

/// Reduced numerology value retaining compound sum, single-digit root, and optional Master Number.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReducedNumber { pub compound: u32, pub root: u8, #[serde(skip_serializing_if = "Option::is_none")] pub master: Option<u8>, pub effective: u8 }

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CoreNumbersReport { pub mulank: ReducedNumber, pub bhagyank: ReducedNumber, pub kua: u8, pub personal_year: ReducedNumber, pub personal_month: ReducedNumber, pub personal_day: ReducedNumber }

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoShuPlane { pub id: String, pub label: String, pub kind: PlaneKind, pub digits: [u8; 3], pub completed: bool }

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MissingDigitHook { pub digit: u8, pub element_key: String, pub remedy_key: String }

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoShuReport { pub grid_layout: [[u8; 3]; 3], pub digit_counts: [u8; 9], pub grid_counts: [[u8; 3]; 3], pub missing_digits: Vec<MissingDigitHook>, pub planes: Vec<LoShuPlane>, pub completed_plane_ids: Vec<String> }

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextScore { pub system: NumerologySystem, pub normalized: String, pub total: ReducedNumber }

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompatibilityCheck { pub normalized: String, pub chaldean: TextScore, pub pythagorean: TextScore, pub mulank_clash: bool, pub bhagyank_clash: bool, pub has_anti_clash: bool, pub clash_reasons: Vec<String> }

/// Reduces `value` to a single-digit root (`1..=9`, or `0` for `0`), preserving `11`/`22`/`33` when requested.
pub fn reduce_number(value: u32, preserve_master: bool) -> ReducedNumber {
    let mut root_val = value;
    while root_val > 9 { root_val = digit_sum(root_val); }
    let master = if preserve_master {
        let mut m = value;
        while m > 9 && !matches!(m, 11 | 22 | 33) { m = digit_sum(m); }
        matches!(m, 11 | 22 | 33).then_some(m as u8)
    } else { None };
    let root = root_val as u8;
    ReducedNumber { compound: value, root, master, effective: master.unwrap_or(root) }
}

/// Computes classical gender-aware Kua number from calendar `birth_year`, remapping `5` (`Male -> 2`, `Female -> 8`).
pub fn compute_kua_number(birth_year: i32, gender: Gender) -> Result<u8, DomainError> {
    if !(1..=9999).contains(&birth_year) { return Err(range_err("birth year must be in 1..=9999", "birthYear")); }
    let yr = i32::from(reduce_number(birth_year as u32, false).root);
    let raw = match gender {
        Gender::Male => reduce_number((11 - yr).max(1) as u32, false).root,
        Gender::Female => reduce_number((4 + yr) as u32, false).root,
    };
    Ok(match (raw, gender) { (5, Gender::Male) => 2, (5, Gender::Female) => 8, (n, _) => n })
}

/// Computes Mulank, Bhagyank, Kua, and Personal Year/Month/Day using explicit `birth` and `target` dates.
pub fn compute_core_numbers(
    birth: CalendarDate, target: CalendarDate, gender: Gender, preserve_master: bool,
) -> Result<CoreNumbersReport, DomainError> {
    validate_date(birth, "birthDate")?;
    validate_date(target, "targetDate")?;
    let mulank = reduce_number(u32::from(birth.day), preserve_master);
    let dob_sum = digit_sum(birth.year as u32) + digit_sum(u32::from(birth.month)) + digit_sum(u32::from(birth.day));
    let bhagyank = reduce_number(dob_sum, preserve_master);
    let kua = compute_kua_number(birth.year, gender)?;
    let py_sum = digit_sum(u32::from(birth.day)) + digit_sum(u32::from(birth.month)) + digit_sum(target.year as u32);
    let personal_year = reduce_number(py_sum, preserve_master);
    let personal_month = reduce_number(u32::from(personal_year.root) + u32::from(target.month), preserve_master);
    let personal_day = reduce_number(u32::from(personal_month.root) + u32::from(target.day), preserve_master);
    Ok(CoreNumbersReport { mulank, bhagyank, kua, personal_year, personal_month, personal_day })
}

/// Plots birth-date digits `1..=9` onto the canonical Lo Shu grid with repeat counts, missing hooks, and planes.
pub fn compute_lo_shu_grid(birth: CalendarDate) -> Result<LoShuReport, DomainError> {
    validate_date(birth, "birthDate")?;
    let mut digit_counts = [0_u8; 9];
    for value in [birth.day as u32, birth.month as u32, birth.year as u32] { tally_digits(value, &mut digit_counts); }
    let grid_counts = LO_SHU_GRID.map(|row| row.map(|d| digit_counts[usize::from(d - 1)]));
    let missing_digits = (1_u8..=9)
        .filter(|&d| digit_counts[usize::from(d - 1)] == 0)
        .map(|d| MissingDigitHook { digit: d, element_key: ELEMENTS[usize::from(d - 1)].into(), remedy_key: REMEDY_KEYS[usize::from(d - 1)].into() })
        .collect();
    let planes: Vec<LoShuPlane> = PLANE_SPECS.iter().map(|&(id, label, kind, digits)| LoShuPlane {
        id: id.into(), label: label.into(), kind, digits,
        completed: digits.iter().all(|&d| digit_counts[usize::from(d - 1)] > 0),
    }).collect();
    let completed_plane_ids = planes.iter().filter(|p| p.completed).map(|p| p.id.clone()).collect();
    Ok(LoShuReport { grid_layout: LO_SHU_GRID, digit_counts, grid_counts, missing_digits, planes, completed_plane_ids })
}

/// Canonical Chaldean letter mapping (`1..=8`; zero letters map to `9`).
pub fn chaldean_value(ch: char) -> Option<u8> {
    match ch.to_ascii_uppercase() {
        'A' | 'I' | 'J' | 'Q' | 'Y' => Some(1),
        'B' | 'K' | 'R' => Some(2),
        'C' | 'G' | 'L' | 'S' => Some(3),
        'D' | 'M' | 'T' => Some(4),
        'E' | 'H' | 'N' | 'X' => Some(5),
        'U' | 'V' | 'W' => Some(6),
        'O' | 'Z' => Some(7),
        'F' | 'P' => Some(8),
        _ => None,
    }
}

/// Canonical Pythagorean letter mapping (`1..=9`).
pub fn pythagorean_value(ch: char) -> Option<u8> {
    let up = ch.to_ascii_uppercase();
    up.is_ascii_uppercase().then(|| ((up as u8 - b'A') % 9) + 1)
}

/// Returns the classical Vedic/Chaldean anti-number roots for a single-digit root (`1..=9`).
pub fn anti_numbers_for(root: u8) -> &'static [u8] {
    match root {
        1 => &[8], 2 => &[4, 8, 9], 3 => &[6], 4 => &[2, 9],
        6 => &[3], 8 => &[1, 2, 9], 9 => &[2, 4, 8], _ => &[],
    }
}

/// Scores a name or alphanumeric string using the selected numerology system, stripping separators safely.
pub fn score_name(input: &str, system: NumerologySystem, preserve_master: bool) -> Result<TextScore, DomainError> {
    score_alnum(input, system, preserve_master, "name")
}

/// Evaluates Chaldean & Pythagorean totals for a name and checks anti-number clashes against Mulank/Bhagyank.
pub fn evaluate_name_compatibility(name: &str, mulank: u8, bhagyank: u8, preserve_master: bool) -> Result<CompatibilityCheck, DomainError> {
    build_compatibility(name, mulank, bhagyank, preserve_master, "name")
}

/// Evaluates a formatted 10-digit phone number (ignoring separators) against Mulank/Bhagyank.
pub fn evaluate_phone_compatibility(phone: &str, mulank: u8, bhagyank: u8, preserve_master: bool) -> Result<CompatibilityCheck, DomainError> {
    let mut digits = String::new();
    for ch in phone.chars() {
        if ch.is_ascii_digit() { digits.push(ch); }
        else if ch.is_ascii_alphabetic() { return Err(invalid_err("phone number must contain digits only", "phone")); }
    }
    if digits.len() != 10 { return Err(invalid_err("phone number must contain exactly 10 digits", "phone")); }
    build_compatibility(&digits, mulank, bhagyank, preserve_master, "phone")
}

/// Evaluates a vehicle registration plate (e.g., `KA-01-XX-1234`), stripping non-alphanumeric separators safely.
pub fn evaluate_plate_compatibility(plate: &str, mulank: u8, bhagyank: u8, preserve_master: bool) -> Result<CompatibilityCheck, DomainError> {
    build_compatibility(plate, mulank, bhagyank, preserve_master, "plate")
}

fn score_alnum(input: &str, system: NumerologySystem, preserve_master: bool, field: &'static str) -> Result<TextScore, DomainError> {
    let (mut normalized, mut sum) = (String::new(), 0_u32);
    for ch in input.chars() {
        if ch.is_ascii_digit() { normalized.push(ch); sum += u32::from(ch as u8 - b'0'); }
        else if ch.is_ascii_alphabetic() {
            normalized.push(ch.to_ascii_uppercase());
            let val = match system { NumerologySystem::Chaldean => chaldean_value(ch), NumerologySystem::Pythagorean => pythagorean_value(ch) };
            sum += u32::from(val.unwrap_or(0));
        }
    }
    if normalized.is_empty() { return Err(invalid_err("input must contain at least one letter or digit", field)); }
    Ok(TextScore { system, normalized, total: reduce_number(sum, preserve_master) })
}

fn build_compatibility(raw: &str, mulank: u8, bhagyank: u8, preserve_master: bool, field: &'static str) -> Result<CompatibilityCheck, DomainError> {
    let (m_root, b_root) = (normalize_driver(mulank, "mulank")?, normalize_driver(bhagyank, "bhagyank")?);
    let chaldean = score_alnum(raw, NumerologySystem::Chaldean, preserve_master, field)?;
    let pythagorean = score_alnum(raw, NumerologySystem::Pythagorean, preserve_master, field)?;
    let candidate = chaldean.total.root;
    let (mulank_clash, bhagyank_clash) = (anti_numbers_for(m_root).contains(&candidate), anti_numbers_for(b_root).contains(&candidate));
    let mut clash_reasons = Vec::new();
    if mulank_clash { clash_reasons.push(format!("Chaldean root {candidate} clashes with Mulank {m_root}")); }
    if bhagyank_clash { clash_reasons.push(format!("Chaldean root {candidate} clashes with Bhagyank {b_root}")); }
    Ok(CompatibilityCheck { normalized: chaldean.normalized.clone(), chaldean, pythagorean, mulank_clash, bhagyank_clash, has_anti_clash: mulank_clash || bhagyank_clash, clash_reasons })
}

fn normalize_driver(val: u8, field: &'static str) -> Result<u8, DomainError> {
    if (1..=9).contains(&val) { Ok(val) }
    else if matches!(val, 11 | 22 | 33) { Ok(reduce_number(u32::from(val), false).root) }
    else { Err(invalid_err("driver number must be 1..=9 or master 11/22/33", field)) }
}

fn validate_date(date: CalendarDate, field: &'static str) -> Result<(), DomainError> {
    if !(1..=9999).contains(&date.year) || !(1..=12).contains(&date.month) { return Err(range_err("date year/month out of range", field)); }
    let leap = (date.year % 4 == 0 && date.year % 100 != 0) || date.year % 400 == 0;
    let max_day = match date.month { 2 if leap => 29, 2 => 28, 4 | 6 | 9 | 11 => 30, _ => 31 };
    if (1..=max_day).contains(&date.day) { Ok(()) } else { Err(range_err("date day out of range", field)) }
}

fn tally_digits(mut n: u32, counts: &mut [u8; 9]) {
    while n > 0 { let d = (n % 10) as usize; if d > 0 { counts[d - 1] = counts[d - 1].saturating_add(1); } n /= 10; }
}
fn digit_sum(mut n: u32) -> u32 { let mut s = 0; while n > 0 { s += n % 10; n /= 10; } s }
fn invalid_err(message: &'static str, field: &'static str) -> DomainError { DomainError { code: DomainErrorCode::InvalidInput, message: message.into(), field: Some(field.into()) } }
fn range_err(message: &'static str, field: &'static str) -> DomainError { DomainError { code: DomainErrorCode::OutOfRangeDate, message: message.into(), field: Some(field.into()) } }
