
<div align="center">
  <img src="./web/public/logo.svg" alt="Tara Yantra Logo" width="88" height="88" />
  <h1>Tara Yantra</h1>
  <p><strong>Offline-first, zero-backend Shastric Jyotish, KP, Jaimini, Varshaphal, Panchang, Muhurta, Numerology & clinical consultation suite — powered by pure Rust/WASM and React 18.</strong></p>

---

## 📖 The Story: Why Tara Yantra Exists

Clinical astrologers and Jyotish researchers face a frustrating trade-off: legacy desktop tools look frozen in 1998 and trap client records on a single OS, while modern web calculators upload sensitive family birth data to opaque servers and break the moment Wi-Fi drops.

**Tara Yantra** eliminates that compromise. All astronomical math—Swiss Ephemeris sidereal longitudes, 249 KP sub-lords, 16 divisional charts, multi-system Dashas, Ashtakoota/Dashakoota matching, and 60-day Muhurta scans—runs locally inside a stateless `wasm32-unknown-unknown` binary (`jyotish-core.wasm`). Client charts, family graphs, and follow-up notes never leave the user's device.

### What It Enables

- 🔭 **Stateless Drik Ganita Engine:** Pure-Rust `swisseph-rs 0.4.1` (Moshier analytical mode by default, zero file I/O) with optional in-memory `.se1` ephemeris loading, `Lahiri / KP / B.V. Raman` Ayanamsha switching, and automatic **Sandhi** (`0°00'–2°30'` / `27°30'–30°00'`) alerts.
- 🧮 **Complete Shastric, KP, Jaimini & Varshaphal Stack:** 16 Shodashvarga charts, Whole Sign / Sripati / KP Placidus houses, 5-level Vimshottari + Yogini + Chara + Mudda Dashas, 249 KP sub-lords & live Ruling Planets, 7/8 Chara Karakas, Tajika solar return, Shadbala, BAV/SAV + Kakshya matrices, and Yoga/Dosha cancellation checks.
- 💍 **Vivaha Milan Pro:** 36-point Ashtakoota, 10-point South Indian Dashakoota (with Rajju longevity checks), Kuja Dosha/Dasha Sandhi/Papa Samya analysis, batch ranking (up to 10 candidates), and bidirectional House Mesh comparison.
- 📅 **Daily Panchang & `< 5 ms` Muhurta Reverse-Finder:** Interactive monthly calendar with Rahu Kalam, Abhijit Muhurta, Tarabala/Chandrabala, and a selection-only 60-day / 1-year reverse-finder across family members.
- 👨‍👩‍👧‍👦 **Kutumba Jyotish & Time-Travel Consultation:** Clickable bidirectional immediate-family impact matrices, 20-year household Dasha heatmaps, 1-click KP Prashna mode, 2026–2040 transit scrubber, and birth-time rectification with event back-testing.
- 🔢 **Numerology & Name Correction Lab:** Mulank, Bhagyank, Master Numbers (`11/22/33`), Kua Number, 3×3 Lo Shu Grid, Chaldean/Pythagorean live name sandboxes, and phone/vehicle plate checkers.
- 🌐 **Trilingual & White-Label Ready:** 100% key-parity `en` / `kn` / `hi` dictionaries, strict `DD/MM/YYYY` date formatting, clinic letterhead magic links, `@media print` A4 vector PDFs with QR codes, Capacitor Android `.apk` packaging, and an optional BYOK AI Summaries Hub.

---

## 🏗️ Architecture: How It Works

Tara Yantra splits computation, persistence, and rendering across three clean client-side boundaries with **zero backend servers** and **zero telemetry**:

