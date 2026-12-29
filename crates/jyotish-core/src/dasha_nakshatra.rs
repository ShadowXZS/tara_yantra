//! Nine Nakshatra-based Dasha calculators behind the unified `DashaCalculator` trait.

use crate::contracts::{
    ChartOutput, DashaCategory, DashaMeta, DomainError, DomainErrorCode, GrahaId,
    MultiDashaSystemId, UnifiedDashaLevel, UnifiedDashaPeriod,
};
use crate::dasha_engine::{dasha_err, make_period, moon_longitude, DashaCalculator};
use crate::dashas::DAYS_PER_YEAR;

const NAK_SPAN_DEG: f64 = 360.0 / 27.0;
const ABHIJIT_START: f64 = 276.0 + 40.0 / 60.0;
const ABHIJIT_END: f64 = 280.0 + 53.0 / 60.0 + 20.0 / 3600.0;

#[derive(Clone, Copy)]
struct CyclicEntry {
    id: &'static str,
    lord: GrahaId,
    years: f64,
}

#[derive(Clone, Copy)]
struct CyclicSpec {
    cycle_years: f64,
    max_depth: u8,
    anchor_nak: usize,
    reverse: bool,
    entries: &'static [CyclicEntry],
}

const VIM_ENTRIES: [CyclicEntry; 9] = [
    CyclicEntry { id: "Ketu", lord: GrahaId::Ketu, years: 7.0 },
    CyclicEntry { id: "Venus", lord: GrahaId::Venus, years: 20.0 },
    CyclicEntry { id: "Sun", lord: GrahaId::Sun, years: 6.0 },
    CyclicEntry { id: "Moon", lord: GrahaId::Moon, years: 10.0 },
    CyclicEntry { id: "Mars", lord: GrahaId::Mars, years: 7.0 },
    CyclicEntry { id: "Rahu", lord: GrahaId::Rahu, years: 18.0 },
    CyclicEntry { id: "Jupiter", lord: GrahaId::Jupiter, years: 16.0 },
    CyclicEntry { id: "Saturn", lord: GrahaId::Saturn, years: 19.0 },
    CyclicEntry { id: "Mercury", lord: GrahaId::Mercury, years: 17.0 },
];
const ASHT_ENTRIES: [CyclicEntry; 8] = [
    CyclicEntry { id: "Sun", lord: GrahaId::Sun, years: 6.0 },
    CyclicEntry { id: "Moon", lord: GrahaId::Moon, years: 15.0 },
    CyclicEntry { id: "Mars", lord: GrahaId::Mars, years: 8.0 },
    CyclicEntry { id: "Mercury", lord: GrahaId::Mercury, years: 17.0 },
    CyclicEntry { id: "Saturn", lord: GrahaId::Saturn, years: 10.0 },
    CyclicEntry { id: "Jupiter", lord: GrahaId::Jupiter, years: 19.0 },
    CyclicEntry { id: "Rahu", lord: GrahaId::Rahu, years: 12.0 },
    CyclicEntry { id: "Venus", lord: GrahaId::Venus, years: 21.0 },
];
const YOG_ENTRIES: [CyclicEntry; 8] = [
    CyclicEntry { id: "Mangala", lord: GrahaId::Moon, years: 1.0 },
    CyclicEntry { id: "Pingala", lord: GrahaId::Sun, years: 2.0 },
    CyclicEntry { id: "Dhanya", lord: GrahaId::Jupiter, years: 3.0 },
    CyclicEntry { id: "Bhramari", lord: GrahaId::Mars, years: 4.0 },
    CyclicEntry { id: "Bhadrika", lord: GrahaId::Mercury, years: 5.0 },
    CyclicEntry { id: "Ulka", lord: GrahaId::Saturn, years: 6.0 },
    CyclicEntry { id: "Siddha", lord: GrahaId::Venus, years: 7.0 },
    CyclicEntry { id: "Sankata", lord: GrahaId::Rahu, years: 8.0 },
];
const SHOD_ENTRIES: [CyclicEntry; 8] = [
    CyclicEntry { id: "Sun", lord: GrahaId::Sun, years: 11.0 },
    CyclicEntry { id: "Mars", lord: GrahaId::Mars, years: 12.0 },
    CyclicEntry { id: "Jupiter", lord: GrahaId::Jupiter, years: 13.0 },
    CyclicEntry { id: "Saturn", lord: GrahaId::Saturn, years: 14.0 },
    CyclicEntry { id: "Ketu", lord: GrahaId::Ketu, years: 15.0 },
    CyclicEntry { id: "Moon", lord: GrahaId::Moon, years: 16.0 },
    CyclicEntry { id: "Mercury", lord: GrahaId::Mercury, years: 17.0 },
    CyclicEntry { id: "Venus", lord: GrahaId::Venus, years: 18.0 },
];
const DWAD_ENTRIES: [CyclicEntry; 8] = [
    CyclicEntry { id: "Sun", lord: GrahaId::Sun, years: 7.0 },
    CyclicEntry { id: "Jupiter", lord: GrahaId::Jupiter, years: 9.0 },
    CyclicEntry { id: "Ketu", lord: GrahaId::Ketu, years: 11.0 },
    CyclicEntry { id: "Mercury", lord: GrahaId::Mercury, years: 13.0 },
    CyclicEntry { id: "Rahu", lord: GrahaId::Rahu, years: 15.0 },
    CyclicEntry { id: "Mars", lord: GrahaId::Mars, years: 17.0 },
    CyclicEntry { id: "Saturn", lord: GrahaId::Saturn, years: 19.0 },
    CyclicEntry { id: "Moon", lord: GrahaId::Moon, years: 21.0 },
];
const PANCH_ENTRIES: [CyclicEntry; 7] = [
    CyclicEntry { id: "Sun", lord: GrahaId::Sun, years: 12.0 },
    CyclicEntry { id: "Mercury", lord: GrahaId::Mercury, years: 13.0 },
    CyclicEntry { id: "Saturn", lord: GrahaId::Saturn, years: 14.0 },
    CyclicEntry { id: "Mars", lord: GrahaId::Mars, years: 15.0 },
    CyclicEntry { id: "Venus", lord: GrahaId::Venus, years: 16.0 },
    CyclicEntry { id: "Moon", lord: GrahaId::Moon, years: 17.0 },
    CyclicEntry { id: "Jupiter", lord: GrahaId::Jupiter, years: 18.0 },
];
const SHAT_ENTRIES: [CyclicEntry; 7] = [
    CyclicEntry { id: "Sun", lord: GrahaId::Sun, years: 5.0 },
    CyclicEntry { id: "Moon", lord: GrahaId::Moon, years: 5.0 },
    CyclicEntry { id: "Venus", lord: GrahaId::Venus, years: 10.0 },
    CyclicEntry { id: "Mercury", lord: GrahaId::Mercury, years: 10.0 },
    CyclicEntry { id: "Jupiter", lord: GrahaId::Jupiter, years: 20.0 },
    CyclicEntry { id: "Mars", lord: GrahaId::Mars, years: 20.0 },
    CyclicEntry { id: "Saturn", lord: GrahaId::Saturn, years: 30.0 },
];
const CHAT_ENTRIES: [CyclicEntry; 7] = [
    CyclicEntry { id: "Sun", lord: GrahaId::Sun, years: 12.0 },
    CyclicEntry { id: "Moon", lord: GrahaId::Moon, years: 12.0 },
    CyclicEntry { id: "Mars", lord: GrahaId::Mars, years: 12.0 },
    CyclicEntry { id: "Mercury", lord: GrahaId::Mercury, years: 12.0 },
    CyclicEntry { id: "Jupiter", lord: GrahaId::Jupiter, years: 12.0 },
    CyclicEntry { id: "Venus", lord: GrahaId::Venus, years: 12.0 },
    CyclicEntry { id: "Saturn", lord: GrahaId::Saturn, years: 12.0 },
];
const DWIS_ENTRIES: [CyclicEntry; 8] = [
    CyclicEntry { id: "Sun", lord: GrahaId::Sun, years: 9.0 },
    CyclicEntry { id: "Moon", lord: GrahaId::Moon, years: 9.0 },
    CyclicEntry { id: "Mars", lord: GrahaId::Mars, years: 9.0 },
    CyclicEntry { id: "Mercury", lord: GrahaId::Mercury, years: 9.0 },
    CyclicEntry { id: "Jupiter", lord: GrahaId::Jupiter, years: 9.0 },
    CyclicEntry { id: "Venus", lord: GrahaId::Venus, years: 9.0 },
    CyclicEntry { id: "Saturn", lord: GrahaId::Saturn, years: 9.0 },
    CyclicEntry { id: "Rahu", lord: GrahaId::Rahu, years: 9.0 },
];

