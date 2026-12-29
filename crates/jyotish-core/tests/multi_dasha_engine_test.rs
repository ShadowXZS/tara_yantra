//! WASM-safe integration tests for the unified multi-system Dasha engine.
//! Covers all 9 Nakshatra, 8 Rashi/Jaimini, and 2 Kalachakra/Special Dasha systems,
//! period hierarchies, date boundaries, active-period lookups, and `DD/MM/YYYY` formatting.
//! Zero `std::fs` or `std::time` usage; all target dates are explicit.

use jyotish_core::contracts::{
    Ayanamsha, ChartInput, ChartOutput, DashaCategory, DomainErrorCode, EphemerisBackend,
    HouseSystem, Language, MultiDashaRequest, MultiDashaSystemId, NodeMode, UnifiedDashaLevel,
};
use jyotish_core::dasha_engine::{
    compute_multi_dasha, list_dasha_system_metas, lookup_multi_dasha_at,
};
use jyotish_core::dashas::format_display_date;
use jyotish_core::ephemeris::compute_chart;

const ALL_SYSTEMS: [MultiDashaSystemId; 19] = [
    MultiDashaSystemId::Vimshottari,
    MultiDashaSystemId::Ashtottari,
    MultiDashaSystemId::Yogini,
    MultiDashaSystemId::Shodashottari,
    MultiDashaSystemId::Dwadashottari,
    MultiDashaSystemId::Panchottari,
    MultiDashaSystemId::Shatabdi,
    MultiDashaSystemId::ChaturashitiSama,
    MultiDashaSystemId::DwisaptatiSama,
    MultiDashaSystemId::Chara,
    MultiDashaSystemId::Narayana,
    MultiDashaSystemId::Sthira,
    MultiDashaSystemId::Mandooka,
    MultiDashaSystemId::Shoola,
    MultiDashaSystemId::NirayanaShoola,
    MultiDashaSystemId::Drig,
    MultiDashaSystemId::Trikona,
    MultiDashaSystemId::Kalachakra,
    MultiDashaSystemId::SudarshanaChakra,
];

fn sample_chart(date: &str, time: &str) -> ChartOutput {
    compute_chart(&ChartInput {
        client_id: "dasha-test-native".to_string(),
        birth_date_iso: date.to_string(),
        birth_time_local: time.to_string(),
        timezone_offset_minutes: 330,
        latitude_deg: 12.9716,
        longitude_deg: 77.5946,
        place_label: "Bengaluru".to_string(),
        birth_time_approximate: false,
        ayanamsha: Ayanamsha::Lahiri,
        node_mode: NodeMode::TrueNode,
        house_system: HouseSystem::WholeSign,
        backend: EphemerisBackend::Moshier,
        language: Language::En,
    })
    .expect("sample chart should compute")
}

fn assert_dmy(date: &str) {
    assert_eq!(date.len(), 10, "expected DD/MM/YYYY length: {date}");
    assert_eq!(&date[2..3], "/", "expected slash at index 2: {date}");
    assert_eq!(&date[5..6], "/", "expected slash at index 5: {date}");
}

#[test]
fn catalog_lists_all_19_dasha_systems_with_expected_categories() {
    let metas = list_dasha_system_metas();
    assert_eq!(metas.len(), 19);
    let nak = metas.iter().filter(|m| m.category == DashaCategory::Nakshatra).count();
    let rashi = metas.iter().filter(|m| m.category == DashaCategory::RashiJaimini).count();
    let special = metas.iter().filter(|m| m.category == DashaCategory::KalachakraSpecial).count();
    assert_eq!(nak, 9);
    assert_eq!(rashi, 8);
    assert_eq!(special, 2);
}

