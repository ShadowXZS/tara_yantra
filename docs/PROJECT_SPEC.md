# Tara Yantra Project Specification (Phase 1.1 Addendum)

> Upstream full `PROJECT_SPEC.md` was `N/A` prior to Phase `1.1`; this specification records the binding ephemeris backend and contract decisions enforced from Phase `1.1` onward. Full product sections outside Phase `1.1` remain `N/A` until authored.

## Ephemeris Backend Specification (`swisseph-rs 0.4.1`)

- **Default & Only Active Backend (`wasm32-unknown-unknown`):** `EphemerisBackend::Moshier` via `swisseph-rs = "0.4.1"` with `default-features = false` and `EphemerisConfig { ephe_path: None, ephemeris_source: EphemerisSource::Moshier, .. }`.
- **In-Memory `.se1` Status (`EphemerisBackend::Se1Memory`):**
  - `swisseph-rs 0.4.1` does **not** expose public `&[u8]` buffer loading or a custom provider trait for `.se1` files without enabling the `swisseph-files` / `jpl` features, which pull `std::fs` and `memmap2` (incompatible with stateless zero-I/O `wasm32-unknown-unknown`).
  - Therefore, under Moshier-only `wasm32`, `EphemerisBackend::Se1Memory` MUST explicitly return `Err(DomainError { code: DomainErrorCode::EphemerisUnavailable, message, field: Some("backend") })`.
  - No fallback to filesystem paths, network fetches, or silent downgrade to Moshier is permitted when `Se1Memory` is requested.
- **Sidereal Configuration & Flags:**
  - Call `cfg.set_sidereal_mode(mode_i32, 0.0, 0.0)` with `cfg.ephe_path = None` prior to `Ephemeris::new(cfg)`.
  - Compute graha positions with `CalcFlags::MOSEPH | CalcFlags::SIDEREAL | CalcFlags::SPEED`.
  - Compute sidereal Ascendant and house cusps via `eph.houses_ex(jd_ut, CalcFlags::SIDEREAL, lat, lon, swe_hsys)`.
- **Calculation Badge & Transparency:**
  - `CalculationBadge::ephemeris_version` MUST be `"swisseph-rs 0.4.1 (Moshier)"`.
  - Drik Ganita transparency label: `Drik Ganita • Swiss Ephemeris • <Ayanamsha>` (Kannada hook: `ದೃಕ್ ಗಣಿತ`).
- **Sandhi & Lunar Node Rules:**
  - Evaluate `deg_in_sign = lon.rem_euclid(30.0)` for Saturn, Jupiter, Mars, and Ascendant; flag Sandhi when `deg_in_sign <= 2.5` or `deg_in_sign >= 27.5`.
  - Note: `contracts::GrahaId` currently contains only the 9 grahas (no `Ascendant` variant), so `ChartOutput::sandhi_alerts` carries alerts for Saturn, Jupiter, and Mars while `ephemeris::compute_sandhi_orb(asc_deg)` exposes the same boundary check for Ascendant until a future contract phase adds an Ascendant/Lagna subject variant.
  - Support `NodeMode::MeanNode` and `NodeMode::TrueNode`, derive Ketu at `(rahu_lon + 180.0).rem_euclid(360.0)`, and enforce `NodeMotionFlag::is_direct == (speed_deg_per_day > 0.0)`.

## Deferred Scope (`N/A` in Phase `1.1`)
- Divisional charts (`D2`–`D60`), Dasha trees, KP 249 Sub-Lords, Vivaha Milan matching, combustion/strength scoring, and UI components are deferred to Phases `1.2`–`6.4`.
