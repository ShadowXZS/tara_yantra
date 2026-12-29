//! WASM-safe integration tests for `kutumba`, `prashna`, and `rectify`.
//! Zero `std::fs` or `std::time` imports; all timestamps are explicit Julian Days.

use jyotish_core::contracts::{
    Ayanamsha, ChartInput, ChartOutput, DomainErrorCode, EphemerisBackend, FamilyImpactEdge,
    GrahaId, HouseSystem, ImmediateRelation, Language, NodeMode,
};
use jyotish_core::ephemeris::compute_chart;
use jyotish_core::kutumba::{
    analyze_kutumba, compute_combined_lo_shu, evaluate_saturn_phase,
    format_compact_relation_graha, parse_immediate_relation, relation_initial,
    validate_family_edges, HeatmapWindow, KutumbaRequest, SaturnTransitPhase,
};
use jyotish_core::prashna::{
    cast_prashna, compute_prashna_arudha, HorarySeed, PrashnaRequest, DEFAULT_CLINIC_LAT_DEG,
    DEFAULT_CLINIC_LON_DEG,
};
use jyotish_core::rectify::{
    nudge_jd, nudge_preview, scan_rectification, LifeEvent, LifeEventKind, NudgeStep,
    RectifyRequest,
};

fn mk_input(id: &str, date: &str, time: &str) -> ChartInput {
    ChartInput {
        client_id: id.into(),
        birth_date_iso: date.into(),
        birth_time_local: time.into(),
        timezone_offset_minutes: 330,
        latitude_deg: DEFAULT_CLINIC_LAT_DEG,
        longitude_deg: DEFAULT_CLINIC_LON_DEG,
        place_label: "Bengaluru".into(),
        birth_time_approximate: false,
        ayanamsha: Ayanamsha::Lahiri,
        node_mode: NodeMode::TrueNode,
        house_system: HouseSystem::Placidus,
        backend: EphemerisBackend::Moshier,
        language: Language::En,
    }
}

fn sample_family_charts() -> Vec<ChartOutput> {
    vec![
        compute_chart(&mk_input("self", "1990-05-15", "08:30:00")).expect("self"),
        compute_chart(&mk_input("father", "1962-03-10", "06:15:00")).expect("father"),
        compute_chart(&mk_input("mother", "1965-11-22", "14:45:00")).expect("mother"),
        compute_chart(&mk_input("wife", "1992-08-04", "10:20:00")).expect("wife"),
    ]
}

fn mk_edge(id: &str, from: &str, to: &str, rel: ImmediateRelation, alt: Option<&str>) -> FamilyImpactEdge {
    FamilyImpactEdge {
        edge_id: id.into(),
        from_id: from.into(),
        to_id: to.into(),
        relation: rel,
        alternate_note: alt.map(str::to_string),
        shared_axis_note: None,
    }
}

#[test]
fn immediate_relation_parser_enforces_strict_six_roles() {
    let valid = [
        ("Father", ImmediateRelation::Father, "F"),
        ("Mother", ImmediateRelation::Mother, "M"),
        ("Son", ImmediateRelation::Son, "So"),
        ("Daughter", ImmediateRelation::Daughter, "Da"),
        ("Wife", ImmediateRelation::Wife, "W"),
        ("Sister", ImmediateRelation::Sister, "Si"),
    ];
    for (raw, expected, initial) in valid {
        let parsed = parse_immediate_relation(raw).expect(raw);
        assert_eq!(parsed, expected);
        assert_eq!(relation_initial(parsed), initial);
    }
    assert_eq!(format_compact_relation_graha(ImmediateRelation::Sister, GrahaId::Jupiter), "Si:Ju");
    assert_eq!(format_compact_relation_graha(ImmediateRelation::Father, GrahaId::Sun), "F:Su");
    for invalid in ["Brother", "Husband", "Friend", "Uncle", ""] {
        let err = parse_immediate_relation(invalid).expect_err(invalid);
        assert_eq!(err.code, DomainErrorCode::InvalidFamilyEdge);
    }
}

