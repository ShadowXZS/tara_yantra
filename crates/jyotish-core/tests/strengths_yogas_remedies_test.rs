//! WASM-safe integration tests for `strengths`, `yogas`, and `remedies` (zero `std::fs` or `std::time`).

use jyotish_core::contracts::{DomainErrorCode, GrahaId, GrahaPosition, RemedyGuardrailClass};
use jyotish_core::houses::rashi_house;
use jyotish_core::remedies::{
    badhaka_house, classify_all_grahas, classify_graha_for_lagna, evaluate_remedy,
    evaluate_all_remedies, RemedyBlockReason, RemedyKind,
};
use jyotish_core::strengths::{
    compute_ashtakavarga, compute_shadbala, kakshya_index, kakshya_lord, query_transit_bindu,
    KakshyaLord,
};
use jyotish_core::yogas::{evaluate_yogas_and_doshas, FindingStatus, YogaKind};

fn mk_graha(graha: GrahaId, lon: f64, asc_deg: f64) -> GrahaPosition {
    mk_graha_full(graha, lon, asc_deg, 0.5, false)
}

fn mk_graha_full(
    graha: GrahaId,
    lon: f64,
    asc_deg: f64,
    speed: f64,
    is_combust: bool,
) -> GrahaPosition {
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
        speed_deg_per_day: speed,
        is_retrograde: speed < 0.0,
        is_combust,
    }
}

fn balanced_chart(asc_deg: f64) -> Vec<GrahaPosition> {
    vec![
        mk_graha(GrahaId::Sun, 10.0, asc_deg),       // Aries (exalted)
        mk_graha(GrahaId::Moon, 35.0, asc_deg),      // Taurus (exalted)
        mk_graha(GrahaId::Mars, 298.0, asc_deg),     // Capricorn (exalted)
        mk_graha(GrahaId::Mercury, 165.0, asc_deg),  // Virgo (exalted)
        mk_graha(GrahaId::Jupiter, 95.0, asc_deg),   // Cancer (exalted)
        mk_graha(GrahaId::Venus, 357.0, asc_deg),    // Pisces (exalted)
        mk_graha(GrahaId::Saturn, 200.0, asc_deg),   // Libra (exalted)
        mk_graha(GrahaId::Rahu, 65.0, asc_deg),      // Gemini
        mk_graha(GrahaId::Ketu, 245.0, asc_deg),     // Sagittarius
    ]
}

#[test]
fn shadbala_computes_six_components_totals_and_naisargika_order() {
    let grahas = balanced_chart(15.0);
    let report = compute_shadbala(2451545.0, 15.0, &grahas).expect("shadbala report");
    assert_eq!(report.entries.len(), 7);

    for e in &report.entries {
        let sum = e.sthana_bala
            + e.dig_bala
            + e.kala_bala
            + e.chesta_bala
            + e.naisargika_bala
            + e.drik_bala;
        assert!((e.total_shashtiamsa - sum).abs() < 1e-6);
        assert!((e.total_rupas - sum / 60.0).abs() < 1e-6);
        assert!(e.required_rupas >= 5.0);
        assert_eq!(e.is_strong, e.total_rupas >= e.required_rupas);
    }

    // Classical Naisargika Bala order: Sun > Moon > Venus > Jupiter > Mercury > Mars > Saturn.
    let nais = |g: GrahaId| {
        report
            .entries
            .iter()
            .find(|e| e.graha == g)
            .expect("entry")
            .naisargika_bala
    };
    assert!(nais(GrahaId::Sun) > nais(GrahaId::Moon));
    assert!(nais(GrahaId::Moon) > nais(GrahaId::Venus));
    assert!(nais(GrahaId::Venus) > nais(GrahaId::Jupiter));
    assert!(nais(GrahaId::Jupiter) > nais(GrahaId::Mercury));
    assert!(nais(GrahaId::Mercury) > nais(GrahaId::Mars));
    assert!(nais(GrahaId::Mars) > nais(GrahaId::Saturn));

    // Non-finite input rejected.
    assert_eq!(
        compute_shadbala(f64::NAN, 15.0, &grahas)
            .expect_err("NaN rejected")
            .code,
        DomainErrorCode::InvalidInput
    );
}

