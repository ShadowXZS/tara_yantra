//! WASM-safe parameterized integration tests for the Numerology & Lo Shu Grid engine.
//! Zero `std::fs` or `std::time` imports; explicit target-date determinism only.

use jyotish_core::contracts::DomainErrorCode;
use jyotish_core::numerology::{
    chaldean_value, compute_core_numbers, compute_kua_number, compute_lo_shu_grid,
    evaluate_name_compatibility, evaluate_phone_compatibility, evaluate_plate_compatibility,
    pythagorean_value, reduce_number, score_name, CalendarDate, Gender, NumerologySystem,
    PlaneKind, LO_SHU_GRID,
};

const fn d(year: i32, month: u8, day: u8) -> CalendarDate {
    CalendarDate { year, month, day }
}

#[test]
fn reduce_number_preserves_master_numbers_11_22_33_when_enabled() {
    let cases = [
        ("literal_11", 11_u32, true, 2_u8, Some(11_u8), 11_u8),
        ("literal_22", 22, true, 4, Some(22), 22),
        ("literal_33", 33, true, 6, Some(33), 33),
        ("compound_29_to_11", 29, true, 2, Some(11), 11),
        ("compound_38_to_11", 38, true, 2, Some(11), 11),
        ("compound_47_to_11", 47, true, 2, Some(11), 11),
        ("compound_49_to_13_to_4", 49, true, 4, None, 4),
        ("disabled_11_reduces_to_2", 11, false, 2, None, 2),
        ("disabled_22_reduces_to_4", 22, false, 4, None, 4),
        ("disabled_33_reduces_to_6", 33, false, 6, None, 6),
        ("single_digit_7", 7, true, 7, None, 7),
    ];

    for (label, input, preserve, exp_root, exp_master, exp_effective) in cases {
        let got = reduce_number(input, preserve);
        assert_eq!(got.compound, input, "{label}: compound");
        assert_eq!(got.root, exp_root, "{label}: root");
        assert_eq!(got.master, exp_master, "{label}: master");
        assert_eq!(got.effective, exp_effective, "{label}: effective");
    }
}

#[test]
fn kua_number_applies_gender_rules_and_remaps_five() {
    let cases = [
        ("male_1984", 1984_i32, Gender::Male, 7_u8),
        ("female_1984", 1984, Gender::Female, 8),
        ("male_1990", 1990, Gender::Male, 1),
        ("female_1990_five_to_8", 1990, Gender::Female, 8),
        ("male_1995_five_to_2", 1995, Gender::Male, 2),
        ("female_1995", 1995, Gender::Female, 1),
        ("male_2000", 2000, Gender::Male, 9),
        ("female_2000", 2000, Gender::Female, 6),
        ("male_2004_five_to_2", 2004, Gender::Male, 2),
        ("female_2008_five_to_8", 2008, Gender::Female, 8),
        ("male_1989", 1989, Gender::Male, 2),
        ("female_1989", 1989, Gender::Female, 4),
    ];

    for (label, year, gender, expected) in cases {
        let got = compute_kua_number(year, gender).expect(label);
        assert_eq!(got, expected, "{label}: kua number");
    }
}