#[test]
fn validate_family_edges_rejects_self_overlay_and_warns_duplicate_sole_roles() {
    let self_err = validate_family_edges(&[mk_edge("e1", "c1", "c1", ImmediateRelation::Father, None)])
        .expect_err("self edge must fail");
    assert_eq!(self_err.code, DomainErrorCode::InvalidFamilyEdge);

    let dup_edges = [
        mk_edge("e1", "f1", "self", ImmediateRelation::Father, None),
        mk_edge("e2", "f2", "self", ImmediateRelation::Father, None),
        mk_edge("e3", "m1", "self", ImmediateRelation::Mother, None),
        mk_edge("e4", "m2", "self", ImmediateRelation::Mother, None),
        mk_edge("e5", "w1", "self", ImmediateRelation::Wife, None),
        mk_edge("e6", "w2", "self", ImmediateRelation::Wife, None),
    ];
    let warnings = validate_family_edges(&dup_edges).expect("duplicate emits warning");
    assert_eq!(warnings.len(), 3);
    assert_eq!(warnings[0].relation, ImmediateRelation::Father);
    assert_eq!(warnings[1].relation, ImmediateRelation::Mother);
    assert_eq!(warnings[2].relation, ImmediateRelation::Wife);

    let multi_edges = [
        mk_edge("e1", "f1", "self", ImmediateRelation::Father, None),
        mk_edge("e2", "f2", "self", ImmediateRelation::Father, Some("stepfather")),
        mk_edge("e3", "s1", "self", ImmediateRelation::Son, None),
        mk_edge("e4", "s2", "self", ImmediateRelation::Son, None),
        mk_edge("e5", "d1", "self", ImmediateRelation::Daughter, None),
        mk_edge("e6", "d2", "self", ImmediateRelation::Daughter, None),
        mk_edge("e7", "si1", "self", ImmediateRelation::Sister, None),
        mk_edge("e8", "si2", "self", ImmediateRelation::Sister, None),
    ];
    let multi_warnings = validate_family_edges(&multi_edges).expect("step & multiple multi-roles allowed");
    assert!(multi_warnings.is_empty());
}

#[test]
fn kutumba_supports_multiple_sisters_with_distinct_bidirectional_edges() {
    let mut members = sample_family_charts();
    members.push(compute_chart(&mk_input("sis1", "1988-02-14", "07:10:00")).expect("sis1"));
    members.push(compute_chart(&mk_input("sis2", "1994-10-03", "18:40:00")).expect("sis2"));
    let edges = vec![
        mk_edge("ef", "father", "self", ImmediateRelation::Father, None),
        mk_edge("em", "mother", "self", ImmediateRelation::Mother, None),
        mk_edge("ew", "wife", "self", ImmediateRelation::Wife, None),
        mk_edge("esi1", "sis1", "self", ImmediateRelation::Sister, None),
        mk_edge("esi2", "sis2", "self", ImmediateRelation::Sister, None),
    ];
    let req = KutumbaRequest {
        primary_id: "self".into(),
        members,
        edges,
        target_jd_ut: 2461403.0,
        ayanamsha: Ayanamsha::Lahiri,
    };
    let report = analyze_kutumba(&req).expect("kutumba with multiple sisters");
    assert!(report.role_warnings.is_empty());
    // N * (N - 1) = 6 * 5 = 30 directed edges, all with from_id != to_id.
    assert_eq!(report.matrix.len(), 30);
    assert!(report.matrix.iter().all(|e| e.from_id != e.to_id));
    let sis1_to_self = report.matrix.iter().find(|e| e.from_id == "sis1" && e.to_id == "self").expect("sis1->self");
    let sis2_to_self = report.matrix.iter().find(|e| e.from_id == "sis2" && e.to_id == "self").expect("sis2->self");
    assert_eq!(sis1_to_self.relation, Some(ImmediateRelation::Sister));
    assert_eq!(sis2_to_self.relation, Some(ImmediateRelation::Sister));
    assert!(report.matrix.iter().any(|e| e.from_id == "self" && e.to_id == "sis1"));
    assert!(report.matrix.iter().any(|e| e.from_id == "self" && e.to_id == "sis2"));
    assert!(report.matrix.iter().any(|e| e.from_id == "sis1" && e.to_id == "sis2"));
    assert!(report.matrix.iter().any(|e| e.from_id == "sis2" && e.to_id == "sis1"));
    assert_eq!(report.parental_cross_checks.len(), 2);
}

