//! WASM-safe integration tests for `kp`, `jaimini`, and `varshaphal` (zero `std::fs` or `std::time`).

use jyotish_core::contracts::{
    Ayanamsha, ChartInput, DomainErrorCode, EphemerisBackend, GrahaId, GrahaPosition, HouseCusp,
    HouseSystem, Language, NodeMode, VargaId,
};
use jyotish_core::dashas::{DashaSystem, DAYS_PER_YEAR};
use jyotish_core::ephemeris::compute_chart;
use jyotish_core::houses::rashi_house;
use jyotish_core::jaimini::{
    compute_argala, compute_arudha_padas, compute_chara_karakas, compute_jaimini_report,
    ArgalaStatus, KarakaRole, KarakaScheme,
};
use jyotish_core::kp::{
    compute_kp_report, compute_ruling_planets, compute_significators, kp_horary_division,
    resolve_kp_point, sign_lord, weekday_lord, KP_DIVISIONS, KP_DIVISION_COUNT,
};
use jyotish_core::vargas::map_varga_sign;
use jyotish_core::varshaphal::{
    compute_muntha_sign, compute_varshaphal, find_solar_return_jd, signed_angle_diff,
    solar_sidereal_lon,
};

fn mk_graha(graha: GrahaId, lon: f64, asc_deg: f64) -> GrahaPosition {
    let norm = lon.rem_euclid(360.0);
    let total_padas = ((norm * 3.0) / 10.0).floor().min(107.0) as u8;
    GrahaPosition {
        graha,
        longitude_deg: norm,
        sign_index: (norm / 30.0).floor() as u8,
        degree_in_sign: norm.rem_euclid(30.0),
        nakshatra_index: total_padas / 4,
        pada: (total_padas % 4) + 1,
        house_number: rashi_house(norm, asc_deg),
        speed_deg_per_day: 0.5,
        is_retrograde: false,
        is_combust: false,
    }
}

