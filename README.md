# Tara Yantra — GitHub README

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![AI Assisted](https://shields.io)]
[![Target: wasm32-unknown-unknown](https://img.shields.io/badge/Target-wasm32--unknown--unknown-orange.svg)](#architecture--wasm-modules)
[![Languages: EN | KN | HI](<https://img.shields.io/badge/Languages-EN%20%7C%20KN%20%7C%20HI-2e7d32.svg>)](#trilingual-support--a4-print)
[![Backend: Zero-Server Offline-First](<https://img.shields.io/badge/Backend-Zero--Server%20Offline--First-informational.svg>)](#zero-backend--offline-first-invariants)

**Offline-first Rust/WASM Shastric Jyotish, Vivaha Milan, Kutumba impact, and Muhurta consultation suite.**

![Tara Yantra South/North Indian chart, house inspector, and transit scrubber overview](docs/assets/tara-yantra-overview.png)

---

## Why This Exists

Astrological consultation workflows often force a choice between fragile spreadsheet/script hacks, cloud tools with recurring fees or privacy trade-offs, and opaque systems that hide calculation assumptions or blur Shastric boundaries.

Tara Yantra runs its astronomical, divisional, compatibility, Muhurta, and family-impact engine locally inside `jyotish-core.wasm` (`wasm32`) backed by `swisseph-rs`:

- **Zero backend & offline-first**: Uses stateless Moshier analytical calculations by default with zero file I/O, supports optional `.se1` ephemeris data, stores client records in IndexedDB/local files, and requires no servers, accounts, or analytics.
- **Explicit Shastric & astronomical transparency**: Surfaces Drik Ganita vs. Vakya badges, Sandhi edge alerts (`0°00'–2°30'` or `27°30'–30°00'`), `MEAN_NODE` / `TRUE_NODE` direct-motion flags (`speed > 0`), and Lagna-based benefic vs. Maraka/Badhaka remedy guardrails.
- **Sub-5 ms Kutumba Muhurta & < 60 s quickstart**: Scans multi-member immediate-family windows (`Father`, `Mother`, `Son`, `Daughter`, `Wife`) in under 5 ms and lets developers build and run the WASM crate and frontend locally in under a minute.
- **Clinical consultation UX & trilingual A4 print**: Combines South/North Indian charts, a `380px` desktop inspector rail (`< 768px` mobile bottom sheet), `>= 44px` touch targets, `tabular-nums`, and `en.json` / `kn.json` / `hi.json` rendering via `Noto Sans Kannada`, `Noto Sans Devanagari`, and `Inter`.

---