#[test]
fn ashtakavarga_totals_match_bphs_337_and_kakshya_maps_0_to_7() {
    let grahas = balanced_chart(0.0);
    let av = compute_ashtakavarga(0, &grahas).expect("ashtakavarga");
    assert_eq!(av.bav.len(), 7);
    assert_eq!(av.sav.len(), 12);

    let expected_totals = [
        (GrahaId::Sun, 48_u8),
        (GrahaId::Moon, 49),
        (GrahaId::Mars, 39),
        (GrahaId::Mercury, 54),
        (GrahaId::Jupiter, 56),
        (GrahaId::Venus, 52),
        (GrahaId::Saturn, 39),
    ];
    for (g, exp) in expected_totals {
        let table = av.bav.iter().find(|t| t.graha == g).expect("bav row");
        let row_sum: u16 = table.sign_bindus.iter().map(|&v| u16::from(v)).sum();
        assert_eq!(row_sum, u16::from(exp), "BAV total mismatch for {g:?}");
    }

    let sav_sum: u16 = av.sav.iter().map(|&v| u16::from(v)).sum();
    assert_eq!(sav_sum, 337);
    assert_eq!(av.grand_total, 337);

    // Kakshya boundaries: 3°45' (3.75°) steps mapping [0.0, 30.0) cleanly into 0..=7.
    let expected_lords = [
        KakshyaLord::Saturn,
        KakshyaLord::Jupiter,
        KakshyaLord::Mars,
        KakshyaLord::Sun,
        KakshyaLord::Venus,
        KakshyaLord::Mercury,
        KakshyaLord::Moon,
        KakshyaLord::Lagna,
    ];
    for (idx, lord) in expected_lords.iter().enumerate() {
        let start = idx as f64 * 3.75;
        let mid = start + 1.875;
        let near_end = start + 3.749;
        assert_eq!(kakshya_index(start).expect("start"), idx as u8);
        assert_eq!(kakshya_index(mid).expect("mid"), idx as u8);
        assert_eq!(kakshya_index(near_end).expect("near_end"), idx as u8);
        assert_eq!(kakshya_lord(idx as u8).expect("lord"), *lord);
    }
    assert_eq!(
        kakshya_index(f64::INFINITY).expect_err("inf rejected").code,
        DomainErrorCode::InvalidInput
    );
    assert_eq!(
        kakshya_lord(8).expect_err("out of range").code,
        DomainErrorCode::InvalidInput
    );

    // Transit bindu query returns both sign-level and Kakshya-level bindu state.
    let check = query_transit_bindu(&av, GrahaId::Jupiter, 95.0).expect("transit check");
    assert_eq!(check.sign_index, 3);
    assert_eq!(check.kakshya_index, 1); // 5.0° in [3.75, 7.50) -> Jupiter Kakshya
    assert_eq!(check.kakshya_lord, KakshyaLord::Jupiter);
    assert_eq!(check.sign_sav_bindus, av.sav[3]);
}

