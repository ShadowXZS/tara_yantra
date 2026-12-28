//! WASM-safe integration tests for `houses`, `vargas`, and `dashas` (zero `std::fs` or `std::time`).

use jyotish_core::contracts::{DomainErrorCode, GrahaId, GrahaPosition, HouseCusp, HouseSystem, VargaId};
use jyotish_core::dashas::{
    compute_chara_dashas, compute_mudda_dashas, compute_vimshottari_balance,
    compute_vimshottari_mahadashas, compute_vimshottari_subperiods, compute_yogini_dashas,
    find_period_at, lookup_vimshottari_at, DashaLevel, DashaSystem, YoginiId, DAYS_PER_YEAR,
    VIMSHOTTARI_CYCLE_YEARS, YOGINI_CYCLE_YEARS,
};
use jyotish_core::houses::{
    bhava_house, compute_bhava_chalit, rashi_house, sripati_cusps_from_midpoints, whole_sign_cusps,
};
use jyotish_core::vargas::{
    compute_all_varga_positions, compute_all_vargas, map_varga_position, map_varga_sign, ALL_VARGAS,
};

fn mk_graha(graha: GrahaId, lon: f64, asc_deg: f64) -> GrahaPosition {
    let norm = lon.rem_euclid(360.0);
    let sign_index = (norm / 30.0).floor() as u8;
    let total_padas = ((norm * 3.0) / 10.0).floor().min(107.0) as u8;
    GrahaPosition {
        graha,
        longitude_deg: norm,
        sign_index,
        degree_in_sign: norm.rem_euclid(30.0),
        nakshatra_index: total_padas / 4,
        pada: (total_padas % 4) + 1,
        house_number: rashi_house(norm, asc_deg),
        speed_deg_per_day: 0.5,
        is_retrograde: false,
        is_combust: false,
    }
}

fn equal_shifted_cusps(start_deg: f64) -> Vec<HouseCusp> {
    (0..12)
        .map(|i| {
            let lon = (start_deg + (i as f64) * 30.0).rem_euclid(360.0);
            HouseCusp {
                house_number: (i + 1) as u8,
                longitude_deg: lon,
                sign_index: (lon / 30.0).floor() as u8,
            }
        })
        .collect()
}

#[test]
fn whole_sign_cusps_and_bhava_chalit_produce_zero_shifts() {
    let asc = 17.5;
    let cusps = whole_sign_cusps(asc);
    assert_eq!(cusps.len(), 12);
    assert_eq!(cusps[0].house_number, 1);
    assert!((cusps[0].longitude_deg - 0.0).abs() < 1e-9);
    assert_eq!(cusps[11].sign_index, 11);

    let grahas = vec![
        mk_graha(GrahaId::Sun, 2.0, asc),
        mk_graha(GrahaId::Moon, 29.9, asc),
        mk_graha(GrahaId::Mars, 61.0, asc),
    ];
    let report = compute_bhava_chalit(HouseSystem::WholeSign, asc, &[], &grahas)
        .expect("whole sign report");
    assert_eq!(report.house_system, HouseSystem::WholeSign);
    assert_eq!(report.placements.len(), 3);
    assert!(report.shifts.is_empty());
    assert_eq!(report.placements[2].rashi_house, 3);
    assert_eq!(report.placements[2].bhava_house, 3);
}

