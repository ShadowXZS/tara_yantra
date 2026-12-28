//! Pure, zero-I/O Shadbala (6-fold), Ashtakavarga (BAV/SAV), and 8-part Kakshya engine.

use crate::contracts::{DomainError, DomainErrorCode, GrahaId, GrahaPosition, VargaId};
use crate::houses::{degree_in_sign, normalize_deg, rashi_house, sign_index};
use crate::kp::{sign_lord, weekday_lord};
use crate::vargas::map_varga_sign;
use serde::{Deserialize, Serialize};

/// Width of one Kakshya subdivision within a `30°` sign (`3°45' = 3.75°`).
pub const KAKSHYA_SPAN_DEG: f64 = 3.75;
/// Canonical classical 7 planets evaluated in Shadbala & Ashtakavarga.
pub const SEVEN_GRAHAS: [GrahaId; 7] = [
    GrahaId::Sun, GrahaId::Moon, GrahaId::Mars, GrahaId::Mercury,
    GrahaId::Jupiter, GrahaId::Venus, GrahaId::Saturn,
];
const KAKSHYA_LORDS: [(KakshyaLord, usize); 8] = [
    (KakshyaLord::Saturn, 6), (KakshyaLord::Jupiter, 4), (KakshyaLord::Mars, 2), (KakshyaLord::Sun, 0),
    (KakshyaLord::Venus, 5), (KakshyaLord::Mercury, 3), (KakshyaLord::Moon, 1), (KakshyaLord::Lagna, 7),
];
const EXALT_DEG: [f64; 7] = [10.0, 33.0, 298.0, 165.0, 95.0, 357.0, 200.0];
const DEBIL_DEG: [f64; 7] = [190.0, 213.0, 118.0, 345.0, 275.0, 177.0, 20.0];
const NAISARGIKA: [f64; 7] = [60.0, 51.43, 17.14, 25.71, 34.29, 42.86, 8.57];
const REQUIRED_RUPAS: [f64; 7] = [6.5, 6.0, 5.0, 7.0, 6.5, 5.5, 5.0];
const MEAN_SPEEDS: [f64; 7] = [0.9856, 13.1764, 0.524, 1.383, 0.0831, 1.2, 0.0335];
const DIG_POWERLESS_OFFSET: [f64; 7] = [90.0, 270.0, 90.0, 180.0, 180.0, 270.0, 0.0];

const fn bm(houses: &[u8]) -> u16 {
    let (mut m, mut i) = (0_u16, 0_usize);
    while i < houses.len() { m |= 1_u16 << (houses[i] - 1); i += 1; }
    m
}

// BPHS Parashara bindu bitmasks: [target planet 0..7][contributor: Sun..Sat, Lagna]. Total = 337.
const BAV_MASKS: [[u16; 8]; 7] = [
    [bm(&[1,2,4,7,8,9,10,11]), bm(&[3,6,10,11]), bm(&[1,2,4,7,8,9,10,11]), bm(&[3,5,6,9,10,11,12]),
     bm(&[5,6,9,11]), bm(&[6,7,12]), bm(&[1,2,4,7,8,9,10,11]), bm(&[3,4,6,10,11,12])], // Sun: 48
    [bm(&[3,6,7,8,10,11]), bm(&[1,3,6,7,10,11]), bm(&[2,3,5,6,9,10,11]), bm(&[1,3,4,5,7,8,10,11]),
     bm(&[1,4,7,8,10,11,12]), bm(&[3,4,5,7,9,10,11]), bm(&[3,5,6,11]), bm(&[3,6,10,11])], // Moon: 49
    [bm(&[3,5,6,10,11]), bm(&[3,6,11]), bm(&[1,2,4,7,8,10,11]), bm(&[3,5,6,11]),
     bm(&[6,10,11,12]), bm(&[6,8,11,12]), bm(&[1,4,7,8,9,10,11]), bm(&[1,3,6,10,11])], // Mars: 39
    [bm(&[5,6,9,11,12]), bm(&[2,4,6,8,10,11]), bm(&[1,2,4,7,8,9,10,11]), bm(&[1,3,5,6,9,10,11,12]),
     bm(&[6,8,11,12]), bm(&[1,2,3,4,5,8,9,11]), bm(&[1,2,4,7,8,9,10,11]), bm(&[1,2,4,6,8,10,11])], // Merc: 54
    [bm(&[1,2,3,4,7,8,9,10,11]), bm(&[2,5,7,9,11]), bm(&[1,2,4,7,8,10,11]), bm(&[1,2,4,5,6,9,10,11]),
     bm(&[1,2,3,4,7,8,10,11]), bm(&[2,5,6,9,10,11]), bm(&[3,5,6,12]), bm(&[1,2,4,5,6,7,9,10,11])], // Jup: 56
    [bm(&[8,11,12]), bm(&[1,2,3,4,5,8,9,11,12]), bm(&[3,5,6,9,11,12]), bm(&[3,5,6,9,11]),
     bm(&[5,8,9,10,11]), bm(&[1,2,3,4,5,8,9,10,11]), bm(&[3,4,5,8,9,10,11]), bm(&[1,2,3,4,5,8,9,11])], // Ven: 52
    [bm(&[1,2,4,7,8,10,11]), bm(&[3,6,11]), bm(&[3,5,6,10,11,12]), bm(&[6,8,9,10,11,12]),
     bm(&[5,6,11,12]), bm(&[6,11,12]), bm(&[3,5,6,11]), bm(&[1,3,4,6,10,11])], // Sat: 39
];

