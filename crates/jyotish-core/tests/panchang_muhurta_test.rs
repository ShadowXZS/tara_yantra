//! WASM-safe integration tests for location-aware Panchang (`panchang`) and
//! 60-day multi-member Kutumba Muhurta reverse-finder (`muhurta`).
//! Zero `std::fs` or `std::time` imports; deterministic JD-based assertions only.

use jyotish_core::contracts::{Ayanamsha, DomainErrorCode, GrahaId};
use jyotish_core::muhurta::{
    find_kutumba_muhurtas, is_papakartari, FamilyMemberNatal, MuhurtaEventKind, MuhurtaRequest,
};
use jyotish_core::panchang::{
    compute_chandrabala, compute_panchang, compute_timeline_markers, compute_tarabala,
    is_gandanta_degree, is_panchaka_longitude, KaranaKind, Paksha, PanchangInput, TarabalaKind,
    TimelineMarkerKind, BENGALURU_LAT_DEG, BENGALURU_LON_DEG, IST_OFFSET_MINUTES,
};

/// 2026-01-15 00:00:00 UTC (JD_UT = 2461055.5) — deterministic anchor in Moshier range.
const JD_2026_01_15_UTC: f64 = 2461055.5;
/// 2026-03-03 11:30:00 UTC — near a total lunar eclipse (March 2026 eclipse window).
const JD_2026_02_10_UTC: f64 = 2461081.5;

fn bengaluru_input(jd_ut: f64) -> PanchangInput {
    PanchangInput::bengaluru(jd_ut, Ayanamsha::Lahiri)
}

#[test]
fn bengaluru_panchang_computes_sunrise_sunset_and_five_limbs() {
    let p = compute_panchang(&bengaluru_input(JD_2026_01_15_UTC)).expect("panchang ok");
    assert_eq!(p.latitude_deg, BENGALURU_LAT_DEG);
    assert_eq!(p.longitude_deg, BENGALURU_LON_DEG);
    assert_eq!(p.timezone_offset_minutes, IST_OFFSET_MINUTES);

    // Sunrise in Bengaluru in Jan (~06:45 IST -> ~01:15 UTC) and sunset (~18:10 IST -> ~12:40 UTC).
    assert!(p.sunset_jd_ut > p.sunrise_jd_ut);
    assert!((11.0..=12.5).contains(&p.day_length_hours), "day length: {}", p.day_length_hours);
    // 2026-01-15 is Thursday (Vara = 4, 0=Sunday).
    assert_eq!(p.vara.index, 4);
    assert_eq!(p.vara.name, "Thursday");

    assert!((1..=30).contains(&p.tithi.index));
    assert_eq!(p.tithi.is_amavasya, p.tithi.index == 30);
    let expected_paksha = if p.tithi.index <= 15 { Paksha::Shukla } else { Paksha::Krishna };
    assert_eq!(p.tithi.paksha, expected_paksha);
    assert!(p.nakshatra.index < 27);
    assert!((1..=4).contains(&p.nakshatra.pada));
    assert!(p.yoga.index < 27);
    assert!(p.karana.slot < 60);
    assert_eq!(p.karana.is_vishti_bhadra, p.karana.kind == KaranaKind::Vishti);
}

#[test]
fn kala_windows_follow_thursday_octant_order_and_abhijit_midday() {
    let p = compute_panchang(&bengaluru_input(JD_2026_01_15_UTC)).expect("panchang ok");
    let oct = (p.sunset_jd_ut - p.sunrise_jd_ut) / 8.0;
    let eps = 1e-9;

    // Thursday (vara = 4): Rahu = 6th (idx 5), Yamaganda = 1st (idx 0), Gulika = 3rd (idx 2).
    assert!((p.rahu_kalam.start_jd_ut - (p.sunrise_jd_ut + 5.0 * oct)).abs() < eps);
    assert!((p.rahu_kalam.end_jd_ut - (p.sunrise_jd_ut + 6.0 * oct)).abs() < eps);
    assert!((p.yamaganda.start_jd_ut - p.sunrise_jd_ut).abs() < eps);
    assert!((p.yamaganda.end_jd_ut - (p.sunrise_jd_ut + oct)).abs() < eps);
    assert!((p.gulika_kalam.start_jd_ut - (p.sunrise_jd_ut + 2.0 * oct)).abs() < eps);
    assert!((p.gulika_kalam.end_jd_ut - (p.sunrise_jd_ut + 3.0 * oct)).abs() < eps);

    // Abhijit Muhurta is centered on solar noon spanning 1/15 of daylight.
    let noon = 0.5 * (p.sunrise_jd_ut + p.sunset_jd_ut);
    let half = (p.sunset_jd_ut - p.sunrise_jd_ut) / 30.0;
    assert!((p.abhijit_muhurta.start_jd_ut - (noon - half)).abs() < eps);
    assert!((p.abhijit_muhurta.end_jd_ut - (noon + half)).abs() < eps);
}

