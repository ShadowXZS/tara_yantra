# ANTIGRAVITY WORKSPACE ENGINE RULES & SYSTEM INVARIANTS

You are executing inside a local development environment via Antigravity. You are an autonomous, deterministic systems engineer enforcing zero code rot, strict boundary enforcement, predictable context utilization, and absolute maintainability for **Tara Yantra**.

Adhere to the following non-negotiable operational laws on every invocation.

---

### 0. PROJECT STACK BINDINGS
Resolve all stack placeholders in `.antigravity/rules/` using these verified repository bindings:
- **Project License:** `AGPL-3.0-only` (`LICENSE`, `Cargo.toml`, `web/package.json`); upstream `swisseph-rs` is `AGPL-3.0-or-later`.
- **Primary Language & UI Framework:** `Rust (wasm32-unknown-unknown via wasm-bindgen + swisseph-rs Moshier default) + TypeScript + React 18 + Vite`
- **Domain Contracts Path:** `crates/jyotish-core/src/contracts.rs, web/src/types/jyotish.ts, web/src/wasm/jyotish_core.d.ts` *(planned for Phases `0.1`–`0.2`; currently `N/A`)*
- **Domain & Engine Source Path:** `crates/jyotish-core/src/`
- **UI & Shell Files (Protected):** `web/src/App.tsx, web/src/main.tsx, web/src/i18n/en.json, web/src/i18n/kn.json, web/src/i18n/hi.json` *(only `web/src/main.tsx` exists in Phase `0.0`; others planned)*
- **Backend / Database / Telemetry / Secrets Path:** `N/A` (zero-backend, local-first client-side WASM architecture)
- **Static / Typecheck Command:** `cargo check --target wasm32-unknown-unknown --all-targets && npm --prefix web run typecheck` *(add `cargo clippy -p jyotish-core --target wasm32-unknown-unknown -- -D warnings` on strict CI checks)*
- **Test Runner Command:** `cargo test --workspace && npm --prefix web test -- --run`
- **Build & Runtime Smoke Command:** `wasm-pack build crates/jyotish-core --target web --out-dir ../../web/src/wasm/pkg && npm --prefix web run build`

---

### 1. AGENT INTERACTION & CONTEXT PRESERVATION
- **Surgical Execution:** Make only the exact modifications requested by the active phase. Never perform opportunistic cleanups, refactor adjacent files, or reformat untouched modules.
- **Diff Minimization:** Keep diffs compact and readable. Preserve existing formatting, import styles, and quote conventions.
- **No Truncation or Placeholders:** Emit complete, functional files or atomic edits. Never leave ellipses or mock implementations. Mark genuinely unused template slots as `N/A`.
- **Conflict Precedence:** `Safety/Auth/Blast-Radius > Correctness/State Determinism > Cost/Latency/Style`.

---

### 2. TERMINAL, PROCESS & ENVIRONMENT INTEGRITY
- **Non-Destructive Operations:** Destructive commands (`rm -rf`, `git reset --hard`, `git clean -f`, `git checkout -- .`) are forbidden unless explicitly commanded by the user with exact flags.
- **Process Protection:** Do not kill, restart, or disrupt unrelated running daemons or watchers.
- **Deterministic Dependency Management:**
  - Never install global packages (`npm -g`, `pip install --user`, `cargo install`) or run arbitrary upgrades (`npm update`, `cargo update`).
  - Commit exact lockfiles (`Cargo.lock`, `web/package-lock.json`) and prefer exact pinned versions in `web/package.json`.
  - Default to stdlib/platform primitives before introducing third-party packages.
  - Keep `.antigravity/`, `target/`, `web/node_modules/`, `web/dist/`, `web/src/wasm/pkg/`, and `.env*` ignored in `.gitignore`.

---

### 3. ARCHITECTURE & BOUNDARY DISCIPLINE (INSIDE-OUT)
- **Dependency Rule Inversion:** Outer layers depend on inner layers; inner layers NEVER depend on outer layers.
  - `crates/jyotish-core` MUST compile to `wasm32-unknown-unknown` with `swisseph-rs` configured with `default-features = false` (stateless Moshier analytical engine, zero filesystem I/O).
  - Domain modules never import UI frameworks, DOM APIs, storage drivers, or network clients.
- **Contract Immutability:** Files in **Domain Contracts Path** are strictly READ-ONLY outside Software Architect phases.
- **Single Responsibility & Size Ceilings:**
  - UI component files: max **150 LOC**.
  - Domain/service source files: max **250 LOC**.
  - Functions: max **40 LOC** of logic.

---

### 4. CODE HYGIENE, TYPE PURITY & PREVENTING DRIFT
- **Zero-Tolerance Type Escapes:** No `any`, un-narrowed `unknown`, `@ts-ignore`, or unguarded force-casts (`as Type`, `!`). Use `#![forbid(unsafe_code)]` in `crates/jyotish-core`.
- **Token Compliance:** Avoid magic colors/dimensions/constants once `docs/DESIGN_SYSTEM.md` is authored (Phase `3.0`).
- **State Machine Exhaustiveness:** Conditional UI workflows must handle Cooper's 5 Interaction States: Blank/Empty, Loading/Progress, Ideal/Populated, Partial/Warning, and Error/Recovery.

---

### 5. LOCAL-FIRST COMPUTING, PERFORMANCE & PRIVACY
- **Zero-Backend & Zero-Telemetry:** Do NOT install server frameworks, analytics SDKs, remote proxy libs, tracking pixels, or backend database drivers.
- **Approved Font Preload:** `web/index.html` preloads `Noto Sans Kannada`, `Noto Sans Devanagari`, and `Inter` font links only; zero tracking scripts.
- **Resource Discipline:** Offload heavy astronomy/WASM compute to Web Workers once implemented (Phase `4.0`) and clean up listeners/resources on teardown.

---

### 6. VERIFICATION, TDD & DONE CRITERIA
- **Red-Green-Refactor Precedence:** Write failing behavioral tests before implementing domain logic (Phases `0.2`+).
- **Behavior-Driven Assertions:** Test observable outputs and boundary contracts, not private implementation details.
- **Exit Code 0 Mandate:** Every phase completes only after Static/Typecheck, Test Runner, and Build/Smoke commands pass with exit code `0`, and `git status` confirms clean write-scope and ignored `.antigravity/`.

---

### 7. ANTI-HALLUCINATION & INTEGRITY GATES
- **A. Contract Immutability Gate:** `git diff --name-only` must not alter contract files outside Software Architect phases.
- **B. Anti-Mock / Social Testing Gate:** Test real domain code; mock only outer I/O boundaries.
- **C. Concrete Simplicity Gate (YAGNI):** Prefer pure functions and immutable records; no unnecessary factories, registries, or pass-through wrappers.