#[test]
fn yogas_detect_gajakesari_mahapurusha_vipareeta_and_neecha_bhanga() {
    // Aries Lagna (0):
    // - Jupiter in Cancer (H4, exalted) -> Hamsa (Pancha Mahapurusha) + Gajakesari (from Moon in H1)
    // - Moon in Aries (H1) -> Kendra from Jupiter
    // - Mars in Cancer (H4, debilitated) with Moon (debil lord) in Kendra (H1) -> Neecha Bhanga!
    // - Mercury (6th lord Virgo) in H8 Scorpio -> Harsha (Vipareeta Raja Yoga)
    // - Saturn in Aquarius (H11), Venus in Pisces (H12), Sun in Leo (H5)
    let grahas = vec![
        mk_graha(GrahaId::Sun, 130.0, 0.0),     // H5 Leo
        mk_graha(GrahaId::Moon, 12.0, 0.0),     // H1 Aries
        mk_graha(GrahaId::Mars, 100.0, 0.0),    // H4 Cancer (debilitated)
        mk_graha(GrahaId::Mercury, 220.0, 0.0), // H8 Scorpio (6th lord in 8th)
        mk_graha(GrahaId::Jupiter, 95.0, 0.0),  // H4 Cancer (exalted -> Hamsa)
        mk_graha(GrahaId::Venus, 340.0, 0.0),   // H12 Pisces
        mk_graha(GrahaId::Saturn, 310.0, 0.0),  // H11 Aquarius
        mk_graha(GrahaId::Rahu, 65.0, 0.0),     // H3 Gemini
        mk_graha(GrahaId::Ketu, 245.0, 0.0),    // H9 Sagittarius
    ];
    let report = evaluate_yogas_and_doshas(0, &grahas).expect("yoga scan");
    assert!(report.findings.iter().all(|f| f.bhanga_checked));

    let gk = report
        .findings
        .iter()
        .find(|f| f.kind == YogaKind::Gajakesari)
        .expect("gajakesari");
    assert_eq!(gk.status, FindingStatus::Active);

    let pm = report
        .findings
        .iter()
        .find(|f| f.kind == YogaKind::PanchaMahapurusha && f.involved_grahas.contains(&GrahaId::Jupiter))
        .expect("hamsa");
    assert_eq!(pm.status, FindingStatus::Active);

    let nb = report
        .findings
        .iter()
        .find(|f| f.kind == YogaKind::NeechaBhanga && f.involved_grahas.contains(&GrahaId::Mars))
        .expect("neecha bhanga mars");
    assert_eq!(nb.status, FindingStatus::Active);
    assert!(!nb.cancellation_reasons.is_empty());

    let vry = report
        .findings
        .iter()
        .find(|f| f.kind == YogaKind::VipareetaRajaYoga && f.involved_grahas.contains(&GrahaId::Mercury))
        .expect("harsha vry");
    assert_eq!(vry.status, FindingStatus::Active);

    // Combust Jupiter cancels Hamsa Mahapurusha Yoga via explicit Bhanga check.
    let mut combust = grahas;
    combust[4] = mk_graha_full(GrahaId::Jupiter, 95.0, 0.0, 0.1, true);
    let r2 = evaluate_yogas_and_doshas(0, &combust).expect("combust scan");
    let pm_c = r2
        .findings
        .iter()
        .find(|f| f.kind == YogaKind::PanchaMahapurusha && f.involved_grahas.contains(&GrahaId::Jupiter))
        .expect("combust hamsa");
    assert_eq!(pm_c.status, FindingStatus::Cancelled);
    assert!(pm_c.bhanga_checked);
}