#[test]
fn saturn_phase_labels_sade_sati_and_ashtama_shani_accurately() {
    assert_eq!(evaluate_saturn_phase(0, 11), Some(SaturnTransitPhase::SadeSatiRising));
    assert_eq!(evaluate_saturn_phase(0, 0), Some(SaturnTransitPhase::SadeSatiPeak));
    assert_eq!(evaluate_saturn_phase(0, 1), Some(SaturnTransitPhase::SadeSatiSetting));
    assert_eq!(evaluate_saturn_phase(0, 7), Some(SaturnTransitPhase::AshtamaShani));
    assert_eq!(evaluate_saturn_phase(4, 3), Some(SaturnTransitPhase::SadeSatiRising));
    assert_eq!(evaluate_saturn_phase(4, 11), Some(SaturnTransitPhase::AshtamaShani));
    assert_eq!(evaluate_saturn_phase(0, 4), None);
}

#[test]
fn kutumba_analysis_builds_bidirectional_matrix_heatmap_crosschecks_and_loshu() {
    let members = sample_family_charts();
    let edges = vec![
        mk_edge("ef", "father", "self", ImmediateRelation::Father, None),
        mk_edge("em", "mother", "self", ImmediateRelation::Mother, None),
        mk_edge("ew", "wife", "self", ImmediateRelation::Wife, None),
    ];
    let target_jd = 2461403.0; // 2026-12-28 UT
    let req = KutumbaRequest {
        primary_id: "self".into(),
        members: members.clone(),
        edges,
        target_jd_ut: target_jd,
        ayanamsha: Ayanamsha::Lahiri,
    };
    let report = analyze_kutumba(&req).expect("kutumba report");

    // N * (N - 1) = 4 * 3 = 12 directed edges, zero self-overlays.
    assert_eq!(report.matrix.len(), 12);
    assert!(report.matrix.iter().all(|e| e.from_id != e.to_id));
    assert!(report.matrix.iter().any(|e| e.from_id == "self" && e.to_id == "wife"));
    assert!(report.matrix.iter().any(|e| e.from_id == "wife" && e.to_id == "self"));
    assert!(report.matrix.iter().all(|e| (0.0..=100.0).contains(&e.mutual_impact_score)));
    assert!(report.matrix.iter().all(|e| e.tight_conjunctions.iter().all(|c| c.orb_deg <= 5.0)));

    // 20-year heatmap buckets.
    assert_eq!(report.heatmap.len(), 20);
    for b in &report.heatmap {
        assert!(b.golden_aligned + b.pressure_aligned <= members.len() as u8);
        match b.window_kind {
            HeatmapWindow::Golden => assert!(b.golden_aligned >= 3),
            HeatmapWindow::Pressure => assert!(b.pressure_aligned >= 3),
            HeatmapWindow::Mixed => assert!(b.golden_aligned >= 3 && b.pressure_aligned >= 3),
            HeatmapWindow::Balanced => assert!(b.golden_aligned < 3 && b.pressure_aligned < 3),
        }
    }

    assert_eq!(report.saturn_statuses.len(), 4);
    assert_eq!(report.parental_cross_checks.len(), 2);

    let loshu = compute_combined_lo_shu(&members).expect("combined lo shu");
    assert_eq!(loshu.digit_counts.iter().map(|&c| u32::from(c)).sum::<u32>(), report.combined_lo_shu.total_digits);
    assert!(report.combined_lo_shu.total_digits >= 20);
}

