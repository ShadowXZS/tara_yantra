# Tara Yantra

**Local-first, zero-backend Vedic astrology (Jyotish) workstation** powered by a stateless **Rust / WebAssembly** (`jyotish-core.wasm`) computation core and a **React 18 + TypeScript + Vite** browser shell.

Source repository: <https://github.com/ShadowXZS/tara_yantra>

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
- **Source Code:** <https://github.com/ShadowXZS/tara_yantra>
