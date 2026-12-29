# Tara Yantra Workflow State

> Single source of truth for phase progression, active rule overlays, and exit-gate status.

## Current Phase
- **Active Phase:** `8.1` — Clinical Consultation UX Overhaul, Multi-Page Shell, Location Resolver & Offline Arrow Store
- **Status:** `IN_REVIEW` *(`<= 150 LOC` UI components, `<= 250 LOC` data/storage modules, `@duckdb/duckdb-wasm` + `apache-arrow` installed, prominent `Tara Yantra` header w/ Drik Ganita badge removed, Name/Gender live Numerology, Location Suggestions w/ historical TZ/DST/War-Time, single North/South chart w/ clickable Houses `1–12` -> `HouseInspector`, dedicated `MilanPage` & `KutumbaPage`; note 3 pre-Phase-8.1 test files outside Section 3 write-scope still assert legacy strings)*
- **Active Overlays:** `06-ui-invariants.md`, `15-data-storage-architect.md`, `07-state-determinism.md`
- **License:** `AGPL-3.0-only` (compatible with `swisseph-rs` `AGPL-3.0-or-later`)
- **Backend / Telemetry / Secrets:** `N/A` (zero-backend, local-first client-side WASM architecture)

## Phase Tracker (`0.0` – `8.0`)