#[test]
fn kutumba_rejects_duplicate_member_ids_and_invalid_self_edges() {
    let c = compute_chart(&mk_input("dup", "1990-05-15", "08:30:00")).expect("chart");
    let req = KutumbaRequest {
        primary_id: "dup".into(),
        members: vec![c.clone(), c],
        edges: vec![],
        target_jd_ut: 2461403.0,
        ayanamsha: Ayanamsha::Lahiri,
    };
    assert_eq!(analyze_kutumba(&req).expect_err("dup ids").code, DomainErrorCode::InvalidInput);
}

#[test]
fn prashna_arudha_and_horary_bounds_are_enforced() {
    assert_eq!(compute_prashna_arudha(1), (1, 0));
    assert_eq!(compute_prashna_arudha(12), (0, 11));
    assert_eq!(compute_prashna_arudha(25), (1, 0));

    let base_jd = 2461403.0;
    for bad in [
        HorarySeed::Kp249(0),
        HorarySeed::Kp249(250),
        HorarySeed::Kp108(0),
        HorarySeed::Kp108(109),
    ] {
        let req = PrashnaRequest {
            jd_ut: base_jd,
            latitude_deg: DEFAULT_CLINIC_LAT_DEG,
            longitude_deg: DEFAULT_CLINIC_LON_DEG,
            ayanamsha: Ayanamsha::Kp,
            node_mode: NodeMode::TrueNode,
            house_system: HouseSystem::Placidus,
            horary_seed: Some(bad),
            query_house: Some(7),
        };
        let err = cast_prashna(&req).expect_err("out of bounds seed must fail");
        assert_eq!(err.code, DomainErrorCode::InvalidInput);
    }
}

#[test]
fn prashna_casts_kp249_and_kp108_with_arudha_aspects_and_rp_abcd_matches() {
    let base_jd = 2461403.25;
    let r249 = cast_prashna(&PrashnaRequest {
        jd_ut: base_jd,
        latitude_deg: DEFAULT_CLINIC_LAT_DEG,
        longitude_deg: DEFAULT_CLINIC_LON_DEG,
        ayanamsha: Ayanamsha::Kp,
        node_mode: NodeMode::TrueNode,
        house_system: HouseSystem::Placidus,
        horary_seed: Some(HorarySeed::Kp249(108)),
        query_house: Some(7),
    })
    .expect("prashna 249");

    assert_eq!(r249.arudha_seed_mod12, Some(0));
    assert_eq!(r249.arudha_sign_index, Some(11));
    assert!(!r249.ruling_planets.unique_rulers.is_empty());
    assert_eq!(r249.query_house, Some(7));
    assert!(!r249.query_house_abcd.is_empty());
    for g in &r249.rp_abcd_matches {
        assert!(r249.ruling_planets.unique_rulers.contains(g));
        assert!(r249.query_house_abcd.contains(g));
    }
    if let Some(asp) = &r249.nearest_applying_aspect {
        assert!(asp.is_applying);
        assert!(asp.angular_delta_deg >= 0.0 && asp.angular_delta_deg <= 30.0);
    }

    let r108 = cast_prashna(&PrashnaRequest {
        jd_ut: base_jd,
        latitude_deg: DEFAULT_CLINIC_LAT_DEG,
        longitude_deg: DEFAULT_CLINIC_LON_DEG,
        ayanamsha: Ayanamsha::Kp,
        node_mode: NodeMode::TrueNode,
        house_system: HouseSystem::Placidus,
        horary_seed: Some(HorarySeed::Kp108(13)),
        query_house: Some(10),
    })
    .expect("prashna 108");
    assert_eq!(r108.arudha_seed_mod12, Some(1));
    assert_eq!(r108.arudha_sign_index, Some(0));
    assert!((r108.lagna_deg - 40.0).abs() < 1e-6);
    assert_ne!(r108.lagna_deg, r249.lagna_deg);

    // Ensure Moon and Sun are classical grahas in output.
    assert!(r108.grahas.iter().any(|g| g.graha == GrahaId::Moon));
    assert!(r108.grahas.iter().any(|g| g.graha == GrahaId::Sun));
}