#[test]
fn core_numbers_compute_mulank_bhagyank_kua_and_personal_dates() {
    let cases = [
        (
            "bhagyank_master_11",
            d(1989, 2, 9),
            d(2026, 12, 28),
            Gender::Male,
            true,
            9_u8,
            Some(11_u8),
            2_u8,
            2_u8,
        ),
        (
            "bhagyank_master_22",
            d(1990, 1, 2),
            d(2026, 6, 15),
            Gender::Female,
            true,
            2,
            Some(22),
            4,
            8,
        ),
        (
            "bhagyank_master_33",
            d(1995, 3, 6),
            d(2026, 1, 1),
            Gender::Male,
            true,
            6,
            Some(33),
            6,
            2,
        ),
        (
            "mulank_master_11_bhagyank_8",
            d(1992, 3, 11),
            d(2026, 12, 28),
            Gender::Male,
            true,
            2,
            None,
            8,
            8,
        ),
    ];

    for (label, birth, target, gender, preserve, exp_m_root, exp_b_master, exp_b_root, exp_kua) in
        cases
    {
        let report = compute_core_numbers(birth, target, gender, preserve).expect(label);
        assert_eq!(report.mulank.root, exp_m_root, "{label}: mulank root");
        assert_eq!(report.bhagyank.master, exp_b_master, "{label}: bhagyank master");
        assert_eq!(report.bhagyank.root, exp_b_root, "{label}: bhagyank root");
        assert_eq!(report.kua, exp_kua, "{label}: kua");
    }

    let report = compute_core_numbers(d(1992, 3, 11), d(2026, 12, 28), Gender::Male, true)
        .expect("core numbers");
    assert_eq!(report.mulank.master, Some(11));
    assert_eq!(report.personal_year.root, 6);
    assert_eq!(report.personal_month.root, 9);
    assert_eq!(report.personal_day.root, 1);

    let master_ymd = compute_core_numbers(d(1992, 3, 11), d(2022, 9, 20), Gender::Male, true)
        .expect("master ymd");
    assert_eq!(master_ymd.personal_year.master, Some(11));
    assert_eq!(master_ymd.personal_month.master, Some(11));
    assert_eq!(master_ymd.personal_day.master, Some(22));

    let master_pd_33 = compute_core_numbers(d(1992, 3, 11), d(2022, 10, 30), Gender::Male, true)
        .expect("master pd 33");
    assert_eq!(master_pd_33.personal_day.master, Some(33));
}

#[test]
fn core_numbers_reject_out_of_range_dates() {
    let bad_dates = [
        ("month_zero", d(1990, 0, 10)),
        ("month_thirteen", d(1990, 13, 10)),
        ("day_zero", d(1990, 5, 0)),
        ("day_32", d(1990, 5, 32)),
        ("feb_29_non_leap", d(2025, 2, 29)),
        ("year_zero", d(0, 1, 1)),
    ];

    for (label, bad) in bad_dates {
        let err = compute_core_numbers(bad, d(2026, 1, 1), Gender::Male, true)
            .expect_err(label);
        assert_eq!(err.code, DomainErrorCode::OutOfRangeDate, "{label}: error code");
    }
}

#[test]
fn lo_shu_grid_counts_digits_missing_hooks_and_detects_planes() {
    assert_eq!(LO_SHU_GRID, [[4, 9, 2], [3, 5, 7], [8, 1, 6]]);

    // 1984-05-26 contains digits: 4, 5, 6, 2, 8, 9, 1 (missing 3, 7).
    // Completed planes include 4-5-6 (Will/Golden), 2-5-8 (Emotional/Silver),
    // 4-9-2 (Mental), 8-1-6 (Practical), 9-5-1 (Will).
    let report = compute_lo_shu_grid(d(1984, 5, 26)).expect("lo shu 1984-05-26");
    assert_eq!(report.digit_counts, [1, 1, 0, 1, 1, 1, 0, 1, 1]);
    assert_eq!(report.grid_counts, [[1, 1, 1], [0, 1, 0], [1, 1, 1]]);

    let missing: Vec<u8> = report.missing_digits.iter().map(|m| m.digit).collect();
    assert_eq!(missing, vec![3, 7]);
    assert!(report.missing_digits.iter().all(|m| !m.remedy_key.is_empty()));

    let golden = report
        .planes
        .iter()
        .find(|p| p.id == "4-5-6")
        .expect("4-5-6 plane present");
    assert_eq!(golden.kind, PlaneKind::Diagonal);
    assert!(golden.completed);

    let silver = report
        .planes
        .iter()
        .find(|p| p.id == "2-5-8")
        .expect("2-5-8 plane present");
    assert_eq!(silver.kind, PlaneKind::Diagonal);
    assert!(silver.completed);

    let expected_completed = vec!["4-9-2", "8-1-6", "9-5-1", "4-5-6", "2-5-8"];
    assert_eq!(report.completed_plane_ids, expected_completed);
}