#[test]
fn sripati_midpoints_and_placidus_detect_bhava_chalit_shifts() {
    let asc = 15.0;
    let mc = 285.0;
    let sripati = sripati_cusps_from_midpoints(asc, mc).expect("sripati cusps");
    assert_eq!(sripati.len(), 12);
    assert!((sripati[0].longitude_deg - 0.0).abs() < 1e-9);
    assert!((sripati[3].longitude_deg - 90.0).abs() < 1e-9);
    assert!((sripati[9].longitude_deg - 270.0).abs() < 1e-9);

    // Shifted Placidus/Sripati cusps: House 1 spans [5°, 35°), House 2 spans [35°, 65°)...
    let shifted = equal_shifted_cusps(5.0);
    let grahas = vec![
        mk_graha(GrahaId::Sun, 2.0, 15.0),    // Rashi H1, Bhava H12 (delta -1)
        mk_graha(GrahaId::Jupiter, 37.0, 15.0), // Rashi H2, Bhava H2 (no shift)
        mk_graha(GrahaId::Mars, 358.0, 15.0),  // Rashi H12, Bhava H12 (no shift)
    ];

    assert_eq!(bhava_house(2.0, &shifted).expect("bhava house"), 12);
    let report = compute_bhava_chalit(HouseSystem::Placidus, 15.0, &shifted, &grahas)
        .expect("placidus report");
    assert_eq!(report.shifts.len(), 1);
    let shift = &report.shifts[0];
    assert_eq!(shift.graha, GrahaId::Sun);
    assert_eq!(shift.rashi_house, 1);
    assert_eq!(shift.bhava_house, 12);
    assert_eq!(shift.shift_delta, -1);
    assert!((shift.crossed_cusp_deg - 5.0).abs() < 1e-9);

    // Forward shift across cusp: cusp starts at 355°, Sun at 358° (Rashi H12, Bhava H1, delta +1).
    let back_shifted = equal_shifted_cusps(355.0);
    let fwd_grahas = vec![mk_graha(GrahaId::Venus, 358.0, 15.0)];
    let fwd = compute_bhava_chalit(HouseSystem::Sripati, 15.0, &back_shifted, &fwd_grahas)
        .expect("sripati forward shift");
    assert_eq!(fwd.shifts.len(), 1);
    assert_eq!(fwd.shifts[0].rashi_house, 12);
    assert_eq!(fwd.shifts[0].bhava_house, 1);
    assert_eq!(fwd.shifts[0].shift_delta, 1);
    assert!((fwd.shifts[0].crossed_cusp_deg - 355.0).abs() < 1e-9);
}

#[test]
fn bhava_chalit_rejects_invalid_cusps_and_non_finite_degrees() {
    let err = compute_bhava_chalit(HouseSystem::Placidus, 15.0, &[], &[])
        .expect_err("empty cusps must fail for Placidus");
    assert_eq!(err.code, DomainErrorCode::InvalidInput);

    let err_nan = compute_bhava_chalit(HouseSystem::WholeSign, f64::NAN, &[], &[])
        .expect_err("NaN ascendant must fail");
    assert_eq!(err_nan.code, DomainErrorCode::InvalidInput);
}

#[test]
fn all_16_vargas_stay_in_bounds_on_odd_even_and_boundary_degrees() {
    let samples = [
        0.0, 0.4999, 0.5, 2.5, 4.9999, 5.0, 14.9999, 15.0, 29.999, 30.0, 59.999, 89.999, 120.0,
        179.999, 239.999, 300.0, 359.999, -0.001,
    ];
    for lon in samples {
        let positions = compute_all_varga_positions(lon).expect("valid longitude");
        assert_eq!(positions.len(), ALL_VARGAS.len());
        for pos in positions {
            assert!(pos.sign_index < 12, "varga={:?} lon={lon} sign={}", pos.varga, pos.sign_index);
            assert!(
                (0.0..30.0).contains(&pos.degree_in_sign),
                "varga={:?} lon={lon} deg={}",
                pos.varga,
                pos.degree_in_sign
            );
        }
    }

    assert_eq!(
        map_varga_position(VargaId::D9, f64::INFINITY).expect_err("inf rejected").code,
        DomainErrorCode::InvalidInput
    );
}