#[test]
fn panchang_varies_sunrise_with_coordinates() {
    let blr = compute_panchang(&bengaluru_input(JD_2026_01_15_UTC)).expect("blr");
    let tokyo = compute_panchang(&PanchangInput {
        jd_ut: JD_2026_01_15_UTC,
        latitude_deg: 35.6762,
        longitude_deg: 139.6503,
        timezone_offset_minutes: 540,
        ayanamsha: Ayanamsha::Lahiri,
    })
    .expect("tokyo");
    assert!((blr.sunrise_jd_ut - tokyo.sunrise_jd_ut).abs() > 0.1);
}

#[test]
fn panchang_rejects_invalid_coordinates_and_timezone() {
    let bad_lat = PanchangInput {
        latitude_deg: 95.0,
        ..bengaluru_input(JD_2026_01_15_UTC)
    };
    assert_eq!(compute_panchang(&bad_lat).unwrap_err().code, DomainErrorCode::InvalidInput);
    let bad_tz = PanchangInput {
        timezone_offset_minutes: 900,
        ..bengaluru_input(JD_2026_01_15_UTC)
    };
    assert_eq!(compute_panchang(&bad_tz).unwrap_err().code, DomainErrorCode::InvalidInput);
}

#[test]
fn tarabala_and_chandrabala_classify_all_offsets() {
    let expected = [
        (0_u8, TarabalaKind::Janma, false),
        (1, TarabalaKind::Sampat, true),
        (2, TarabalaKind::Vipat, false),
        (3, TarabalaKind::Kshema, true),
        (4, TarabalaKind::Pratyari, false),
        (5, TarabalaKind::Sadhana, true),
        (6, TarabalaKind::Vadha, false),
        (7, TarabalaKind::Mitra, true),
        (8, TarabalaKind::ParamaMitra, true),
        (9, TarabalaKind::Janma, false),
    ];
    for (offset, kind, fav) in expected {
        let res = compute_tarabala(0, offset).expect("tarabala ok");
        assert_eq!(res.kind, kind);
        assert_eq!(res.is_favorable, fav);
    }

    let ashtama = compute_chandrabala(0, 7).expect("chandrabala ok");
    assert_eq!(ashtama.house_from_natal, 8);
    assert!(ashtama.is_ashtama_chandra);
    assert!(!ashtama.is_favorable);

    let labha = compute_chandrabala(4, 2).expect("chandrabala ok");
    assert_eq!(labha.house_from_natal, 11);
    assert!(!labha.is_ashtama_chandra);
    assert!(labha.is_favorable);
}

#[test]
fn gandanta_and_panchaka_boundary_checks_match_specs() {
    // 0°00'–2°30' on fire/junction signs and 27°30'–30°00' on water/junction signs.
    assert!(is_gandanta_degree(1.2).is_some());
    assert!(is_gandanta_degree(118.5).is_some()); // Cancer 28.5°
    assert!(is_gandanta_degree(121.0).is_some()); // Leo 1.0°
    assert!(is_gandanta_degree(239.0).is_some()); // Scorpio 29.0°
    assert!(is_gandanta_degree(240.5).is_some()); // Sagittarius 0.5°
    assert!(is_gandanta_degree(358.2).is_some()); // Pisces 28.2°
    assert!(is_gandanta_degree(15.0).is_none());
    assert!(is_gandanta_degree(105.0).is_none());

    // Panchaka starts at Dhanishta 3rd pada (Aquarius 0° / 300° - 6°40' = 293.3333°).
    assert!(!is_panchaka_longitude(293.0));
    assert!(is_panchaka_longitude(293.5));
    assert!(is_panchaka_longitude(355.0));
}

#[test]
fn timeline_markers_detect_sankranti_and_eclipses_in_window() {
    // Feb 10 to Mar 25, 2026 covers Feb 17 Solar Eclipse, Mar 3 Lunar Eclipse, and 2 Sankrantis.
    let markers = compute_timeline_markers(JD_2026_02_10_UTC, 45, Ayanamsha::Lahiri)
        .expect("timeline markers ok");
    assert!(
        markers.iter().any(|m| m.kind == TimelineMarkerKind::SolarEclipse),
        "expected solar eclipse marker"
    );
    assert!(
        markers.iter().any(|m| m.kind == TimelineMarkerKind::LunarEclipse),
        "expected lunar eclipse marker"
    );
    assert!(
        markers.iter().any(|m| m.kind == TimelineMarkerKind::Sankranti),
        "expected sankranti marker"
    );
    // Markers must be sorted chronologically within the window.
    for w in markers.windows(2) {
        assert!(w[0].jd_ut <= w[1].jd_ut);
    }
    // Check retrograde/direct stations appear over a broader 120-day window (Mercury stations).
    let wide = compute_timeline_markers(JD_2026_02_10_UTC, 120, Ayanamsha::Lahiri)
        .expect("wide markers ok");
    assert!(
        wide.iter().any(|m| matches!(
            m.kind,
            TimelineMarkerKind::StationRetrograde | TimelineMarkerKind::StationDirect
        ) && m.graha.is_some()),
        "expected planetary station marker"
    );
    let _ = GrahaId::Mercury;
}

