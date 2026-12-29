//! Unified trait-based multi-system Dasha engine (`<= 250 LOC`, zero I/O, zero `.unwrap()`).

use crate::contracts::{
    ActiveDashaLookup, ChartOutput, DashaCategory, DashaMeta, DashaSystemMeta, DomainError,
    DomainErrorCode, GrahaId, MultiDashaRequest, MultiDashaResult, MultiDashaSystemId,
    UnifiedDashaLevel, UnifiedDashaPeriod,
};
use crate::dasha_jaimini::JaiminiCalculator;
use crate::dasha_nakshatra::NakshatraCalculator;
use crate::dasha_special::SpecialCalculator;
use crate::dashas::{format_display_date, iso_to_jd, jd_to_iso_date};

pub const ALL_DASHA_SYSTEMS: [MultiDashaSystemId; 19] = [
    MultiDashaSystemId::Vimshottari, MultiDashaSystemId::Ashtottari, MultiDashaSystemId::Yogini,
    MultiDashaSystemId::Shodashottari, MultiDashaSystemId::Dwadashottari, MultiDashaSystemId::Panchottari,
    MultiDashaSystemId::Shatabdi, MultiDashaSystemId::ChaturashitiSama, MultiDashaSystemId::DwisaptatiSama,
    MultiDashaSystemId::Chara, MultiDashaSystemId::Narayana, MultiDashaSystemId::Sthira,
    MultiDashaSystemId::Mandooka, MultiDashaSystemId::Shoola, MultiDashaSystemId::NirayanaShoola,
    MultiDashaSystemId::Drig, MultiDashaSystemId::Trikona, MultiDashaSystemId::Kalachakra,
    MultiDashaSystemId::SudarshanaChakra,
];

/// Common interface implemented by every Nakshatra, Rashi/Jaimini, and Special Dasha system.
pub trait DashaCalculator {
    fn system_id(&self) -> MultiDashaSystemId;
    fn category(&self) -> DashaCategory;
    fn cycle_years(&self) -> f64;
    fn max_depth(&self) -> u8;
    fn compute_mahadashas(
        &self,
        chart: &ChartOutput,
    ) -> Result<(DashaMeta, Vec<UnifiedDashaPeriod>), DomainError>;
    fn compute_subperiods(
        &self,
        parent: &UnifiedDashaPeriod,
        level: UnifiedDashaLevel,
        chart: &ChartOutput,
    ) -> Result<Vec<UnifiedDashaPeriod>, DomainError>;
}

/// Dispatches a `MultiDashaSystemId` to its cohesive calculator implementation.
pub fn calculator_for(system: MultiDashaSystemId) -> Box<dyn DashaCalculator> {
    match system {
        MultiDashaSystemId::Vimshottari
        | MultiDashaSystemId::Ashtottari
        | MultiDashaSystemId::Yogini
        | MultiDashaSystemId::Shodashottari
        | MultiDashaSystemId::Dwadashottari
        | MultiDashaSystemId::Panchottari
        | MultiDashaSystemId::Shatabdi
        | MultiDashaSystemId::ChaturashitiSama
        | MultiDashaSystemId::DwisaptatiSama => Box::new(NakshatraCalculator { system }),
        MultiDashaSystemId::Chara
        | MultiDashaSystemId::Narayana
        | MultiDashaSystemId::Sthira
        | MultiDashaSystemId::Mandooka
        | MultiDashaSystemId::Shoola
        | MultiDashaSystemId::NirayanaShoola
        | MultiDashaSystemId::Drig
        | MultiDashaSystemId::Trikona => Box::new(JaiminiCalculator { system }),
        MultiDashaSystemId::Kalachakra | MultiDashaSystemId::SudarshanaChakra => {
            Box::new(SpecialCalculator { system })
        }
    }
}

/// Lists static metadata for all 19 Dasha systems without performing chart math.
pub fn list_dasha_system_metas() -> Vec<DashaSystemMeta> {
    ALL_DASHA_SYSTEMS
        .iter()
        .map(|&system| {
            let calc = calculator_for(system);
            DashaSystemMeta {
                system,
                category: calc.category(),
                cycle_years: calc.cycle_years(),
                max_depth: calc.max_depth(),
            }
        })
        .collect()
}

/// Computes the requested Dasha system on demand up to `depth` (`1..=3`) and optional active lookup.
pub fn compute_multi_dasha(req: &MultiDashaRequest) -> Result<MultiDashaResult, DomainError> {
    let calc = calculator_for(req.system);
    let (meta, mut mahadashas) = calc.compute_mahadashas(&req.chart)?;
    let depth = req.depth.unwrap_or(2).clamp(1, 3);
    if depth >= 2 {
        expand_children(calc.as_ref(), &mut mahadashas, depth, &req.chart)?;
    }
    let active = match req.target_iso_date.as_deref() {
        Some(iso) => Some(lookup_with_calc(calc.as_ref(), &req.chart, iso, &mahadashas)?),
        None => None,
    };
    Ok(MultiDashaResult { meta, mahadashas, active })
}