/// Calculator handling all 9 classical Nakshatra Dasha systems.
pub struct NakshatraCalculator {
    pub system: MultiDashaSystemId,
}

impl DashaCalculator for NakshatraCalculator {
    fn system_id(&self) -> MultiDashaSystemId { self.system }
    fn category(&self) -> DashaCategory { DashaCategory::Nakshatra }
    fn cycle_years(&self) -> f64 { spec_for(self.system).cycle_years }
    fn max_depth(&self) -> u8 { spec_for(self.system).max_depth }

    fn compute_mahadashas(
        &self,
        chart: &ChartOutput,
    ) -> Result<(DashaMeta, Vec<UnifiedDashaPeriod>), DomainError> {
        let moon_lon = moon_longitude(chart)?;
        let spec = spec_for(self.system);
        let (start_idx, elapsed) = if self.system == MultiDashaSystemId::Ashtottari {
            ashtottari_start(moon_lon)
        } else {
            standard_start(moon_lon, spec)
        };
        let periods = build_cycle(self.system, &spec, start_idx, elapsed, chart.julian_day_ut);
        let first = spec.entries[start_idx];
        let meta = DashaMeta {
            system: self.system,
            category: DashaCategory::Nakshatra,
            cycle_years: spec.cycle_years,
            max_depth: spec.max_depth,
            kala_mode: None,
            deha_sign_index: None,
            jeeva_sign_index: None,
            starting_identifier: first.id.to_string(),
            balance_years: Some(first.years * (1.0 - elapsed)),
        };
        Ok((meta, periods))
    }

