//! WASM-safe parameterized integration tests for Vivaha Milan Pro (`matching`).
//! Zero `std::fs` or `std::time` imports; deterministic JD-based assertions only.

use jyotish_core::contracts::{
    Ayanamsha, CalculationBadge, ChartInput, ChartOutput, DomainErrorCode, EphemerisBackend,
    GrahaId, GrahaPosition, HouseSystem, Language, NodeMode,
};
use jyotish_core::dashas::DAYS_PER_YEAR;
use jyotish_core::houses::rashi_house;
use jyotish_core::matching::{
    compute_ashtakoota, compute_dashakoota, compute_nak_count, compute_papa_samya,
    evaluate_dasha_sandhi, evaluate_kuja_dosha, match_batch, match_pair, MatchSeverity,
    RajjuGroup, MAX_BATCH_CANDIDATES,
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

fn mk_chart(id: &str, asc_deg: f64, moon_lon: f64, mars_lon: f64, venus_lon: f64) -> ChartOutput {
    let grahas = vec![
        mk_graha(GrahaId::Sun, 120.0, asc_deg),      // Leo
        mk_graha(GrahaId::Moon, moon_lon, asc_deg),
        mk_graha(GrahaId::Mars, mars_lon, asc_deg),
        mk_graha(GrahaId::Mercury, 155.0, asc_deg),  // Virgo
        mk_graha(GrahaId::Jupiter, 250.0, asc_deg),  // Sagittarius (neutral fallback)
        mk_graha(GrahaId::Venus, venus_lon, asc_deg),
        mk_graha(GrahaId::Saturn, 285.0, asc_deg),   // Capricorn
        mk_graha(GrahaId::Rahu, 65.0, asc_deg),      // Gemini
        mk_graha(GrahaId::Ketu, 245.0, asc_deg),     // Sagittarius
    ];
    let input = ChartInput {
        client_id: id.to_string(),
        birth_date_iso: "1995-05-15".to_string(),
        birth_time_local: "08:30".to_string(),
        timezone_offset_minutes: 330,
        latitude_deg: 12.97,
        longitude_deg: 77.59,
        place_label: "Bengaluru".to_string(),
        birth_time_approximate: false,
        ayanamsha: Ayanamsha::Lahiri,
        node_mode: NodeMode::MeanNode,
        house_system: HouseSystem::WholeSign,
        backend: EphemerisBackend::Moshier,
        language: Language::En,
    };
    let badge = CalculationBadge {
        ayanamsha: Ayanamsha::Lahiri,
        node_mode: NodeMode::MeanNode,
        house_system: HouseSystem::WholeSign,
        backend: EphemerisBackend::Moshier,
        ephemeris_version: "swisseph-rs 0.4.1 (Moshier)".to_string(),
        computed_at_iso: "1995-05-15T03:00:00Z".to_string(),
        birth_time_approximate: false,
    };
    ChartOutput {
        chart_id: id.to_string(),
        input,
        badge,
        julian_day_ut: 2449852.625,
        ayanamsha_deg: 23.79,
        ascendant_deg: asc_deg,
        grahas,
        houses: Vec::new(),
        vargas: Vec::new(),
        sandhi_alerts: Vec::new(),
        node_motion_flags: Vec::new(),
        remedy_guardrails: Vec::new(),
    }
}

#[test]
fn nak_count_wraps_around_0_to_26_indices() {
    let cases = [
        (0_u8, 0_u8, 1_u8),
        (0, 1, 2),
        (0, 26, 27),
        (26, 0, 2),
        (5, 2, 25),
        (13, 12, 27),
        (20, 4, 12),
    ];
    for (g_nak, b_nak, expected) in cases {
        let got = compute_nak_count(g_nak, b_nak).expect("valid indices");
        assert_eq!(got, expected, "count for G={g_nak}, B={b_nak}");
    }
    assert_eq!(
        compute_nak_count(27, 0).expect_err("G_nak out of range").code,
        DomainErrorCode::InvalidInput
    );
    assert_eq!(
        compute_nak_count(0, 27).expect_err("B_nak out of range").code,
        DomainErrorCode::InvalidInput
    );
}

#[test]
fn ashtakoota_returns_eight_kootas_and_applies_bhakoot_nadi_parihara() {
    // Table: (label, g_sign, g_nak, g_pada, b_sign, b_nak, b_pada, exp_bhakoot_parihara, exp_nadi_parihara)
    let cases = [
        // Aries (0, Ashwini 0, Adi) vs Scorpio (7, Anuradha 16, Madhya): 6/8 Bhakoot, same lord Mars -> Parihara!
        ("bhakoot_same_lord_mars", 0_u8, 0_u8, 1_u8, 7_u8, 16_u8, 1_u8, true, false),
        // Cancer (3, Pushya 7, Madhya) vs Leo (4, Magha 9, Antya): 2/12 Bhakoot, Sun-Moon? Moon->Sun friend, Sun->Moon friend -> Parihara!
        ("bhakoot_mutual_friends_sun_moon", 3, 7, 1, 4, 9, 1, true, false),
        // Aries (0, Ashwini 0, Adi) vs Taurus (1, Krittika 2, Antya): 2/12 Bhakoot, Mars-Venus neutral/enemy -> no Bhakoot Parihara
        ("bhakoot_unrelieved_2_12", 0, 0, 1, 1, 2, 1, false, false),
        // Same Rashi (Taurus 1), different Nakshatra (Rohini 3 Antya vs Mrigashira 4 Madhya) -> Nadi different; try same Nadi:
        // Aries (0, Ashwini 0, pada 1, Adi) vs Aries (0, Ashwini 0, pada 3, Adi) -> same nak, diff pada -> Nadi Parihara!
        ("nadi_same_nak_diff_pada", 0, 0, 1, 0, 0, 3, false, true),
        // Gemini (2, Ardra 5, Adi) vs Aquarius (10, Shatabhisha 23, Antya) -> wait: test same sign diff nak both Adi:
        // Taurus (1, Krittika 2, pada 2, Antya) vs Taurus (1, Rohini 3, pada 1, Antya) -> same sign, diff nak -> Nadi Parihara!
        ("nadi_same_sign_diff_nak", 1, 2, 2, 1, 3, 1, false, true),
        // Aries (0, Ashwini 0, Adi) vs Libra (6, Swati 14, Antya) -> different Nadi, no dosha
        ("clean_no_parihara", 0, 0, 1, 6, 14, 1, false, false),
    ];

    for (label, gs, gn, gp, bs, bn, bp, exp_bh_par, exp_na_par) in cases {
        let rep = compute_ashtakoota(gs, gn, gp, bs, bn, bp).expect(label);
        assert_eq!(rep.kootas.len(), 8, "{label}: 8 kootas");
        assert!((0.0..=36.0).contains(&rep.raw_total), "{label}: raw in 0..=36");
        assert!((0.0..=36.0).contains(&rep.adjusted_total), "{label}: adjusted in 0..=36");
        assert_eq!(rep.bhakoot_parihara, exp_bh_par, "{label}: bhakoot_parihara");
        assert_eq!(rep.nadi_parihara, exp_na_par, "{label}: nadi_parihara");
        if exp_bh_par || exp_na_par {
            assert!(rep.adjusted_total > rep.raw_total, "{label}: parihara boosts score");
            assert!(!rep.parihara_reasons.is_empty(), "{label}: parihara reasons populated");
        } else {
            assert!((rep.adjusted_total - rep.raw_total).abs() < 1e-9, "{label}: unchanged total");
        }
    }
}

#[test]
fn dashakoota_flags_shiro_kantha_rajju_critical_and_vedha_pairs() {
    // Rajju 9-cycle: Pada(0), Kati(1), Nabhi(2), Kantha(3), Shiro(4), Kantha(5), Nabhi(6), Kati(7), Pada(8)
    let rajju_cases = [
        ("shiro_same_rajju_critical", 0_u8, 4_u8, 4_u8, 13_u8, RajjuGroup::Shiro, MatchSeverity::Critical, true),
        ("kantha_same_rajju_critical", 1, 3, 2, 5, RajjuGroup::Kantha, MatchSeverity::Critical, true),
        ("pada_same_rajju_warning", 0, 0, 3, 8, RajjuGroup::Pada, MatchSeverity::Warning, false),
        ("distinct_rajju_clear", 0, 0, 3, 7, RajjuGroup::Pada, MatchSeverity::Clear, false),
    ];

    for (label, gs, gn, bs, bn, exp_g_rajju, exp_sev, exp_crit) in rajju_cases {
        let rep = compute_dashakoota(gs, gn, bs, bn).expect(label);
        assert_eq!(rep.poruthams.len(), 10, "{label}: 10 poruthams");
        assert_eq!(rep.girl_rajju, exp_g_rajju, "{label}: girl rajju");
        assert_eq!(rep.rajju_warning, exp_sev, "{label}: rajju severity");
        let rajju_item = rep.poruthams.iter().find(|p| p.name == "Rajju").expect("Rajju entry");
        assert_eq!(rajju_item.critical, exp_crit, "{label}: critical flag");
        if exp_sev != MatchSeverity::Clear {
            assert!(!rep.warnings.is_empty(), "{label}: warning emitted");
        }
    }

    // Vedha pair: Ashwini(0) <-> Jyeshtha(17)
    let vedha = compute_dashakoota(0, 0, 7, 17).expect("vedha report");
    assert!(vedha.vedha_afflicted, "Ashwini-Jyeshtha must trigger Vedha");
    let vedha_item = vedha.poruthams.iter().find(|p| p.name == "Vedha").expect("Vedha entry");
    assert!(!vedha_item.passed);
}

#[test]
fn kuja_dosha_checks_lagna_moon_venus_and_cancellations() {
    // Lagna=Aries(0), Moon=Taurus(1), Venus=Gemini(2).
    // Mars in Cancer(3) -> H4 from Lagna (dosha), H3 from Moon (no), H2 from Venus (dosha) -> active!
    let c_active = mk_chart("active", 0.0, 40.0, 100.0, 70.0);
    let eval_active = evaluate_kuja_dosha(&c_active).expect("active kuja");
    assert!(eval_active.from_lagna);
    assert!(!eval_active.from_moon);
    assert!(eval_active.from_venus);
    assert!(eval_active.active);

    // Mars in Capricorn(9, exalted) -> H10 Lagna, H1 from Moon(280), H8 from Venus(70) -> raw present, cancelled!
    let c_cancel = mk_chart("cancel", 0.0, 280.0, 280.0, 70.0);
    let eval_cancel = evaluate_kuja_dosha(&c_cancel).expect("cancelled kuja");
    assert!(eval_cancel.raw_present);
    assert!(eval_cancel.cancelled);
    assert!(!eval_cancel.active);
    assert!(!eval_cancel.reasons.is_empty());

    // Mars in Gemini(2) with Lagna=Aries(0, H3), Moon=Taurus(1, H2? wait: put Moon=Aries(0, H3)),
    // Venus=Aries(0, H3) -> completely free of Kuja Dosha.
    let c_clean = mk_chart("clean", 0.0, 10.0, 70.0, 15.0);
    let eval_clean = evaluate_kuja_dosha(&c_clean).expect("clean kuja");
    assert!(!eval_clean.raw_present);
    assert!(!eval_clean.active);
}

#[test]
fn dasha_sandhi_flags_6_to_12_month_mahadasha_transition_window() {
    // Moon at 0.0° Ashwini -> starts Ketu Mahadasha (7.0 years from birth_jd).
    let chart = mk_chart("sandhi", 0.0, 0.0, 70.0, 15.0);
    let month_days = DAYS_PER_YEAR / 12.0;
    let transition_jd = chart.julian_day_ut + 7.0 * DAYS_PER_YEAR;

    let cases = [
        ("within_3_months_critical", transition_jd - 3.0 * month_days, true, MatchSeverity::Critical),
        ("within_9_months_warning", transition_jd - 9.0 * month_days, true, MatchSeverity::Warning),
        ("at_12_months_warning", transition_jd - 12.0 * month_days, true, MatchSeverity::Warning),
        ("at_18_months_clear", transition_jd - 18.0 * month_days, false, MatchSeverity::Clear),
    ];

    for (label, target_jd, exp_in_window, exp_sev) in cases {
        let info = evaluate_dasha_sandhi(&chart, target_jd).expect(label);
        assert_eq!(info.active_lord, GrahaId::Ketu, "{label}: active Ketu");
        assert_eq!(info.next_lord, GrahaId::Venus, "{label}: next Venus");
        assert_eq!(info.in_sandhi_window, exp_in_window, "{label}: window flag");
        assert_eq!(info.severity, exp_sev, "{label}: severity");
    }
}

#[test]
fn ashtakoota_same_nak_diff_pada_restores_36_adjusted_score() {
    let rep = compute_ashtakoota(0, 0, 1, 0, 0, 3).expect("same nak diff pada");
    assert_eq!(rep.raw_total, 28.0);
    assert_eq!(rep.adjusted_total, 36.0);
    assert!(rep.nadi_parihara);
    assert!(!rep.bhakoot_parihara);
}

#[test]
fn papa_samya_flags_malefic_imbalance_across_references() {
    let mut heavy = mk_chart("heavy", 0.0, 10.0, 190.0, 10.0);
    heavy.grahas.iter_mut().find(|g| g.graha == GrahaId::Saturn).expect("sat").longitude_deg = 220.0;
    heavy.grahas.iter_mut().find(|g| g.graha == GrahaId::Saturn).expect("sat").sign_index = 7;
    heavy.grahas.iter_mut().find(|g| g.graha == GrahaId::Sun).expect("sun").longitude_deg = 10.0;
    heavy.grahas.iter_mut().find(|g| g.graha == GrahaId::Sun).expect("sun").sign_index = 0;

    let light = mk_chart("light", 0.0, 10.0, 70.0, 15.0);
    let papa = compute_papa_samya(&heavy, &light).expect("papa samya");
    assert!(papa.primary.total_score > papa.candidate.total_score);
    assert!(!papa.balanced);
}

#[test]
fn match_pair_surfaces_critical_rajju_and_overlapping_sandhi_warnings() {
    // Both Moon at 55° (Taurus 1, Mrigashira 4 -> Shiro Rajju) and same birth_jd => overlapping Sandhi!
    let a = mk_chart("a", 0.0, 55.0, 70.0, 15.0);
    let b = mk_chart("b", 0.0, 55.0, 70.0, 15.0);
    let bal_yrs = (1.0 - (55.0 - 4.0 * (360.0 / 27.0)) / (360.0 / 27.0)) * 7.0;
    let sandhi_jd = a.julian_day_ut + (bal_yrs - 0.5) * DAYS_PER_YEAR;
    let pair = match_pair(&a, &b, sandhi_jd).expect("pair report");
    assert_eq!(pair.dashakoota.rajju_warning, MatchSeverity::Critical);
    assert!(pair.dasha_sandhi.overlapping_sandhi);
    assert!(pair.critical_warnings.iter().any(|w| w.contains("CRITICAL Rajju Dosha")));
    assert!(pair.critical_warnings.iter().any(|w| w.contains("Overlapping Mahadasha")));
}

#[test]
fn batch_matching_rejects_invalid_counts_and_ranks_up_to_10() {
    let light = mk_chart("light", 0.0, 10.0, 70.0, 15.0);
    let target_jd = light.julian_day_ut + 2.0 * DAYS_PER_YEAR;

    assert_eq!(
        match_batch(&light, &[], target_jd).expect_err("empty rejected").code,
        DomainErrorCode::InvalidInput
    );
    let eleven: Vec<ChartOutput> = (0..11)
        .map(|i| mk_chart(&format!("c{i}"), 0.0, (i as f64 * 30.0 + 10.0) % 360.0, 70.0, 15.0))
        .collect();
    assert_eq!(
        match_batch(&light, &eleven, target_jd).expect_err("11 rejected").code,
        DomainErrorCode::InvalidInput
    );

    let ten = &eleven[..MAX_BATCH_CANDIDATES];
    let batch = match_batch(&light, ten, target_jd).expect("batch of 10");
    assert_eq!(batch.evaluated_count, 10);
    assert_eq!(batch.rankings.len(), 10);
    for (idx, entry) in batch.rankings.iter().enumerate() {
        assert_eq!(entry.rank, (idx + 1) as u8);
        if idx > 0 {
            assert!(batch.rankings[idx - 1].report.composite_score >= entry.report.composite_score);
        }
    }
}
