//! WASM-safe integration tests for `kutumba`, `prashna`, and `rectify`.
//! Zero `std::fs` or `std::time` imports; all timestamps are explicit Julian Days.

use jyotish_core::contracts::{
    Ayanamsha, ChartInput, ChartOutput, DomainErrorCode, EphemerisBackend, FamilyImpactEdge,
    GrahaId, HouseSystem, ImmediateRelation, Language, NodeMode,
};
use jyotish_core::ephemeris::compute_chart;
use jyotish_core::kutumba::{
    analyze_kutumba, circular_orb_deg, compute_combined_lo_shu, cross_chart_drishti,
    evaluate_saturn_phase, format_compact_relation_graha, parashari_aspect_offsets,
    parse_immediate_relation, relation_initial, relative_house_overlay, validate_family_edges,
    HeatmapWindow, KutumbaRequest, SaturnTransitPhase,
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
fn immediate_relation_parser_enforces_strict_eight_roles() {
    let valid = [
        ("Father", ImmediateRelation::Father, "F"),
        ("Mother", ImmediateRelation::Mother, "M"),
        ("Son", ImmediateRelation::Son, "So"),
        ("Daughter", ImmediateRelation::Daughter, "Da"),
        ("Wife", ImmediateRelation::Wife, "W"),
        ("Husband", ImmediateRelation::Husband, "H"),
        ("Sister", ImmediateRelation::Sister, "Si"),
        ("Brother", ImmediateRelation::Brother, "Br"),
    ];
    for (raw, expected, initial) in valid {
        let parsed = parse_immediate_relation(raw).expect(raw);
        assert_eq!(parsed, expected);
        assert_eq!(relation_initial(parsed), initial);
    }
    assert_eq!(format_compact_relation_graha(ImmediateRelation::Sister, GrahaId::Jupiter), "Si:Ju");
    assert_eq!(format_compact_relation_graha(ImmediateRelation::Brother, GrahaId::Mars), "Br:Ma");
    assert_eq!(format_compact_relation_graha(ImmediateRelation::Father, GrahaId::Sun), "F:Su");
    assert_eq!(format_compact_relation_graha(ImmediateRelation::Husband, GrahaId::Jupiter), "H:Ju");
    for invalid in ["Friend", "Uncle", "Cousin", ""] {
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
        mk_edge("e7", "h1", "self", ImmediateRelation::Husband, None),
        mk_edge("e8", "h2", "self", ImmediateRelation::Husband, None),
    ];
    let warnings = validate_family_edges(&dup_edges).expect("duplicate emits warning");
    assert_eq!(warnings.len(), 4);
    assert_eq!(warnings[0].relation, ImmediateRelation::Father);
    assert_eq!(warnings[1].relation, ImmediateRelation::Mother);
    assert_eq!(warnings[2].relation, ImmediateRelation::Wife);
    assert_eq!(warnings[3].relation, ImmediateRelation::Husband);

    let multi_edges = [
        mk_edge("e1", "f1", "self", ImmediateRelation::Father, None),
        mk_edge("e2", "f2", "self", ImmediateRelation::Father, Some("stepfather")),
        mk_edge("e3", "h1", "self", ImmediateRelation::Husband, None),
        mk_edge("e4", "h2", "self", ImmediateRelation::Husband, Some("alternate")),
        mk_edge("e5", "s1", "self", ImmediateRelation::Son, None),
        mk_edge("e6", "s2", "self", ImmediateRelation::Son, None),
        mk_edge("e7", "d1", "self", ImmediateRelation::Daughter, None),
        mk_edge("e8", "d2", "self", ImmediateRelation::Daughter, None),
        mk_edge("e9", "si1", "self", ImmediateRelation::Sister, None),
        mk_edge("e10", "si2", "self", ImmediateRelation::Sister, None),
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

#[test]
fn circular_orb_wraps_across_359_to_0_and_house_overlay_is_asymmetric() {
    assert!((circular_orb_deg(359.0, 1.0) - 2.0).abs() < 1e-9);
    assert!((circular_orb_deg(1.0, 359.0) - 2.0).abs() < 1e-9);
    assert!((circular_orb_deg(359.5, 0.5) - 1.0).abs() < 1e-9);
    assert!(circular_orb_deg(359.0, 1.0) <= 5.0);
    assert!(circular_orb_deg(357.0, 3.0) > 5.0);
    // Asymmetric A->B vs B->A: sign 2 vs lagna 0 => 3rd, sign 0 vs lagna 2 => 11th.
    assert_eq!(relative_house_overlay(2, 0), 3);
    assert_eq!(relative_house_overlay(0, 2), 11);
    assert_ne!(relative_house_overlay(2, 0), relative_house_overlay(0, 2));
    assert_eq!(relative_house_overlay(0, 11), 2);
    assert_eq!(relative_house_overlay(11, 0), 12);
}

#[test]
fn cross_chart_parashari_drishti_enforces_exact_special_aspects() {
    assert_eq!(parashari_aspect_offsets(GrahaId::Sun), &[7]);
    assert_eq!(parashari_aspect_offsets(GrahaId::Moon), &[7]);
    assert_eq!(parashari_aspect_offsets(GrahaId::Mercury), &[7]);
    assert_eq!(parashari_aspect_offsets(GrahaId::Venus), &[7]);
    assert_eq!(parashari_aspect_offsets(GrahaId::Mars), &[4, 7, 8]);
    assert_eq!(parashari_aspect_offsets(GrahaId::Jupiter), &[5, 7, 9]);
    assert_eq!(parashari_aspect_offsets(GrahaId::Saturn), &[3, 7, 10]);

    let mut a = compute_chart(&mk_input("a", "1990-05-15", "08:30:00")).expect("a");
    let mut b = compute_chart(&mk_input("b", "1992-08-04", "10:20:00")).expect("b");
    a.grahas.iter_mut().find(|g| g.graha == GrahaId::Mars).expect("a mars").sign_index = 0;
    a.grahas.iter_mut().find(|g| g.graha == GrahaId::Jupiter).expect("a jup").sign_index = 0;
    a.grahas.iter_mut().find(|g| g.graha == GrahaId::Saturn).expect("a sat").sign_index = 0;
    b.grahas.iter_mut().find(|g| g.graha == GrahaId::Moon).expect("b moon").sign_index = 3; // 4th from Mars
    b.grahas.iter_mut().find(|g| g.graha == GrahaId::Sun).expect("b sun").sign_index = 8; // 9th from Jupiter
    b.grahas.iter_mut().find(|g| g.graha == GrahaId::Venus).expect("b ven").sign_index = 9; // 10th from Saturn
    let aspects = cross_chart_drishti(&a, &b);
    assert!(aspects.iter().any(|d| d.from_graha == GrahaId::Mars && d.aspect_house == 4 && d.to_graha == GrahaId::Moon));
    assert!(aspects.iter().any(|d| d.from_graha == GrahaId::Jupiter && d.aspect_house == 9 && d.to_graha == GrahaId::Sun));
    assert!(aspects.iter().any(|d| d.from_graha == GrahaId::Saturn && d.aspect_house == 10 && d.to_graha == GrahaId::Venus));
}

#[test]
fn kutumba_tob_unknown_never_fabricates_lagna_and_emits_member_kundalis_sister_checks_and_overlaps() {
    let mut self_c = compute_chart(&mk_input("self", "1990-05-15", "08:30:00")).expect("self");
    let mut sis_in = mk_input("sis1", "1994-10-03", "12:00:00");
    sis_in.birth_time_approximate = true;
    let mut sis1 = compute_chart(&sis_in).expect("sis1");
    let sis2 = compute_chart(&mk_input("sis2", "1996-02-11", "09:15:00")).expect("sis2");
    // Place self and sis1 Moon in Pisces (11) so Saturn in Pisces (2026-12-28) gives Peak overlap for 2+ members.
    self_c.grahas.iter_mut().find(|g| g.graha == GrahaId::Moon).expect("self moon").sign_index = 11;
    sis1.grahas.iter_mut().find(|g| g.graha == GrahaId::Moon).expect("sis1 moon").sign_index = 11;
    let req = KutumbaRequest {
        primary_id: "self".into(),
        members: vec![self_c, sis1, sis2],
        edges: vec![
            mk_edge("es1", "sis1", "self", ImmediateRelation::Sister, None),
            mk_edge("es2", "sis2", "self", ImmediateRelation::Sister, None),
        ],
        target_jd_ut: 2461403.0,
        ayanamsha: Ayanamsha::Lahiri,
    };
    let report = analyze_kutumba(&req).expect("report");
    assert_eq!(report.member_kundalis.len(), 3);
    let k_sis1 = report.member_kundalis.iter().find(|k| k.member_id == "sis1").expect("k_sis1");
    assert!(k_sis1.tob_unknown && k_sis1.rashi_nakshatra_fallback);
    assert_eq!(k_sis1.lagna_deg, None);
    assert_eq!(k_sis1.lagna_sign_index, None);
    let edge_to_sis1 = report.matrix.iter().find(|e| e.from_id == "self" && e.to_id == "sis1").expect("self->sis1");
    assert!(!edge_to_sis1.target_lagna_known);
    assert!(edge_to_sis1.house_overlays.is_empty());
    let edge_from_sis1 = report.matrix.iter().find(|e| e.from_id == "sis1" && e.to_id == "self").expect("sis1->self");
    assert!(edge_from_sis1.target_lagna_known);
    assert!(!edge_from_sis1.house_overlays.is_empty());
    assert_eq!(report.sister_cross_checks.len(), 2);
    assert!(report.sister_cross_checks.iter().any(|c| c.sister_id == "sis1" && c.tob_unknown_fallback));
    assert!(report.sister_cross_checks.iter().any(|c| c.sister_id == "sis2" && c.house_3_lord.is_some() && c.house_11_lord.is_some()));
    assert!(report.saturn_overlap_ids.len() >= 2);
    assert!(!report.saturn_overlap_windows.is_empty());
    assert!(report.saturn_overlap_windows.iter().all(|w| w.member_ids.len() >= 2));
}

#[test]
fn muhurta_window_bounds_clamp_to_baseline_and_five_year_ceiling() {
    use jyotish_core::panchang::{
        clamp_muhurta_window, filter_markers_for_muhurta_window, TimelineMarker,
        TimelineMarkerKind, MUHURTA_DEFAULT_WINDOW_DAYS, MUHURTA_MAX_HORIZON_DAYS,
    };

    assert_eq!(MUHURTA_DEFAULT_WINDOW_DAYS, 60);
    assert_eq!(MUHURTA_MAX_HORIZON_DAYS, 1825);

    // Baseline lower bound clamps backward shift (-60d).
    let low = clamp_muhurta_window("2026-12-29", "2026-10-30", 60).expect("clamp low");
    assert_eq!(low.start_iso, "2026-12-29");
    assert_eq!(low.end_iso, "2027-02-26");
    assert_eq!(low.horizon_end_iso, "2031-12-28");
    assert_eq!(low.days, 60);
    assert!(low.clamped_min);
    assert!(!low.clamped_max);
    assert!(low.is_at_min);
    assert!(!low.is_at_max);

    // Valid forward shift (+60d) stays inside horizon without clamping.
    let mid = clamp_muhurta_window("2026-12-29", "2027-02-27", 60).expect("mid window");
    assert_eq!(mid.start_iso, "2027-02-27");
    assert_eq!(mid.end_iso, "2027-04-27");
    assert!(!mid.clamped_min && !mid.clamped_max);
    assert!(!mid.is_at_min && !mid.is_at_max);

    // Near end of year 5, +1y overshoot clamps cleanly to the 5-year horizon ceiling.
    let high = clamp_muhurta_window("2026-12-29", "2032-05-01", 60).expect("clamp high");
    assert_eq!(high.start_iso, "2031-10-30");
    assert_eq!(high.end_iso, "2031-12-28");
    assert_eq!(high.days, 60);
    assert!(!high.clamped_min);
    assert!(high.clamped_max);
    assert!(!high.is_at_min);
    assert!(high.is_at_max);

    // Invalid window sizes fail cleanly.
    assert_eq!(clamp_muhurta_window("2026-12-29", "2026-12-29", 0).expect_err("zero").code, DomainErrorCode::InvalidInput);
    assert_eq!(clamp_muhurta_window("2026-12-29", "2026-12-29", 1826).expect_err("too big").code, DomainErrorCode::InvalidInput);

    // Filtering markers enforces the clamped window's [start_jd, end_jd] range.
    let base_jd = jyotish_core::dashas::iso_to_jd("2026-12-29").expect("jd");
    let markers = vec![
        TimelineMarker { kind: TimelineMarkerKind::Sankranti, jd_ut: base_jd - 2.0, graha: None, sign_index: None, degree_in_sign: None, label: "before".into() },
        TimelineMarker { kind: TimelineMarkerKind::Sankranti, jd_ut: base_jd + 10.0, graha: None, sign_index: None, degree_in_sign: None, label: "inside".into() },
        TimelineMarker { kind: TimelineMarkerKind::Panchaka, jd_ut: base_jd + 1900.0, graha: None, sign_index: None, degree_in_sign: None, label: "beyond5y".into() },
    ];
    let filtered = filter_markers_for_muhurta_window(&markers, "2026-12-29", "2026-12-29", 60).expect("filter");
    assert_eq!(filtered.len(), 1);
    assert_eq!(filtered[0].label, "inside");
}

#[test]
fn house_mesh_computes_bidirectional_asymmetry_orb_drishti_saturn_and_cause_effect() {
    use jyotish_core::contracts::HouseMeshDirection;

    let mut client = compute_chart(&mk_input("client", "1990-05-15", "08:30:00")).expect("client");
    let mut wife = compute_chart(&mk_input("wife", "1992-08-04", "10:20:00")).expect("wife");
    let mut mom_in = mk_input("mother", "1964-02-12", "12:00:00");
    mom_in.birth_time_approximate = true;
    let mut mother = compute_chart(&mom_in).expect("mother");

    // Client: Lagna sign 0 (Aries), Moon 359.0° (sign 11 Pisces), Mars sign 0 (Aries).
    client.ascendant_deg = 15.0;
    client.grahas.iter_mut().find(|g| g.graha == GrahaId::Moon).expect("c moon").longitude_deg = 359.0;
    client.grahas.iter_mut().find(|g| g.graha == GrahaId::Moon).expect("c moon").sign_index = 11;
    client.grahas.iter_mut().find(|g| g.graha == GrahaId::Mars).expect("c mars").sign_index = 0;

    // Wife: Lagna sign 2 (Gemini), Moon 1.0° (sign 0 Aries => 2.0° wraparound orb!), Jupiter sign 3 (Cancer => 4th from Mars).
    wife.ascendant_deg = 75.0;
    wife.grahas.iter_mut().find(|g| g.graha == GrahaId::Moon).expect("w moon").longitude_deg = 1.0;
    wife.grahas.iter_mut().find(|g| g.graha == GrahaId::Moon).expect("w moon").sign_index = 0;
    wife.grahas.iter_mut().find(|g| g.graha == GrahaId::Jupiter).expect("w jup").sign_index = 3;

    // Mother: TOB unknown, Moon sign 4 (Leo => Ashtama Shani when Saturn is in Pisces sign 11).
    mother.grahas.iter_mut().find(|g| g.graha == GrahaId::Moon).expect("m moon").sign_index = 4;

    let req = KutumbaRequest {
        primary_id: "client".into(),
        members: vec![client, wife, mother],
        edges: vec![
            mk_edge("ew", "wife", "client", ImmediateRelation::Wife, None),
            mk_edge("em", "mother", "client", ImmediateRelation::Mother, None),
        ],
        target_jd_ut: 2461403.0, // Saturn in Pisces (11)
        ayanamsha: Ayanamsha::Lahiri,
    };
    let report = analyze_kutumba(&req).expect("house mesh report");

    // Enriched member Kundalis expose Sun sign and active MD/AD for every member; Mother has no fabricated Lagna.
    assert_eq!(report.member_kundalis.len(), 3);
    for mk in &report.member_kundalis {
        assert!(mk.sun_sign_index < 12);
        assert!(mk.active_md.is_some());
        assert!(mk.active_ad.is_some());
    }
    let mom_k = report.member_kundalis.iter().find(|k| k.member_id == "mother").expect("mom_k");
    assert!(mom_k.tob_unknown && mom_k.rashi_nakshatra_fallback);
    assert_eq!(mom_k.lagna_deg, None);
    assert_eq!(mom_k.lagna_sign_index, None);

    // House Mesh emits 1 bidirectional pair per non-primary saved family member.
    assert_eq!(report.house_mesh.len(), 2);
    let wife_pair = report.house_mesh.iter().find(|p| p.member_id == "wife").expect("wife pair");
    assert!(wife_pair.client_lagna_known && wife_pair.member_lagna_known);
    // Client Moon (11) -> Wife Lagna (2) = ((11 - 2 + 12) % 12) + 1 = 10
    assert_eq!(wife_pair.client_to_member_moon_house, Some(10));
    // Wife Moon (0) -> Client Lagna (0) = ((0 - 0 + 12) % 12) + 1 = 1
    assert_eq!(wife_pair.member_to_client_moon_house, Some(1));
    assert_ne!(wife_pair.client_to_member_moon_house, wife_pair.member_to_client_moon_house);
    assert!(wife_pair.tight_conjunction_count >= 1); // 359° <-> 1° = 2.0° <= 5.0°
    assert!(wife_pair.drishti_count >= 1);
    assert_eq!(wife_pair.client_saturn_phase.as_deref(), Some("SadeSatiPeak"));
    assert_eq!(wife_pair.member_saturn_phase.as_deref(), Some("SadeSatiRising"));
    assert!(wife_pair.cause_effects.iter().any(|ce| ce.direction == HouseMeshDirection::ClientToMember && ce.cause_kind == "houseOverlay"));
    assert!(wife_pair.cause_effects.iter().any(|ce| ce.direction == HouseMeshDirection::MemberToClient && ce.cause_kind == "houseOverlay"));
    assert!(wife_pair.cause_effects.iter().any(|ce| ce.cause_kind == "conjunction"));
    assert!(wife_pair.cause_effects.iter().any(|ce| ce.cause_kind == "drishti"));
    assert!(wife_pair.cause_effects.iter().any(|ce| ce.cause_kind == "saturnTransit"));
    assert!(wife_pair.cause_effects.iter().all(|ce| !ce.astrological_cause.is_empty() && !ce.plain_meaning.is_empty()));

    // Mother TOB unknown: Client -> Mother house projection MUST be None & overlays empty; Mother -> Client still works.
    let mom_pair = report.house_mesh.iter().find(|p| p.member_id == "mother").expect("mother pair");
    assert!(mom_pair.client_lagna_known && !mom_pair.member_lagna_known);
    assert_eq!(mom_pair.client_to_member_moon_house, None);
    assert!(mom_pair.client_to_member_overlays.is_empty());
    assert_eq!(mom_pair.member_to_client_moon_house, Some(5)); // Leo (4) -> Aries (0) = 5
    assert!(!mom_pair.member_to_client_overlays.is_empty());
    assert_eq!(mom_pair.member_saturn_phase.as_deref(), Some("AshtamaShani"));
}

#[test]
fn member_kundali_nakshatra_pada_and_mesh_details_derive_from_moon_longitude() {
    let mut client = compute_chart(&mk_input("client", "1990-05-15", "08:30:00")).expect("client");
    let mut sister = compute_chart(&mk_input("sister", "1996-08-24", "07:05:00")).expect("sister");

    // Force client Moon to 21.8° Pisces (351.8° => Revati index 26, pada 2) with intentionally stale nakshatra/pada!
    if let Some(m) = client.grahas.iter_mut().find(|g| g.graha == GrahaId::Moon) {
        m.longitude_deg = 351.8;
        m.sign_index = 11;
        m.degree_in_sign = 21.8;
        m.nakshatra_index = 3; // stale Rohini!
        m.pada = 4; // stale pada!
    }
    if let Some(mars) = client.grahas.iter_mut().find(|g| g.graha == GrahaId::Mars) {
        mars.sign_index = 0;
        mars.longitude_deg = 12.0;
    }
    // Sister Moon at 353.0° (1.2° circular orb <= 5.0° from client Moon) & Jupiter in Gemini (3 => 4th from Mars)
    if let Some(m) = sister.grahas.iter_mut().find(|g| g.graha == GrahaId::Moon) {
        m.longitude_deg = 353.0;
        m.sign_index = 11;
        m.degree_in_sign = 23.0;
        m.nakshatra_index = 3; // stale Rohini!
        m.pada = 1; // stale pada!
    }
    if let Some(j) = sister.grahas.iter_mut().find(|g| g.graha == GrahaId::Jupiter) {
        j.sign_index = 3;
        j.longitude_deg = 98.0;
    }

    let req = KutumbaRequest {
        primary_id: "client".into(),
        members: vec![client, sister],
        edges: vec![mk_edge("es", "sister", "client", ImmediateRelation::Sister, None)],
        target_jd_ut: 2461403.0, // Saturn in Pisces (11)
        ayanamsha: Ayanamsha::Lahiri,
    };
    let report = analyze_kutumba(&req).expect("phase 2 kutumba report");

    let c_k = report.member_kundalis.iter().find(|k| k.member_id == "client").expect("client k");
    let s_k = report.member_kundalis.iter().find(|k| k.member_id == "sister").expect("sister k");
    // 351.8° -> Revati (26), pada 2; 353.0° -> Revati (26), pada 2 (never stale Rohini 3!)
    assert_eq!(c_k.moon_sign_index, 11);
    assert_eq!(c_k.moon_nakshatra_index, 26);
    assert_eq!(c_k.moon_pada, 2);
    assert_eq!(s_k.moon_sign_index, 11);
    assert_eq!(s_k.moon_nakshatra_index, 26);
    assert_eq!(s_k.moon_pada, 2);

    // Sade Sati status matches across saturn_statuses AND house_mesh
    let c_sat = report.saturn_statuses.iter().find(|s| s.member_id == "client").expect("c sat");
    let s_sat = report.saturn_statuses.iter().find(|s| s.member_id == "sister").expect("s sat");
    assert_eq!(c_sat.phase, Some(SaturnTransitPhase::SadeSatiPeak));
    assert_eq!(s_sat.phase, Some(SaturnTransitPhase::SadeSatiPeak));
    let pair = report.house_mesh.iter().find(|p| p.member_id == "sister").expect("sister pair");
    assert_eq!(pair.client_saturn_phase.as_deref(), Some("SadeSatiPeak"));
    assert_eq!(pair.member_saturn_phase.as_deref(), Some("SadeSatiPeak"));

    // Cause & Effect explicitly names planets, orbs, Parashari Drishti aspect house, and active Dasha!
    assert!(pair.cause_effects.iter().any(|c| c.cause_kind == "conjunction" && c.astrological_cause.contains("Moon") && c.astrological_cause.contains("1.2°")), "conj cause missing planet/orb");
    assert!(pair.cause_effects.iter().any(|c| c.cause_kind == "drishti" && c.astrological_cause.contains("Mars") && c.astrological_cause.contains("4")), "drishti cause missing planet/house");
    let sat_ce = pair.cause_effects.iter().find(|c| c.cause_kind == "saturnTransit").expect("saturn");
    assert!(sat_ce.astrological_cause.contains("SadeSatiPeak"));
}

#[test]
fn husband_role_maps_to_7th_house_jupiter_and_preserves_tob_unknown_and_legacy_compat() {
    use serde::de::value::{BorrowedStrDeserializer, Error as DeError};
    use serde::Deserialize;

    // Pure-serde deserialization for Husband + backward-compatible legacy Wife variant.
    let hus_de = ImmediateRelation::deserialize(BorrowedStrDeserializer::<DeError>::new("Husband"))
        .expect("deserialize Husband");
    assert_eq!(hus_de, ImmediateRelation::Husband);
    let wife_de = ImmediateRelation::deserialize(BorrowedStrDeserializer::<DeError>::new("Wife"))
        .expect("deserialize legacy Wife");
    assert_eq!(wife_de, ImmediateRelation::Wife);

    let mut client = compute_chart(&mk_input("client", "1992-07-14", "07:20:00")).expect("client");
    let mut hus = compute_chart(&mk_input("hus", "1989-11-05", "11:10:00")).expect("hus");
    // Client Lagna Aries (0) => 7th house Libra (6) => 7th lord Venus.
    client.ascendant_deg = 12.0;
    client.grahas.iter_mut().find(|g| g.graha == GrahaId::Jupiter).expect("c jup").sign_index = 4;
    client.grahas.iter_mut().find(|g| g.graha == GrahaId::Venus).expect("c ven").sign_index = 6;
    // Husband Lagna Libra (6), Jupiter in Leo (4 => sign match), Moon in Sagittarius (8 => 5th from Jupiter).
    hus.ascendant_deg = 195.0;
    hus.grahas.iter_mut().find(|g| g.graha == GrahaId::Jupiter).expect("h jup").sign_index = 4;
    hus.grahas.iter_mut().find(|g| g.graha == GrahaId::Moon).expect("h moon").sign_index = 8;

    let req = KutumbaRequest {
        primary_id: "client".into(),
        members: vec![client.clone(), hus.clone()],
        edges: vec![mk_edge("eh", "hus", "client", ImmediateRelation::Husband, None)],
        target_jd_ut: 2461403.0,
        ayanamsha: Ayanamsha::Lahiri,
    };
    let report = analyze_kutumba(&req).expect("husband kutumba report");
    assert_eq!(report.husband_cross_checks.len(), 1);
    let hc = &report.husband_cross_checks[0];
    assert_eq!(hc.husband_id, "hus");
    assert_eq!(hc.karaka, GrahaId::Jupiter);
    assert_eq!(hc.house_7_lord, Some(GrahaId::Venus));
    assert!(hc.jupiter_sign_match);
    assert!(hc.jupiter_drishti_match);
    assert_eq!(hc.lord_to_husband_lagna_match, Some(true));
    assert!(!hc.tob_unknown_fallback);

    let pair = report.house_mesh.iter().find(|p| p.member_id == "hus").expect("husband mesh pair");
    assert_eq!(pair.relation, ImmediateRelation::Husband);
    let kb = pair.cause_effects.iter().find(|c| c.cause_kind == "kalatraBhava").expect("kalatraBhava");
    assert_eq!(kb.target_house, Some(7));
    assert!(kb.astrological_cause.contains("Kalatra Bhava"));
    assert!(kb.astrological_cause.contains("Jupiter"));
    assert!(kb.astrological_cause.contains("Venus"));

    // TOB-unknown safety: neither client nor husband Lagna / 7th lord fabricated.
    client.input.birth_time_approximate = true;
    hus.input.birth_time_approximate = true;
    let unk_report = analyze_kutumba(&KutumbaRequest {
        primary_id: "client".into(),
        members: vec![client, hus],
        edges: vec![mk_edge("eh", "hus", "client", ImmediateRelation::Husband, None)],
        target_jd_ut: 2461403.0,
        ayanamsha: Ayanamsha::Lahiri,
    })
    .expect("unknown tob report");
    let unk_hc = &unk_report.husband_cross_checks[0];
    assert!(unk_hc.tob_unknown_fallback);
    assert_eq!(unk_hc.house_7_lord, None);
    assert_eq!(unk_hc.lord_to_husband_lagna_match, None);
    let unk_pair = unk_report.house_mesh.iter().find(|p| p.member_id == "hus").expect("unk pair");
    assert!(!unk_pair.client_lagna_known && !unk_pair.member_lagna_known);
    assert_eq!(unk_pair.client_to_member_moon_house, None);
    assert_eq!(unk_pair.member_to_client_moon_house, None);
    let unk_kb = unk_pair.cause_effects.iter().find(|c| c.cause_kind == "kalatraBhava").expect("unk kalatraBhava");
    assert_eq!(unk_kb.target_house, None);
    assert!(unk_kb.astrological_cause.contains("Jupiter"));
}

#[test]
fn brother_role_maps_to_3rd_11th_bhratru_bhava_with_multi_brother_and_legacy_compat() {
    use serde::de::value::{BorrowedStrDeserializer, Error as DeError};
    use serde::Deserialize;

    let br_de = ImmediateRelation::deserialize(BorrowedStrDeserializer::<DeError>::new("Brother"))
        .expect("deserialize Brother");
    assert_eq!(br_de, ImmediateRelation::Brother);
    let sis_de = ImmediateRelation::deserialize(BorrowedStrDeserializer::<DeError>::new("Sister"))
        .expect("deserialize legacy Sister");
    assert_eq!(sis_de, ImmediateRelation::Sister);

    let mut client = compute_chart(&mk_input("client", "1992-07-14", "07:20:00")).expect("client");
    let mut bro1 = compute_chart(&mk_input("bro1", "1994-03-11", "09:15:00")).expect("bro1");
    let mut bro2_in = mk_input("bro2", "1997-08-22", "12:00:00");
    bro2_in.birth_time_approximate = true;
    let bro2 = compute_chart(&bro2_in).expect("bro2");

    // Aries Lagna => 3rd house Gemini (Mercury), 11th house Aquarius (Saturn).
    client.ascendant_deg = 10.0;
    client.grahas.iter_mut().find(|g| g.graha == GrahaId::Mars).expect("c mars").sign_index = 2;
    client.grahas.iter_mut().find(|g| g.graha == GrahaId::Mercury).expect("c merc").sign_index = 1;
    bro1.grahas.iter_mut().find(|g| g.graha == GrahaId::Mars).expect("b1 mars").sign_index = 2;
    bro1.grahas.iter_mut().find(|g| g.graha == GrahaId::Mercury).expect("b1 merc").sign_index = 1;

    let req = KutumbaRequest {
        primary_id: "client".into(),
        members: vec![client, bro1, bro2],
        edges: vec![
            mk_edge("eb1", "bro1", "client", ImmediateRelation::Brother, None),
            mk_edge("eb2", "bro2", "client", ImmediateRelation::Brother, None),
        ],
        target_jd_ut: 2461403.0,
        ayanamsha: Ayanamsha::Lahiri,
    };
    let report = analyze_kutumba(&req).expect("brother kutumba report");
    assert!(report.role_warnings.is_empty(), "multiple brothers must not trigger sole-role warnings");
    assert_eq!(report.brother_cross_checks.len(), 2);

    let bc1 = report.brother_cross_checks.iter().find(|c| c.brother_id == "bro1").expect("bro1 check");
    assert_eq!(bc1.house_3_lord, Some(GrahaId::Mercury));
    assert_eq!(bc1.house_11_lord, Some(GrahaId::Saturn));
    assert!(bc1.mars_sign_match);
    assert!(bc1.mercury_sign_match);
    assert!(!bc1.tob_unknown_fallback);

    let bc2 = report.brother_cross_checks.iter().find(|c| c.brother_id == "bro2").expect("bro2 check");
    assert!(bc2.tob_unknown_fallback);

    let pair = report.house_mesh.iter().find(|p| p.member_id == "bro1").expect("bro1 mesh pair");
    assert_eq!(pair.relation, ImmediateRelation::Brother);
    let bb = pair.cause_effects.iter().find(|c| c.cause_kind == "bhratruBhava").expect("bhratruBhava");
    assert_eq!(bb.target_house, Some(3));
    assert!(bb.astrological_cause.contains("Bhratru Bhava"));
    assert!(bb.astrological_cause.contains("Mars"));
}
