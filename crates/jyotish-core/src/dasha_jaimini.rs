//! Eight Rashi / Jaimini Dasha calculators behind the unified `DashaCalculator` trait.

use crate::contracts::{
    ChartOutput, DashaCategory, DashaMeta, DomainError, GrahaId, GrahaPosition,
    MultiDashaSystemId, UnifiedDashaLevel, UnifiedDashaPeriod,
};
use crate::dasha_engine::{make_period, DashaCalculator};
use crate::dashas::DAYS_PER_YEAR;
use crate::houses::sign_index;

const SIGN_LORDS: [GrahaId; 12] = [
    GrahaId::Mars, GrahaId::Venus, GrahaId::Mercury, GrahaId::Moon, GrahaId::Sun, GrahaId::Mercury,
    GrahaId::Venus, GrahaId::Mars, GrahaId::Jupiter, GrahaId::Saturn, GrahaId::Saturn, GrahaId::Jupiter,
];

/// Calculator handling all 8 Rashi / Jaimini Dasha systems.
pub struct JaiminiCalculator {
    pub system: MultiDashaSystemId,
}

impl DashaCalculator for JaiminiCalculator {
    fn system_id(&self) -> MultiDashaSystemId { self.system }
    fn category(&self) -> DashaCategory { DashaCategory::RashiJaimini }
    fn cycle_years(&self) -> f64 {
        match self.system {
            MultiDashaSystemId::Sthira | MultiDashaSystemId::Mandooka | MultiDashaSystemId::NirayanaShoola => 96.0,
            MultiDashaSystemId::Shoola => 108.0,
            _ => 96.0,
        }
    }
    fn max_depth(&self) -> u8 { 3 }

    fn compute_mahadashas(
        &self,
        chart: &ChartOutput,
    ) -> Result<(DashaMeta, Vec<UnifiedDashaPeriod>), DomainError> {
        let asc = sign_index(chart.ascendant_deg);
        let seq = build_sign_sequence(self.system, asc, &chart.grahas);
        let mut cursor = chart.julian_day_ut;
        let mut periods = Vec::with_capacity(12);
        let mut total_years = 0.0;
        for sign in seq {
            let years = sign_years(self.system, sign, &chart.grahas);
            let lord = sign_lord_strong(sign, &chart.grahas);
            let end = cursor + years * DAYS_PER_YEAR;
            let id = format!("Sign-{sign}");
            periods.push(make_period(
                self.system, DashaCategory::RashiJaimini, UnifiedDashaLevel::Mahadasha,
                id.clone(), id, Some(lord), Some(sign), cursor, end,
            ));
            cursor = end;
            total_years += years;
        }
        let start_id = format!("Sign-{}", seq[0]);
        let meta = DashaMeta {
            system: self.system,
            category: DashaCategory::RashiJaimini,
            cycle_years: total_years,
            max_depth: 3,
            kala_mode: None,
            deha_sign_index: None,
            jeeva_sign_index: None,
            starting_identifier: start_id,
            balance_years: None,
        };
        Ok((meta, periods))
    }

    fn compute_subperiods(
        &self,
        parent: &UnifiedDashaPeriod,
        level: UnifiedDashaLevel,
        chart: &ChartOutput,
    ) -> Result<Vec<UnifiedDashaPeriod>, DomainError> {
        let base_sign = parent.sign_index.unwrap_or(0) % 12;
        let step_dir: i32 = if is_direct_sign(base_sign) { 1 } else { -1 };
        let sub_span = (parent.end_jd - parent.start_jd) / 12.0;
        let (mut cursor, mut out) = (parent.start_jd, Vec::with_capacity(12));
        for step in 0..12_i32 {
            let sign = (i32::from(base_sign) + step * step_dir).rem_euclid(12) as u8;
            let lord = sign_lord_strong(sign, &chart.grahas);
            let end = if step == 11 { parent.end_jd } else { cursor + sub_span };
            let id = format!("Sign-{sign}");
            out.push(make_period(
                self.system, DashaCategory::RashiJaimini, level,
                id.clone(), id, Some(lord), Some(sign), cursor, end,
            ));
            cursor = end;
        }
        Ok(out)
    }
}

fn build_sign_sequence(system: MultiDashaSystemId, asc: u8, grahas: &[GrahaPosition]) -> [u8; 12] {
    match system {
        MultiDashaSystemId::Narayana => {
            let start = stronger_sign(asc, (asc + 6) % 12, grahas);
            let dir = if is_direct_sign((start + 8) % 12) { 1 } else { -1 };
            padakrama_sequence(start, dir)
        }
        MultiDashaSystemId::Mandooka => {
            let start = stronger_sign(asc, (asc + 6) % 12, grahas);
            mandooka_sequence(start)
        }
        MultiDashaSystemId::Shoola => {
            let start = stronger_sign(asc, (asc + 6) % 12, grahas);
            linear_sequence(start, if is_direct_sign(start) { 1 } else { -1 })
        }
        MultiDashaSystemId::NirayanaShoola => {
            let start = stronger_sign((asc + 1) % 12, (asc + 7) % 12, grahas);
            linear_sequence(start, if is_direct_sign(start) { 1 } else { -1 })
        }
        MultiDashaSystemId::Drig => drig_sequence((asc + 8) % 12),
        MultiDashaSystemId::Trikona => {
            let a = stronger_sign(asc, (asc + 4) % 12, grahas);
            let start = stronger_sign(a, (asc + 8) % 12, grahas);
            linear_sequence(start, if is_direct_sign((start + 8) % 12) { 1 } else { -1 })
        }
        MultiDashaSystemId::Sthira => linear_sequence(asc, 1),
        _ => linear_sequence(asc, if is_direct_sign((asc + 8) % 12) { 1 } else { -1 }),
    }
}

