//! Kalachakra (Savya/Apasavya) and Sudarshana Chakra Dasha calculators.

use crate::contracts::{
    ChartOutput, DashaCategory, DashaMeta, DomainError, GrahaId, MultiDashaSystemId,
    UnifiedDashaLevel, UnifiedDashaPeriod,
};
use crate::dasha_engine::{make_period, moon_longitude, DashaCalculator};
use crate::dashas::DAYS_PER_YEAR;
use crate::houses::sign_index;

const PADA_SPAN_DEG: f64 = 360.0 / 108.0;
const KALA_SIGN_YEARS: [f64; 12] = [7.0, 16.0, 9.0, 21.0, 5.0, 9.0, 16.0, 7.0, 10.0, 4.0, 4.0, 10.0];
const SIGN_LORDS: [GrahaId; 12] = [
    GrahaId::Mars, GrahaId::Venus, GrahaId::Mercury, GrahaId::Moon, GrahaId::Sun, GrahaId::Mercury,
    GrahaId::Venus, GrahaId::Mars, GrahaId::Jupiter, GrahaId::Saturn, GrahaId::Saturn, GrahaId::Jupiter,
];

// Classical BPHS Savya (direct) 9-sign sequences: 3 positions x 4 padas.
const SAVYA_SEQS: [[u8; 9]; 12] = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8],    [9, 10, 11, 7, 6, 5, 3, 4, 2],  [1, 0, 11, 10, 9, 8, 0, 1, 2],
    [3, 4, 5, 6, 7, 8, 9, 10, 11],  [7, 6, 5, 3, 4, 2, 1, 0, 11],   [10, 9, 8, 0, 1, 2, 3, 4, 5],
    [6, 7, 8, 9, 10, 11, 7, 6, 5],  [3, 4, 2, 1, 0, 11, 10, 9, 8],  [0, 1, 2, 3, 4, 5, 6, 7, 8],
    [9, 10, 11, 7, 6, 5, 3, 4, 2],  [1, 0, 11, 10, 9, 8, 0, 1, 2],  [3, 4, 5, 6, 7, 8, 9, 10, 11],
];
// Classical BPHS Apasavya (reverse) 9-sign sequences: 3 positions x 4 padas.
const APASAVYA_SEQS: [[u8; 9]; 12] = [
    [8, 7, 6, 5, 4, 3, 2, 1, 0],    [11, 10, 9, 8, 7, 6, 5, 4, 3],  [2, 1, 0, 11, 10, 9, 8, 7, 6],
    [11, 10, 9, 2, 1, 0, 5, 4, 3],  [8, 7, 6, 11, 10, 9, 2, 1, 0],  [5, 4, 3, 8, 7, 6, 11, 10, 9],
    [7, 6, 5, 3, 4, 2, 1, 0, 11],   [10, 9, 8, 7, 6, 5, 3, 4, 2],   [1, 0, 11, 10, 9, 8, 0, 1, 2],
    [5, 4, 3, 2, 1, 0, 11, 10, 9],  [8, 7, 6, 5, 4, 3, 2, 1, 0],    [11, 10, 9, 8, 7, 6, 5, 4, 3],
];

/// Calculator handling Kalachakra (Savya/Apasavya) and Sudarshana Chakra Dasha.
pub struct SpecialCalculator {
    pub system: MultiDashaSystemId,
}

impl DashaCalculator for SpecialCalculator {
    fn system_id(&self) -> MultiDashaSystemId { self.system }
    fn category(&self) -> DashaCategory { DashaCategory::KalachakraSpecial }
    fn cycle_years(&self) -> f64 {
        if self.system == MultiDashaSystemId::SudarshanaChakra { 120.0 } else { 100.0 }
    }
    fn max_depth(&self) -> u8 { 3 }

    fn compute_mahadashas(
        &self,
        chart: &ChartOutput,
    ) -> Result<(DashaMeta, Vec<UnifiedDashaPeriod>), DomainError> {
        if self.system == MultiDashaSystemId::SudarshanaChakra {
            return compute_sudarshana(chart);
        }
        compute_kalachakra(chart)
    }

    fn compute_subperiods(
        &self,
        parent: &UnifiedDashaPeriod,
        level: UnifiedDashaLevel,
        chart: &ChartOutput,
    ) -> Result<Vec<UnifiedDashaPeriod>, DomainError> {
        if self.system == MultiDashaSystemId::SudarshanaChakra {
            return sudarshana_subs(parent, level, chart);
        }
        kalachakra_subs(parent, level)
    }
}

fn compute_kalachakra(chart: &ChartOutput) -> Result<(DashaMeta, Vec<UnifiedDashaPeriod>), DomainError> {
    let moon_lon = moon_longitude(chart)?;
    let total_pada = (moon_lon / PADA_SPAN_DEG).floor().min(107.0) as usize;
    let (nak, pada) = (total_pada / 4, total_pada % 4);
    let elapsed = ((moon_lon - total_pada as f64 * PADA_SPAN_DEG) / PADA_SPAN_DEG).clamp(0.0, 1.0 - 1e-12);
    let is_savya = (nak % 6) < 3;
    let seq_idx = ((nak % 3) * 4 + pada) % 12;
    let seq = if is_savya { SAVYA_SEQS[seq_idx] } else { APASAVYA_SEQS[seq_idx] };
    let cycle_years: f64 = seq.iter().map(|&s| KALA_SIGN_YEARS[usize::from(s)]).sum();
    let (deha, jeeva) = if is_savya { (seq[0], seq[8]) } else { (seq[8], seq[0]) };
    let periods = build_kala_periods(seq, elapsed, cycle_years, chart.julian_day_ut);
    let meta = DashaMeta {
        system: MultiDashaSystemId::Kalachakra,
        category: DashaCategory::KalachakraSpecial,
        cycle_years,
        max_depth: 3,
        kala_mode: Some((if is_savya { "Savya" } else { "Apasavya" }).to_string()),
        deha_sign_index: Some(deha),
        jeeva_sign_index: Some(jeeva),
        starting_identifier: format!("Sign-{}", seq[0]),
        balance_years: Some(cycle_years * (1.0 - elapsed)),
    };
    Ok((meta, periods))
}

