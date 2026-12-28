# Tara Yantra Workflow State

> Single source of truth for phase progression, active rule overlays, and exit-gate status.

## Current Phase
- **Active Phase:** `0.1` — UX Design System, Accessibility, Copy & Logo Wiring
- **Status:** `DONE` *(UX/design-token deliverables complete; `PROJECT_SPEC.md` and domain contracts remain pending)*
- **Active Overlays:** `02-ux-systems-designer.md`, `11-copywriter.md`, `12-accessibility-interaction-specialist.md`
- **License:** `AGPL-3.0-only` (compatible with `swisseph-rs` `AGPL-3.0-or-later`)
- **Backend / Telemetry / Secrets:** `N/A` (zero-backend, local-first client-side WASM architecture)

## Phase Tracker (`0.0` – `8.0`)

| Phase | Scope | Active Overlays (max 3) | Status | Exit Gate |
| :--- | :--- | :--- | :--- | :--- |
| `0.0` | Supply Chain, License & Workspace Bootstrap (`Cargo.toml`, `jyotish-core` stub, `web/`, `.gitignore`, `LICENSE`, governance docs) | `23`, `29`, `20` | `DONE` | Passed (`cargo check`, `clippy`, `typecheck`, `cargo test`, `vitest`, `wasm-pack build`, `vite build`) |
| `0.1` | UX Design System, Copy, Accessibility & Logo Setup (`docs/DESIGN_SYSTEM.md`, `docs/UI_SPEC.md`, `web/src/styles/tokens.css`, `web/public/logo.svg`, `web/index.html`); `PROJECT_SPEC.md`/contracts pending | `02`, `11`, `12` | `DONE` | Passed (`cmp`, `cargo check`, `typecheck`, `cargo test`, `vitest`, `vite build`) |
| `0.2` | Core Astronomical Engine (`swisseph-rs` Moshier wrapper, ayanamsa, graha/lagna calculations, golden fixtures) | `03`, `07`, `35` | `PENDING` | Not started |
| `1.0` | Vedic Chart Computation (Rashi, Bhava, Vargas, Panchanga, Nakshatra, Pada) | `03`, `05`, `07` | `PENDING` | Not started |
| `2.0` | Dasha, Yoga & Strength Calculations (Vimshottari Dasha, Shadbala/Ashtakavarga as scoped) | `03`, `05`, `19` | `PENDING` | Not started |
| `3.0` | Design System Integration & Multi-Script Localization Bundles (`en`, `kn`, `hi`) *(base tokens/specs authored in `0.1`)* | `02`, `21`, `12` | `PENDING` | Not started |
| `4.0` | Web Worker WASM Bridge & Deterministic Client State Machine | `07`, `17`, `26` | `PENDING` | Not started |
| `5.0` | Local-First Storage (IndexedDB schema, export/import, zero-PII erasure) | `15`, `22`, `28` | `PENDING` | Not started |
| `6.0` | UI Views & Interactive Chart Renderers (`<=150 LOC` per component, Cooper's 5 states) | `06`, `10`, `12` | `PENDING` | Not started |
| `6.4` | Localization Completion, Copy Polish & Accessibility Audit | `21`, `11`, `34` | `PENDING` | Not started |
| `7.0` | QA, E2E Verification, Performance Budgets & Supply-Chain Re-Audit | `18`, `19`, `23` | `PENDING` | Not started |
| `8.0` | Acceptance Readiness, Documentation Sync & Release Packaging | `40`, `25`, `20` | `PENDING` | Not started |

## Deferred Items (Phase `0.1`)
- `PROJECT_SPEC.md`, `docs/ARCH_RULES.md`, and Rust/TS domain contracts: `N/A` in this UX pass (pending Software Architect pass)
- Astronomical formulas, Dashas, Vargas, and ephemeris wrappers: deferred to Phases `0.2`–`2.0`
- React components, SVG chart renderers, and `web/src/i18n/{en,kn,hi}.json` bundles: deferred to Phases `3.0`–`6.4`
- IndexedDB persistence & worker bridge: deferred to Phases `4.0`–`5.0`
- `.env.example` / runtime feature flags: `N/A` (zero server secrets or runtime backends)

## Lockfiles & Reproducibility
- `Cargo.lock`: tracked in Git (not ignored)
- `web/package-lock.json`: tracked in Git (not ignored)
- `.antigravity/`: explicitly ignored in `.gitignore`
