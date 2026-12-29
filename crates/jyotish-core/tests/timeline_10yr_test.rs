//! WASM-safe 10-year timeline span, dual date formatting, and Title Case label tests.
//! Zero `std::fs` or `std::time` usage; all evaluation dates are passed explicitly.

use jyotish_core::contracts::{
    Ayanamsha, DomainErrorCode, GrahaId, TimelineBoundaryKind,
};
use jyotish_core::dashas::{
    all_graha_keywords, compute_decade_dasha_boundaries, format_display_date, graha_keywords,
    step_unit_labels, MAX_TIMELINE_ISO_DATE,
};
use jyotish_core::panchang::compute_decade_timeline;
use swisseph::date::julday;
use swisseph::CalendarType;

fn birth_jd_1996_07_04() -> f64 {
    julday(1996, 7, 4, 3.0, CalendarType::Gregorian)
}

#[test]
fn decade_timeline_covers_full_10_year_span_within_cap() {
    let span = compute_decade_timeline(
        "2026-12-29",
        9, // Capricorn Moon
        282.5,
        birth_jd_1996_07_04(),
        Ayanamsha::Lahiri,
    )
    .expect("decade timeline should compute");

    assert_eq!(span.anchor_iso_date, "2026-12-29");
    assert_eq!(span.anchor_display_date, "29/12/2026");
    assert_eq!(span.end_iso_date, "2036-12-29");
    assert_eq!(span.end_display_date, "29/12/2036");
    assert!(!span.capped_at_max);

    let has_transit = span.events.iter().any(|e| e.kind == TimelineBoundaryKind::TransitShift);
    let has_rx = span.events.iter().any(|e| e.kind == TimelineBoundaryKind::RetrogradeStation);
    let has_md_or_ad = span.events.iter().any(|e| {
        matches!(e.kind, TimelineBoundaryKind::MahadashaBoundary | TimelineBoundaryKind::AntardashaBoundary)
    });
    let has_pd = span.events.iter().any(|e| e.kind == TimelineBoundaryKind::PratyantardashaBoundary);

    assert!(has_transit, "expected transit shifts across 10 years");
    assert!(has_rx, "expected retrograde stations across 10 years");
    assert!(has_md_or_ad, "expected MD/AD boundaries across 10 years");
    assert!(has_pd, "expected PD boundaries across 10 years");

    for event in &span.events {
        assert!(event.iso_date >= span.anchor_iso_date);
        assert!(event.iso_date <= span.end_iso_date);
        assert!(event.iso_date <= MAX_TIMELINE_ISO_DATE.to_string());
        assert_eq!(event.display_date, format_display_date(&event.iso_date));
        assert_eq!(event.iso_date.len(), 10);
        assert_eq!(event.display_date.len(), 10);
        assert_eq!(&event.display_date[2..3], "/");
        assert_eq!(&event.display_date[5..6], "/");
    }
}

#[test]
fn decade_timeline_caps_end_date_at_2040_12_31() {
    let span = compute_decade_timeline(
        "2035-06-15",
        11, // Pisces Moon
        345.0,
        birth_jd_1996_07_04(),
        Ayanamsha::Lahiri,
    )
    .expect("capped decade timeline should compute");

    assert_eq!(span.anchor_iso_date, "2035-06-15");
    assert_eq!(span.anchor_display_date, "15/06/2035");
    assert_eq!(span.end_iso_date, "2040-12-31");
    assert_eq!(span.end_display_date, "31/12/2040");
    assert!(span.capped_at_max);
    assert!(span.events.iter().all(|e| e.iso_date.as_str() <= "2040-12-31"));
}

#[test]
fn decade_timeline_detects_sade_sati_and_ashtama_shani_phases() {
    // Natal Moon in Taurus (1): Saturn traverses Pisces(11)->Aries(0)->Taurus(1)->Gemini(2) across 2026-2036.
    let sade_span = compute_decade_timeline(
        "2026-12-29",
        1,
        42.0,
        birth_jd_1996_07_04(),
        Ayanamsha::Lahiri,
    )
    .expect("sade sati span should compute");
    assert!(
        sade_span.events.iter().any(|e| e.kind == TimelineBoundaryKind::SadeSatiPhase),
        "expected Sade Sati phase for Taurus Moon in 2026-2036"
    );

    // Natal Moon in Virgo (5): 8th from Virgo is Aries (0), entered by Saturn during 2027-2029.
    let ashtama_span = compute_decade_timeline(
        "2026-12-29",
        5,
        162.0,
        birth_jd_1996_07_04(),
        Ayanamsha::Lahiri,
    )
    .expect("ashtama shani span should compute");
    assert!(
        ashtama_span.events.iter().any(|e| e.kind == TimelineBoundaryKind::AshtamaShaniPhase),
        "expected Ashtama Shani phase for Virgo Moon in 2026-2036"
    );
}

#[test]
fn decade_timeline_rejects_anchor_after_cap() {
    let err = compute_decade_timeline(
        "2041-01-01",
        0,
        10.0,
        birth_jd_1996_07_04(),
        Ayanamsha::Lahiri,
    )
    .expect_err("anchor past 2040-12-31 should fail");
    assert_eq!(err.code, DomainErrorCode::OutOfRangeDate);
}

#[test]
fn title_case_step_metadata_and_graha_keywords_are_normalized() {
    assert_eq!(
        step_unit_labels(),
        vec!["Day".to_string(), "Week".to_string(), "Month".to_string(), "Year".to_string()]
    );
    assert_eq!(graha_keywords(GrahaId::Jupiter), "Wisdom, Dharma, Growth");
    assert_eq!(graha_keywords(GrahaId::Saturn), "Discipline, Karma, Endurance");
    let entries = all_graha_keywords();
    assert_eq!(entries.len(), 9);
    for entry in entries {
        for part in entry.keywords.split(", ") {
            let first = part.chars().next().expect("non-empty keyword");
            assert!(first.is_uppercase(), "keyword not Title Case: {part}");
        }
    }
}

#[test]
fn dasha_boundaries_return_iso_and_display_dates_in_order() {
    let events = compute_decade_dasha_boundaries(
        120.5,
        birth_jd_1996_07_04(),
        "2026-12-29",
        "2036-12-29",
    )
    .expect("dasha boundaries should compute");
    assert!(!events.is_empty());
    for pair in events.windows(2) {
        assert!(pair[0].iso_date <= pair[1].iso_date);
    }
    for ev in &events {
        assert_eq!(ev.display_date, format_display_date(&ev.iso_date));
    }
}