#[test]
fn classical_shodashvarga_reference_mappings_match_bphs() {
    // D2 Hora: Odd (Aries) -> Leo/Cancer; Even (Taurus) -> Cancer/Leo.
    assert_eq!(map_varga_sign(VargaId::D2, 1.0).expect("d2 odd 1"), 4);
    assert_eq!(map_varga_sign(VargaId::D2, 20.0).expect("d2 odd 2"), 3);
    assert_eq!(map_varga_sign(VargaId::D2, 31.0).expect("d2 even 1"), 3);
    assert_eq!(map_varga_sign(VargaId::D2, 50.0).expect("d2 even 2"), 4);

    // D3 Drekkana: Aries 0..10->Ar(0), 10..20->Le(4), 20..30->Sg(8).
    assert_eq!(map_varga_sign(VargaId::D3, 0.0).expect("d3"), 0);
    assert_eq!(map_varga_sign(VargaId::D3, 15.0).expect("d3"), 4);
    assert_eq!(map_varga_sign(VargaId::D3, 29.999).expect("d3"), 8);

    // D4 Chaturthamsha: Aries -> Ar(0), Cn(3), Li(6), Cp(9).
    assert_eq!(map_varga_sign(VargaId::D4, 29.999).expect("d4"), 9);

    // D7 Saptamsha: Odd starts same sign, Even starts 7th from sign.
    assert_eq!(map_varga_sign(VargaId::D7, 0.0).expect("d7 odd"), 0);
    assert_eq!(map_varga_sign(VargaId::D7, 30.0).expect("d7 even"), 7);

    // D9 Navamsha: Fire->Ar(0), Earth->Cp(9), Air->Li(6), Water->Cn(3).
    assert_eq!(map_varga_sign(VargaId::D9, 0.0).expect("d9 ar"), 0);
    assert_eq!(map_varga_sign(VargaId::D9, 30.0).expect("d9 ta"), 9);
    assert_eq!(map_varga_sign(VargaId::D9, 60.0).expect("d9 ge"), 6);
    assert_eq!(map_varga_sign(VargaId::D9, 90.0).expect("d9 cn"), 3);
    assert_eq!(map_varga_sign(VargaId::D9, 29.999).expect("d9 ar end"), 8);

    // D10 Dashamsha: Odd starts same, Even starts 9th.
    assert_eq!(map_varga_sign(VargaId::D10, 0.0).expect("d10 odd"), 0);
    assert_eq!(map_varga_sign(VargaId::D10, 30.0).expect("d10 even"), 9);

    // D12 Dwadashamsha, D16, D20, D24, D27, D30, D40, D45, D60.
    assert_eq!(map_varga_sign(VargaId::D12, 29.999).expect("d12"), 11);
    assert_eq!(map_varga_sign(VargaId::D16, 30.0).expect("d16 fixed"), 4);
    assert_eq!(map_varga_sign(VargaId::D20, 30.0).expect("d20 fixed"), 8);
    assert_eq!(map_varga_sign(VargaId::D24, 0.0).expect("d24 odd"), 4);
    assert_eq!(map_varga_sign(VargaId::D24, 30.0).expect("d24 even"), 3);
    assert_eq!(map_varga_sign(VargaId::D27, 30.0).expect("d27 earth"), 3);
    assert_eq!(map_varga_sign(VargaId::D30, 0.0).expect("d30 odd mars"), 0);
    assert_eq!(map_varga_sign(VargaId::D30, 29.999).expect("d30 odd venus"), 6);
    assert_eq!(map_varga_sign(VargaId::D30, 30.0).expect("d30 even venus"), 1);
    assert_eq!(map_varga_sign(VargaId::D30, 59.999).expect("d30 even mars"), 7);
    assert_eq!(map_varga_sign(VargaId::D40, 0.0).expect("d40 odd"), 0);
    assert_eq!(map_varga_sign(VargaId::D40, 30.0).expect("d40 even"), 6);
    assert_eq!(map_varga_sign(VargaId::D45, 60.0).expect("d45 dual"), 8);
    assert_eq!(map_varga_sign(VargaId::D60, 0.0).expect("d60 start"), 0);
    assert_eq!(map_varga_sign(VargaId::D60, 29.999).expect("d60 end"), 11);

    let grahas = vec![mk_graha(GrahaId::Sun, 10.0, 0.0), mk_graha(GrahaId::Moon, 45.0, 0.0)];
    let summaries = compute_all_vargas(0.0, &grahas).expect("all vargas");
    assert_eq!(summaries.len(), 16);
    assert_eq!(summaries[0].varga, VargaId::D1);
    assert_eq!(summaries[15].varga, VargaId::D60);
    assert_eq!(summaries[5].varga, VargaId::D9);
    assert_eq!(summaries[5].graha_signs.len(), 2);
}