#[test]
fn chaldean_table_maps_zero_letters_to_nine_and_pythagorean_covers_1_to_9() {
    let mut seen_pyth = [false; 9];
    for ch in 'A'..='Z' {
        let ch_val = chaldean_value(ch).expect("chaldean maps A-Z");
        assert!((1..=8).contains(&ch_val), "Chaldean {ch} must be 1..=8, got {ch_val}");
        assert_ne!(ch_val, 9, "Chaldean must never map {ch} to 9");

        let py_val = pythagorean_value(ch).expect("pythagorean maps A-Z");
        assert!((1..=9).contains(&py_val), "Pythagorean {ch} must be 1..=9");
        seen_pyth[usize::from(py_val - 1)] = true;
    }
    assert!(seen_pyth.into_iter().all(|v| v), "Pythagorean covers all 1..=9");
}

#[test]
fn name_scoring_matches_chaldean_and_pythagorean_tables() {
    let cases = [
        ("TARA", NumerologySystem::Chaldean, 8_u32, 8_u8),
        ("TARA", NumerologySystem::Pythagorean, 13, 4),
        ("YANTRA", NumerologySystem::Chaldean, 14, 5),
        ("YANTRA", NumerologySystem::Pythagorean, 25, 7),
        ("a-r-j-u-n", NumerologySystem::Chaldean, 15, 6),
        ("a-r-j-u-n", NumerologySystem::Pythagorean, 19, 1),
    ];

    for (name, system, exp_compound, exp_root) in cases {
        let score = score_name(name, system, true).expect(name);
        assert_eq!(score.total.compound, exp_compound, "{name} ({system:?}) compound");
        assert_eq!(score.total.root, exp_root, "{name} ({system:?}) root");
    }
}

#[test]
fn plate_check_strips_separators_and_flags_anti_clashes() {
    // KA-01-XX-1234 => K(2)+A(1)+0+1+X(5)+X(5)+1+2+3+4 = 24 -> 6 (Chaldean)
    let plate = evaluate_plate_compatibility("ka-01-xx-1234", 3, 1, true).expect("plate ok");
    assert_eq!(plate.normalized, "KA01XX1234");
    assert_eq!(plate.chaldean.total.compound, 24);
    assert_eq!(plate.chaldean.total.root, 6);
    assert!(plate.mulank_clash, "6 clashes with Mulank 3");
    assert!(!plate.bhagyank_clash, "6 does not clash with Bhagyank 1");
    assert!(plate.has_anti_clash);
    assert!(!plate.clash_reasons.is_empty());
}

#[test]
fn phone_check_strips_separators_and_flags_anti_clashes() {
    // 98765-43210 => sum = 45 -> 9 (clashes with Mulank 4 and Bhagyank 8)
    let phone = evaluate_phone_compatibility("+98765 43210", 4, 8, true).expect("phone ok");
    assert_eq!(phone.normalized, "9876543210");
    assert_eq!(phone.chaldean.total.compound, 45);
    assert_eq!(phone.chaldean.total.root, 9);
    assert_eq!(phone.pythagorean.total.compound, 45);
    assert!(phone.mulank_clash);
    assert!(phone.bhagyank_clash);
    assert!(phone.has_anti_clash);
}

#[test]
fn name_check_reports_clean_when_no_anti_clash() {
    // TARA Chaldean = 8; neutral against Mulank 5 and Bhagyank 7
    let name_ok = evaluate_name_compatibility("TARA", 5, 7, true).expect("name ok");
    assert!(!name_ok.has_anti_clash);
    assert!(name_ok.clash_reasons.is_empty());
}

#[test]
fn empty_punctuation_and_bad_phone_inputs_return_typed_errors() {
    let bad_names = ["", "   ", "---/..."];
    for raw in bad_names {
        let err = score_name(raw, NumerologySystem::Chaldean, true).expect_err(raw);
        assert_eq!(err.code, DomainErrorCode::InvalidInput, "name={raw:?}");
    }

    let bad_plates = ["", " - . - "];
    for raw in bad_plates {
        let err = evaluate_plate_compatibility(raw, 1, 1, true).expect_err(raw);
        assert_eq!(err.code, DomainErrorCode::InvalidInput, "plate={raw:?}");
    }

    let bad_phones = ["", "---", "12345", "98765432101", "98765-ABC10"];
    for raw in bad_phones {
        let err = evaluate_phone_compatibility(raw, 1, 1, true).expect_err(raw);
        assert_eq!(err.code, DomainErrorCode::InvalidInput, "phone={raw:?}");
    }
}
