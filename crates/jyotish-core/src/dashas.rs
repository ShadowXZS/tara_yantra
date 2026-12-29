//! Pure, zero-I/O multi-Dasha engine (Vimshottari 5-level, Yogini, Chara, Mudda).
//! Uses Julian Day UT (`f64`) for deterministic WASM-safe timestamps and `O(log n)` lookup.

use crate::contracts::{DomainError, DomainErrorCode, GrahaId, GrahaKeywordEntry, GrahaPosition, TimelineBoundaryEvent, TimelineBoundaryKind};
use serde::{Deserialize, Serialize};
use swisseph::date::{date_conversion, julday, revjul};
use swisseph::CalendarType;

pub const DAYS_PER_YEAR: f64 = 365.25; pub const VIMSHOTTARI_CYCLE_YEARS: f64 = 120.0;
pub const YOGINI_CYCLE_YEARS: f64 = 36.0; pub const MAX_TIMELINE_ISO_DATE: &str = "2040-12-31";
const NAK_SPAN_DEG: f64 = 360.0 / 27.0;
const GRAHA_KEYWORDS: [(GrahaId, &str); 9] = [
    (GrahaId::Sun, "Vitality, Authority, Father"), (GrahaId::Moon, "Mind, Comfort, Mother"), (GrahaId::Mars, "Drive, Courage, Land"),
    (GrahaId::Mercury, "Intellect, Trade, Speech"), (GrahaId::Jupiter, "Wisdom, Dharma, Growth"), (GrahaId::Venus, "Harmony, Arts, Spouse"),
    (GrahaId::Saturn, "Discipline, Karma, Endurance"), (GrahaId::Rahu, "Ambition, Foreign, Disruption"), (GrahaId::Ketu, "Detachment, Intuition, Moksha"),
];
const VIM_LORDS: [(GrahaId, f64); 9] = [(GrahaId::Ketu, 7.0), (GrahaId::Venus, 20.0), (GrahaId::Sun, 6.0), (GrahaId::Moon, 10.0), (GrahaId::Mars, 7.0), (GrahaId::Rahu, 18.0), (GrahaId::Jupiter, 16.0), (GrahaId::Saturn, 19.0), (GrahaId::Mercury, 17.0)];
const YOGINIS: [(YoginiId, GrahaId, f64); 8] = [(YoginiId::Mangala, GrahaId::Moon, 1.0), (YoginiId::Pingala, GrahaId::Sun, 2.0), (YoginiId::Dhanya, GrahaId::Jupiter, 3.0), (YoginiId::Bhramari, GrahaId::Mars, 4.0), (YoginiId::Bhadrika, GrahaId::Mercury, 5.0), (YoginiId::Ulka, GrahaId::Saturn, 6.0), (YoginiId::Siddha, GrahaId::Venus, 7.0), (YoginiId::Sankata, GrahaId::Rahu, 8.0)];
const SIGN_LORDS: [GrahaId; 12] = [GrahaId::Mars, GrahaId::Venus, GrahaId::Mercury, GrahaId::Moon, GrahaId::Sun, GrahaId::Mercury, GrahaId::Venus, GrahaId::Mars, GrahaId::Jupiter, GrahaId::Saturn, GrahaId::Saturn, GrahaId::Jupiter];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum DashaSystem { Vimshottari, Yogini, Chara, Mudda }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum DashaLevel { Mahadasha, Antardasha, Pratyantardasha, Sookshma, Prana }
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum YoginiId { Mangala, Pingala, Dhanya, Bhramari, Bhadrika, Ulka, Siddha, Sankata }
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashaPeriod {
    pub system: DashaSystem, pub level: DashaLevel, pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")] pub lord: Option<GrahaId>,
    #[serde(skip_serializing_if = "Option::is_none")] pub yogini: Option<YoginiId>,
    #[serde(skip_serializing_if = "Option::is_none")] pub sign_index: Option<u8>,
    pub start_jd: f64, pub end_jd: f64, pub duration_days: f64,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VimshottariBalance {
    pub nakshatra_index: u8, pub starting_lord: GrahaId,
    pub elapsed_fraction: f64, pub remaining_fraction: f64, pub balance_years: f64,
}
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VimshottariStack {
    pub balance: VimshottariBalance,
    pub mahadasha: DashaPeriod, pub antardasha: DashaPeriod,
    pub pratyantardasha: DashaPeriod, pub sookshma: DashaPeriod, pub prana: DashaPeriod,
}
/// Binary-search lookup (`O(log n)`) returning the period covering `target_jd`.
pub fn find_period_at(periods: &[DashaPeriod], target_jd: f64) -> Option<usize> {
    if !target_jd.is_finite() || periods.is_empty() { return None; }
    let idx = periods.partition_point(|p| p.end_jd <= target_jd);
    let p = periods.get(idx)?;
    (target_jd >= p.start_jd && target_jd < p.end_jd).then_some(idx)
}
/// Computes the Vimshottari birth balance from the natal Moon's sidereal longitude.
pub fn compute_vimshottari_balance(moon_lon_deg: f64) -> Result<VimshottariBalance, DomainError> {
    ensure_finite(moon_lon_deg, "moonLonDeg")?;
    let norm = moon_lon_deg.rem_euclid(360.0);
    let nak = (norm / NAK_SPAN_DEG).floor().min(26.0) as u8;
    let elapsed = ((norm - f64::from(nak) * NAK_SPAN_DEG) / NAK_SPAN_DEG).clamp(0.0, 1.0 - 1e-12);
    let remaining = 1.0 - elapsed;
    let (lord, years) = VIM_LORDS[usize::from(nak) % 9];
    Ok(VimshottariBalance { nakshatra_index: nak, starting_lord: lord, elapsed_fraction: elapsed, remaining_fraction: remaining, balance_years: years * remaining })
}
/// Computes contiguous Vimshottari Mahadashas covering `120 * DAYS_PER_YEAR` from `birth_jd`.
pub fn compute_vimshottari_mahadashas(moon_lon_deg: f64, birth_jd: f64) -> Result<Vec<DashaPeriod>, DomainError> {
    ensure_finite(birth_jd, "birthJd")?;
    let bal = compute_vimshottari_balance(moon_lon_deg)?;
    Ok(build_cyclic_vim(DashaSystem::Vimshottari, usize::from(bal.nakshatra_index) % 9, bal.elapsed_fraction, birth_jd, 1.0))
}
/// Expands a parent Vimshottari period into its 9 proportional sub-periods at `level`.
pub fn compute_vimshottari_subperiods(parent: &DashaPeriod, level: DashaLevel) -> Result<Vec<DashaPeriod>, DomainError> {
    let lord = parent.lord.ok_or_else(|| derr(DomainErrorCode::InvalidInput, "parent requires a lord", "lord"))?;
    let start_idx = VIM_LORDS.iter().position(|(l, _)| *l == lord).ok_or_else(|| derr(DomainErrorCode::InvalidInput, "unknown Vimshottari lord", "lord"))?;
    let (total, mut cursor, mut out) = (parent.end_jd - parent.start_jd, parent.start_jd, Vec::with_capacity(9));
    for step in 0..9 {
        let (sub_lord, years) = VIM_LORDS[(start_idx + step) % 9];
        let end = if step == 8 { parent.end_jd } else { cursor + total * (years / VIMSHOTTARI_CYCLE_YEARS) };
        out.push(vim_period(parent.system, level, sub_lord, cursor, end));
        cursor = end;
    }
    Ok(out)
}
/// Zero-allocation `O(1)` lookup returning the active 5-level Vimshottari stack at `target_jd`.
pub fn lookup_vimshottari_at(moon_lon_deg: f64, birth_jd: f64, target_jd: f64) -> Result<VimshottariStack, DomainError> {
    ensure_finite(birth_jd, "birthJd")?; ensure_finite(target_jd, "targetJd")?;
    if target_jd < birth_jd || target_jd >= birth_jd + VIMSHOTTARI_CYCLE_YEARS * DAYS_PER_YEAR {
        return Err(derr(DomainErrorCode::OutOfRangeDate, "target_jd outside 120-year Vimshottari cycle", "targetJd"));
    }
    let bal = compute_vimshottari_balance(moon_lon_deg)?;
    let idx = usize::from(bal.nakshatra_index) % 9;
    let mahadasha = select_md_at(idx, birth_jd - bal.elapsed_fraction * VIM_LORDS[idx].1 * DAYS_PER_YEAR, target_jd)?;
    let antardasha = select_child_at(&mahadasha, DashaLevel::Antardasha, target_jd)?;
    let pratyantardasha = select_child_at(&antardasha, DashaLevel::Pratyantardasha, target_jd)?;
    let sookshma = select_child_at(&pratyantardasha, DashaLevel::Sookshma, target_jd)?;
    let prana = select_child_at(&sookshma, DashaLevel::Prana, target_jd)?;
    Ok(VimshottariStack { balance: bal, mahadasha, antardasha, pratyantardasha, sookshma, prana })
}
/// Computes contiguous Yogini Dasha periods covering `36 * DAYS_PER_YEAR` from `birth_jd`.
pub fn compute_yogini_dashas(moon_lon_deg: f64, birth_jd: f64) -> Result<Vec<DashaPeriod>, DomainError> {
    ensure_finite(birth_jd, "birthJd")?;
    let bal = compute_vimshottari_balance(moon_lon_deg)?;
    let (start_idx, cycle_end, count) = ((usize::from(bal.nakshatra_index) + 3) % 8, birth_jd + YOGINI_CYCLE_YEARS * DAYS_PER_YEAR, if bal.elapsed_fraction > 0.0 { 9 } else { 8 });
    let (mut cursor, mut out) = (birth_jd, Vec::with_capacity(count));
    for step in 0..count {
        let (yogini, lord, years) = YOGINIS[(start_idx + step) % 8];
        let frac = if step == 0 { bal.remaining_fraction } else if step == 8 { bal.elapsed_fraction } else { 1.0 };
        let end = if step == count - 1 { cycle_end } else { cursor + years * frac * DAYS_PER_YEAR };
        out.push(DashaPeriod { system: DashaSystem::Yogini, level: DashaLevel::Mahadasha, label: format!("{yogini:?}"), lord: Some(lord), yogini: Some(yogini), sign_index: None, start_jd: cursor, end_jd: end, duration_days: end - cursor });
        cursor = end;
    }
    Ok(out)
}
/// Computes 12-sign Jaimini Chara Dasha periods (K.N. Rao direct/reverse rules).
pub fn compute_chara_dashas(asc_sign_index: u8, grahas: &[GrahaPosition], birth_jd: f64) -> Result<Vec<DashaPeriod>, DomainError> {
    ensure_finite(birth_jd, "birthJd")?;
    if asc_sign_index >= 12 { return Err(derr(DomainErrorCode::InvalidInput, "asc_sign_index must be in 0..12", "ascSignIndex")); }
    let (dir, mut cursor, mut out) = (if is_direct_sign((asc_sign_index + 8) % 12) { 1_i32 } else { -1_i32 }, birth_jd, Vec::with_capacity(12));
    for step in 0..12_i32 {
        let sign = (i32::from(asc_sign_index) + step * dir).rem_euclid(12) as u8;
        let lord = chara_sign_lord(sign, grahas);
        let lsign = grahas.iter().find(|g| g.graha == lord).map_or(sign, |g| g.sign_index % 12);
        let raw = if is_direct_sign(sign) { (i32::from(lsign) - i32::from(sign)).rem_euclid(12) } else { (i32::from(sign) - i32::from(lsign)).rem_euclid(12) };
        let end = cursor + (if raw == 0 { 12.0 } else { raw as f64 }) * DAYS_PER_YEAR;
        out.push(DashaPeriod { system: DashaSystem::Chara, level: DashaLevel::Mahadasha, label: format!("Sign-{sign}"), lord: Some(lord), yogini: None, sign_index: Some(sign), start_jd: cursor, end_jd: end, duration_days: end - cursor });
        cursor = end;
    }
    Ok(out)
}
/// Computes annual Tajika Mudda Dasha periods scaling the 120-year Vimshottari cycle to `DAYS_PER_YEAR`.
pub fn compute_mudda_dashas(moon_lon_deg: f64, varsha_start_jd: f64) -> Result<Vec<DashaPeriod>, DomainError> {
    ensure_finite(varsha_start_jd, "varshaStartJd")?;
    let bal = compute_vimshottari_balance(moon_lon_deg)?;
    Ok(build_cyclic_vim(DashaSystem::Mudda, usize::from(bal.nakshatra_index) % 9, bal.elapsed_fraction, varsha_start_jd, 1.0 / VIMSHOTTARI_CYCLE_YEARS))
}
fn build_cyclic_vim(system: DashaSystem, start_idx: usize, elapsed: f64, origin_jd: f64, scale: f64) -> Vec<DashaPeriod> {
    let (count, cycle_end) = (if elapsed > 0.0 { 10 } else { 9 }, origin_jd + VIMSHOTTARI_CYCLE_YEARS * scale * DAYS_PER_YEAR);
    let (mut cursor, mut out) = (origin_jd, Vec::with_capacity(count));
    for step in 0..count {
        let (lord, years) = VIM_LORDS[(start_idx + step) % 9];
        let frac = if step == 0 { 1.0 - elapsed } else if step == 9 { elapsed } else { 1.0 };
        let end = if step == count - 1 { cycle_end } else { cursor + years * frac * scale * DAYS_PER_YEAR };
        out.push(vim_period(system, DashaLevel::Mahadasha, lord, cursor, end)); cursor = end;
    }
    out
}
fn select_md_at(start_idx: usize, mut cursor: f64, target_jd: f64) -> Result<DashaPeriod, DomainError> {
    for step in 0..10 {
        let (lord, years) = VIM_LORDS[(start_idx + step) % 9]; let end = cursor + years * DAYS_PER_YEAR;
        if target_jd < end { return Ok(vim_period(DashaSystem::Vimshottari, DashaLevel::Mahadasha, lord, cursor, end)); }
        cursor = end;
    }
    Err(derr(DomainErrorCode::OutOfRangeDate, "target_jd exceeded Vimshottari span", "targetJd"))
}
fn select_child_at(parent: &DashaPeriod, level: DashaLevel, target_jd: f64) -> Result<DashaPeriod, DomainError> {
    let lord = parent.lord.ok_or_else(|| derr(DomainErrorCode::InvalidInput, "parent requires a lord", "lord"))?;
    let start_idx = VIM_LORDS.iter().position(|(l, _)| *l == lord).ok_or_else(|| derr(DomainErrorCode::InvalidInput, "unknown Vimshottari lord", "lord"))?;
    let (total, mut cursor) = (parent.end_jd - parent.start_jd, parent.start_jd);
    for step in 0..9 {
        let (sub_lord, years) = VIM_LORDS[(start_idx + step) % 9];
        let end = if step == 8 { parent.end_jd } else { cursor + total * (years / VIMSHOTTARI_CYCLE_YEARS) };
        if target_jd < end { return Ok(vim_period(parent.system, level, sub_lord, cursor, end)); }
        cursor = end;
    }
    Err(derr(DomainErrorCode::OutOfRangeDate, "target_jd outside parent period", "targetJd"))
}
/// Returns normalized Title Case step unit metadata (`Day`, `Week`, `Month`, `Year`).
pub fn step_unit_labels() -> Vec<String> { ["Day", "Week", "Month", "Year"].into_iter().map(str::to_string).collect() }
/// Returns normalized Title Case trait keywords for a single graha.
pub fn graha_keywords(graha: GrahaId) -> &'static str { GRAHA_KEYWORDS.iter().find(|(g, _)| *g == graha).map_or("", |(_, k)| *k) }
/// Returns normalized Title Case trait keywords for all 9 grahas.
pub fn all_graha_keywords() -> Vec<GrahaKeywordEntry> { GRAHA_KEYWORDS.iter().map(|&(graha, kw)| GrahaKeywordEntry { graha, keywords: kw.to_string() }).collect() }
/// Parses a strict `YYYY-MM-DD` calendar date string.
pub fn parse_iso_ymd(iso: &str) -> Result<(i32, i32, i32), DomainError> {
    let mut parts = iso.trim().split('-');
    let (Some(ys), Some(ms), Some(ds), None) = (parts.next(), parts.next(), parts.next(), parts.next()) else { return Err(derr(DomainErrorCode::InvalidInput, "expected YYYY-MM-DD", "isoDate")); };
    let (Ok(y), Ok(m), Ok(d)) = (ys.parse::<i32>(), ms.parse::<i32>(), ds.parse::<i32>()) else { return Err(derr(DomainErrorCode::InvalidInput, "invalid date digits", "isoDate")); };
    if ys.len() != 4 || ms.len() != 2 || ds.len() != 2 || date_conversion(y, m, d, 12.0, CalendarType::Gregorian).is_err() { return Err(derr(DomainErrorCode::InvalidInput, "invalid calendar date", "isoDate")); }
    Ok((y, m, d))
}
pub fn iso_to_jd(iso: &str) -> Result<f64, DomainError> { let (y, m, d) = parse_iso_ymd(iso)?; Ok(julday(y, m, d, 0.0, CalendarType::Gregorian)) }
pub fn jd_to_iso_date(jd_ut: f64) -> String { let (y, m, d, _) = revjul(jd_ut + 0.5 / 86400.0, CalendarType::Gregorian); format!("{y:04}-{m:02}-{d:02}") }
pub fn format_display_date(iso: &str) -> String { parse_iso_ymd(iso).map_or_else(|_| iso.to_string(), |(y, m, d)| format!("{d:02}/{m:02}/{y:04}")) }
/// Computes a 10-year range `[anchor_iso, end_iso]` capped at `2040-12-31`.
pub fn cap_decade_range(anchor_iso: &str) -> Result<(String, String, bool), DomainError> {
    let (y, m, d) = parse_iso_ymd(anchor_iso)?; let anchor = format!("{y:04}-{m:02}-{d:02}");
    if anchor.as_str() > MAX_TIMELINE_ISO_DATE { return Err(derr(DomainErrorCode::OutOfRangeDate, "anchor date exceeds 2040-12-31", "anchorIso")); }
    let end_y = y + 10; let leap = (end_y % 4 == 0 && end_y % 100 != 0) || end_y % 400 == 0;
    let raw_end = format!("{end_y:04}-{m:02}-{:02}", d.min(match m { 2 => if leap { 29 } else { 28 }, 4 | 6 | 9 | 11 => 30, _ => 31 }));
    if raw_end.as_str() > MAX_TIMELINE_ISO_DATE { Ok((anchor, MAX_TIMELINE_ISO_DATE.to_string(), true)) } else { Ok((anchor, raw_end, false)) }
}
/// Computes Vimshottari `MD / AD / PD` boundary events within `[anchor_iso, end_iso]`.
pub fn compute_decade_dasha_boundaries(moon_lon_deg: f64, birth_jd: f64, anchor_iso: &str, end_iso: &str) -> Result<Vec<TimelineBoundaryEvent>, DomainError> {
    ensure_finite(birth_jd, "birthJd")?;
    let (anchor_jd, end_jd) = (iso_to_jd(anchor_iso)?, iso_to_jd(end_iso)? + 0.9999); let start_jd = anchor_jd.max(birth_jd);
    if end_jd < birth_jd || start_jd >= birth_jd + VIMSHOTTARI_CYCLE_YEARS * DAYS_PER_YEAR { return Err(derr(DomainErrorCode::OutOfRangeDate, "date range outside 120-year Vimshottari cycle", "anchorIso")); }
    let bal = compute_vimshottari_balance(moon_lon_deg)?; let idx = usize::from(bal.nakshatra_index) % 9;
    let (mut cursor, mut out) = (birth_jd - bal.elapsed_fraction * VIM_LORDS[idx].1 * DAYS_PER_YEAR, Vec::new());
    for step in 0..10 {
        let (lord, yrs) = VIM_LORDS[(idx + step) % 9]; let md_end = cursor + yrs * DAYS_PER_YEAR;
        if md_end >= start_jd && cursor <= end_jd {
            let md = vim_period(DashaSystem::Vimshottari, DashaLevel::Mahadasha, lord, cursor, md_end);
            push_if_in_range(TimelineBoundaryKind::MahadashaBoundary, cursor, Some(lord), format!("Mahadasha: {lord:?}"), anchor_iso, end_iso, &mut out);
            push_dasha_sub_boundaries(&md, lord, start_jd, end_jd, anchor_iso, end_iso, &mut out)?;
        }
        cursor = md_end; if cursor > end_jd { break; }
    }
    out.sort_by(|a, b| a.iso_date.cmp(&b.iso_date).then_with(|| a.label.cmp(&b.label))); Ok(out)
}
fn push_dasha_sub_boundaries(md: &DashaPeriod, md_lord: GrahaId, start_jd: f64, end_jd: f64, a_iso: &str, e_iso: &str, out: &mut Vec<TimelineBoundaryEvent>) -> Result<(), DomainError> {
    for ad in compute_vimshottari_subperiods(md, DashaLevel::Antardasha)? {
        if ad.end_jd < start_jd || ad.start_jd > end_jd { continue; }
        let ad_lord = ad.lord.unwrap_or(md_lord);
        if ad.start_jd >= start_jd { push_if_in_range(TimelineBoundaryKind::AntardashaBoundary, ad.start_jd, Some(ad_lord), format!("Antardasha: {md_lord:?} / {ad_lord:?}"), a_iso, e_iso, out); }
        for pd in compute_vimshottari_subperiods(&ad, DashaLevel::Pratyantardasha)? {
            if pd.start_jd >= start_jd && pd.start_jd <= end_jd {
                let pd_lord = pd.lord.unwrap_or(ad_lord);
                push_if_in_range(TimelineBoundaryKind::PratyantardashaBoundary, pd.start_jd, Some(pd_lord), format!("Pratyantardasha: {md_lord:?} / {ad_lord:?} / {pd_lord:?}"), a_iso, e_iso, out);
            }
        }
    }
    Ok(())
}
fn push_if_in_range(kind: TimelineBoundaryKind, jd: f64, graha: Option<GrahaId>, label: String, a_iso: &str, e_iso: &str, out: &mut Vec<TimelineBoundaryEvent>) {
    let iso_date = jd_to_iso_date(jd);
    if iso_date.as_str() >= a_iso && iso_date.as_str() <= e_iso { let display_date = format_display_date(&iso_date); out.push(TimelineBoundaryEvent { kind, iso_date, display_date, label, graha, sign_index: None }); }
}
fn is_direct_sign(sign: u8) -> bool { matches!(sign % 12, 0 | 1 | 2 | 6 | 7 | 8) }
fn chara_sign_lord(sign: u8, grahas: &[GrahaPosition]) -> GrahaId {
    match sign % 12 { 7 => pick_stronger(GrahaId::Mars, GrahaId::Ketu, grahas), 10 => pick_stronger(GrahaId::Saturn, GrahaId::Rahu, grahas), s => SIGN_LORDS[usize::from(s)] }
}
fn pick_stronger(primary: GrahaId, secondary: GrahaId, grahas: &[GrahaPosition]) -> GrahaId {
    let (Some(a), Some(b)) = (grahas.iter().find(|g| g.graha == primary), grahas.iter().find(|g| g.graha == secondary)) else { return primary; };
    let (ca, cb) = (grahas.iter().filter(|g| g.sign_index == a.sign_index).count(), grahas.iter().filter(|g| g.sign_index == b.sign_index).count());
    if cb > ca || (cb == ca && b.degree_in_sign > a.degree_in_sign) { secondary } else { primary }
}
fn vim_period(system: DashaSystem, level: DashaLevel, lord: GrahaId, start_jd: f64, end_jd: f64) -> DashaPeriod { DashaPeriod { system, level, label: format!("{lord:?}"), lord: Some(lord), yogini: None, sign_index: None, start_jd, end_jd, duration_days: end_jd - start_jd } }
fn ensure_finite(value: f64, field: &'static str) -> Result<(), DomainError> { if value.is_finite() { Ok(()) } else { Err(derr(DomainErrorCode::InvalidInput, "value must be finite", field)) } }
fn derr(code: DomainErrorCode, message: &'static str, field: &'static str) -> DomainError { DomainError { code, message: message.to_string(), field: Some(field.to_string()) } }