#[test]
fn vimshottari_birth_balance_and_five_level_hierarchy_sum_cleanly() {
    let birth_jd = 2451545.0; // J2000.0
    // Midpoint of Ashwini (0° to 13°20'): Ketu lord (7 yrs), 50% remaining = 3.5 yrs.
    let moon_ashwini_mid = 360.0 / 54.0;
    let bal = compute_vimshottari_balance(moon_ashwini_mid).expect("balance");
    assert_eq!(bal.nakshatra_index, 0);
    assert_eq!(bal.starting_lord, GrahaId::Ketu);
    assert!((bal.elapsed_fraction - 0.5).abs() < 1e-9);
    assert!((bal.balance_years - 3.5).abs() < 1e-9);

    let mds = compute_vimshottari_mahadashas(moon_ashwini_mid, birth_jd).expect("mds");
    assert_eq!(mds.len(), 10); // birth balance + 8 full + wrap tail = exact 120 yrs
    let total_md_days: f64 = mds.iter().map(|p| p.duration_days).sum();
    assert!((total_md_days - VIMSHOTTARI_CYCLE_YEARS * DAYS_PER_YEAR).abs() < 1e-6);
    assert!((mds[0].duration_days - 3.5 * DAYS_PER_YEAR).abs() < 1e-6);

    // Expand full 5-level cascade from a full Mahadasha and verify exact duration sums.
    let full_md = &mds[1]; // Venus 20 yrs
    assert_eq!(full_md.lord, Some(GrahaId::Venus));
    let ads = compute_vimshottari_subperiods(full_md, DashaLevel::Antardasha).expect("ads");
    assert_eq!(ads.len(), 9);
    assert!((ads.iter().map(|p| p.duration_days).sum::<f64>() - full_md.duration_days).abs() < 1e-6);

    let pds = compute_vimshottari_subperiods(&ads[0], DashaLevel::Pratyantardasha).expect("pds");
    assert!((pds.iter().map(|p| p.duration_days).sum::<f64>() - ads[0].duration_days).abs() < 1e-6);

    let sookshmas = compute_vimshottari_subperiods(&pds[0], DashaLevel::Sookshma).expect("sookshma");
    assert!((sookshmas.iter().map(|p| p.duration_days).sum::<f64>() - pds[0].duration_days).abs() < 1e-6);

    let pranas = compute_vimshottari_subperiods(&sookshmas[0], DashaLevel::Prana).expect("prana");
    assert!((pranas.iter().map(|p| p.duration_days).sum::<f64>() - sookshmas[0].duration_days).abs() < 1e-6);

    // Direct 5-level lookup at birth + 10.25 years.
    let target = birth_jd + 10.25 * DAYS_PER_YEAR;
    let stack = lookup_vimshottari_at(moon_ashwini_mid, birth_jd, target).expect("lookup");
    assert_eq!(stack.mahadasha.lord, Some(GrahaId::Venus));
    for p in [&stack.mahadasha, &stack.antardasha, &stack.pratyantardasha, &stack.sookshma, &stack.prana] {
        assert!(p.start_jd <= target && target < p.end_jd);
    }
    assert!(stack.mahadasha.start_jd <= stack.antardasha.start_jd);
    assert!(stack.antardasha.end_jd <= stack.mahadasha.end_jd);
    assert!(stack.sookshma.start_jd <= stack.prana.start_jd);
    assert!(stack.prana.end_jd <= stack.sookshma.end_jd);

    let md_idx = find_period_at(&mds, target).expect("binary search md");
    assert_eq!(mds[md_idx].lord, Some(GrahaId::Venus));
}