#[test]
fn papakartari_detects_malefic_hemming_only_when_both_flanks_occupied() {
    assert!(is_papakartari(2, &[1, 3]));
    assert!(is_papakartari(0, &[11, 1]));
    assert!(!is_papakartari(2, &[1]));
    assert!(!is_papakartari(2, &[3]));
    assert!(!is_papakartari(2, &[2, 5]));
}

#[test]
fn kutumba_muhurta_filters_rikta_vishti_amavasya_and_ashtama_chandra() {
    let family = vec![
        FamilyMemberNatal {
            member_id: "self".into(),
            moon_sign_index: 0,
            moon_nakshatra_index: 0,
        },
        FamilyMemberNatal {
            member_id: "spouse".into(),
            moon_sign_index: 3,
            moon_nakshatra_index: 7,
        },
    ];
    let strict_req = MuhurtaRequest {
        start_jd_ut: JD_2026_01_15_UTC,
        days: 60,
        latitude_deg: BENGALURU_LAT_DEG,
        longitude_deg: BENGALURU_LON_DEG,
        timezone_offset_minutes: IST_OFFSET_MINUTES,
        ayanamsha: Ayanamsha::Lahiri,
        event: MuhurtaEventKind::GrihaPravesh,
        family_members: family.clone(),
        allow_rikta: false,
        max_results: 10,
    };
    let report = find_kutumba_muhurtas(&strict_req).expect("muhurta scan ok");
    assert_eq!(report.metrics.days_scanned, 60);
    assert!(!report.candidates.is_empty() && report.candidates.len() <= 10);
    assert!(report.metrics.rejected_amavasya > 0);
    assert!(report.metrics.rejected_rikta > 0);
    assert!(report.metrics.rejected_vishti > 0);
    assert!(report.metrics.rejected_ashtama_chandra > 0);
    assert!(report.metrics.rejected_tarabala > 0);

    for slot in &report.candidates {
        assert!(!slot.is_amavasya);
        assert!(!slot.is_vishti_bhadra);
        assert!(!slot.is_rikta);
        assert!(!slot.overlaps_rahu_kalam);
        assert!(!slot.overlaps_yamaganda);
        assert!(!slot.has_papakartari);
        assert!(slot.member_checks.len() == family.len());
        for mc in &slot.member_checks {
            assert!(mc.tarabala.is_favorable);
            assert!(!mc.chandrabala.is_ashtama_chandra);
        }
    }

    // Verify deterministic ranking order (descending score, ascending start_jd_ut).
    for w in report.candidates.windows(2) {
        assert!(
            w[0].score > w[1].score
                || ((w[0].score - w[1].score).abs() < 1e-12 && w[0].start_jd_ut <= w[1].start_jd_ut)
        );
    }

    // Permitting Rikta allows at least as many Stage-1 survivors as disallowing it.
    let permit_req = MuhurtaRequest { allow_rikta: true, ..strict_req };
    let permit_report = find_kutumba_muhurtas(&permit_req).expect("permit scan ok");
    assert_eq!(permit_report.metrics.rejected_rikta, 0);
    assert!(permit_report.metrics.stage1_passed >= report.metrics.stage1_passed);
}

#[test]
fn kutumba_muhurta_rejects_empty_family_and_invalid_window() {
    let base = MuhurtaRequest {
        start_jd_ut: JD_2026_01_15_UTC,
        days: 60,
        latitude_deg: BENGALURU_LAT_DEG,
        longitude_deg: BENGALURU_LON_DEG,
        timezone_offset_minutes: IST_OFFSET_MINUTES,
        ayanamsha: Ayanamsha::Lahiri,
        event: MuhurtaEventKind::Marriage,
        family_members: Vec::new(),
        allow_rikta: false,
        max_results: 10,
    };
    assert_eq!(find_kutumba_muhurtas(&base).unwrap_err().code, DomainErrorCode::InvalidInput);
    let zero_days = MuhurtaRequest {
        days: 0,
        family_members: vec![FamilyMemberNatal {
            member_id: "m1".into(),
            moon_sign_index: 1,
            moon_nakshatra_index: 3,
        }],
        ..base
    };
    assert_eq!(find_kutumba_muhurtas(&zero_days).unwrap_err().code, DomainErrorCode::InvalidInput);
}