fn equal_cusps(start_deg: f64) -> Vec<HouseCusp> {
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

fn sample_chart_input(date_iso: &str, time_local: &str, ayanamsha: Ayanamsha) -> ChartInput {
    ChartInput {
        client_id: "test-client".into(),
        birth_date_iso: date_iso.into(),
        birth_time_local: time_local.into(),
        timezone_offset_minutes: 330,
        latitude_deg: 12.9716,
        longitude_deg: 77.5946,
        place_label: "Bengaluru".into(),
        birth_time_approximate: false,
        ayanamsha,
        node_mode: NodeMode::TrueNode,
        house_system: HouseSystem::Placidus,
        backend: EphemerisBackend::Moshier,
        language: Language::En,
    }
}

#[test]
fn kp_249_divisions_partition_circle_without_gaps_or_overlaps() {
    assert_eq!(KP_DIVISION_COUNT, 249);
    assert_eq!(KP_DIVISIONS.len(), 249);
    assert_eq!(KP_DIVISIONS[0].number, 1);
    assert_eq!(KP_DIVISIONS[0].start_arcsec, 0);
    assert_eq!(KP_DIVISIONS[0].end_arcsec, 2800); // Ketu 7 * 400" = 0°46'40"
    assert_eq!(KP_DIVISIONS[0].star_lord, GrahaId::Ketu);
    assert_eq!(KP_DIVISIONS[0].sub_lord, GrahaId::Ketu);

    let mut cursor = 0_u32;
    for (idx, div) in KP_DIVISIONS.iter().enumerate() {
        assert_eq!(div.number, (idx + 1) as u16);
        assert_eq!(div.start_arcsec, cursor, "gap or overlap at division {}", div.number);
        assert!(div.end_arcsec > div.start_arcsec);
        assert_eq!(div.sign_lord, sign_lord(div.sign_index));
        cursor = div.end_arcsec;
    }
    assert_eq!(cursor, 1_296_000); // exact 360° in arcseconds
    assert_eq!(KP_DIVISIONS[248].number, 249);
    assert_eq!(KP_DIVISIONS[248].sign_index, 11);

    // Exact 6 sign splits: 30°, 90°, 150°, 210°, 270°, 330° (108000" * {1,3,5,7,9,11}).
    for k in [1_u32, 3, 5, 7, 9, 11] {
        let boundary = k * 108_000;
        let before = KP_DIVISIONS.iter().find(|d| d.end_arcsec == boundary).expect("before");
        let after = KP_DIVISIONS.iter().find(|d| d.start_arcsec == boundary).expect("after");
        assert_eq!(before.star_lord, after.star_lord);
        assert_eq!(before.sub_lord, after.sub_lord);
        assert_ne!(before.sign_index, after.sign_index);
    }

    assert!(kp_horary_division(0).is_err());
    assert!(kp_horary_division(250).is_err());
    assert_eq!(kp_horary_division(1).expect("div 1").sub_lord, GrahaId::Ketu);
    assert_eq!(kp_horary_division(249).expect("div 249").sign_index, 11);
}

#[test]
fn kp_point_resolution_ruling_planets_and_abcd_significators() {
    // Sign boundary inside Krittika (Sun star, Rahu sub): continuous star/sub/sub-sub.
    let p_before = resolve_kp_point(29.999).expect("before 30°");
    let p_after = resolve_kp_point(30.001).expect("after 30°");
    assert_eq!(p_before.sign_index, 0);
    assert_eq!(p_after.sign_index, 1);
    assert_eq!(p_before.star_lord, GrahaId::Sun);
    assert_eq!(p_after.star_lord, GrahaId::Sun);
    assert_eq!(p_before.sub_lord, GrahaId::Rahu);
    assert_eq!(p_after.sub_lord, GrahaId::Rahu);
    assert_eq!(p_before.horary_number + 1, p_after.horary_number);

    // Non-finite rejected.
    assert_eq!(
        resolve_kp_point(f64::NAN).expect_err("NaN rejected").code,
        DomainErrorCode::InvalidInput
    );

    // J2000.0 (2000-01-01 12:00 UT) is Saturday -> Saturn day lord.
    assert_eq!(weekday_lord(2451545.0).expect("sat"), GrahaId::Saturn);
    assert_eq!(weekday_lord(2451546.0).expect("sun"), GrahaId::Sun);

    let rp = compute_ruling_planets(2451545.0, 0.2, 30.001).expect("ruling planets");
    assert_eq!(rp.day_lord, GrahaId::Saturn);
    assert_eq!(rp.moon_sign_lord, GrahaId::Mars);
    assert_eq!(rp.moon_star_lord, GrahaId::Ketu);
    assert_eq!(rp.moon_sub_lord, GrahaId::Ketu);
    assert_eq!(rp.lagna_sign_lord, GrahaId::Venus);
    assert_eq!(rp.lagna_star_lord, GrahaId::Sun);
    assert_eq!(rp.lagna_sub_lord, GrahaId::Rahu);
    assert!(!rp.unique_rulers.is_empty());

    // 4-Step ABCD significators for House 1 (Aries cusp at 0°, owner Mars):
    // - Moon at 15° (Bharani -> Venus star) occupies House 1 -> B = [Moon]
    // - Venus at 45° (Rohini -> Moon star) is in star of occupant Moon -> A = [Venus]
    // - Sun at 200° (Vishakha -> Jupiter star), Mars at 20° (Bharani -> Venus star)
    // - Rahu at 10° (Ashwini -> Ketu star) occupies House 1 -> B contains Rahu
    // - Jupiter at 270° (U.Ashadha -> Sun star)
    // - Mercury at 150° (U.Phalguni -> Sun star)
    // - Saturn at 31° (Krittika -> Sun star)
    // - Ketu at 190° (Swati -> Rahu star) -> star of occupant Rahu -> A contains Ketu
    let cusps = equal_cusps(0.0);
    let grahas = vec![
        mk_graha(GrahaId::Sun, 200.0, 0.0),
        mk_graha(GrahaId::Moon, 15.0, 0.0),
        mk_graha(GrahaId::Mars, 20.0, 0.0),
        mk_graha(GrahaId::Mercury, 150.0, 0.0),
        mk_graha(GrahaId::Jupiter, 270.0, 0.0),
        mk_graha(GrahaId::Venus, 45.0, 0.0),
        mk_graha(GrahaId::Saturn, 31.0, 0.0),
        mk_graha(GrahaId::Rahu, 10.0, 0.0),
        mk_graha(GrahaId::Ketu, 190.0, 0.0),
    ];
    let sigs = compute_significators(&grahas, &cusps).expect("sigs");
    assert_eq!(sigs.len(), 12);
    let h1 = &sigs[0];
    assert_eq!(h1.house_number, 1);
    assert!(h1.grade_a.contains(&GrahaId::Venus));
    assert!(h1.grade_a.contains(&GrahaId::Ketu));
    assert!(h1.grade_b.contains(&GrahaId::Moon));
    assert!(h1.grade_b.contains(&GrahaId::Mars));
    assert!(h1.grade_b.contains(&GrahaId::Rahu));
    assert!(h1.grade_d.contains(&GrahaId::Mars));
    // House 1 owner Mars is in Bharani (Venus star); Venus is in star of Moon;
    // any planet in star of Mars (Mrigashira/Chitra/Dhanishta) would be in grade_c.
    assert!(h1.grade_c.is_empty());

    // Full KP report with horary lock & query house highlighting.
    let chart = compute_chart(&sample_chart_input("1990-05-15", "06:30", Ayanamsha::Kp))
        .expect("kp chart");
    let report = compute_kp_report(&chart, Some(108), Some(7)).expect("kp report");
    assert_eq!(report.horary_number, Some(108));
    assert_eq!(report.query_house, Some(7));
    assert_eq!(report.grahas.len(), 9);
    assert_eq!(report.cusps.len(), 12);
    assert_eq!(report.highlighted_significators, report.significators[6].all_significators);
}

#[test]
fn jaimini_7_vs_8_karakas_and_karakamsha() {
    // Rahu at 1.5° in sign -> effective degree 30.0 - 1.5 = 28.5° (highest in 8-Karaka!).
    // Saturn at 25.0° -> highest in 7-Karaka!
    let grahas = vec![
        mk_graha(GrahaId::Sun, 10.0, 0.0),      // 10°
        mk_graha(GrahaId::Moon, 35.0, 0.0),     // 5°
        mk_graha(GrahaId::Mars, 68.0, 0.0),     // 8°
        mk_graha(GrahaId::Mercury, 102.0, 0.0), // 12°
        mk_graha(GrahaId::Jupiter, 138.0, 0.0), // 18°
        mk_graha(GrahaId::Venus, 172.0, 0.0),   // 22°
        mk_graha(GrahaId::Saturn, 205.0, 0.0),  // 25°
        mk_graha(GrahaId::Rahu, 211.5, 0.0),    // 1.5° -> 28.5° reversed
        mk_graha(GrahaId::Ketu, 31.5, 0.0),     // excluded
    ];

    let k7 = compute_chara_karakas(&grahas, KarakaScheme::Seven).expect("7 karakas");
    assert_eq!(k7.len(), 7);
    assert_eq!(k7[0].role, KarakaRole::AK);
    assert_eq!(k7[0].graha, GrahaId::Saturn);
    assert_eq!(k7[6].role, KarakaRole::DK);
    assert_eq!(k7[6].graha, GrahaId::Moon);
    assert!(k7.iter().all(|k| k.graha != GrahaId::Rahu && k.graha != GrahaId::Ketu));

    let k8 = compute_chara_karakas(&grahas, KarakaScheme::Eight).expect("8 karakas");
    assert_eq!(k8.len(), 8);
    assert_eq!(k8[0].role, KarakaRole::AK);
    assert_eq!(k8[0].graha, GrahaId::Rahu);
    assert!((k8[0].effective_degree - 28.5).abs() < 1e-9);
    assert_eq!(k8[1].role, KarakaRole::AmK);
    assert_eq!(k8[1].graha, GrahaId::Saturn);
    assert_eq!(k8[4].role, KarakaRole::PiK);
    assert_eq!(k8[7].role, KarakaRole::DK);
    assert_eq!(k8[7].graha, GrahaId::Moon);

    let report7 = compute_jaimini_report(0, &grahas, KarakaScheme::Seven).expect("report 7");
    let expected_km7 = map_varga_sign(VargaId::D9, 205.0).expect("d9 saturn");
    assert_eq!(report7.karakamsha_sign_index, expected_km7);

    let report8 = compute_jaimini_report(0, &grahas, KarakaScheme::Eight).expect("report 8");
    let expected_km8 = map_varga_sign(VargaId::D9, 211.5).expect("d9 rahu");
    assert_eq!(report8.karakamsha_sign_index, expected_km8);
}

#[test]
fn jaimini_arudha_padas_handle_same_sign_and_7th_exceptions() {
    // Aries Lagna (0):
    // - H1 (Ar=0, lord Mars): Mars in Ar (d=0) -> raw=0 (same) -> exception: 10th from Ar = Cp(9)!
    // - H2 (Ta=1, lord Venus): Venus in Le (d=3) -> raw=Sc(7, 7th from Ta) -> exception: 4th from Ta = Le(4)!
    // - H3 (Ge=2, lord Merc): Merc in Sg (d=6) -> raw=Ge(2, same) -> exception: 10th from Ge = Pi(11)!
    // - H4 (Cn=3, lord Moon): Moon in Ar (d=9) -> raw=Cp(9, 7th from Cn) -> exception: 4th from Cn = Li(6)!
    // - H12 (Pi=11, lord Jup): Jup in Ta (d=2) -> raw=Cn(3, normal, no exception)!
    let grahas = vec![
        mk_graha(GrahaId::Sun, 0.0, 0.0),       // Ar
        mk_graha(GrahaId::Moon, 10.0, 0.0),     // Ar (d=9 from Cn)
        mk_graha(GrahaId::Mars, 5.0, 0.0),      // Ar (d=0 from Ar)
        mk_graha(GrahaId::Mercury, 250.0, 0.0), // Sg (d=6 from Ge)
        mk_graha(GrahaId::Jupiter, 40.0, 0.0),  // Ta (d=2 from Pi)
        mk_graha(GrahaId::Venus, 130.0, 0.0),   // Le (d=3 from Ta)
        mk_graha(GrahaId::Saturn, 275.0, 0.0),  // Cp
        mk_graha(GrahaId::Rahu, 300.0, 0.0),    // Aq
        mk_graha(GrahaId::Ketu, 120.0, 0.0),    // Le
    ];
    let padas = compute_arudha_padas(0, &grahas).expect("padas");
    assert_eq!(padas.len(), 12);

    assert_eq!(padas[0].label, "AL");
    assert_eq!(padas[0].sign_index, 9);
    assert!(padas[0].exception_applied);

    assert_eq!(padas[1].label, "A2");
    assert_eq!(padas[1].sign_index, 4);
    assert!(padas[1].exception_applied);

    assert_eq!(padas[2].label, "A3");
    assert_eq!(padas[2].sign_index, 11);
    assert!(padas[2].exception_applied);

    assert_eq!(padas[3].label, "A4");
    assert_eq!(padas[3].sign_index, 6);
    assert!(padas[3].exception_applied);

    assert_eq!(padas[11].label, "UL");
    assert_eq!(padas[11].sign_index, 3);
    assert!(!padas[11].exception_applied);
}

#[test]
fn jaimini_argala_and_virodhargala_status_evaluation() {
    // Aries Lagna (0), evaluating House 1 (Ar=0):
    // - 2nd (Ta=1): Sun, Moon (2 planets) vs 12th (Pi=11): Mars (1 planet) -> Prevails
    // - 4th (Cn=3): Jupiter (1) vs 10th (Cp=9): empty (0) -> Unobstructed
    // - 11th (Aq=10): Mercury (1) vs 3rd (Ge=2): Saturn, Rahu (2) -> Obstructed
    // - 5th (Le=4): Venus (1) vs 8th (Sc=7): Ketu (1) -> Balanced
    let grahas = vec![
        mk_graha(GrahaId::Sun, 40.0, 0.0),     // H2
        mk_graha(GrahaId::Moon, 50.0, 0.0),    // H2
        mk_graha(GrahaId::Mars, 340.0, 0.0),   // H12
        mk_graha(GrahaId::Jupiter, 100.0, 0.0), // H4
        mk_graha(GrahaId::Mercury, 310.0, 0.0), // H11
        mk_graha(GrahaId::Saturn, 70.0, 0.0),  // H3
        mk_graha(GrahaId::Rahu, 80.0, 0.0),    // H3
        mk_graha(GrahaId::Venus, 130.0, 0.0),  // H5
        mk_graha(GrahaId::Ketu, 220.0, 0.0),   // H8
    ];
    let argalas = compute_argala(0, 1, &grahas).expect("argala h1");
    assert_eq!(argalas.len(), 4);

    assert_eq!(argalas[0].argala_offset, 2);
    assert_eq!(argalas[0].virodha_offset, 12);
    assert_eq!(argalas[0].status, ArgalaStatus::Prevails);

    assert_eq!(argalas[1].argala_offset, 4);
    assert_eq!(argalas[1].virodha_offset, 10);
    assert_eq!(argalas[1].status, ArgalaStatus::Unobstructed);

    assert_eq!(argalas[2].argala_offset, 11);
    assert_eq!(argalas[2].virodha_offset, 3);
    assert_eq!(argalas[2].status, ArgalaStatus::Obstructed);

    assert_eq!(argalas[3].argala_offset, 5);
    assert_eq!(argalas[3].virodha_offset, 8);
    assert_eq!(argalas[3].status, ArgalaStatus::Balanced);
}

#[test]
fn varshaphal_solar_return_converges_and_handles_zero_360_wraparound() {
    assert!((signed_angle_diff(0.1, 359.9) - 0.2).abs() < 1e-9);
    assert!((signed_angle_diff(359.9, 0.1) + 0.2).abs() < 1e-9);

    // Mid-year natal chart (May 1990 -> target year 2026).
    let natal = compute_chart(&sample_chart_input("1990-05-15", "06:30", Ayanamsha::Lahiri))
        .expect("natal chart");
    let natal_sun = natal.grahas.iter().find(|g| g.graha == GrahaId::Sun).expect("sun").longitude_deg;
    let vp = compute_varshaphal(&natal, 2026).expect("varshaphal 2026");

    let ret_sun = solar_sidereal_lon(vp.solar_return_jd_ut, Ayanamsha::Lahiri).expect("ret sun");
    assert!(signed_angle_diff(ret_sun, natal_sun).abs() < 1e-5);
    assert_eq!(vp.target_year, 2026);
    assert_eq!(vp.completed_years, 36);
    assert_eq!(vp.muntha_sign_index, compute_muntha_sign((natal.ascendant_deg / 30.0).floor() as u8, 36));
    assert!(!vp.mudda_dashas.is_empty());
    assert_eq!(vp.mudda_dashas[0].system, DashaSystem::Mudda);
    let mudda_days: f64 = vp.mudda_dashas.iter().map(|p| p.duration_days).sum();
    assert!((mudda_days - DAYS_PER_YEAR).abs() < 1e-6);

    // Wrap-around test: Mesha Sankranti (~April 14, 1990 -> sidereal Sun very close to 0°/360°).
    let cusp_natal = compute_chart(&sample_chart_input("1990-04-14", "08:00", Ayanamsha::Lahiri))
        .expect("cusp chart");
    let cusp_sun = cusp_natal.grahas.iter().find(|g| g.graha == GrahaId::Sun).expect("sun").longitude_deg;
    assert!(!(2.0..=358.0).contains(&cusp_sun), "expected near 0°/360°, got {cusp_sun}");
    let sr_jd = find_solar_return_jd(cusp_natal.julian_day_ut, cusp_sun, 2025, Ayanamsha::Lahiri)
        .expect("wrap solar return");
    let sr_sun = solar_sidereal_lon(sr_jd, Ayanamsha::Lahiri).expect("sr sun");
    assert!(signed_angle_diff(sr_sun, cusp_sun).abs() < 1e-5);

    // Invalid year / non-finite input rejected cleanly.
    assert_eq!(
        find_solar_return_jd(f64::NAN, 10.0, 2025, Ayanamsha::Lahiri)
            .expect_err("NaN rejected")
            .code,
        DomainErrorCode::InvalidInput
    );
    assert_eq!(
        find_solar_return_jd(natal.julian_day_ut, natal_sun, 9999, Ayanamsha::Lahiri)
            .expect_err("out of range rejected")
            .code,
        DomainErrorCode::OutOfRangeDate
    );
}