#[test]
fn rectify_nudge_steps_adjust_jd_and_preview_lagna() {
    let base_jd = 2448027.125; // 1990-05-15 ~15:00 UT
    assert!((nudge_jd(base_jd, NudgeStep::PlusFiveSeconds).expect("+5s") - base_jd - 5.0 / 86400.0).abs() < 1e-9);
    assert!((nudge_jd(base_jd, NudgeStep::MinusFiveSeconds).expect("-5s") - base_jd + 5.0 / 86400.0).abs() < 1e-9);
    assert!((nudge_jd(base_jd, NudgeStep::PlusOneMinute).expect("+1m") - base_jd - 60.0 / 86400.0).abs() < 1e-9);
    assert!((nudge_jd(base_jd, NudgeStep::MinusOneMinute).expect("-1m") - base_jd + 60.0 / 86400.0).abs() < 1e-9);

    let p0 = nudge_preview(base_jd, DEFAULT_CLINIC_LAT_DEG, DEFAULT_CLINIC_LON_DEG, Ayanamsha::Kp, HouseSystem::Placidus).expect("p0");
    let p1 = nudge_preview(
        nudge_jd(base_jd, NudgeStep::PlusOneMinute).expect("+1m"),
        DEFAULT_CLINIC_LAT_DEG,
        DEFAULT_CLINIC_LON_DEG,
        Ayanamsha::Kp,
        HouseSystem::Placidus,
    )
    .expect("p1");
    assert_ne!(p0.ascendant_deg, p1.ascendant_deg);
}

#[test]
fn rectify_backtester_scans_1min_steps_and_ranks_deterministically() {
    let base = compute_chart(&mk_input("rect", "1990-05-15", "08:30:00")).expect("base");
    let req = RectifyRequest {
        base_jd_ut: base.julian_day_ut,
        window_before_min: 15,
        window_after_min: 15,
        latitude_deg: DEFAULT_CLINIC_LAT_DEG,
        longitude_deg: DEFAULT_CLINIC_LON_DEG,
        ayanamsha: Ayanamsha::Kp,
        house_system: HouseSystem::Placidus,
        events: vec![
            LifeEvent { event_id: "marriage".into(), event_jd_ut: base.julian_day_ut + 28.0 * 365.25, kind: LifeEventKind::Marriage, primary_house: 7 },
            LifeEvent { event_id: "career".into(), event_jd_ut: base.julian_day_ut + 24.0 * 365.25, kind: LifeEventKind::Career, primary_house: 10 },
            LifeEvent { event_id: "property".into(), event_jd_ut: base.julian_day_ut + 31.0 * 365.25, kind: LifeEventKind::Property, primary_house: 4 },
        ],
        max_results: 5,
    };
    let r1 = scan_rectification(&req).expect("scan 1");
    let r2 = scan_rectification(&req).expect("scan 2");
    assert_eq!(r1, r2, "back-tester must be strictly deterministic");
    assert_eq!(r1.minutes_scanned, 31);
    assert_eq!(r1.candidates.len(), 5);
    assert_eq!(r1.best_offset_minutes, r1.candidates[0].offset_minutes);
    for pair in r1.candidates.windows(2) {
        assert!(pair[0].total_score >= pair[1].total_score);
    }

    // Empty event list must fail with InvalidInput.
    let mut bad = req;
    bad.events.clear();
    assert_eq!(scan_rectification(&bad).expect_err("empty events").code, DomainErrorCode::InvalidInput);
}