/// Lord of one `3°45'` Kakshya subdivision within a sign.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum KakshyaLord { Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon, Lagna }

/// Six-fold Shadbala strength record for one classical planet (in Shashtiamsas & Rupas).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShadbalaEntry {
    pub graha: GrahaId, pub sthana_bala: f64, pub dig_bala: f64, pub kala_bala: f64,
    pub chesta_bala: f64, pub naisargika_bala: f64, pub drik_bala: f64,
    pub total_shashtiamsa: f64, pub total_rupas: f64, pub required_rupas: f64,
    pub shadbala_ratio: f64, pub is_strong: bool,
}

/// Complete Shadbala report across all 7 classical planets.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShadbalaReport { pub entries: Vec<ShadbalaEntry> }
/// Bhinnashtakavarga (BAV) sign totals and per-sign contributor bitmasks (`bit 0..7` = `Sun..Sat, Lagna`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BhinnashtakavargaTable {
    pub graha: GrahaId, pub sign_bindus: [u8; 12], pub kakshya_masks: [u8; 12], pub total: u8,
}
/// Combined Ashtakavarga table containing 7 BAV rows and 12 Sarvashtakavarga (SAV) sign totals.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AshtakavargaTable {
    pub bav: Vec<BhinnashtakavargaTable>, pub sav: [u8; 12], pub grand_total: u16,
}
/// Transit bindu query result at both sign-level (BAV/SAV) and Kakshya (`3°45'`) granularity.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KakshyaCheck {
    pub graha: GrahaId, pub longitude_deg: f64, pub sign_index: u8, pub kakshya_index: u8,
    pub kakshya_lord: KakshyaLord, pub sign_bav_bindus: u8, pub sign_sav_bindus: u8, pub kakshya_has_bindu: bool,
}

/// Maps a degree within sign (`[0.0, 30.0)`) or ecliptic longitude into Kakshya index `0..=7`.
pub fn kakshya_index(deg_in_sign_or_lon: f64) -> Result<u8, DomainError> {
    if !deg_in_sign_or_lon.is_finite() {
        return Err(invalid_err("degree must be finite", "degreeInSign"));
    }
    let d = degree_in_sign(deg_in_sign_or_lon);
    Ok((d / KAKSHYA_SPAN_DEG).floor().clamp(0.0, 7.0) as u8)
}

/// Returns the classical lord for Kakshya subdivision index `0..=7`.
pub fn kakshya_lord(index: u8) -> Result<KakshyaLord, DomainError> {
    KAKSHYA_LORDS.get(usize::from(index)).map(|&(l, _)| l)
        .ok_or_else(|| invalid_err("kakshya index must be in 0..=7", "kakshyaIndex"))
}

/// Computes 6-fold Shadbala components, Rupa totals, and strength flags for all 7 classical grahas.
pub fn compute_shadbala(jd_ut: f64, asc_deg: f64, grahas: &[GrahaPosition]) -> Result<ShadbalaReport, DomainError> {
    if !jd_ut.is_finite() || !asc_deg.is_finite() {
        return Err(invalid_err("jd_ut and asc_deg must be finite", "julianDayUt"));
    }
    let planets = extract_seven(grahas)?;
    let day_lord = weekday_lord(jd_ut)?;
    let sun_house = rashi_house(planets[0].longitude_deg, asc_deg);
    let is_day = (7..=12).contains(&sun_house);
    let elong = normalize_deg(planets[1].longitude_deg - planets[0].longitude_deg);
    let paksha_deg = if elong <= 180.0 { elong } else { 360.0 - elong };
    let mut entries = Vec::with_capacity(7);
    for (idx, p) in planets.iter().enumerate() {
        let (sthana, dig) = (compute_sthana_bala(idx, p, asc_deg)?, compute_dig_bala(idx, p.longitude_deg, asc_deg));
        let (kala, chesta) = (compute_kala_bala(idx, is_day, paksha_deg, day_lord), compute_chesta_bala(idx, p, paksha_deg));
        let (nais, drik) = (NAISARGIKA[idx], compute_drik_bala(idx, &planets, paksha_deg));
        let total = (sthana + dig + kala + chesta + nais + drik).max(0.0);
        let (rupas, req) = (total / 60.0, REQUIRED_RUPAS[idx]);
        entries.push(ShadbalaEntry {
            graha: p.graha, sthana_bala: sthana, dig_bala: dig, kala_bala: kala,
            chesta_bala: chesta, naisargika_bala: nais, drik_bala: drik,
            total_shashtiamsa: total, total_rupas: rupas, required_rupas: req,
            shadbala_ratio: rupas / req, is_strong: rupas >= req,
        });
    }
    Ok(ShadbalaReport { entries })
}

