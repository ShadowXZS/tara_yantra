//! WASM-safe behavioral tests for `jyotish_core::ephemeris` (zero `std::fs` or `std::time`).

use jyotish_core::contracts::{
    AlertSeverity, Ayanamsha, ChartInput, DomainErrorCode, EphemerisBackend, GrahaId, HouseSystem,
    Language, NodeId, NodeMode, SandhiBoundaryKind,
};
use jyotish_core::ephemeris::{
    build_moshier_config, build_node_motion_flag, build_sandhi_alert, compute_chart,
    compute_sandhi_orb, drik_ganita_label, EPHEMERIS_VERSION,
};
use swisseph::{CalcFlags, Ephemeris, EphemerisConfig, EphemerisSource, HouseSystem as SweHouse, SiderealMode};

fn base_input() -> ChartInput {
    ChartInput {
        client_id: "c-test-1".to_string(),
        birth_date_iso: "2000-01-01".to_string(),
        birth_time_local: "17:30:00".to_string(),
        timezone_offset_minutes: 330, // IST +05:30 -> 12:00:00 UT (J2000.0)
        latitude_deg: 12.9716,
        longitude_deg: 77.5946,
        place_label: "Bengaluru, IN".to_string(),
        birth_time_approximate: false,
        ayanamsha: Ayanamsha::Lahiri,
        node_mode: NodeMode::TrueNode,
        house_system: HouseSystem::WholeSign,
        backend: EphemerisBackend::Moshier,
        language: Language::En,
    }
}

#[test]
fn se1_memory_backend_returns_ephemeris_unavailable() {
    let mut input = base_input();
    input.backend = EphemerisBackend::Se1Memory;

    let err = compute_chart(&input).expect_err("Se1Memory must be rejected in 0.4.1");
    assert_eq!(err.code, DomainErrorCode::EphemerisUnavailable);
    assert_eq!(err.field.as_deref(), Some("backend"));
    assert!(err.message.contains("0.4.1"));
}

#[test]
fn moshier_config_sets_sidereal_mode_and_clears_ephe_path() {
    let cases = [
        (Ayanamsha::Lahiri, SiderealMode::Lahiri, 2435553.5),
        (Ayanamsha::Kp, SiderealMode::Krishnamurti, 2415020.0),
        (Ayanamsha::Raman, SiderealMode::Raman, 2415020.0),
    ];

    for (ayanamsha, expected_mode, expected_t0) in cases {
        let cfg = build_moshier_config(ayanamsha);
        assert_eq!(cfg.ephemeris_source, EphemerisSource::Moshier);
        assert!(cfg.ephe_path.is_none());
        assert_eq!(cfg.sidereal_mode, Some(expected_mode));
        assert_eq!(cfg.sidereal_t0, expected_t0);
    }
}

#[test]
fn houses_ex_sidereal_matches_ayanamsha_offset_for_all_house_systems() {
    let mut input = base_input();
    let eph_trop = Ephemeris::new(EphemerisConfig::default()).expect("tropical moshier eph");

    for hsys in [HouseSystem::WholeSign, HouseSystem::Sripati, HouseSystem::Placidus] {
        input.house_system = hsys;
        let out = compute_chart(&input).expect("moshier chart succeeds");
        assert_eq!(out.houses.len(), 12);
        assert!((out.julian_day_ut - 2451545.0).abs() < 1e-6);

        let swe_hsys = match hsys {
            HouseSystem::WholeSign => SweHouse::WholeSign,
            HouseSystem::Sripati => SweHouse::Sripati,
            HouseSystem::Placidus => SweHouse::Placidus,
        };
        let trop = eph_trop
            .houses_ex(out.julian_day_ut, CalcFlags::empty(), input.latitude_deg, input.longitude_deg, swe_hsys)
            .expect("tropical houses");

        let diff = (trop.ascmc.ascendant - out.ascendant_deg).rem_euclid(360.0);
        assert!((diff - out.ayanamsha_deg).abs() < 0.05, "hsys={hsys:?} diff={diff} aya={}", out.ayanamsha_deg);

        for (idx, cusp) in out.houses.iter().enumerate() {
            assert_eq!(cusp.house_number, (idx + 1) as u8);
            assert!((0.0..360.0).contains(&cusp.longitude_deg));
            assert_eq!(cusp.sign_index, (cusp.longitude_deg / 30.0).floor() as u8);
        }
    }
}