fn build_kala_periods(seq: [u8; 9], elapsed: f64, cycle_years: f64, birth_jd: f64) -> Vec<UnifiedDashaPeriod> {
    let mut cursor = birth_jd;
    let mut skip = elapsed * cycle_years;
    let mut out = Vec::with_capacity(18);
    // Emit two contiguous 9-sign passes minus birth elapsed balance for full lifetime coverage.
    for pass in 0..2 {
        for &sign in &seq {
            let mut years = KALA_SIGN_YEARS[usize::from(sign)];
            if pass == 0 && skip >= years {
                skip -= years;
                continue;
            }
            if pass == 0 && skip > 0.0 {
                years -= skip;
                skip = 0.0;
            }
            let end = cursor + years * DAYS_PER_YEAR;
            let id = format!("Sign-{sign}");
            out.push(make_period(
                MultiDashaSystemId::Kalachakra, DashaCategory::KalachakraSpecial,
                UnifiedDashaLevel::Mahadasha, id.clone(), id, Some(SIGN_LORDS[usize::from(sign)]),
                Some(sign), cursor, end,
            ));
            cursor = end;
        }
    }
    out
}

fn kalachakra_subs(
    parent: &UnifiedDashaPeriod,
    level: UnifiedDashaLevel,
) -> Result<Vec<UnifiedDashaPeriod>, DomainError> {
    let base_sign = parent.sign_index.unwrap_or(0) % 12;
    let total = parent.end_jd - parent.start_jd;
    let sum_years: f64 = KALA_SIGN_YEARS.iter().sum();
    let (mut cursor, mut out) = (parent.start_jd, Vec::with_capacity(9));
    for step in 0..9 {
        let sign = (base_sign + step as u8) % 12;
        let weight = KALA_SIGN_YEARS[usize::from(sign)] / sum_years;
        let end = if step == 8 { parent.end_jd } else { cursor + total * weight };
        let id = format!("Sign-{sign}");
        out.push(make_period(
            MultiDashaSystemId::Kalachakra, DashaCategory::KalachakraSpecial, level,
            id.clone(), id, Some(SIGN_LORDS[usize::from(sign)]), Some(sign), cursor, end,
        ));
        cursor = end;
    }
    Ok(out)
}

fn compute_sudarshana(chart: &ChartOutput) -> Result<(DashaMeta, Vec<UnifiedDashaPeriod>), DomainError> {
    let asc = sign_index(chart.ascendant_deg);
    let moon_s = sign_index(moon_longitude(chart)?);
    let sun_s = chart.grahas.iter().find(|g| g.graha == GrahaId::Sun).map_or(asc, |g| g.sign_index % 12);
    let (mut cursor, mut out) = (chart.julian_day_ut, Vec::with_capacity(120));
    for yr in 0..120_u8 {
        let h = (yr % 12) + 1;
        let l_sign = (asc + yr) % 12;
        let m_sign = (moon_s + yr) % 12;
        let s_sign = (sun_s + yr) % 12;
        let end = cursor + DAYS_PER_YEAR;
        let id = format!("H{h}");
        let label = format!("H{h} L:{l_sign}/M:{m_sign}/S:{s_sign}");
        out.push(make_period(
            MultiDashaSystemId::SudarshanaChakra, DashaCategory::KalachakraSpecial,
            UnifiedDashaLevel::Mahadasha, label, id, Some(SIGN_LORDS[usize::from(l_sign)]),
            Some(l_sign), cursor, end,
        ));
        cursor = end;
    }
    let meta = DashaMeta {
        system: MultiDashaSystemId::SudarshanaChakra,
        category: DashaCategory::KalachakraSpecial,
        cycle_years: 120.0,
        max_depth: 3,
        kala_mode: None,
        deha_sign_index: None,
        jeeva_sign_index: None,
        starting_identifier: "H1".to_string(),
        balance_years: None,
    };
    Ok((meta, out))
}

fn sudarshana_subs(
    parent: &UnifiedDashaPeriod,
    level: UnifiedDashaLevel,
    _chart: &ChartOutput,
) -> Result<Vec<UnifiedDashaPeriod>, DomainError> {
    let base_sign = parent.sign_index.unwrap_or(0) % 12;
    let span = (parent.end_jd - parent.start_jd) / 12.0;
    let (mut cursor, mut out) = (parent.start_jd, Vec::with_capacity(12));
    for step in 0..12_u8 {
        let sign = (base_sign + step) % 12;
        let end = if step == 11 { parent.end_jd } else { cursor + span };
        let id = format!("H{}", step + 1);
        out.push(make_period(
            MultiDashaSystemId::SudarshanaChakra, DashaCategory::KalachakraSpecial, level,
            id.clone(), id, Some(SIGN_LORDS[usize::from(sign)]), Some(sign), cursor, end,
        ));
        cursor = end;
    }
    Ok(out)
}
