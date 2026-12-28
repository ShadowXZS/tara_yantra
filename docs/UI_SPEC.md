# Tara Yantra UI Specification

> Responsive consultation layout, Atomic Design component map (`<= 150 LOC` per component), Cooper's 5 Interaction States, plainspoken copy guide, trilingual expansion rules, and WCAG 2.1 AA keyboard/ARIA contracts.
>
> Companion token sheet: [DESIGN_SYSTEM.md](file:///media/shadowz/Data/AI%20Forge/AI%20Workshop/tara_yantra/docs/DESIGN_SYSTEM.md) & [tokens.css](file:///media/shadowz/Data/AI%20Forge/AI%20Workshop/tara_yantra/web/src/styles/tokens.css)
> Implementation status: UI components, chart renderers, i18n bundles, and IndexedDB persistence are deferred to Phases `3.0`–`6.4`.

---

## 1. Responsive Consultation Grid & Ergonomics

### 1.1 Breakpoints & Shell Geometry

| Viewport Tier | Breakpoint | Layout Structure | Inspector Surface | Minimum Touch Target |
| :--- | :--- | :--- | :--- | :--- |
| **Mobile** | `< 768px` | Single-column scrollable canvas (`16px` horizontal gutter). Header shows `/logo.svg`, chart title, and quick locale/menu controls. | Swipeable **bottom sheet** with 3 detents: `peek` (`72px`), `half` (`50dvh`), `full` (`92dvh`). Drag handle always exposes an accessible tap/keyboard toggle button (`Expand details` / `Collapse details`). | `>= 44px × 44px` |
| **Tablet / Compact Desktop** | `768px – 1279px` | Two-column CSS Grid: `minmax(0, 1fr) 380px`. Chart canvas stays square-proportioned inside left column; `380px` rail pins to right edge. | Persistent **`380px` right inspector rail** (toggleable to collapse for wide tables if needed). | `>= 44px × 44px` |
| **Desktop** | `>= 1280px` | Two-column CSS Grid inside `max-width: 1440px` (`24px` outer gutter): `minmax(0, 1fr) 380px`. | Persistent **`380px` right inspector rail** with independent internal scroll (`height: calc(100dvh - 60px)`). | `>= 44px × 44px` |

### 1.2 Clean Chart-Box Rules (Strict Decluttering)

Every Vedic chart cell (South Indian 4×4 perimeter grid or North Indian diamond layout) obeys strict scannability rules:

1. **Allowed inside a chart cell:**
   - Ascendant marker glyph only: `Asc` (`en`) / `ಲ` (`kn`) / `ल` (`hi`).
   - Short graha glyphs/abbreviations with optional retrograde indicator (`R` / `ವ` / `व`) and compact degree (`14°` using `tabular-nums`).
   - Subtle `±5°` conjunction/aspect glow (`--color-orb-glow` background wash + `--color-border-accent` inner ring) when two planets sit within a `5°` orb or when the user selects that house/planet.
2. **Forbidden inside a chart cell:**
   - Sentences, interpretive paragraphs, long planetary descriptions, strength progress bars, or multi-line tooltips.
   - All full prose, exact arcminute/arcsecond longitudes (`14° 22′ 09″`), nakshatra/pada details, aspects, and dasha breakdowns render **exclusively** inside the `380px` right inspector rail (`>= 768px`) or `< 768px` bottom sheet.
3. **Interactive Hit Area:** Every chart cell acts as a keyboard-operable button (`>= 44px × 44px` minimum even on `360px` phones) that updates the inspector rail/sheet to that house or sign.

---

## 2. Atomic Design Component Map (`<= 150 LOC` Budget)

Each planned React component (Phases `6.0`–`6.4`) maps to a single responsibility fitting comfortably under the **150 LOC** hard cap and **40 LOC** function cap.

| Level | Planned Component | Responsibility | Token / A11y Contract | Target LOC |
| :--- | :--- | :--- | :--- | :--- |
| **Atom** | `BrandMark` | Renders `<img src="/logo.svg" alt="Tara Yantra" />` at `28px`–`36px`. | Single-source `/logo.svg`; `width`/`height` set to prevent CLS. | `~25` |
| **Atom** | `NumericValue` | Formats degrees, timestamps, orbs, scores with `tabular-nums`. | Applies `.ty-numeric` (`font-variant-numeric: tabular-nums lining-nums`). | `~30` |
| **Atom** | `StatusBadge` | Compact label (`Success`, `Warning`, `Error`, `Info`). | Uses `--color-warning-text: #B45309` on light; never relies on color alone. | `~40` |
| **Atom** | `IconButton` | Square interactive control (`>= 44px × 44px`). | Explicit `aria-label`, `:focus-visible` accent ring. | `~45` |
| **Molecule** | `ChartCell` | Single house/sign button with `Asc`/`ಲ`/`ल` glyph, graha list, and `±5°` glow. | `role="gridcell"` / `<button>`, roving tabindex, arrow-key navigation. | `~95` |
| **Molecule** | `InspectorTabBar` | Switches inspector tabs (`Summary`, `Planets`, `Dasha`, `Transits`). | `role="tablist"`, `aria-selected`, `transform`-only active indicator. | `~80` |
| **Molecule** | `BirthFieldGroup` | Date, time, latitude/longitude, or timezone input with inline validation. | Associated `<label>`, `aria-describedby` error text, `>= 44px` height. | `~90` |
| **Molecule** | `EmptyStatePanel` | Plainspoken guidance when no chart or record exists. | Calm copy + single clear primary action button. | `~55` |
| **Organism** | `AppHeader` | Top `60px` bar: `BrandMark`, active chart title, language switcher (`en`/`kn`/`hi`), theme toggle, print button. | `<header>` landmark; `.no-print` on controls. | `~110` |
| **Organism** | `ChartGrid` | Complete Rashi (D1) or Navamsha (D9) SVG/CSS grid with `±5°` orb cues. | `role="grid"`, descriptive `aria-label`, static border print output. | `~140` |
| **Organism** | `InspectorRail` | Desktop `380px` right panel showing selected house/planet prose & tables. | `<aside aria-label="Chart details">`, independent scroll. | `~120` |
| **Organism** | `BottomSheet` | Mobile `< 768px` swipeable sheet (`peek`/`half`/`full`) with tap/keyboard toggle. | `role="region"` or `dialog` when expanded; `Escape` collapses; `transform` only. | `~145` |
| **Organism** | `DashaTimeline` | Hierarchical Vimshottari Mahadasha / Antardasha list with dates. | `tabular-nums` date ranges, keyboard expandable rows. | `~135` |
| **Organism** | `SavedChartsList` | Local IndexedDB chart records with open, export, and delete actions. | Plainspoken delete confirmation; zero server/PII references. | `~125` |
| **Template** | `ConsultationShell` | Grid orchestrating `AppHeader`, `<main>` canvas, `InspectorRail` (`>= 768px`), and `BottomSheet` (`< 768px`). | Responsive breakpoints + print letterhead slot. | `~110` |
| **View** | `ConsultationView` | Primary chart calculation, display, and inspection view. | Implements all 5 Cooper UI states via discriminated union. | `~140` |
| **View** | `LibraryView` | Manage saved local charts, JSON export/import, and local data erasure. | Implements all 5 Cooper UI states. | `~120` |
| **View** | `SettingsView` | Theme (`System`/`Light`/`Dark`), language (`en`/`kn`/`hi`), ayanamsa, and print options. | Persists preferences locally only. | `~105` |

---

## 3. Cooper's 5 Interaction States (All Primary Views)

Every async/data-driven view models state as an exhaustive discriminated union covering **Blank/Empty**, **Loading/Progress**, **Partial/Warning**, **Error/Recovery**, and **Ideal/Populated**.

### 3.1 Consultation Workspace (Chart Input & Canvas)

| State | Visual Presentation | Plainspoken Microcopy (`en` baseline) | Primary Action / Next Step |
| :--- | :--- | :--- | :--- |
| **Blank / Empty** | Centered `EmptyStatePanel` with `/logo.svg` (`48px`), clean chart outline preview, and birth details prompt. | *"No chart open yet. Enter a birth date, time, and place to calculate a chart on this device."* | `Enter birth details` (opens/focuses first input) |
| **Loading / Progress** | Static dimmed chart frame with gentle opacity pulse (disabled under `prefers-reduced-motion`). No layout shift. | *"Calculating planetary positions locally…"* | Disabled submit button (`aria-busy="true"`); cancel option if worker takes `> 2s` |
| **Partial / Warning** | Calculated chart renders normally with an inline `#FFFFFF`-backed warning banner using **`#B45309`** text (`5.02:1`). | *"Birth time is marked approximate. House cusps and Ascendant may shift if the time differs by more than 4 minutes."* | `Edit birth time` or `Keep viewing chart` |
| **Error / Recovery** | Error card with **`#DC2626`** icon & text (`4.83:1` on `#FFFFFF`). Preserves user-entered form values verbatim. | *"Could not calculate the chart because the date is outside the supported range (1900–2100). Check the birth year and try again."* | `Review birth date` (moves focus to offending field) |
| **Ideal / Populated** | Full crisp chart grid (`Asc`/`ಲ`/`ल` glyphs + `±5°` glow) paired with `380px` rail or `peek` bottom sheet. | *"Chart ready. Select any house or planet to read its full details."* | Click/tap/Enter any cell to inspect |

### 3.2 Right Inspector Rail (`>= 768px`) / Mobile Bottom Sheet (`< 768px`)

| State | Visual Presentation | Plainspoken Microcopy (`en` baseline) | Primary Action / Next Step |
| :--- | :--- | :--- | :--- |
| **Blank / Empty** | Calm prompt inside the inspector surface. | *"Select a house or planet on the chart to inspect degrees, nakshatra, aspects, and timing."* | Tap/click chart cell |
| **Loading / Progress** | Fixed-height skeleton rows matching `tabular-nums` alignment (static under reduced motion). | *"Loading timing details…"* | Wait (`aria-live="polite"`) |
| **Partial / Warning** | Displays available planetary placements; marks missing optional calculation cleanly with **`#B45309`** note on `#FFFFFF`. | *"Shadbala scores are unavailable for this incomplete birth time. Planetary signs and degrees are still accurate."* | `Add exact birth time` |
| **Error / Recovery** | Inline alert inside the active tab without wiping the main chart canvas. | *"Could not load this detail view. Your chart is still safe."* | `Retry details` |
| **Ideal / Populated** | Full prose, exact `tabular-nums` degree/nakshatra table, conjunction orb (`±5.0°`) notes, and quick tab navigation. | Selected heading (e.g., *"House 1 — Ascendant · 14° 22′ 09″"*) + direct clinical prose | Switch tabs or close mobile sheet (`Escape`) |

### 3.3 Dasha & Transit Timeline View

| State | Visual Presentation | Plainspoken Microcopy (`en` baseline) | Primary Action / Next Step |
| :--- | :--- | :--- | :--- |
| **Blank / Empty** | Compact message linking back to birth chart entry. | *"Calculate a birth chart first to view Vimshottari Dasha periods."* | `Go to chart` |
| **Loading / Progress** | Determinate or calm status message while computing timeline periods. | *"Building dasha timeline…"* | Wait (`aria-live="polite"`) |
| **Partial / Warning** | Shows full Mahadasha periods with **`#B45309`** notice for unverified birth time sensitivity. | *"Dasha boundary dates depend on exact birth time. Verify the time for day-level accuracy."* | `Check birth time` |
| **Error / Recovery** | Clear inline recovery box. | *"Timeline calculation failed. Reload the chart to calculate it again."* | `Recalculate` |
| **Ideal / Populated** | Expandable period rows with aligned `tabular-nums` start/end dates and highlighted current period badge. | *"Current period: Saturn – Mercury (2026-03-14 to 2028-06-29)."* | Expand row (`Enter`/`Space`) |

### 3.4 Saved Charts Library (IndexedDB) & Settings

| State | Visual Presentation | Plainspoken Microcopy (`en` baseline) | Primary Action / Next Step |
| :--- | :--- | :--- | :--- |
| **Blank / Empty** | Simple row explaining local-only storage. | *"No saved charts on this device. Charts stay stored in your browser and are never uploaded."* | `Create first chart` or `Import backup` |
| **Loading / Progress** | Brief inline status during local IndexedDB read or JSON import validation. | *"Opening saved charts…"* | Wait |
| **Partial / Warning** | Imported file had valid charts plus skipped malformed rows (`#B45309` text on `#FFFFFF`). | *"Imported 4 charts. Skipped 1 entry with a missing birth date."* | `View skipped details` |
| **Error / Recovery** | Storage quota or parse error with **`#DC2626`** alert. | *"Could not read saved charts from browser storage. Export a backup or allow site storage and try again."* | `Retry` / `Export current chart` |
| **Ideal / Populated** | Clean list with name, birth date (`tabular-nums`), place, open/export/delete buttons (`>= 44px`). | *"4 charts saved locally."* | `Open chart` / `Export JSON` / `Delete` |

---

## 4. Plainspoken Copy & Microcopy Standards

Enforcing `.antigravity/rules/11-copywriter.md`:

### 4.1 Voice & Tone
- **Plainspoken & Clinical:** Write like a calm, experienced practitioner speaking directly to the reader.
- **Concrete Outcomes:** Say what the control does and what happens next (`Save chart locally`, `Export JSON backup`, `Delete chart from this device`).
- **Short Scannable Lines:** Keep labels to 1–3 words, helper lines under 16 words, and error recovery messages to 1–2 sentences.
- **Privacy Honesty:** Remind users in everyday words that calculations run on their device with no account or cloud upload.

### 4.2 Banned Language List
Do **not** use hype, architectural jargon, or dramatic clichés in UI copy:
- *Banned buzzwords:* `next-gen`, `seamlessly`, `revolutionary`, `delve`, `synergy`, `game-changer`, `cutting-edge`, `empower`, `supercharge`, `best-in-class`.
- *Banned mystic hype:* `unlock your cosmic destiny`, `ancient secrets revealed`, `celestial magic`, `life-changing prophecy`.
- *Banned tech jargon:* `WASM runtime hydrated`, `IndexedDB transaction aborted`, `Moshier ephemeris kernel panic`, `state machine fault`.

### 4.3 Actionable Error Formula
Every error message answers three questions in plain words:
1. **What failed:** *"Could not import backup file."*
2. **Plain reason (when known):** *"The file is not valid Tara Yantra JSON."*
3. **Clear next step:** *"Choose a backup exported from Tara Yantra and try again."*

---

## 5. Trilingual Expansion & Script Allowances (`en` / `kn` / `hi`)

Actual translation JSON bundles (`web/src/i18n/{en,kn,hi}.json`) are deferred to Phases `3.0`/`6.4`. All layouts must reserve space now:

| Guideline | Requirement |
| :--- | :--- |
| **Horizontal Expansion Buffer** | Allow **`+25%` to `+35%`** extra width on buttons, tabs, badges, and rail headers for Kannada (`kn`) and Hindi (`hi`) strings compared to English (`en`). Never fix button widths in pixels; use `min-width` + horizontal padding. |
| **Vertical Line-Height Headroom** | Indic scripts inherit taller line heights (`1.50`–`1.65`) and `letter-spacing: 0` from `tokens.css` so upper/lower matras never clip. |
| **Truncation Safety** | Prefer wrapping to 2 lines over ellipsis truncation on primary labels and error copy. Never slice strings mid-codepoint or mid-grapheme cluster. |
| **Numbers & Dates** | Always render degrees, house numbers, coordinates, and timestamps with `tabular-nums` so columns remain aligned across all three locales. |
| **Core Chart Glossary (Baseline)** | Ascendant glyph: `Asc` (`en`) / `ಲ` (`kn`) / `ल` (`hi`). Retrograde marker: `R` (`en`) / `ವ` (`kn`) / `व` (`hi`). Full planet/sign/nakshatra labels render in the inspector rail/sheet. |

---

## 6. Accessibility & Interaction Contract (WCAG 2.1 AA)

Enforcing `.antigravity/rules/12-accessibility-interaction-specialist.md`:

### 6.1 Semantic Landmarks
- `<header>`: App bar with `/logo.svg`, chart title, and global controls.
- `<nav aria-label="Primary views">`: Switching between Consultation, Saved Charts, and Settings.
- `<main>`: Active chart canvas or primary view content.
- `<aside aria-label="Chart details">`: Desktop `380px` inspector rail.
- Mobile bottom sheet: `<section aria-label="Chart details">` when `peek`/`half`, or `role="dialog" aria-modal="true"` when expanded to `full` with focus returned to the trigger button on close.
- `<footer>` (print/about metadata only when needed; `N/A` on empty canvas).

### 6.2 Keyboard Navigation Map

| Context | Key | Behavior |
| :--- | :--- | :--- |
| Global | `Tab` / `Shift+Tab` | Moves linearly through landmarks and interactive controls with zero keyboard traps. |
| Chart Grid | `ArrowUp` / `ArrowDown` / `ArrowLeft` / `ArrowRight` | Moves focus between adjacent chart cells (roving `tabindex`). |
| Chart Cell | `Enter` / `Space` | Selects house/planet and updates inspector rail (or opens mobile sheet to `half`). |
| Inspector Tabs | `ArrowLeft` / `ArrowRight` / `Home` / `End` | Switches focus and active tab panel (`Summary`, `Planets`, `Dasha`, `Transits`). |
| Mobile Sheet / Dialog | `Escape` | Collapses expanded bottom sheet to `peek` or closes modal dialog and restores focus. |
| Drag Handle | `Enter` / `Space` | Cycles sheet detent (`peek` → `half` → `full` → `peek`) as a non-pointer equivalent (`WCAG 2.5.1`). |

### 6.3 Focus Visibility, Live Regions & Non-Color Cues
- **Focus Ring:** Every interactive element uses `:focus-visible` with `2px solid var(--color-border-accent)` (`#38BDF8` dark / `#1D4ED8` light) and `outline-offset: 2px`. Never apply `outline: none` without this replacement.
- **Screen-Reader Live Regions:**
  - Async computation/loading updates announce via `aria-live="polite" aria-atomic="true"`.
  - Blocking validation or calculation failures announce via `role="alert"` / `aria-live="assertive"`.
- **No Color-Only Meaning:** Status badges, retrograde flags, and `±5°` conjunction orbs always pair color with an explicit glyph, border pattern, or text label inside the inspector.
- **Reduced Motion & Print:** Inherited globally from `web/src/styles/tokens.css` (`prefers-reduced-motion: reduce` and `@media print`).

---

## 7. Open Dependencies & Placeholders

- `PROJECT_SPEC.md`: `N/A` (not yet authored; verify feature inventory once Phase `0.1` architecture spec lands).
- Domain Contract Types (`contracts.rs`, `jyotish.ts`): `N/A` (deferred to architecture/core phases).
- `web/src/i18n/{en,kn,hi}.json`: `N/A` (deferred to Phases `3.0` / `6.4`).
- React components & CSS imports: `N/A` (deferred to Phase `6.0`; `web/src/main.tsx` remains untouched here).