    fn compute_subperiods(
        &self,
        parent: &UnifiedDashaPeriod,
        level: UnifiedDashaLevel,
        _chart: &ChartOutput,
    ) -> Result<Vec<UnifiedDashaPeriod>, DomainError> {
        let spec = spec_for(self.system);
        let start_idx = spec
            .entries
            .iter()
            .position(|e| e.id == parent.identifier)
            .ok_or_else(|| dasha_err(DomainErrorCode::InvalidInput, "unknown dasha lord", "identifier"))?;
        let n = spec.entries.len();
        let (total, mut cursor, mut out) = (parent.end_jd - parent.start_jd, parent.start_jd, Vec::with_capacity(n));
        for step in 0..n {
            let entry = spec.entries[(start_idx + step) % n];
            let end = if step == n - 1 { parent.end_jd } else { cursor + total * (entry.years / spec.cycle_years) };
            out.push(make_period(self.system, DashaCategory::Nakshatra, level, entry.id.to_string(), entry.id.to_string(), Some(entry.lord), None, cursor, end));
            cursor = end;
        }
        Ok(out)
    }
}

fn spec_for(system: MultiDashaSystemId) -> CyclicSpec {
    match system {
        MultiDashaSystemId::Ashtottari => CyclicSpec { cycle_years: 108.0, max_depth: 3, anchor_nak: 5, reverse: false, entries: &ASHT_ENTRIES },
        MultiDashaSystemId::Yogini => CyclicSpec { cycle_years: 36.0, max_depth: 3, anchor_nak: 24, reverse: false, entries: &YOG_ENTRIES },
        MultiDashaSystemId::Shodashottari => CyclicSpec { cycle_years: 116.0, max_depth: 3, anchor_nak: 7, reverse: false, entries: &SHOD_ENTRIES },
        MultiDashaSystemId::Dwadashottari => CyclicSpec { cycle_years: 112.0, max_depth: 3, anchor_nak: 26, reverse: true, entries: &DWAD_ENTRIES },
        MultiDashaSystemId::Panchottari => CyclicSpec { cycle_years: 105.0, max_depth: 3, anchor_nak: 16, reverse: false, entries: &PANCH_ENTRIES },
        MultiDashaSystemId::Shatabdi => CyclicSpec { cycle_years: 100.0, max_depth: 3, anchor_nak: 26, reverse: false, entries: &SHAT_ENTRIES },
        MultiDashaSystemId::ChaturashitiSama => CyclicSpec { cycle_years: 84.0, max_depth: 3, anchor_nak: 14, reverse: false, entries: &CHAT_ENTRIES },
        MultiDashaSystemId::DwisaptatiSama => CyclicSpec { cycle_years: 72.0, max_depth: 3, anchor_nak: 18, reverse: false, entries: &DWIS_ENTRIES },
        _ => CyclicSpec { cycle_years: 120.0, max_depth: 5, anchor_nak: 0, reverse: false, entries: &VIM_ENTRIES },
    }
}