| Phase | Scope | Active Overlays (max 3) | Status | Exit Gate |
| :--- | :--- | :--- | :--- | :--- |
| `0.0` | Supply Chain, License & Workspace Bootstrap (`Cargo.toml`, `jyotish-core` stub, `web/`, `.gitignore`, `LICENSE`, governance docs) | `23`, `29`, `20` | `DONE` | Passed (`cargo check`, `clippy`, `typecheck`, `cargo test`, `vitest`, `wasm-pack build`, `vite build`) |
| `0.1` | UX Design System, Copy, Accessibility & Logo Setup (`docs/DESIGN_SYSTEM.md`, `docs/UI_SPEC.md`, `web/src/styles/tokens.css`, `web/public/logo.svg`, `web/index.html`) | `02`, `11`, `12` | `DONE` | Passed (`cmp`, `cargo check`, `typecheck`, `cargo test`, `vitest`, `vite build`) |
| `0.2` | Architecture Rules, Domain Contracts, State Machines & Storage Schemas (`docs/ARCH_RULES.md`, `contracts.rs`, `contracts.ts`, `state.ts`, `storage.ts`) | `01`, `07`, `15` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test`, `vitest`, `wasm-pack build`, `vite build`) |
| `1.1` | Core Astronomical Engine (`swisseph-rs 0.4.1` Moshier wrapper, ayanamsha, graha/lagna calculations, `Se1Memory` guard) | `03`, `01`, `19` | `DONE` | Passed (`cargo check`, `clippy`, `typecheck`, `cargo test` 11/11, `vitest`, `wasm-pack build`, `vite build`) |
| `1.2` | House Systems / Bhava Chalit, Shodashavarga (`D1`–`D60`) & Multi-Dasha Engine (`houses.rs`, `vargas.rs`, `dashas.rs`) | `03`, `01`, `19` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test`, `vitest`, `wasm-pack build`, `vite build`) |
| `2.1` | KP Suite (`249` Sub-Lords, Ruling Planets, 4-Step ABCD), Jaimini Sutras (`7/8` Karakas, Karakamsha, Arudhas, Argala) & Tajika Varshaphal (`kp.rs`, `jaimini.rs`, `varshaphal.rs`) | `03`, `01`, `19` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test` 25/25, `vitest`, `wasm-pack build`, `vite build`) |
| `2.2` | Shadbala, Ashtakavarga, Yogas, Doshas & Remedy Guardrail (`strengths.rs`, `yogas.rs`, `remedies.rs`) | `03`, `01`, `26` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test` 30/30, `vitest`, `wasm-pack build`, `vite build`) |
| `3.1` | Vivaha Milan Pro (`matching.rs`: 36-pt Ashtakoota + Parihara, 10-pt Dashakoota + Rajju/Vedha, Kuja Dosha, Dasha Sandhi, Papa Samya, 1-to-10 batch) | `03`, `01`, `05` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test` 39/39, `vitest`, `wasm-pack build`, `vite build`) |
| `3.2` | Location-Aware Panchang & `< 5 ms` Kutumba Muhurta Engine (`panchang.rs`, `muhurta.rs`: Sunrise/Sunset, 5 limbs, Kala windows, Tarabala/Chandrabala, eclipses/Sankranti/stations/Panchaka/Gandanta, 3-stage 60-day multi-member scanner) | `03`, `19`, `01` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test` 49/49, `vitest`, `wasm-pack build`, `vite build`; 60-day scan `3.43 ms` strict / `4.16 ms` allow_rikta release) |
| `3.3` | Numerology & Lo Shu Grid Engine (`numerology.rs`: Mulank/Bhagyank/Kua/Personal Y-M-D with Master `11`/`22`/`33`, `3×3` Lo Shu planes incl. `4-5-6` & `2-5-8` + missing-digit remedy hooks, Chaldean `1–8` & Pythagorean `1–9` name, phone & `KA-01-XX-1234` plate checks with anti-number clashes) | `03`, `01`, `05` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test` 60/60, `vitest`, `wasm-pack build`, `vite build`) |
| `4.1` | Kutumba Bidirectional Matrix, 1-Click Prashna & Rectification Back-Tester (`kutumba.rs`, `prashna.rs`, `rectify.rs`: strict 5-role cap, `from_id != to_id`, 20-yr heatmap, Sade Sati/Ashtama Shani overlaps, Lo Shu sum, KP `1..=249`/`1..=108` Prashna + Arudha + Itthasala/Easarpha + RP/ABCD, `±5s`/`±1m` nudges & 1-min stack-bitmask Back-Tester) | `03`, `07`, `19` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test` 69/69, `vitest`, `wasm-pack build`, `vite build`) |
| `3.0` | Design System Integration & Multi-Script Localization Bundles (`en`, `kn`, `hi`) *(delivered across `0.1` & `6.1`)* | `02`, `21`, `12` | `DONE` | Passed via `0.1` & `6.1` (`tokens.css`, `i18n.ts`, `{en,kn,hi}.json`) |
| `4.0` | WASM Bridge & Deterministic Client State Machine *(direct `jyotish-core.wasm` wired in `main.tsx` + `consultationStore.ts`; Web Worker offload `N/A`/optional)* | `07`, `17`, `26` | `DONE` | Passed via `6.1` & `8.0` (`e2eAcceptance.test.tsx`, `vite build`) |
| `5.0` | Local-First Storage (IndexedDB schema, export/import, zero-PII erasure) *(delivered in `5.1`)* | `15`, `22`, `28` | `DONE` | Passed via `5.1` (`storage.test.ts` 14/14) |
| `5.1` | Offline Storage & File Explorer (`localPrefs.ts`, `vaultDb.ts`, `fileExplorer.ts`: magic links + `replaceState`, masked BYOK, `TaraYantraVault` + Duplicate/Merge, strict 5-role cap, `.tarayantra.json` FS Access + non-Chromium fallbacks) | `15`, `28`, `13` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test`, `vitest`, `wasm-pack build`, `vite build`) |
| `6.0` | UI Views & Interactive Chart Renderers (`<=150 LOC` per component, Cooper's 5 states) *(delivered across `6.2`–`6.4` & `8.0`)* | `06`, `10`, `12` | `DONE` | Passed via `6.2`–`6.4` & `8.0` (`App.tsx` `146 LOC`, `main.tsx` `106 LOC`) |
| `6.1` | Headless State Controller, `2026–2040` Time-Travel Scrubber & Trilingual i18n (`consultationStore.ts`, `timeTravel.ts`, `i18n.ts`, `{en,kn,hi}.json`, `stateAndI18n.test.ts`) | `07`, `21`, `11` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test` 69/69, `vitest` 28/28, `wasm-pack build`, `vite build`) |
| `6.2` | Dual Chart Renderers, Responsive `380px`/`< 768px` House Inspector & Chrome (`SouthIndianChart.tsx`, `NorthIndianChart.tsx`, `HouseInspector.tsx`, `ConsultationChrome.tsx`, `chartsAndInspector.test.tsx`) | `06`, `10`, `12` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test` 69/69, `vitest` 35/35, `wasm-pack build`, `vite build`) |
| `6.3` | Interactive Feature Workbenches & 3-Tier BYOK Panel (`MilanAndMuhurtaBench.tsx`, `NumerologyAndKutumbaBench.tsx`, `PrashnaAndRectifyBench.tsx`, `VaultAndByokPanel.tsx`, `workbenches.test.tsx`) | `06`, `14`, `13` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test`, `vitest`, `wasm-pack build`, `vite build`) |
| `6.4` | White-Label A4 Print Engine, Share Controls & `@media print` Guardrails (`print.css`, `PrintReportSheet.tsx`, `ShareActions.tsx`, `printEngine.test.tsx`) | `06`, `12`, `21` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test`, `vitest`, `wasm-pack build`, `vite build`) |
| `7.0` | QA, E2E Verification, Performance Budgets & Supply-Chain Re-Audit *(delivered across `7.1` & `8.0`)* | `18`, `19`, `23` | `DONE` | Passed (WASM 60-day Muhurta `4.68 ms` avg `< 5 ms`; 31-min Back-Tester `0.83 ms` avg) |
| `7.1` | Code Audit, Test Refactoring, Security Boundary Verification & `README.md` (`docs/AUDIT_LEDGER.md`, `README.md`, LOC/fn ceiling & test hygiene fixes) | `04`, `05`, `13` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test`, `vitest`, `wasm-pack build`, `vite build`) |
| `8.0` | Acceptance Readiness, Live Shell Wiring, Accessibility QA & Release Packaging (`App.tsx`, `main.tsx`, `e2eAcceptance.test.tsx`, `docs/WORKFLOW_STATE.md`) | `18`, `40`, `34` | `DONE` | Passed (`cargo check`, `typecheck`, `cargo test` 70/70, `vitest` 58/58, `wasm-pack build`, `vite build`) |
| `8.1` | Clinical Consultation UX Overhaul, Multi-Page Routing, Location Autocomplete, House Inspector Enrichment, Dedicated `MilanPage`/`KutumbaPage`, Offline Apache Arrow/DuckDB-WASM Store (`uxOverhaul.test.tsx`) | `06`, `15`, `07` | `DONE (legacy tests flagged)` | `typecheck`, `cargo check`, `cargo test`, `wasm-pack build`, `vite build`, and `uxOverhaul.test.tsx` passed; 3 legacy test files outside Section 3 write-scope still assert superseded pre-8.1 strings |