fn linear_sequence(start: u8, dir: i32) -> [u8; 12] {
    core::array::from_fn(|i| (i32::from(start) + i as i32 * dir).rem_euclid(12) as u8)
}

fn padakrama_sequence(start: u8, dir: i32) -> [u8; 12] {
    let jump = match start % 12 { 1 | 7 => 5, 2 | 8 => 1, _ => 1 };
    let mut seq = [0u8; 12];
    for i in 0..12 {
        let s = (i32::from(start) + (i as i32) * jump * dir).rem_euclid(12) as u8;
        seq[i] = if seq[..i].contains(&s) { (s + 1) % 12 } else { s };
    }
    seq
}

fn mandooka_sequence(start: u8) -> [u8; 12] {
    let dir: i32 = if is_direct_sign(start) { 1 } else { -1 };
    let mut seq = [0u8; 12];
    let mut idx = 0;
    for q in 0..4_i32 {
        let base = (i32::from(start) + q * dir).rem_euclid(12);
        for k in 0..3_i32 {
            seq[idx] = (base + k * 4 * dir).rem_euclid(12) as u8;
            idx += 1;
        }
    }
    seq
}

fn drig_sequence(start: u8) -> [u8; 12] {
    let mut out = Vec::with_capacity(12);
    out.push(start % 12);
    for seed in [start % 12, (start + 3) % 12, (start + 6) % 12, (start + 9) % 12] {
        for cand in rashi_drishti_signs(seed) {
            if !out.contains(&cand) { out.push(cand); }
        }
        if !out.contains(&seed) { out.push(seed); }
    }
    for s in 0..12_u8 {
        if !out.contains(&s) { out.push(s); }
    }
    core::array::from_fn(|i| out[i])
}

fn rashi_drishti_signs(sign: u8) -> [u8; 3] {
    match sign % 3 {
        0 => [(sign + 4) % 12, (sign + 7) % 12, (sign + 10) % 12], // Movable -> Fixed (non-adj)
        1 => [(sign + 2) % 12, (sign + 5) % 12, (sign + 8) % 12],  // Fixed -> Movable (non-adj)
        _ => [(sign + 3) % 12, (sign + 6) % 12, (sign + 9) % 12],  // Dual -> other Duals
    }
}

fn sign_years(system: MultiDashaSystemId, sign: u8, grahas: &[GrahaPosition]) -> f64 {
    match system {
        MultiDashaSystemId::Shoola => 9.0,
        MultiDashaSystemId::Sthira
        | MultiDashaSystemId::Mandooka
        | MultiDashaSystemId::NirayanaShoola => match sign % 3 { 0 => 7.0, 1 => 8.0, _ => 9.0 },
        _ => {
            let lord = sign_lord_strong(sign, grahas);
            let lsign = grahas.iter().find(|g| g.graha == lord).map_or(sign, |g| g.sign_index % 12);
            let raw = if is_direct_sign(sign) {
                (i32::from(lsign) - i32::from(sign)).rem_euclid(12)
            } else {
                (i32::from(sign) - i32::from(lsign)).rem_euclid(12)
            };
            if raw == 0 { 12.0 } else { raw as f64 }
        }
    }
}

fn stronger_sign(a: u8, b: u8, grahas: &[GrahaPosition]) -> u8 {
    let ca = grahas.iter().filter(|g| g.sign_index % 12 == a % 12).count();
    let cb = grahas.iter().filter(|g| g.sign_index % 12 == b % 12).count();
    if cb > ca { return b % 12; }
    if ca > cb { return a % 12; }
    let ma = grahas.iter().filter(|g| g.sign_index % 12 == a % 12).map(|g| g.degree_in_sign).fold(0.0_f64, f64::max);
    let mb = grahas.iter().filter(|g| g.sign_index % 12 == b % 12).map(|g| g.degree_in_sign).fold(0.0_f64, f64::max);
    if mb > ma { b % 12 } else { a % 12 }
}

fn is_direct_sign(sign: u8) -> bool {
    matches!(sign % 12, 0 | 1 | 2 | 6 | 7 | 8)
}

fn sign_lord_strong(sign: u8, grahas: &[GrahaPosition]) -> GrahaId {
    match sign % 12 {
        7 => pick_stronger_lord(GrahaId::Mars, GrahaId::Ketu, grahas),
        10 => pick_stronger_lord(GrahaId::Saturn, GrahaId::Rahu, grahas),
        s => SIGN_LORDS[usize::from(s)],
    }
}

fn pick_stronger_lord(primary: GrahaId, secondary: GrahaId, grahas: &[GrahaPosition]) -> GrahaId {
    let (Some(a), Some(b)) = (grahas.iter().find(|g| g.graha == primary), grahas.iter().find(|g| g.graha == secondary)) else {
        return primary;
    };
    let ca = grahas.iter().filter(|g| g.sign_index == a.sign_index).count();
    let cb = grahas.iter().filter(|g| g.sign_index == b.sign_index).count();
    if cb > ca || (cb == ca && b.degree_in_sign > a.degree_in_sign) { secondary } else { primary }
}
