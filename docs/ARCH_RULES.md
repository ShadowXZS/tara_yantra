# Tara Yantra Architecture Rules

> Canonical architectural boundaries, dependency direction, zero-backend privacy invariants, WASM serialization rules, and module size ceilings.
>
> Companion governance: [antigravityrules.md](file:///media/shadowz/Data/AI%20Forge/AI%20Workshop/tara_yantra/antigravityrules.md) & [Agents.md](file:///media/shadowz/Data/AI%20Forge/AI%20Workshop/tara_yantra/Agents.md)
> Companion contracts: [contracts.rs](file:///media/shadowz/Data/AI%20Forge/AI%20Workshop/tara_yantra/crates/jyotish-core/src/contracts.rs), [contracts.ts](file:///media/shadowz/Data/AI%20Forge/AI%20Workshop/tara_yantra/web/src/types/contracts.ts), [state.ts](file:///media/shadowz/Data/AI%20Forge/AI%20Workshop/tara_yantra/web/src/types/state.ts), [storage.ts](file:///media/shadowz/Data/AI%20Forge/AI%20Workshop/tara_yantra/web/src/types/storage.ts)
> Upstream spec status: `PROJECT_SPEC.md` is `N/A` in this repository state; reconcile if added later.

---

## 1. Bounded Contexts & Module Map

Tara Yantra uses a two-runtime, local-first topology: a stateless Rust/WASM computation core and a React/TypeScript browser shell.

| Bounded Context | Path | Responsibility | Permitted Dependencies |
| :--- | :--- | :--- | :--- |
| **Domain Contracts (Rust)** | `crates/jyotish-core/src/contracts.rs` | Canonical immutable value objects, enums, calculation inputs/outputs, and typed domain errors. | `serde` only. Zero I/O, zero `wasm-bindgen`, zero `swisseph-rs`. |
| **Ephemeris & Jyotish Core (Rust)** | `crates/jyotish-core/src/` *(Phases `1.1`+)* | Stateless Moshier / in-memory `.se1` ephemeris wrappers, Rashi/Bhava/Varga, Dasha, Muhurta, Back-Tester, and Remedy Guardrail classification. | `contracts`, `swisseph-rs` (`default-features = false`). Zero filesystem, network, clock, or DOM I/O. |
| **WASM Boundary Adapter (Rust)** | `crates/jyotish-core/src/lib.rs` | Thin `#[wasm_bindgen]` entrypoints converting JS values via `serde-wasm-bindgen` into typed contracts and returning structured `Result` payloads. | `contracts`, core modules, `wasm-bindgen`, `serde-wasm-bindgen`. |
| **Domain Contracts (TS)** | `web/src/types/contracts.ts` | Exact TypeScript mirror of `crates/jyotish-core/src/contracts.ts` (1:1 `camelCase` field parity). | Pure TypeScript types only. Zero React, DOM, or network imports. |
| **State Machines (TS)** | `web/src/types/state.ts` | Discriminated-union lifecycle models (`IDLE \| INITIALIZING \| PROCESSING \| SUCCESS \| FAILURE`) and typed worker message envelopes. | `./contracts` only. Zero React, DOM, or network imports. |
| **Storage Schemas (TS)** | `web/src/types/storage.ts` | Typed `localStorage` keys/values and IndexedDB Client Vault store/index specifications (`clients`, `familyLinks`, `consultationSnapshots`, `remedyNotes`). | `./contracts` only. Zero runtime storage drivers or network imports. |
| **Worker & Persistence Adapters (TS)** | `web/src/workers/`, `web/src/storage/` *(planned)* | Off-main-thread WASM execution, IndexedDB transactions, local export/import, and optional BYOK client fetch. | `types/*`, generated `web/src/wasm/pkg` (worker only), browser APIs. |
| **UI & Design Shell (React/TS)** | `web/src/components/`, `web/src/views/`, `web/src/styles/` *(planned)* | Headless presentation of chart grids, inspector rail/sheet, timelines, and settings using `tokens.css` variables. | `types/*`, `i18n/*`, state hooks. Never imports `swisseph`, WASM internals, or raw IndexedDB transactions directly. |

---

## 2. Dependency Direction (Inside-Out Rule)

```text
  [ UI / Views (React + tokens.css) ]
                 |
                 v
  [ Headless State / Hooks / Worker Client ]  <--->  [ Storage Adapter (IndexedDB / localStorage) ]
                 |                                              |
                 v (typed postMessage)                          v
  [ Web Worker ] -> [ wasm-bindgen Adapter (lib.rs) ]    [ types/storage.ts ]
                               |                                |
                               v                                v
                  [ jyotish-core Domain ]  --->  [ contracts.rs <-> types/contracts.ts ]
```

**Hard Dependency Laws:**
1. Inner layers never import outer layers. `contracts.rs` sits at the center of the Rust graph and depends exclusively on `serde`.
2. `web/src/types/*` contains pure type declarations and immutable string-key constants only—zero React, DOM, Web Worker, IndexedDB, or `fetch` imports.
3. Heavy astronomy and WASM compute run inside a Web Worker (Phase `4.0`+) rather than directly inside React render functions or event handlers.
4. Generated bindings (`web/src/wasm/pkg/`) stay ignored by Git and are imported only by the worker adapter boundary.

---

## 3. Zero-Backend, Privacy & Security Invariants

1. **Zero Backend & Zero Telemetry:** No server frameworks, analytics SDKs, remote proxy libraries, tracking pixels, or cloud database drivers are permitted.
2. **Local-First Persistence:** Client records, family links, consultation snapshots, and remedy notes reside strictly in browser IndexedDB (`TaraYantraVault`). Users can export or erase all local records cleanly.
3. **Stateless Ephemeris Default:** `swisseph-rs` MUST remain configured with `default-features = false` (Moshier analytical ephemeris). Optional `.se1` ephemeris files loaded by the user (`EphemerisBackend::Se1Memory`) operate strictly from user-selected in-memory buffers with zero server fetch or filesystem I/O.
4. **Optional BYOK Isolation:** Optional Bring-Your-Own-Key (`byokConfig`) settings live in `localStorage` without logging, telemetry, or export into consultation snapshots. Keys are never bundled into build artifacts or committed to Git.
5. **Unsafe Code & Type Escape Ban:** `crates/jyotish-core` enforces `#![forbid(unsafe_code)]`. TypeScript enforces `strict`, `noUncheckedIndexedAccess`, and `exactOptionalPropertyTypes` with zero `any`, `@ts-ignore`, or unguarded force-casts.

---

## 4. WASM & Serialization Boundary Rules

1. **Wire Case Convention:** All Rust structs in `contracts.rs` apply `#[serde(rename_all = "camelCase")]`. PascalCase enums (`ImmediateRelation`, `Ayanamsha`, `NodeMode`, `HouseSystem`, `EphemerisBackend`, `VargaId`, `RemedyGuardrailClass`, `GrahaId`) serialize with exact variant names. `Language` uses `#[serde(rename_all = "lowercase")]` to emit `"en" | "kn" | "hi"`.
2. **Optional Fields:** Rust `Option<T>` fields use `#[serde(skip_serializing_if = "Option::is_none")]`, paired with `field?: T` in TypeScript for strict compatibility with `exactOptionalPropertyTypes: true`.
3. **Contract Parity:** Every addition, rename, or removal in `contracts.rs` MUST be mirrored in `web/src/types/contracts.ts` in the same Software Architect change. Contract files are strictly read-only outside Software Architect phases.
4. **Domain Invariants Enforced Across the Boundary:**
   - `ImmediateRelation` is strictly capped to 5 variants: `Father | Mother | Son | Daughter | Wife`. Step/alternate roles use optional `alternateNote?: string`.
   - `FamilyImpactEdge` requires `fromId !== toId` (no self-referential edges).
   - `NodeMotionFlag.isDirect` equals `speedDegPerDay > 0`.
   - `ChartInput.timezoneOffsetMinutes` is signed minutes east of UTC (e.g., IST `+05:30` = `330`).
5. **Structured Error Taxonomy:** Cross-boundary failures return `DomainError` (`code`, `message`, optional `field`) rather than panicked strings or untyped exceptions.

---

## 5. Deterministic State Machine Laws

1. **No Competing Booleans:** Lifecycle flags such as `isLoading`, `isError`, `isReady`, `isSuccess`, or `hasFailed` are prohibited.
2. **Single Discriminated Union:** Every async, worker, or compute lifecycle (`WasmInitState`, `ChartComputeState`, `MuhurtaScanState`, `EventBacktestState`, `FilePickerState`, `ByokRequestState`) is modeled as a discriminated union keyed by `status`: `IDLE | INITIALIZING | PROCESSING | SUCCESS | FAILURE`.
3. **Cooper's 5 UI States Mapping:**
   - Blank/Empty -> `IDLE`
   - Loading/Progress -> `INITIALIZING` | `PROCESSING`
   - Ideal/Populated -> `SUCCESS` (with `warning` omitted)
   - Partial/Warning -> `SUCCESS` (with typed `warning` present)
   - Error/Recovery -> `FAILURE` (with structured `DomainError` / `StorageOrIoError` and recovery hint)

---

## 6. Module Size & Hygiene Budgets

| Category | Ceiling | Enforcement Note |
| :--- | :--- | :--- |
| UI component file | `<= 150 LOC` | Single responsibility; keep math and storage out of components. |
| Domain / service file | `<= 250 LOC` | Split cleanly by cohesive concern before crossing ceiling. |
| Function / reducer | `<= 40 LOC` | Prefer pure functions and exhaustive `switch`/`match`. |
| License | `AGPL-3.0-only` | Must match `LICENSE`, `Cargo.toml`, and `web/package.json`. |
| Ignored paths | `.antigravity/`, `target/`, `web/node_modules/`, `web/dist/`, `web/src/wasm/pkg/`, `.env*` | Keep lockfiles (`Cargo.lock`, `web/package-lock.json`) tracked. |

---

## 7. Deferred Scope (`N/A` in Contract Phase)

- Ephemeris math, ayanamsha formulas, Dasha, Varga, Muhurta, Back-Tester, and matching engines: deferred to core phases.
- IndexedDB transaction drivers, schema migrations, and JSON backup import/export runtime: deferred to storage phases.
- Web Worker runtime bridge and React UI components: deferred to worker/UI phases.
- Server APIs, authentication, telemetry, and `.env` secrets: `N/A` (zero-backend architecture).