/// Looks up the active hierarchical period stack at `target_iso_date` for `system`.
pub fn lookup_multi_dasha_at(
    system: MultiDashaSystemId,
    chart: &ChartOutput,
    target_iso_date: &str,
) -> Result<ActiveDashaLookup, DomainError> {
    let calc = calculator_for(system);
    let (_, mahadashas) = calc.compute_mahadashas(chart)?;
    lookup_with_calc(calc.as_ref(), chart, target_iso_date, &mahadashas)
}

/// Constructs a unified period with synchronized ISO (`YYYY-MM-DD`) and `DD/MM/YYYY` dates.
#[allow(clippy::too_many_arguments)]
pub fn make_period(
    system: MultiDashaSystemId,
    category: DashaCategory,
    level: UnifiedDashaLevel,
    label: String,
    identifier: String,
    lord: Option<GrahaId>,
    sign_index: Option<u8>,
    start_jd: f64,
    end_jd: f64,
) -> UnifiedDashaPeriod {
    let start_iso = jd_to_iso_date(start_jd);
    let end_iso = jd_to_iso_date(end_jd);
    let start_display = format_display_date(&start_iso);
    let end_display = format_display_date(&end_iso);
    UnifiedDashaPeriod {
        system,
        category,
        level,
        label,
        identifier,
        lord,
        sign_index,
        start_jd,
        end_jd,
        duration_days: (end_jd - start_jd).max(0.0),
        start_iso,
        end_iso,
        start_display,
        end_display,
        sub_periods: Vec::new(),
    }
}

/// Binary-search lookup returning the index of the period containing `target_jd`.
pub fn find_unified_at(periods: &[UnifiedDashaPeriod], target_jd: f64) -> Option<usize> {
    if !target_jd.is_finite() || periods.is_empty() {
        return None;
    }
    let idx = periods.partition_point(|p| p.end_jd <= target_jd);
    let p = periods.get(idx)?;
    (target_jd >= p.start_jd && target_jd < p.end_jd).then_some(idx)
}

/// Extracts natal Moon longitude in `[0, 360)` from a `ChartOutput`.
pub fn moon_longitude(chart: &ChartOutput) -> Result<f64, DomainError> {
    chart
        .grahas
        .iter()
        .find(|g| g.graha == GrahaId::Moon)
        .map(|g| g.longitude_deg.rem_euclid(360.0))
        .ok_or_else(|| dasha_err(DomainErrorCode::InvalidInput, "natal Moon missing", "grahas"))
}

/// Returns a structured `DomainError` without panicking.
pub fn dasha_err(code: DomainErrorCode, message: &'static str, field: &'static str) -> DomainError {
    DomainError { code, message: message.to_string(), field: Some(field.to_string()) }
}

fn expand_children(
    calc: &dyn DashaCalculator,
    periods: &mut [UnifiedDashaPeriod],
    depth: u8,
    chart: &ChartOutput,
) -> Result<(), DomainError> {
    for md in periods {
        let mut ads = calc.compute_subperiods(md, UnifiedDashaLevel::Antardasha, chart)?;
        if depth >= 3 {
            for ad in &mut ads {
                ad.sub_periods =
                    calc.compute_subperiods(ad, UnifiedDashaLevel::Pratyantardasha, chart)?;
            }
        }
        md.sub_periods = ads;
    }
    Ok(())
}

fn lookup_with_calc(
    calc: &dyn DashaCalculator, chart: &ChartOutput, target_iso: &str, mahadashas: &[UnifiedDashaPeriod],
) -> Result<ActiveDashaLookup, DomainError> {
    let target_jd = iso_to_jd(target_iso)?;
    let md_idx = find_unified_at(mahadashas, target_jd).ok_or_else(|| {
        dasha_err(DomainErrorCode::OutOfRangeDate, "target date outside computed Dasha span", "targetIsoDate")
    })?;
    let mut mahadasha = mahadashas[md_idx].clone();
    mahadasha.sub_periods.clear();
    let ad = pick_child(calc, &mahadasha, UnifiedDashaLevel::Antardasha, target_jd, chart)?;
    let pd = match ad.as_ref() { Some(p) => pick_child(calc, p, UnifiedDashaLevel::Pratyantardasha, target_jd, chart)?, None => None };
    let sd = match (calc.max_depth() >= 4, pd.as_ref()) { (true, Some(p)) => pick_child(calc, p, UnifiedDashaLevel::Sookshma, target_jd, chart)?, _ => None };
    let prd = match (calc.max_depth() >= 5, sd.as_ref()) { (true, Some(p)) => pick_child(calc, p, UnifiedDashaLevel::Prana, target_jd, chart)?, _ => None };
    let target_iso_str = jd_to_iso_date(target_jd);
    let target_display = format_display_date(&target_iso_str);
    Ok(ActiveDashaLookup { target_iso: target_iso_str, target_display, target_jd, mahadasha, antardasha: ad, pratyantardasha: pd, sookshma: sd, prana: prd })
}

fn pick_child(
    calc: &dyn DashaCalculator,
    parent: &UnifiedDashaPeriod,
    level: UnifiedDashaLevel,
    target_jd: f64,
    chart: &ChartOutput,
) -> Result<Option<UnifiedDashaPeriod>, DomainError> {
    let subs = calc.compute_subperiods(parent, level, chart)?;
    let Some(idx) = find_unified_at(&subs, target_jd) else {
        return Ok(None);
    };
    let mut child = subs[idx].clone();
    child.sub_periods.clear();
    Ok(Some(child))
}