fn standard_start(moon_lon: f64, spec: CyclicSpec) -> (usize, f64) {
    let norm = moon_lon.rem_euclid(360.0);
    let nak = (norm / NAK_SPAN_DEG).floor().min(26.0) as usize;
    let elapsed = ((norm - nak as f64 * NAK_SPAN_DEG) / NAK_SPAN_DEG).clamp(0.0, 1.0 - 1e-12);
    let offset = if spec.reverse { (spec.anchor_nak + 27 - nak) % 27 } else { (nak + 27 - spec.anchor_nak) % 27 };
    (offset % spec.entries.len(), elapsed)
}

fn ashtottari_start(moon_lon: f64) -> (usize, f64) {
    let norm = moon_lon.rem_euclid(360.0);
    let (nak28, span_start, span_len) = if (ABHIJIT_START..ABHIJIT_END).contains(&norm) {
        (21usize, ABHIJIT_START, ABHIJIT_END - ABHIJIT_START)
    } else {
        let base = (norm / NAK_SPAN_DEG).floor().min(26.0) as usize;
        let idx28 = if norm >= ABHIJIT_END { base + 1 } else { base };
        let s = base as f64 * NAK_SPAN_DEG;
        (idx28, s, NAK_SPAN_DEG)
    };
    let elapsed = ((norm - span_start) / span_len).clamp(0.0, 1.0 - 1e-12);
    let from_ardra = (nak28 + 28 - 5) % 28;
    // BPHS 4-3-4-3-4-3-4-3 grouping from Ardra across 28 nakshatras.
    let pair = from_ardra / 7;
    let rem = from_ardra % 7;
    let lord_idx = pair * 2 + usize::from(rem >= 4);
    (lord_idx % 8, elapsed)
}

fn build_cycle(
    system: MultiDashaSystemId,
    spec: &CyclicSpec,
    start_idx: usize,
    elapsed: f64,
    birth_jd: f64,
) -> Vec<UnifiedDashaPeriod> {
    let n = spec.entries.len();
    let count = if elapsed > 0.0 { n + 1 } else { n };
    let cycle_end = birth_jd + spec.cycle_years * DAYS_PER_YEAR;
    let (mut cursor, mut out) = (birth_jd, Vec::with_capacity(count));
    for step in 0..count {
        let entry = spec.entries[(start_idx + step) % n];
        let frac = if step == 0 { 1.0 - elapsed } else if step == n { elapsed } else { 1.0 };
        let end = if step == count - 1 { cycle_end } else { cursor + entry.years * frac * DAYS_PER_YEAR };
        out.push(make_period(system, DashaCategory::Nakshatra, UnifiedDashaLevel::Mahadasha, entry.id.to_string(), entry.id.to_string(), Some(entry.lord), None, cursor, end));
        cursor = end;
    }
    out
}