1. **Compute Layer (`crates/jyotish-core`):** Compiles `swisseph-rs = "0.4.1"` (`default-features = false`, `CalcFlags::MOSEPH | CalcFlags::SIDEREAL | CalcFlags::SPEED`) to `jyotish-core.wasm` and exposes typed entry points for charts, Dashas, matching (`matching.rs`), Muhurta scans, and `N × N` family impact matrices.
2. **Storage & State Layer (Browser):** `localStorage` holds clinic letterhead config, active language, chart defaults, magic setup params (stripped via `history.replaceState`), AI prompt prefix hashes, and optional BYOK keys. `IndexedDB` stores the offline Client Vault, immediate-family links, follow-up queue, duplicate/merge checks, and immutable consultation snapshots.
3. **Presentation & Export Layer (`web/`):** React 18 + TypeScript + Vite renders dual South/North Indian SVGs, a responsive 380px right-hand House Inspector (swipeable bottom sheet `< 768px`), centralized AI summary panes, and A4 vector PDFs via `@media print` (`Noto Sans Kannada`, `Noto Sans Devanagari`, `Inter`).

```mermaid
flowchart LR
    UI["React 18 + TypeScript UI<br/>(en / kn / hi)"] -->|Typed calls| WASM["jyotish-core.wasm<br/>(swisseph-rs 0.4.1 Moshier)"]
    SE1[("Optional .se1<br/>in-memory files")] -.-> WASM
    WASM -->|Charts, Dashas,<br/>Matching, Muhurta| UI
    UI <--> LS[("localStorage<br/>Letterhead, Lang, BYOK")]
    UI <--> IDB[("IndexedDB<br/>Client Vault & Snapshots")]
    UI -->|@media print / Share| PDF["White-Label A4 PDF<br/>& QR Code"]
    UI -.->|Explicit opt-in BYOK| AI["Gemini / OpenAI API"]
```

> [!NOTE]
> The optional AI Summaries Hub (`AiSummarySidebar.tsx` + `AiSummaryDetailPane.tsx`) strips client names and sends only `DD/MM/YYYY` JSON payloads when the user explicitly triggers a BYOK call. All classical calculations remain 100% deterministic and offline.

---

## 🚀 Getting Started

### Prerequisites

- **Rust** toolchain with the `wasm32-unknown-unknown` target
- **wasm-pack** (or your WASM build wrapper) — `[TODO: Confirm exact WASM build tool]`
- **Node.js** (LTS) & **npm** — `[TODO: Confirm exact Node.js version requirement]`
- **Capacitor CLI** (optional, for Android `.apk` packaging)

### 1. Clone the Repository

```bash
git clone https://github.com/<owner>/<repo>.git
cd <repo>
```

### 2. Build the Rust / WASM Ephemeris Core

```bash
rustup target add wasm32-unknown-unknown
cd crates/jyotish-core
# [TODO: Verify exact build script or wasm-pack output path]
cargo build --target wasm32-unknown-unknown --release
cd ../..
```

### 3. Install & Run the Web App

```bash
cd web
npm install
npm run dev
```

### 4. Production Build & Android Packaging

```bash
cd web
npm run build
# [TODO: Verify Capacitor Android sync/build command, e.g., npx cap sync android]
```

> [!WARNING]
> Do not place `.se1` ephemeris files inside mandatory startup paths; `jyotish-core` is intentionally configured with `default-features = false` and `cfg.ephe_path = None` so the app boots instantly offline in Moshier mode.

---

## 🧰 Helpful Commands & Configuration

### Magic Setup URL Parameters

Tara Yantra hydrates clinic branding from query parameters on load, persists them to `localStorage`, and immediately cleans the address bar via `window.history.replaceState`:

| Parameter    | Required | Default | Purpose                                              |
| :----------- | :------: | :------ | :--------------------------------------------------- |
| `?clinic=` |    No    | Empty   | Clinic or astrologer display name for PDF letterhead |
| `?title=`  |    No    | Empty   | Qualifications / subtitle shown on reports           |
| `?phone=`  |    No    | Empty   | Phone / WhatsApp contact number                      |
| `?city=`   |    No    | Empty   | Clinic address / city label                          |
| `?lang=`   |    No    | `en`  | Initial UI language (`en`, `kn`, or `hi`)      |

### Key Architectural Constants & Defaults