#[test]
fn yogini_chara_and_mudda_dashas_compute_and_query_deterministically() {
    let birth_jd = 2451545.0;
    let moon_deg = 0.0; // Ashwini start -> Bhramari (4 yrs)

    let yoginis = compute_yogini_dashas(moon_deg, birth_jd).expect("yogini");
    assert_eq!(yoginis.len(), 8);
    assert_eq!(yoginis[0].system, DashaSystem::Yogini);
    assert_eq!(yoginis[0].yogini, Some(YoginiId::Bhramari));
    let total_yogini: f64 = yoginis.iter().map(|p| p.duration_days).sum();
    assert!((total_yogini - YOGINI_CYCLE_YEARS * DAYS_PER_YEAR).abs() < 1e-6);
    assert_eq!(find_period_at(&yoginis, birth_jd + 100.0), Some(0));

    // Chara Dasha: Aries Lagna (9th is Sg -> direct), Mars in Taurus (1 yr for Aries).
    let grahas = vec![
        mk_graha(GrahaId::Sun, 0.0, 0.0),
        mk_graha(GrahaId::Moon, 90.0, 0.0),
        mk_graha(GrahaId::Mars, 35.0, 0.0),
        mk_graha(GrahaId::Mercury, 60.0, 0.0),
        mk_graha(GrahaId::Jupiter, 240.0, 0.0),
        mk_graha(GrahaId::Venus, 30.0, 0.0),
        mk_graha(GrahaId::Saturn, 270.0, 0.0),
        mk_graha(GrahaId::Rahu, 300.0, 0.0),
        mk_graha(GrahaId::Ketu, 120.0, 0.0),
    ];
    let charas = compute_chara_dashas(0, &grahas, birth_jd).expect("chara");
    assert_eq!(charas.len(), 12);
    assert_eq!(charas[0].system, DashaSystem::Chara);
    assert_eq!(charas[0].sign_index, Some(0));
    assert!((charas[0].duration_days - 1.0 * DAYS_PER_YEAR).abs() < 1e-6);
    for p in &charas {
        let yrs = p.duration_days / DAYS_PER_YEAR;
        assert!((1.0..=12.0).contains(&yrs));
    }
    assert!(find_period_at(&charas, birth_jd + 180.0).is_some());

    // Mudda Dasha: full cycle sums strictly to DAYS_PER_YEAR.
    let muddas = compute_mudda_dashas(moon_deg, birth_jd).expect("mudda");
    assert_eq!(muddas[0].system, DashaSystem::Mudda);
    assert_eq!(muddas.len(), 9);
    let total_mudda: f64 = muddas.iter().map(|p| p.duration_days).sum();
    assert!((total_mudda - DAYS_PER_YEAR).abs() < 1e-6);
    assert!(find_period_at(&muddas, birth_jd + 200.0).is_some());
    assert!(find_period_at(&muddas, birth_jd + DAYS_PER_YEAR + 1.0).is_none());
}

#[test]
fn dasha_lookup_rejects_out_of_range_target_timestamp() {
    let err = lookup_vimshottari_at(10.0, 2451545.0, 2451544.0)
        .expect_err("target before birth must fail");
    assert_eq!(err.code, DomainErrorCode::OutOfRangeDate);

    let err_far = lookup_vimshottari_at(10.0, 2451545.0, 2451545.0 + 121.0 * DAYS_PER_YEAR)
        .expect_err("target past 120 yrs must fail");
    assert_eq!(err_far.code, DomainErrorCode::OutOfRangeDate);
}