#[test]
fn sandhi_boundaries_include_2_5_and_27_5_and_exclude_15_0() {
    assert_eq!(compute_sandhi_orb(0.0), Some(0.0));
    assert_eq!(compute_sandhi_orb(2.5), Some(2.5));
    assert_eq!(compute_sandhi_orb(32.5), Some(2.5));
    assert_eq!(compute_sandhi_orb(27.5), Some(2.5));
    assert_eq!(compute_sandhi_orb(57.5), Some(2.5));
    assert_eq!(compute_sandhi_orb(29.75), Some(0.25));
    assert_eq!(compute_sandhi_orb(2.51), None);
    assert_eq!(compute_sandhi_orb(15.0), None);
    assert_eq!(compute_sandhi_orb(27.49), None);

    let edge_alert = build_sandhi_alert(GrahaId::Saturn, 2.5).expect("2.5 deg triggers sandhi");
    assert_eq!(edge_alert.graha, GrahaId::Saturn);
    assert_eq!(edge_alert.boundary_kind, SandhiBoundaryKind::Rashi);
    assert_eq!(edge_alert.degree_in_sign, 2.5);
    assert_eq!(edge_alert.orb_degrees, 2.5);
    assert_eq!(edge_alert.severity, AlertSeverity::Info);

    let tight_alert = build_sandhi_alert(GrahaId::Mars, 29.2).expect("29.2 deg triggers warning");
    assert_eq!(tight_alert.severity, AlertSeverity::Warning);
    assert!(build_sandhi_alert(GrahaId::Jupiter, 15.0).is_none());
}

#[test]
fn node_modes_derive_ketu_and_detect_direct_motion() {
    let flag_cases = [
        ("direct true node", NodeId::Rahu, 0.015, NodeMode::TrueNode, true),
        ("stationary true node", NodeId::Ketu, 0.0, NodeMode::TrueNode, false),
        ("retrograde mean node", NodeId::Rahu, -0.053, NodeMode::MeanNode, false),
    ];
    for (label, graha, speed, mode, expected_direct) in flag_cases {
        let flag = build_node_motion_flag(graha, speed, mode);
        assert_eq!(flag.is_direct, expected_direct, "{label}: is_direct");
        assert_eq!(flag.graha, graha, "{label}: graha");
        assert_eq!(flag.mode, mode, "{label}: mode");
    }

    for mode in [NodeMode::MeanNode, NodeMode::TrueNode] {
        let mut input = base_input();
        input.node_mode = mode;
        let out = compute_chart(&input).expect("chart computes with node mode");
        assert_eq!(out.grahas.len(), 9);
        assert_eq!(out.node_motion_flags.len(), 2);

        let rahu = out.grahas.iter().find(|g| g.graha == GrahaId::Rahu).expect("rahu");
        let ketu = out.grahas.iter().find(|g| g.graha == GrahaId::Ketu).expect("ketu");
        let expected_ketu = (rahu.longitude_deg + 180.0).rem_euclid(360.0);
        assert!((ketu.longitude_deg - expected_ketu).abs() < 1e-9);

        for flag in &out.node_motion_flags {
            assert_eq!(flag.mode, mode);
            assert_eq!(flag.is_direct, flag.speed_deg_per_day > 0.0);
        }
    }
}

#[test]
fn badge_version_and_drik_ganita_labels_match_spec() {
    let out = compute_chart(&base_input()).expect("chart computes");
    assert_eq!(EPHEMERIS_VERSION, "swisseph-rs 0.4.1 (Moshier)");
    assert_eq!(out.badge.ephemeris_version, "swisseph-rs 0.4.1 (Moshier)");
    assert_eq!(out.badge.backend, EphemerisBackend::Moshier);
    assert_eq!(out.badge.ayanamsha, Ayanamsha::Lahiri);
    assert_eq!(out.badge.node_mode, NodeMode::TrueNode);
    assert_eq!(out.badge.house_system, HouseSystem::WholeSign);
    assert_eq!(out.badge.computed_at_iso, "2000-01-01T12:00:00Z");

    assert_eq!(
        drik_ganita_label(Ayanamsha::Lahiri, Language::En),
        "Drik Ganita • Swiss Ephemeris • Lahiri"
    );
    assert_eq!(
        drik_ganita_label(Ayanamsha::Kp, Language::Kn),
        "ದೃಕ್ ಗಣಿತ • Swiss Ephemeris • KP"
    );
    assert_eq!(
        drik_ganita_label(Ayanamsha::Raman, Language::Hi),
        "Drik Ganita • Swiss Ephemeris • Raman"
    );
}

#[test]
fn timezone_rollback_crosses_utc_date_boundary() {
    let mut midnight_ist = base_input();
    midnight_ist.birth_date_iso = "2026-01-01".to_string();
    midnight_ist.birth_time_local = "02:00:00".to_string();
    midnight_ist.timezone_offset_minutes = 330; // 2025-12-31T20:30:00Z
    let out = compute_chart(&midnight_ist).expect("midnight rollback must succeed");
    assert_eq!(out.badge.computed_at_iso, "2025-12-31T20:30:00Z");
}

#[test]
fn invalid_birth_inputs_return_typed_domain_errors() {
    let mut bad_date = base_input();
    bad_date.birth_date_iso = "2026-02-30".to_string();
    assert_eq!(compute_chart(&bad_date).expect_err("invalid date").code, DomainErrorCode::InvalidInput);

    let mut out_of_range = base_input();
    out_of_range.birth_date_iso = "9000-01-01".to_string();
    assert_eq!(compute_chart(&out_of_range).expect_err("out of range").code, DomainErrorCode::OutOfRangeDate);

    let mut bad_lat = base_input();
    bad_lat.latitude_deg = 95.0;
    assert_eq!(compute_chart(&bad_lat).expect_err("bad lat").code, DomainErrorCode::InvalidInput);
}