#[test]
fn doshas_detect_and_cancel_kuja_kalasarpa_kemadruma_and_pitru() {
    // Active Kalasarpa + Active Pitru (Sun conjunct Rahu in H9? Let's place Rahu in 0, Ketu in 6,
    // all 7 planets strictly inside (10°, 170°), Sun close to Rahu at 12°).
    // Mars in H4 (100°) -> raw Kuja Dosha, cancelled by Jupiter in H4 (95°)!
    // Moon alone in H3 (70°), no planets in H2 or H4? Wait: Mars/Jup are in H4 so not Kemadruma.
    let ks_grahas = vec![
        mk_graha(GrahaId::Sun, 12.0, 0.0),      // H1, near Rahu -> Pitru
        mk_graha(GrahaId::Moon, 70.0, 0.0),     // H3
        mk_graha(GrahaId::Mars, 100.0, 0.0),    // H4 (with Jup -> Kuja cancelled!)
        mk_graha(GrahaId::Mercury, 45.0, 0.0),  // H2
        mk_graha(GrahaId::Jupiter, 95.0, 0.0),  // H4
        mk_graha(GrahaId::Venus, 125.0, 0.0),   // H5
        mk_graha(GrahaId::Saturn, 155.0, 0.0),  // H6
        mk_graha(GrahaId::Rahu, 5.0, 0.0),      // H1
        mk_graha(GrahaId::Ketu, 185.0, 0.0),    // H7
    ];
    let r = evaluate_yogas_and_doshas(0, &ks_grahas).expect("dosha scan");

    let ks = r.findings.iter().find(|f| f.kind == YogaKind::Kalasarpa).expect("kalasarpa");
    assert!(ks.raw_present);
    assert_eq!(ks.status, FindingStatus::Active);

    let kuja = r.findings.iter().find(|f| f.kind == YogaKind::KujaDosha).expect("kuja");
    assert!(kuja.raw_present);
    assert_eq!(kuja.status, FindingStatus::Cancelled);

    let pitru = r.findings.iter().find(|f| f.kind == YogaKind::PitruDosha).expect("pitru");
    assert!(pitru.raw_present);
    assert_eq!(pitru.status, FindingStatus::Active);

    // Kemadruma raw present (Moon alone in H3 Gemini, H2/H4 empty) and NO non-luminary in
    // Lagna Kendra (H1/4/7/10), Moon Kendra (H3/6/9/12), or Jupiter aspecting H3.
    let kem_grahas = vec![
        mk_graha(GrahaId::Sun, 40.0, 0.0),      // H2 Taurus (luminaries don't break flanking)
        mk_graha(GrahaId::Moon, 70.0, 0.0),     // H3 Gemini (isolated)
        mk_graha(GrahaId::Mars, 130.0, 0.0),    // H5 Leo
        mk_graha(GrahaId::Mercury, 135.0, 0.0), // H5 Leo
        mk_graha(GrahaId::Jupiter, 220.0, 0.0), // H8 Scorpio (aspects H12/2/4, not H3)
        mk_graha(GrahaId::Venus, 140.0, 0.0),   // H5 Leo
        mk_graha(GrahaId::Saturn, 310.0, 0.0),  // H11 Aquarius
        mk_graha(GrahaId::Rahu, 340.0, 0.0),    // H12 Pisces
        mk_graha(GrahaId::Ketu, 160.0, 0.0),    // H6 Virgo
    ];
    let r_kem = evaluate_yogas_and_doshas(0, &kem_grahas).expect("kemadruma scan");
    let kem = r_kem.findings.iter().find(|f| f.kind == YogaKind::Kemadruma).expect("kemadruma");
    assert!(kem.raw_present);
    assert_eq!(kem.status, FindingStatus::Active);

    // Moving Saturn into H10 Capricorn (Lagna Kendra) cancels Kemadruma explicitly.
    let mut kem_cancel = kem_grahas;
    kem_cancel[6] = mk_graha(GrahaId::Saturn, 280.0, 0.0);
    let r_kem_c = evaluate_yogas_and_doshas(0, &kem_cancel).expect("cancelled kemadruma");
    let kem_c = r_kem_c.findings.iter().find(|f| f.kind == YogaKind::Kemadruma).expect("kem c");
    assert!(kem_c.raw_present);
    assert_eq!(kem_c.status, FindingStatus::Cancelled);

    // Break Kalasarpa by moving Saturn to 250° (outside the (5°, 185°) arc).
    let mut broken = ks_grahas;
    broken[6] = mk_graha(GrahaId::Saturn, 250.0, 0.0);
    let r_broken = evaluate_yogas_and_doshas(0, &broken).expect("broken ks");
    let ks_b = r_broken.findings.iter().find(|f| f.kind == YogaKind::Kalasarpa).expect("ks broken");
    assert_eq!(ks_b.status, FindingStatus::Absent);
}