| Setting / Module    | Value / Behavior                         | Notes                                                       |
| :------------------ | :--------------------------------------- | :---------------------------------------------------------- |
| Default Chart Style | `South Indian` + `Natal (Janma)`     | Persisted in `localStorage`                               |
| Calculation Badge   | `swisseph-rs 0.4.1 (Moshier)`          | Displayed on screen & PDF (`Drik Ganita`)                 |
| Timeline Ceiling    | `MAX_TIMELINE_ISO_DATE = "2040-12-31"` | Clamps Collision Radar, Scrubber & Muhurta scans            |
| Date Input Format   | `DD/MM/YYYY`                           | Enforced across all forms, modals & i18n keys               |
| Lunar Node Labels   | `True Node` / `Mean Node`            | Clean title case; flags direct/stationary windows           |
| Muhurta Workflow    | Selection-only (`Select Muhurta`)      | Export consolidated exclusively in **Vault & Export** |

<details>
  <summary><strong>📂 Repository Layout Overview</strong></summary>

```text
.
├── crates/
│   └── jyotish-core/          # Pure-Rust WASM core (swisseph-rs 0.4.1)
│       └── src/
│           └── matching.rs    # Ashtakoota, Dashakoota, Rajju & Kuja checks
│           # [TODO: List remaining Rust modules]
└── web/                       # React 18 + TypeScript + Vite frontend
    ├── public/
    │   └── logo.svg           # Single-source brand mark
    └── src/
        ├── AiSummarySidebar.tsx
        ├── AiSummaryDetailPane.tsx
        # [TODO: List remaining frontend directories (i18n, prompts, components)]
```

</details>

<details>
  <summary><strong>🤖 AI Prompt Modules (Centralized Hub)</strong></summary>

All six AI prompt prefixes live under the centralized AI Summaries Hub (`<= 120 LOC` each) with per-summary `Save / Reset / Clear` and custom-prefix hash caching:

- `kundali-chart`
- `marriage-match`
- `family-reading`
- `numerology`
- `panchang-muhurta`
- `vault-export`
- `index.ts`

BYOK keys (Gemini / OpenAI) are stored strictly in `localStorage` with masked input (`••••1234`), validation ping, 429 rate-limit guidance, and billing cap reminders.

</details>

<details>
  <summary><strong>🛡️ Clinical Safety & Formatting Guardrails</strong></summary>

- **TOB-Unknown Guard:** Never fabricates Lagna when Time of Birth is missing; switches cleanly to `Rashi / Nakshatra Only (TOB Unknown)`.
- **Remedy Guardrail:** Blocks strengthening remedies for 6th/8th/12th, Maraka, or Badhaka lords while permitting Daana/pacification (labeled **Remedy** in client-facing PDFs).
- **Backup & Restore:** Supports `.json` vault backup/restore via File System Access API (`showDirectoryPicker` / `showOpenFilePicker` / `showSaveFilePicker`) with automatic fallback to `<input type="file" accept=".json">` and file download.

</details>

---

## 🤝 Community & Contributing

Contributions that strengthen ephemeris accuracy, classical Jyotish rules, trilingual terminology (`en`, `kn`, `hi`), or mobile ergonomics are warmly welcomed.

1. **Report Issues:** Open a GitHub Issue describing the astronomical edge case, language mismatch, or UI bug (include anonymized birth date/time + Ayanamsha/Node settings—never real client PII).
2. **Propose Features:** Start a discussion or issue outlining the Shastric reference, Rust/WASM API impact, and i18n keys required.
3. **Open a Pull Request:** Fork the repo, maintain 100% key parity across `en.json`, `kn.json`, and `hi.json`, keep touch targets `>= 44px`, and verify `wasm32-unknown-unknown` + Vite builds pass.

### Roadmap

- [X] Pure-Rust `swisseph-rs 0.4.1` Moshier WASM core & zero-backend offline architecture
- [X] Full Modules 1–7 (Astronomical Core, KP/Jaimini/Varshaphal, Vivaha Milan Pro, Panchang/Muhurta, Numerology, Kutumba Jyotish, AI Hub & White-Label PDFs)

The core roadmap is complete, and no further items are scheduled unless requested.

### License

Distributed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**. See [`LICENSE`](./LICENSE) for details.