#[test]
fn all_19_systems_compute_contiguous_periods_with_dual_dates_and_active_lookup() {
    let chart = sample_chart("1996-07-04", "08:30:00");
    let target = "2026-12-29";
    for system in ALL_SYSTEMS {
        let req = MultiDashaRequest {
            system,
            chart: chart.clone(),
            target_iso_date: Some(target.to_string()),
            depth: Some(3),
        };
        let res = compute_multi_dasha(&req).expect("dasha system should compute");
        assert_eq!(res.meta.system, system);
        assert!(!res.mahadashas.is_empty(), "{system:?} produced empty mahadashas");

        for pair in res.mahadashas.windows(2) {
            assert!(
                (pair[0].end_jd - pair[1].start_jd).abs() < 1e-6,
                "{system:?} gap between {} and {}",
                pair[0].end_jd,
                pair[1].start_jd
            );
        }

        for md in &res.mahadashas {
            assert_eq!(md.level, UnifiedDashaLevel::Mahadasha);
            assert!(md.end_jd > md.start_jd, "{system:?} invalid duration");
            assert_eq!(md.start_display, format_display_date(&md.start_iso));
            assert_eq!(md.end_display, format_display_date(&md.end_iso));
            assert_dmy(&md.start_display);
            assert_dmy(&md.end_display);
            assert!(!md.sub_periods.is_empty(), "{system:?} missing antardashas");
            for ad in &md.sub_periods {
                assert_eq!(ad.level, UnifiedDashaLevel::Antardasha);
                assert!(!ad.sub_periods.is_empty(), "{system:?} missing pratyantardashas");
                assert_eq!(ad.sub_periods[0].level, UnifiedDashaLevel::Pratyantardasha);
            }
        }

        let active = res.active.expect("active lookup should be present");
        assert_eq!(active.target_iso, target);
        assert_eq!(active.target_display, "29/12/2026");
        assert!(active.mahadasha.start_jd <= active.target_jd);
        assert!(active.target_jd < active.mahadasha.end_jd);
        let ad = active.antardasha.expect("active antardasha expected");
        assert!(ad.start_jd <= active.target_jd && active.target_jd < ad.end_jd);
        let pd = active.pratyantardasha.expect("active pratyantardasha expected");
        assert!(pd.start_jd <= active.target_jd && active.target_jd < pd.end_jd);
    }
}

#[test]
fn nakshatra_cycle_totals_match_classical_durations() {
    let chart = sample_chart("1992-05-14", "06:30:00");
    let expected: [(MultiDashaSystemId, f64); 9] = [
        (MultiDashaSystemId::Vimshottari, 120.0),
        (MultiDashaSystemId::Ashtottari, 108.0),
        (MultiDashaSystemId::Yogini, 36.0),
        (MultiDashaSystemId::Shodashottari, 116.0),
        (MultiDashaSystemId::Dwadashottari, 112.0),
        (MultiDashaSystemId::Panchottari, 105.0),
        (MultiDashaSystemId::Shatabdi, 100.0),
        (MultiDashaSystemId::ChaturashitiSama, 84.0),
        (MultiDashaSystemId::DwisaptatiSama, 72.0),
    ];
    for (system, years) in expected {
        let res = compute_multi_dasha(&MultiDashaRequest {
            system,
            chart: chart.clone(),
            target_iso_date: None,
            depth: Some(1),
        })
        .expect("nakshatra dasha should compute");
        let total_days: f64 = res.mahadashas.iter().map(|p| p.duration_days).sum();
        let expected_days = years * 365.25;
        assert!(
            (total_days - expected_days).abs() < 1e-3,
            "{system:?}: got {total_days} days, expected {expected_days}"
        );
        assert!(res.meta.balance_years.is_some());
        assert!(res.mahadashas.iter().all(|p| p.sub_periods.is_empty()));
    }
}

