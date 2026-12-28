# Tara Yantra Workflow State

> Single source of truth for phase progression, active rule overlays, and exit-gate status.

## Current Phase
- **Active Phase:** `0.0` — Supply Chain, License & Workspace Bootstrap
- **Status:** `DONE`
- **Active Overlays:** `23-supply-chain-license-auditor.md`, `29-config-secrets-feature-flag-engineer.md`, `20-technical-writer-docs-maintainer.md`
- **License:** `AGPL-3.0-only` (compatible with `swisseph-rs` `AGPL-3.0-or-later`)
- **Backend / Telemetry / Secrets:** `N/A` (zero-backend, local-first client-side WASM architecture)

## Phase Tracker (`0.0` – `8.0`)

| Phase | Scope | Active Overlays (max 3) | Status | Exit Gate |
| :--- | :--- | :--- | :--- | :--- |
| `0.0` | Supply Chain, License & Workspace Bootstrap (`Cargo.toml`, `jyotish-core` stub, `web/`, `.gitignore`, `LICENSE`, governance docs) | `23`, `29`, `20` | `DONE` | Passed (`cargo check`, `clippy`, `typecheck`, `cargo test`, `vitest`, `wasm-pack build`, `vite build`) |
| `0.1` | Product Spec, Architecture Boundaries & Domain Contracts (`PROJECT_SPEC.md`, `docs/ARCH_RULES.md`, contract types) | `01`, `54`, `20` | `PENDING` | Not started |
| `0.2` | Core Astronomical Engine (`swisseph-rs` Moshier wrapper, ayanamsa, graha/lagna calculations, golden fixtures) | `03`, `07`, `35` | `PENDING` | Not started |
| `1.0` | Vedic Chart Computation (Rashi, Bhava, Vargas, Panchanga, Nakshatra, Pada) | `03`, `05`, `07` | `PENDING` | Not started |
| `2.0` | Dasha, Yoga & Strength Calculations (Vimshottari Dasha, Shadbala/Ashtakavarga as scoped) | `03`, `05`, `19` | `PENDING` | Not started |
| `3.0` | Design System, UI Spec & Multi-Script Typography (`en`, `kn`, `hi`) | `02`, `21`, `12` | `PENDING` | Not started |
| `4.0` | Web Worker WASM Bridge & Deterministic Client State Machine | `07`, `17`, `26` | `PENDING` | Not started |
| `5.0` | Local-First Storage (IndexedDB schema, export/import, zero-PII erasure) | `15`, `22`, `28` | `PENDING` | Not started |
| `6.0` | UI Views & Interactive Chart Renderers (`<=150 LOC` per component, Cooper's 5 states) | `06`, `10`, `12` | `PENDING` | Not started |
| `6.4` | Localization Completion, Copy Polish & Accessibility Audit | `21`, `11`, `34` | `PENDING` | Not started |
| `7.0` | QA, E2E Verification, Performance Budgets & Supply-Chain Re-Audit | `18`, `19`, `23` | `PENDING` | Not started |
| `8.0` | Acceptance Readiness, Documentation Sync & Release Packaging | `40`, `25`, `20` | `PENDING` | Not started |

## Deferred Items (Phase `0.0`)
- `PROJECT_SPEC.md`: `N/A` (not yet authored; deferred to Phase `0.1`)
- Astronomical formulas, Dashas, Vargas, and ephemeris wrappers: deferred to Phases `0.2`–`2.0`
- UI components, design tokens, and localization bundles: deferred to Phases `3.0`–`6.4`
- IndexedDB persistence & worker bridge: deferred to Phases `4.0`–`5.0`
- `.env.example` / runtime feature flags: `N/A` (zero server secrets or runtime backends in Phase `0.0`)

## Lockfiles & Reproducibility
- `Cargo.lock`: tracked in Git (not ignored)
- `web/package-lock.json`: tracked in Git (not ignored)
- `.antigravity/`: explicitly ignored in `.gitignore`