/// Computes classical BPHS BAV bindu tables (total 337) and SAV sign totals across 12 signs.
pub fn compute_ashtakavarga(asc_sign_index: u8, grahas: &[GrahaPosition]) -> Result<AshtakavargaTable, DomainError> {
    if asc_sign_index >= 12 { return Err(invalid_err("asc_sign_index must be in 0..12", "ascSignIndex")); }
    let planets = extract_seven(grahas)?;
    let mut ref_signs = [asc_sign_index; 8];
    for (i, p) in planets.iter().enumerate() { ref_signs[i] = p.sign_index % 12; }
    let (mut bav, mut sav) = (Vec::with_capacity(7), [0_u8; 12]);
    for (t_idx, &graha) in SEVEN_GRAHAS.iter().enumerate() {
        let (mut sign_bindus, mut kakshya_masks, mut total) = ([0_u8; 12], [0_u8; 12], 0_u8);
        for sign in 0..12_u8 {
            let mut mask = 0_u8;
            for (c_idx, &c_sign) in ref_signs.iter().enumerate() {
                let rel = (i32::from(sign) - i32::from(c_sign)).rem_euclid(12) as u16;
                if (BAV_MASKS[t_idx][c_idx] & (1_u16 << rel)) != 0 { mask |= 1_u8 << c_idx; }
            }
            let cnt = mask.count_ones() as u8;
            sign_bindus[usize::from(sign)] = cnt;
            kakshya_masks[usize::from(sign)] = mask;
            sav[usize::from(sign)] = sav[usize::from(sign)].saturating_add(cnt);
            total = total.saturating_add(cnt);
        }
        bav.push(BhinnashtakavargaTable { graha, sign_bindus, kakshya_masks, total });
    }
    let grand_total: u16 = sav.iter().map(|&v| u16::from(v)).sum();
    Ok(AshtakavargaTable { bav, sav, grand_total })
}

/// Queries both sign-level (BAV/SAV) and Kakshya-level (`3°45'`) transit bindu support.
pub fn query_transit_bindu(table: &AshtakavargaTable, graha: GrahaId, transit_lon_deg: f64) -> Result<KakshyaCheck, DomainError> {
    if !transit_lon_deg.is_finite() { return Err(invalid_err("longitude must be finite", "longitudeDeg")); }
    let row = table.bav.iter().find(|r| r.graha == graha)
        .ok_or_else(|| invalid_err("Ashtakavarga supports the 7 classical grahas only", "graha"))?;
    let s_idx = sign_index(transit_lon_deg);
    let k_idx = kakshya_index(transit_lon_deg)?;
    let (lord, contrib_bit) = KAKSHYA_LORDS[usize::from(k_idx)];
    let has_bindu = (row.kakshya_masks[usize::from(s_idx)] & (1_u8 << contrib_bit)) != 0;
    Ok(KakshyaCheck {
        graha, longitude_deg: normalize_deg(transit_lon_deg), sign_index: s_idx, kakshya_index: k_idx,
        kakshya_lord: lord, sign_bav_bindus: row.sign_bindus[usize::from(s_idx)],
        sign_sav_bindus: table.sav[usize::from(s_idx)], kakshya_has_bindu: has_bindu,
    })
}

