# Tara Yantra Design System

> Atomic design tokens, light/dark elevation matrix, single-source `logo.svg` identity rules, trilingual typography, motion/print guardrails, and WCAG 2.1 AA contrast specifications.
>
> Companion CSS token sheet: [tokens.css](file:///media/shadowz/Data/AI%20Forge/AI%20Workshop/tara_yantra/web/src/styles/tokens.css)
> Companion layout/state/copy spec: [UI_SPEC.md](file:///media/shadowz/Data/AI%20Forge/AI%20Workshop/tara_yantra/docs/UI_SPEC.md)
> Upstream contract status: `PROJECT_SPEC.md` and domain contract files (`crates/jyotish-core/src/contracts.rs`, `web/src/types/jyotish.ts`) are `N/A` in this phase.

---

## 1. Design Principles

1. **Zero Magic Values:** Components and stylesheets reference CSS custom properties from `web/src/styles/tokens.css`. Raw hex colors, ad-hoc spacing literals, and arbitrary font sizes are prohibited in UI code.
2. **Clinical Clarity Over Ornament:** Vedic astrology charts carry dense angular, temporal, and planetary data. High-contrast neutral surfaces keep the chart grid legible during long consultations.
3. **Single Source of Truth for Brand Assets:** Every emblem placement (header, favicon, touch icon, print letterhead) reads the verbatim `logo.svg` asset at `/logo.svg`.
4. **Trilingual First-Class Legibility:** English (`en`), Kannada (`kn`), and Hindi (`hi`) share an aligned vertical rhythm with explicit headroom for Indic vowel signs (matras) and conjuncts.
5. **Accessible & Static-Safe by Default:** Every surface meets WCAG 2.1 AA contrast, supports `prefers-reduced-motion: reduce`, and prints cleanly on high-contrast paper.

---

## 2. Brand Palette & WCAG 2.1 AA Contrast Matrix

All contrast ratios below are verified using the WCAG 2.1 relative luminance formula (`(L1 + 0.05) / (L2 + 0.05)`).

### 2.1 Core Brand & Surface Tokens

| Token Role | CSS Custom Property | Hex Value | Primary Pairing | Computed WCAG 2.1 Ratio | AA Compliance Note |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Brand Primary | `--color-brand-primary` | `#1D4ED8` | vs `#FFFFFF` | `6.70:1` | Pass AA normal text (`>= 4.5:1`) and UI (`>= 3:1`). |
| Brand Primary (on Light Base) | `--color-brand-primary` | `#1D4ED8` | vs `#F8FAFC` | `6.41:1` | Pass AA normal text. |
| Brand Primary (on Light Muted) | `--color-brand-primary` | `#1D4ED8` | vs `#EEF2F6` | `5.96:1` | Pass AA normal text. |
| Brand Primary Hover | `--color-brand-primary-hover` | `#1E40AF` | vs `#FFFFFF` | `8.72:1` | Pass AAA normal text. |
| Brand Accent (Dark Mode) | `--color-brand-accent` | `#38BDF8` | vs `#0B0C10` | `9.12:1` | Pass AAA normal text; default dark focus/accent token. |
| Brand Accent (on Dark Elevated) | `--color-brand-accent` | `#38BDF8` | vs `#161922` | `8.19:1` | Pass AAA normal text. |
| Light Base Surface | `--color-surface-base` *(light)* | `#F8FAFC` | `#0F172A` text | `17.06:1` | Pass AAA (`#0F172A` on `#FFFFFF` = `17.85:1`). |
| Light Muted Surface | `--color-surface-muted` *(light)* | `#EEF2F6` | `#0F172A` text | `15.87:1` | Pass AAA normal text. |
| Light Elevated Surface | `--color-surface-elevated` *(light)* | `#FFFFFF` | `#0F172A` text | `17.85:1` | Pass AAA normal text. |
| Light Muted Text | `--color-text-muted` *(light)* | `#475569` | vs `#F8FAFC` / `#FFFFFF` | `7.24:1` / `7.58:1` | Pass AAA normal text (`6.74:1` on `#EEF2F6`). |
| Dark Base Surface | `--color-surface-base` *(dark)* | `#0B0C10` | `#F8FAFC` text | `18.68:1` | Pass AAA normal text. |
| Dark Muted / Elevated Surface | `--color-surface-muted` / `--color-surface-elevated` *(dark)* | `#161922` | `#F8FAFC` text | `16.78:1` | Pass AAA normal text. |
| Dark Muted Text | `--color-text-muted` *(dark)* | `#94A3B8` | vs `#0B0C10` / `#161922` | `7.62:1` / `6.85:1` | Pass AA/AAA normal text (`#CBD5E1` = `13.17:1` on base). |

### 2.2 Border Tier Tokens

| Border Tier | CSS Custom Property | Dark Mode Hex | Light Mode Hex | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Subtle | `--color-border-subtle` | `#232836` | `#E2E8F0` | Internal hairlines, grid dividers, table row rules |
| Standard | `--color-border-standard` | `#333B4F` | `#CBD5E1` | Card outlines, input borders, chart outer frames, rail separators |
| Accent | `--color-border-accent` | `#38BDF8` | `#1D4ED8` | Active selection, keyboard `:focus-visible` ring, selected house border |

> **Non-Text Contrast Note:** Subtle and standard structural dividers define visual grouping without carrying sole meaning. All interactive control boundaries that convey state or focus use `--color-border-accent` (`8.19:1` dark / `6.70:1` light) or paired text/icon indicators.

### 2.3 Semantic Status Tokens

| Role | Canonical Token | Light Mode Surface / Text Rule | Dark Mode Accessible Text Token | Computed Contrast Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Success** | `#059669` (`--color-success`) | Use `#059669` for icons, status dots, and fills with large text (`>= 3.77:1`). For small success body text (`< 18px`) on `#FFFFFF`/`#F8FAFC`, use `--color-success-text: #047857`. | `--color-success-text: #34D399` | `#047857` vs `#FFFFFF` = `5.48:1` (Pass AA). `#34D399` vs `#0B0C10` = `10.17:1` / vs `#161922` = `9.13:1`. |
| **Warning** | `#D97706` (`--color-warning`) | **Mandatory override:** Use **`#B45309`** (`--color-warning-text`) for all small warning text on light surfaces (`#FFFFFF`, `#F8FAFC`). Never render small `#D97706` text on light backgrounds (`3.19:1`, fails AA). Avoid small `#B45309` text directly on `#EEF2F6` (`4.46:1`); place warning copy inside `#FFFFFF` or `#F8FAFC` surfaces. | `--color-warning-text: #FBBF24` | `#B45309` vs `#FFFFFF` = `5.02:1` (Pass AA); vs `#F8FAFC` = `4.80:1` (Pass AA). `#FBBF24` vs `#161922` = `10.52:1`. |
| **Error / Alert** | `#DC2626` (`--color-error`) | Use `#DC2626` (`--color-error-text`) on `#FFFFFF` and `#F8FAFC`, or white `#FFFFFF` text on `#DC2626` filled destructive buttons. | `--color-error-text: #F87171` | `#DC2626` vs `#FFFFFF` = `4.83:1` (Pass AA); vs `#F8FAFC` = `4.62:1` (Pass AA). `#F87171` vs `#161922` = `6.35:1`. |
| **Info / Conjunction Glow** | `#38BDF8` / `#1D4ED8` | Soft `±5°` orb highlight uses `rgba(29, 78, 216, 0.12)` tint on `#FFFFFF` with `#1D4ED8` accent border. | Soft `±5°` orb highlight uses `rgba(56, 189, 248, 0.16)` tint on `#161922` with `#38BDF8` accent border. | Tint is additive visual cue only; exact orb degree is always shown in text inside the inspector rail/sheet. |

> **Baseline vs. Verified Ratios:** Where initial specification estimates cited approximate values (`6.3:1`, `8.8:1`, `19.6:1`, `4.6:1`, `4.8:1`), this document records exact computed WCAG 2.1 ratios (`6.70:1`, `9.12:1`, `17.06:1`, `3.77:1` / `5.48:1`, `4.83:1`). Notably, `#059669` stays as the canonical Success token for non-text accents while `#047857` guarantees AA compliance for small text on light surfaces.

---

## 3. Light / Dark Elevation Matrix

Dark mode relies on surface contrast and crisp `1px` borders rather than heavy drop shadows. Light mode pairs subtle elevation shadows with matching hairline borders.

| Elevation Tier | Token Layer | Dark Mode Surface / Border / Shadow | Light Mode Surface / Border / Shadow | Z-Index Token | Assigned Components |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Level 0 — Base Canvas** | `--elevation-0` | `#0B0C10`, no border, `none` | `#F8FAFC`, no border, `none` | `--z-base: 0` | App viewport background, scroll root |
| **Level 1 — Muted Well** | `--elevation-1` | `#161922`, `1px solid #232836`, `none` | `#EEF2F6`, `1px solid #E2E8F0`, `none` | `--z-base: 0` | Input wells, secondary toolbars, inactive tab tracks, empty-state containers |
| **Level 2 — Elevated Card** | `--elevation-2` | `#161922`, `1px solid #333B4F`, `0 1px 2px rgba(0,0,0,0.45)` | `#FFFFFF`, `1px solid #CBD5E1`, `0 1px 3px rgba(15,23,42,0.08)` | `--z-base: 0` | Natal/divisional chart frames, planet cards, saved chart rows |
| **Level 3 — Persistent Chrome** | `--elevation-3` | `#161922`, `1px solid #333B4F`, `0 4px 12px rgba(0,0,0,0.50)` | `#FFFFFF`, `1px solid #CBD5E1`, `0 4px 12px rgba(15,23,42,0.10)` | `--z-sticky: 20` | Top header bar, `380px` desktop right inspector rail |
| **Level 4 — Sheet / Modal / Toast** | `--elevation-4` | `#161922`, `1px solid #38BDF8`, `0 16px 36px rgba(0,0,0,0.65)` | `#FFFFFF`, `1px solid #1D4ED8`, `0 16px 36px rgba(15,23,42,0.16)` | `--z-sheet: 40` / `--z-modal: 60` / `--z-toast: 80` | `< 768px` mobile bottom sheet, export dialogs, error recovery alerts |

Backdrop scrim for modal/expanded mobile bottom sheet:
- Light: `rgba(15, 23, 42, 0.36)`
- Dark: `rgba(11, 12, 16, 0.72)`

---

## 4. Single-Source Logo Asset Rules (`logo.svg`)

| Property | Specification |
| :--- | :--- |
| **Canonical Source** | Repository root `logo.svg` (`1024×1024` viewBox, 2×2 rounded-quadrant emblem using `#1C43B9` and `#0DAEF0`). **Do not edit or recreate.** |
| **Served Runtime Copy** | Exact byte-for-byte copy at `web/public/logo.svg`, served from `/logo.svg` by Vite. |
| **Allowed References** | Header brand mark (`<img src="/logo.svg" alt="Tara Yantra" />`), favicon (`<link rel="icon" type="image/svg+xml" href="/logo.svg" />`), `apple-touch-icon`, future PWA manifest icon default, and `@media print` letterhead. |
| **Prohibited Patterns** | Duplicate SVG files, inline `<svg>` clones of the mark, recolored variants, CSS `filter: invert()` distortions, or overlaid text inside the icon bounding box. |
| **Sizing & Clear Space** | Minimum rendered size: `16px` (favicon), `28px–32px` (header bar), `36px` (print letterhead). Clear space: `>= 25%` of mark width on all four sides. |
| **Surface Contrast** | `#1C43B9` vs `#FFFFFF` = `8.23:1`; `#0DAEF0` vs `#0B0C10` = `7.75:1`. Place directly on `#FFFFFF`, `#F8FAFC`, `#0B0C10`, or `#161922` without background badges. |

Verification command: `cmp logo.svg web/public/logo.svg` must exit with code `0`.

---

## 5. Trilingual Typography Scale

### 5.1 Font Stacks

All three font families are preloaded via Google Fonts in `web/index.html` with zero tracking scripts:

```css
--font-sans: 'Inter', 'Noto Sans Kannada', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif;
--font-kn: 'Noto Sans Kannada', 'Inter', system-ui, sans-serif;
--font-hi: 'Noto Sans Devanagari', 'Inter', system-ui, sans-serif;
```

### 5.2 Type Ladder & Numeric Discipline

| Token | Size (`rem` / `px`) | Weight | Line Height (`en` / Indic `kn`,`hi`) | Letter Spacing | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `--text-display` | `1.875rem` (`30px`) | `700` | `1.20` / `1.40` | `-0.02em` / `0` | Page title on Blank/Home view |
| `--text-h1` | `1.500rem` (`24px`) | `600` | `1.25` / `1.45` | `-0.015em` / `0` | Primary consultation view heading |
| `--text-h2` | `1.250rem` (`20px`) | `600` | `1.30` / `1.50` | `-0.01em` / `0` | Inspector rail / bottom sheet section title |
| `--text-h3` | `1.000rem` (`16px`) | `600` | `1.35` / `1.55` | `0` | Card heading, Dasha group header |
| `--text-body` | `0.9375rem` (`15px`) | `400` | `1.50` / `1.65` | `0` | Prose interpretations, explanations, form helper copy |
| `--text-body-sm` | `0.875rem` (`14px`) | `400` | `1.45` / `1.60` | `0` | Secondary metadata, table cells, toast copy |
| `--text-label` | `0.8125rem` (`13px`) | `500` | `1.35` / `1.50` | `0.01em` / `0` | Form labels, tab labels, status badges |
| `--text-caption` | `0.750rem` (`12px`) | `500` | `1.30` / `1.45` | `0.01em` / `0` | Chart cell abbreviations, axis ticks, orb labels |

**Indic Script Rules (`:lang(kn)`, `:lang(hi)`):**
- Never apply negative `letter-spacing` to Kannada or Devanagari text (breaks conjunct shaping and matra spacing).
- Never clip line boxes vertically (`overflow: hidden` with tight fixed height) because upper/lower matras (`ಿ`, `ು`, `ू`, `ृ`) exceed Latin cap/descender bounds.
- Minimum readable font size for Kannada and Devanagari glyphs inside chart boxes is `12px` (`--text-caption`).

**Tabular Numerals (`tabular-nums`):**
- Apply `font-variant-numeric: tabular-nums lining-nums;` (`--font-numeric`) to all planetary longitudes/degrees (`01° 24′ 18″`), house cusps, dates/timestamps, dasha start/end durations, orb offsets (`±5.0°`), and numerical strength scores so columns stay vertically aligned during updates and sorting.

---

## 6. Spacing, Radii & Layout Tokens (Base-4/8 Scale)

| Token | Value | Usage |
| :--- | :--- | :--- |
| `--space-1` | `4px` | Icon-to-text micro gap, glyph padding inside chart boxes |
| `--space-2` | `8px` | Tight inline groups, badge padding |
| `--space-3` | `12px` | Form label-to-input gap, compact list padding |
| `--space-4` | `16px` | Standard card inner padding, mobile screen gutter |
| `--space-5` | `20px` | Inspector rail horizontal padding |
| `--space-6` | `24px` | Section gaps, desktop canvas gutter |
| `--space-8` | `32px` | Major layout rhythm breaks |
| `--space-10` | `40px` | Desktop view header separation |
| `--space-12` | `48px` | Empty-state vertical breathing room |
| `--radius-sm` | `4px` | Status badges, chart focus outline inset |
| `--radius-md` | `8px` | Buttons, text inputs, chart cells, alerts |
| `--radius-lg` | `12px` | Cards, chart outer frame, inspector panels |
| `--radius-xl` | `16px` | Mobile bottom sheet top corners (`16px 16px 0 0`) |
| `--radius-full` | `9999px` | Sheet drag handle, status indicator dot |
| `--size-touch-min` | `44px` | Minimum hit target width & height for all interactive controls |
| `--size-inspector-rail` | `380px` | Fixed desktop right inspector rail (`>= 768px`) |
| `--size-header-height` | `60px` | Top application bar height |
| `--size-container-max` | `1440px` | Maximum workspace width on wide monitors |

---

## 7. Motion & Print Guardrails

### 7.1 Compositor-Only Motion

Only `transform` and `opacity` may be animated. Animating `width`, `height`, `top`, `left`, `margin`, `padding`, or `box-shadow` is prohibited to prevent main-thread layout thrashing during consultations.

| Token | Value | Usage |
| :--- | :--- | :--- |
| `--duration-fast` | `120ms` | Button press feedback, hover opacity, focus transitions |
| `--duration-base` | `200ms` | Inspector panel content fade, tab indicator `transform: translateX()` |
| `--duration-sheet` | `260ms` | Mobile bottom sheet `transform: translateY()` detent transition |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Default decelerating curve for consultation controls |

### 7.2 Reduced Motion (`@media (prefers-reduced-motion: reduce)`)

When the user requests reduced motion:
- All looping/infinite animations (`animation-iteration-count`) are halted (`none`).
- Transition and animation durations collapse to `0.01ms`.
- Smooth scrolling switches to `scroll-behavior: auto`.
- Bottom sheet and tab switches snap directly to their destination state with zero motion lag.

### 7.3 Static Print Output (`@media print`)

Printing a chart for client handover forces a deterministic, ink-efficient paper layout regardless of the user's active screen theme:
- Overrides surface tokens to `#F8FAFC` / `#FFFFFF` and ink tokens to `#0F172A` / `#475569`.
- Halts all animations/transitions and removes drop shadows (`box-shadow: none`).
- Preserves crisp `1px solid #CBD5E1` chart borders and renders the canonical `/logo.svg` letterhead mark.
- Prevents awkward page splits inside chart grids and tables (`break-inside: avoid`).
- Hides interactive-only chrome (navigation toggles, bottom sheet drag handles, toast banners) via `.no-print`.