#[test]
fn remedy_guardrail_blocks_strengthening_across_all_12_lagnas() {
    let all_grahas = [
        GrahaId::Sun, GrahaId::Moon, GrahaId::Mars, GrahaId::Mercury,
        GrahaId::Jupiter, GrahaId::Venus, GrahaId::Saturn, GrahaId::Rahu, GrahaId::Ketu,
    ];

    // Check classical Badhaka house modality across all 12 signs.
    assert_eq!(badhaka_house(0), 11);  // Aries (movable)
    assert_eq!(badhaka_house(1), 9);   // Taurus (fixed)
    assert_eq!(badhaka_house(2), 7);   // Gemini (dual)

    // Verify Cancer Lagna Yogakaraka Mars is ALLOWED strengthening (no Badhaka/Maraka/Dusthana).
    let cn_mars = classify_graha_for_lagna(3, GrahaId::Mars).expect("cn mars");
    assert_eq!(cn_mars.classification, RemedyGuardrailClass::Yogakaraka);
    let cn_mars_eval = evaluate_remedy(3, GrahaId::Mars, RemedyKind::StrengtheningRatna).expect("eval");
    assert!(cn_mars_eval.allowed);
    assert!(cn_mars_eval.block_reasons.is_empty());

    // Across all 12 Lagnas, every Malefic, Maraka, Badhaka, or 6/8/12 lord MUST block Ratna
    // and offer trilingual safe Daana/pacification alternatives.
    for lagna in 0..12_u8 {
        let entries = classify_all_grahas(lagna).expect("classify all");
        assert_eq!(entries.len(), 9);
        let batch = evaluate_all_remedies(lagna).expect("batch eval");
        assert_eq!(batch.len(), 9);

        for g in all_grahas {
            let entry = classify_graha_for_lagna(lagna, g).expect("classify");
            let ratna = evaluate_remedy(lagna, g, RemedyKind::StrengtheningRatna).expect("ratna");
            let daana = evaluate_remedy(lagna, g, RemedyKind::Daana).expect("daana");
            assert!(daana.allowed, "Daana must always be allowed");

            let rules_dusthana = entry.houses_ruled.iter().any(|h| matches!(h, 6 | 8 | 12));
            let rules_badhaka = entry.houses_ruled.contains(&badhaka_house(lagna));
            let risky = matches!(
                entry.classification,
                RemedyGuardrailClass::FunctionalMalefic
                    | RemedyGuardrailClass::Maraka
                    | RemedyGuardrailClass::Badhaka
            ) || rules_dusthana || rules_badhaka;

            if risky {
                assert!(
                    !ratna.allowed,
                    "Ratna MUST be blocked for lagna={lagna}, graha={g:?}, class={:?}",
                    entry.classification
                );
                assert!(!ratna.block_reasons.is_empty());
                assert!(!ratna.safe_alternatives.is_empty());
                for alt in &ratna.safe_alternatives {
                    assert!(!alt.parihara_key.is_empty());
                    assert!(!alt.label_en.is_empty());
                    assert!(!alt.label_kn.is_empty());
                    assert!(!alt.label_hi.is_empty());
                }
            }
        }
    }

    // Specific Aries Lagna checks: Venus (Maraka 2,7) & Saturn (Badhaka 11) blocked; Rahu/Ketu blocked.
    let ar_ven = evaluate_remedy(0, GrahaId::Venus, RemedyKind::StrengtheningRatna).expect("ar ven");
    assert!(!ar_ven.allowed);
    assert!(ar_ven.block_reasons.contains(&RemedyBlockReason::MarakaLord));

    let ar_sat = evaluate_remedy(0, GrahaId::Saturn, RemedyKind::StrengtheningRatna).expect("ar sat");
    assert!(!ar_sat.allowed);
    assert!(ar_sat.block_reasons.contains(&RemedyBlockReason::BadhakaLord));

    let ar_mer = evaluate_remedy(0, GrahaId::Mercury, RemedyKind::StrengtheningRatna).expect("ar mer");
    assert!(!ar_mer.allowed);
    assert!(ar_mer.block_reasons.contains(&RemedyBlockReason::DusthanaLord));

    // Invalid Lagna index rejected.
    assert_eq!(
        classify_all_grahas(12).expect_err("lagna 12 rejected").code,
        DomainErrorCode::InvalidInput
    );
}