fn compute_sthana_bala(idx: usize, p: &GrahaPosition, asc_deg: f64) -> Result<f64, DomainError> {
    let uchcha = shortest_arc(p.longitude_deg, DEBIL_DEG[idx]) / 3.0;
    let d9 = map_varga_sign(VargaId::D9, p.longitude_deg)?;
    let dignity_d1 = if p.sign_index == (EXALT_DEG[idx] / 30.0).floor() as u8 || sign_lord(p.sign_index) == p.graha { 30.0 }
        else if p.sign_index == (DEBIL_DEG[idx] / 30.0).floor() as u8 { 1.875 } else { 15.0 };
    let dignity_d9 = if sign_lord(d9) == p.graha { 30.0 } else { 15.0 };
    let want_even = matches!(p.graha, GrahaId::Moon | GrahaId::Venus);
    let oja = (if (p.sign_index % 2 == 1) == want_even { 15.0 } else { 0.0 })
        + (if (d9 % 2 == 1) == want_even { 15.0 } else { 0.0 });
    let h = rashi_house(p.longitude_deg, asc_deg);
    let kendradi = match h { 1 | 4 | 7 | 10 => 60.0, 2 | 5 | 8 | 11 => 30.0, _ => 15.0 };
    let d_in_sign = degree_in_sign(p.longitude_deg);
    let drek = if (matches!(p.graha, GrahaId::Sun | GrahaId::Mars | GrahaId::Jupiter) && d_in_sign < 10.0)
        || (matches!(p.graha, GrahaId::Mercury | GrahaId::Saturn) && (10.0..20.0).contains(&d_in_sign))
        || (want_even && d_in_sign >= 20.0) { 15.0 } else { 0.0 };
    Ok(uchcha + dignity_d1 + dignity_d9 + oja + kendradi + drek)
}

fn compute_dig_bala(idx: usize, lon: f64, asc_deg: f64) -> f64 { shortest_arc(lon, normalize_deg(asc_deg + DIG_POWERLESS_OFFSET[idx])) / 3.0 }
fn compute_kala_bala(idx: usize, is_day: bool, paksha_deg: f64, day_lord: GrahaId) -> f64 {
    let g = SEVEN_GRAHAS[idx];
    let natonnata = match g {
        GrahaId::Mercury => 60.0,
        GrahaId::Sun | GrahaId::Jupiter | GrahaId::Venus => if is_day { 60.0 } else { 0.0 },
        _ => if is_day { 0.0 } else { 60.0 },
    };
    let benefic = matches!(g, GrahaId::Jupiter | GrahaId::Venus | GrahaId::Mercury | GrahaId::Moon);
    let paksha = if benefic { paksha_deg / 3.0 } else { 60.0 - paksha_deg / 3.0 };
    let tribhaga = if g == GrahaId::Jupiter { 60.0 } else if is_day && g == GrahaId::Sun { 30.0 } else { 0.0 };
    natonnata + paksha + tribhaga + if g == day_lord { 45.0 } else { 0.0 }
}
fn compute_chesta_bala(idx: usize, p: &GrahaPosition, paksha_deg: f64) -> f64 {
    match p.graha {
        GrahaId::Sun => 30.0 + 30.0 * normalize_deg(p.longitude_deg).to_radians().sin(),
        GrahaId::Moon => paksha_deg / 3.0,
        _ if p.is_retrograde => 60.0,
        _ if p.speed_deg_per_day.abs() < 0.05 => 30.0,
        _ => ((p.speed_deg_per_day.abs() / MEAN_SPEEDS[idx]).clamp(0.0, 2.0) * 22.5).clamp(7.5, 45.0),
    }
}
fn compute_drik_bala(idx: usize, planets: &[GrahaPosition; 7], paksha_deg: f64) -> f64 {
    let (target, mut sum) = (planets[idx].longitude_deg, 0.0);
    for (o_idx, other) in planets.iter().enumerate() {
        if o_idx == idx { continue; }
        let dist = normalize_deg(target - other.longitude_deg);
        if !(60.0..=300.0).contains(&dist) { continue; }
        let base = if dist <= 180.0 { (dist - 60.0) * 0.5 } else { (300.0 - dist) * 0.5 };
        let is_ben = matches!(other.graha, GrahaId::Jupiter | GrahaId::Venus | GrahaId::Mercury)
            || (other.graha == GrahaId::Moon && paksha_deg >= 90.0);
        sum += if is_ben { base * 0.25 } else { -base * 0.25 };
    }
    sum
}
fn extract_seven(grahas: &[GrahaPosition]) -> Result<[GrahaPosition; 7], DomainError> {
    let mut out = Vec::with_capacity(7);
    for target in SEVEN_GRAHAS {
        let g = grahas.iter().find(|p| p.graha == target)
            .ok_or_else(|| invalid_err("missing one of the 7 classical grahas", "grahas"))?;
        if !g.longitude_deg.is_finite() { return Err(invalid_err("graha longitude must be finite", "grahas")); }
        out.push(g.clone());
    }
    out.try_into().map_err(|_| invalid_err("expected 7 classical grahas", "grahas"))
}
#[inline]
fn shortest_arc(a: f64, b: f64) -> f64 { let d = (a - b).rem_euclid(360.0); if d > 180.0 { 360.0 - d } else { d } }
fn invalid_err(message: &'static str, field: &'static str) -> DomainError {
    DomainError { code: DomainErrorCode::InvalidInput, message: message.to_string(), field: Some(field.to_string()) }
}