#[test]
fn jaimini_rashi_systems_emit_valid_sign_indices_and_classical_bounds() {
    let chart = sample_chart("1988-11-22", "14:15:00");
    let rashi_systems = [
        MultiDashaSystemId::Chara,
        MultiDashaSystemId::Narayana,
        MultiDashaSystemId::Sthira,
        MultiDashaSystemId::Mandooka,
        MultiDashaSystemId::Shoola,
        MultiDashaSystemId::NirayanaShoola,
        MultiDashaSystemId::Drig,
        MultiDashaSystemId::Trikona,
    ];
    for system in rashi_systems {
        let res = compute_multi_dasha(&MultiDashaRequest {
            system,
            chart: chart.clone(),
            target_iso_date: Some("2005-03-10".to_string()),
            depth: Some(2),
        })
        .expect("jaimini dasha should compute");
        assert_eq!(res.meta.category, DashaCategory::RashiJaimini);
        assert_eq!(res.mahadashas.len(), 12, "{system:?} should emit 12 sign periods");
        for md in &res.mahadashas {
            let sign = md.sign_index.expect("rashi period requires sign_index");
            assert!(sign < 12);
            assert_eq!(md.sub_periods.len(), 12, "{system:?} should emit 12 antardashas");
        }
        if system == MultiDashaSystemId::Shoola {
            let total_days: f64 = res.mahadashas.iter().map(|p| p.duration_days).sum();
            assert!((total_days - 108.0 * 365.25).abs() < 1e-3);
        }
    }
}

#[test]
fn kalachakra_reports_savya_or_apasavya_deha_and_jeeva_signs() {
    let chart = sample_chart("1996-07-04", "08:30:00");
    let res = compute_multi_dasha(&MultiDashaRequest {
        system: MultiDashaSystemId::Kalachakra,
        chart,
        target_iso_date: Some("2026-12-29".to_string()),
        depth: Some(2),
    })
    .expect("kalachakra should compute");
    assert_eq!(res.meta.category, DashaCategory::KalachakraSpecial);
    let mode = res.meta.kala_mode.expect("kalachakra needs kala_mode");
    assert!(mode == "Savya" || mode == "Apasavya");
    assert!(res.meta.deha_sign_index.expect("deha sign") < 12);
    assert!(res.meta.jeeva_sign_index.expect("jeeva sign") < 12);
    assert!(res.mahadashas.len() >= 9);
    assert!(res.active.is_some());
}

#[test]
fn sudarshana_chakra_covers_lagna_moon_sun_annual_progression() {
    let chart = sample_chart("1996-07-04", "08:30:00");
    let res = compute_multi_dasha(&MultiDashaRequest {
        system: MultiDashaSystemId::SudarshanaChakra,
        chart,
        target_iso_date: Some("2026-12-29".to_string()),
        depth: Some(2),
    })
    .expect("sudarshana should compute");
    assert_eq!(res.meta.category, DashaCategory::KalachakraSpecial);
    assert_eq!(res.mahadashas.len(), 120);
    assert!(res.mahadashas[0].identifier.starts_with("H1"));
    assert_eq!(res.mahadashas[0].sub_periods.len(), 12);
    let active = res.active.expect("sudarshana active lookup");
    assert_eq!(active.target_display, "29/12/2026");
}

#[test]
fn lookup_multi_dasha_at_rejects_out_of_range_and_invalid_dates() {
    let chart = sample_chart("1996-07-04", "08:30:00");
    let err_fmt = lookup_multi_dasha_at(MultiDashaSystemId::Vimshottari, &chart, "29-12-2026")
        .expect_err("non-ISO date must fail");
    assert_eq!(err_fmt.code, DomainErrorCode::InvalidInput);

    let err_early = lookup_multi_dasha_at(MultiDashaSystemId::Ashtottari, &chart, "1990-01-01")
        .expect_err("date before birth must fail");
    assert_eq!(err_early.code, DomainErrorCode::OutOfRangeDate);

    let ok_deep = lookup_multi_dasha_at(MultiDashaSystemId::Vimshottari, &chart, "2026-12-29")
        .expect("vimshottari deep lookup should succeed");
    assert!(ok_deep.sookshma.is_some());
    assert!(ok_deep.prana.is_some());
}
