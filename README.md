# Tara Yantra

[tara-yantra.vercel.app](https://tara-yantra.vercel.app/)

Tara Yantra is an offline-first Jyotish consultation and chart analysis suite that runs entirely on the client using Rust and WebAssembly (`jyotish-core.wasm`), backed by `swisseph-rs` under AGPL-3.0. There is no backend server, user login, cloud sync, or tracking—birth data, consultation notes, and snapshots stay on your machine.

By default, the WASM engine runs stateless Moshier calculations with zero file I/O so it loads cleanly offline without needing ephemeris files on disk, while still supporting optional `.se1` ephemeris data and switching between Lahiri (Chitra Paksha), KP, and B.V. Raman Ayanamshas plus Mean/True lunar nodes (including direct/stationary speed checks).

## What It Covers

* **Charts, Vargas & Dashas:** Whole Sign/Rashi, Sripati Bhava Chalit, and KP Placidus houses (with Chalit shift highlights), Sandhi sign-edge alerts (`0°00'–2°30'` and `27°30'–30°00'`), all sixteen divisional charts (`D1` through `D60`), and multi-level Dashas including Vimshottari (down to Prana), Yogini, Chara, and Mudda.
* **KP, Jaimini, Varshaphal & Strengths:** 249 Sub-Lord/Sub-Sub-Lord divisions, live Ruling Planets, 4-step ABCD significators, 7/8 Chara Karakas, Arudha Padas, Argala/Virodhargala, Tajika solar-return root-finding, Ashtakavarga (`BAV`, `SAV`, Kakshya), Shadbala, and Yoga/Dosha detection with Bhanga cancellation checks.
* **Vivaha Milan & Muhurta:** 36-point Ashtakoota and 10-point Dashakoota/Porutham (including Rajju, Vedha, Kuja Dosha, Dasha Sandhi, Papa Samya, and 1-to-10 candidate ranking), plus a Panchang and `< 5 ms` Kutumba Muhurta filter across selected family members.
* **Kutumba Jyotish & Bidirectional Impacts:** Immediate family modeling capped to  **Father, Mother, Son, Daughter, and Wife** , with clickable `A ↔ B` cross-impacts, `±5°` conjunction highlights, 20-year Golden/Pressure Dasha windows, Sade Sati / Ashtama Shani phase tracking, and jump controls for major shifts.
* **Prashna, Rectification & Back-Testing:** Clock/clinic-coordinate Prashna with optional `1–249` / `1–108` horary numbers and Arudha (`seed % 12`), live birth-time nudging, a `~10 ms` event back-tester across past life events, and a Lagna-aware remedy guardrail that blocks strengthening remedies on functional malefics, Marakas, or Badhakas.
* **Numerology & Practice Tools:** Mulank, Bhagyank, Master/Kua/personal numbers, Lo Shu grid (individual and household), Chaldean/Pythagorean name checks, phone/vehicle number checks, optional BYOK prompts, `localStorage` letterhead/magic-link settings, IndexedDB client vault with snapshots, and File System Access API folder/file workflows with standard file fallbacks.
* **Trilingual UI & A4 Printouts:** English (`en`), Kannada (`kn`), and Hindi (`hi`) interfaces using `Noto Sans Kannada`, `Noto Sans Devanagari`, and `Inter`, with responsive `380px` desktop inspector / `< 768px` bottom-sheet layout, reduced-motion support, and print-ready A4 layouts with QR codes and WhatsApp summary sharing.

---

## Architecture Overview

Tara Yantra runs 100% on the user's device with zero backend servers, zero accounts, and zero telemetry.

```text
  [ React 18 / TypeScript UI (web/src/) ]
    ├── Dual Charts (South & North Indian SVG), House Inspector, Consultation Chrome
    ├── Workbenches (Vivaha Milan, Muhurta, Numerology/Kutumba, Prashna, Rectify, BYOK)
    ├── Trilingual i18n (en / kn / hi) & Deterministic 2026–2040 Time-Travel Store
    ├── A4 White-Label Print Engine (@media print + /logo.svg + deterministic QR)
    └── Local-First Storage (IndexedDB `TaraYantraVault`, localStorage, FS Access JSON)
                       │
                       ▼  (typed camelCase serde-wasm-bindgen contracts)
  [ Rust / WASM Core (crates/jyotish-core/) ]
    ├── #![forbid(unsafe_code)], stateless Moshier-only swisseph-rs 0.4.1 (default-features = false)
    ├── Ephemeris, Bhava Chalit, Shodashavarga (D1–D60), Multi-Dasha (Vimshottari/Yogini/Chara/Mudda)
    ├── KP 249 Sub-Lords, Ruling Planets, ABCD, Jaimini Sutras, Tajika Varshaphal
    ├── Shadbala, Ashtakavarga (BAV/SAV), Yogas/Doshas, Lagna-based Remedy Guardrails
    ├── Vivaha Milan Pro (Ashtakoota/Dashakoota/Rajju/Kuja/Sandhi/Papa Samya/Batch 1–10)
    ├── Location-Aware Panchang & 60-day Kutumba Muhurta Reverse-Finder
    ├── Numerology & Lo Shu Grid (Chaldean/Pythagorean, Phone, Vehicle Plate)
    └── Kutumba Matrix (strict 5-role cap), 1-Click Prashna & 1-min Rectification Back-Tester
```

### Key Privacy & Engineering Guarantees

- **Zero Backend & Zero Telemetry:** No server frameworks, cloud databases, analytics SDKs, or tracking scripts. `web/index.html` loads only Google Fonts (`Inter`, `Noto Sans Kannada`, `Noto Sans Devanagari`) and the single-source `/logo.svg` emblem.
- **Stateless Moshier-Only WASM:** `swisseph-rs 0.4.1` is built with `default-features = false` (zero `std::fs`, zero `memmap2`, zero network I/O). Requesting `EphemerisBackend::Se1Memory` explicitly returns `DomainErrorCode::EphemerisUnavailable`.
- **Local-First Client Vault:** Saved charts, family links (`Father | Mother | Son | Daughter | Wife` strictly enforced), immutable snapshots, and remedy notes reside strictly in browser IndexedDB (`TaraYantraVault`) with `.tarayantra.json` export/import.
- **Opt-In Masked BYOK:** Optional Bring-Your-Own-Key settings are masked (`••••1234`), persisted locally only when explicitly opted in, and never included in consultation snapshots, magic setup links, or logs.
- **Single-Source Brand Mark:** `web/public/logo.svg` is an exact byte-for-byte copy of root `logo.svg`.
- **Audit & Governance:** See [docs/AUDIT_LEDGER.md](docs/AUDIT_LEDGER.md), [docs/ARCH_RULES.md](docs/ARCH_RULES.md), [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md), [docs/UI_SPEC.md](docs/UI_SPEC.md), and [docs/WORKFLOW_STATE.md](docs/WORKFLOW_STATE.md).

---

## Local Development & Verification Commands

### Prerequisites

- Rust toolchain with `wasm32-unknown-unknown` target (`rustup target add wasm32-unknown-unknown`)
- `wasm-pack`
- Node.js & npm

### Install Web Dependencies

```bash
npm --prefix web install
```

### Static Checks & Typecheck

```bash
cargo check --target wasm32-unknown-unknown --all-targets && npm --prefix web run typecheck
```

### Test Suites (Rust & Vitest)

```bash
cargo test --workspace && npm --prefix web test -- --run
```

### Build WASM Package & Web Bundle

```bash
wasm-pack build crates/jyotish-core --target web --out-dir ../../web/src/wasm/pkg && npm --prefix web run build
```

### Start Local Dev Server

```bash
npm --prefix web run dev
```

---

## License & Attribution

- **Tara Yantra:** Licensed under **`AGPL-3.0-only`** — see [LICENSE](LICENSE), [Cargo.toml](Cargo.toml), and [web/package.json](web/package.json).
- **Upstream Dependency Attribution:** Astronomical calculations use [`swisseph-rs`](https://crates.io/crates/swisseph-rs) (`0.4.1`, Moshier analytical ephemeris, `default-features = false`), licensed under **`AGPL-3.0-or-later`**.
- **Source Code:** [https://github.com/ShadowXZS/tara_yantra](https://github.com/ShadowXZS/tara_yantra)