## Phase `8.0` Final Acceptance Sign-Off Notes
- **Stub Replacement:** Phase `0.0` `"Workspace bootstrap ready."` stub replaced in `web/src/main.tsx` and `web/src/App.tsx`; confirmed absent from built bundle (`web/dist/`).
- **WASM & Zero-Backend:** `jyotish-core.wasm` (`893.83 kB` raw / `395.90 kB` gzip) loads locally in Moshier mode (`swisseph-rs 0.4.1 (Moshier)`), explicitly rejects `Se1Memory`, performs zero server/network/analytics calls, and strips magic-link query params via `history.replaceState` before first render settles.
- **Performance Targets (WASM release):** 60-day Kutumba Muhurta scan `4.68 ms` avg (`< 5 ms` target); 31-minute Event Back-Tester `0.83 ms` avg (`~10 ms` target).
- **Shastric, Brand & Accessibility Gates:** Strict 5-role `ImmediateRelation` cap (`Father | Mother | Son | Daughter | Wife`) verified across Rust WASM and TypeScript; byte-identical `/logo.svg` across root, `web/public/logo.svg`, favicon, header, and print letterhead; `Asc`/`ಲ`/`ल` glyphs and `±5°` glow preserved inside clean chart boxes; `380px` desktop rail / `< 768px` mobile bottom sheet; `.ty-touch-target` (`>= 44px`), `.ty-numeric` (`tabular-nums`), `prefers-reduced-motion`, static `@media print`, semantic landmarks, and live regions verified.
- **Deferred / `N/A`:** Dedicated Web Worker thread offload (optional follow-up), backend APIs/auth/telemetry/secrets (`N/A`).

## Deferred Items & Decisions (Phase `1.1`)
- **`Se1Memory` Decision (`swisseph-rs 0.4.1`):** `swisseph-rs 0.4.1` lacks public `&[u8]` buffer loading / custom provider traits without enabling `swisseph-files`/`jpl` (`std::fs` + `memmap2`). `EphemerisBackend::Se1Memory` explicitly returns `DomainErrorCode::EphemerisUnavailable` under Moshier-only `wasm32` (see `PROJECT_SPEC.md`).
- **Contract Follow-Up (Deferred):** `contracts::GrahaId` contains only the 9 grahas (no `Ascendant` variant), so `ChartOutput::sandhi_alerts` emits alerts for Saturn, Jupiter, and Mars while `ephemeris::compute_sandhi_orb(asc_deg)` exposes the same `<= 2.5°` / `>= 27.5°` check for Ascendant. Add an Ascendant/Lagna subject variant in a future Software Architect phase if Ascendant alerts must live inside `ChartOutput::sandhi_alerts`.
- Divisional charts (`D2`–`D60`), Dasha trees, KP 249 Sub-Lords, Vivaha Milan matching, Muhurta, Back-Tester, and combustion/strength scoring: deferred to Phases `1.2`–`2.0`
- IndexedDB runtime drivers, migrations, and backup import/export logic: deferred to Phase `5.0`
- Web Worker runtime bridge and remaining feature views (Vivaha Milan, Muhurta, Numerology, Kutumba, Prashna, BYOK, A4 print): deferred to Phases `6.3`–`6.4` (`SouthIndianChart.tsx`, `NorthIndianChart.tsx`, `HouseInspector.tsx`, and `ConsultationChrome.tsx` landed in Phase `6.2`)
- `.env.example` / runtime feature flags: `N/A` (zero server secrets or runtime backends)

## Lockfiles & Reproducibility
- `Cargo.lock`: tracked in Git (not ignored)
- `web/package-lock.json`: tracked in Git (not ignored)
- `.antigravity/`: explicitly ignored in `.gitignore`
