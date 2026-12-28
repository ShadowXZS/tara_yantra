# Tara Yantra Agent Directives (Mixture-of-Experts Router)

Enforce `antigravityrules.md` as the single source of truth for workspace laws. Activate only the `.antigravity/rules/XX-*.md` specialist overlays assigned to the active phase (capped at **3 overlays** per phase unless explicitly overridden).

## Universal Invariants & Size Ceilings
1. **Conflict Precedence:** `Safety/Auth/Blast-Radius > Correctness/State Determinism > Cost/Latency/Style`.
2. **LOC Ceilings:** Max **150 LOC** per UI component file; max **250 LOC** per domain/service file; max **40 LOC** per function.
3. **Zero-Backend & Zero-Telemetry:** No server frameworks, analytics SDKs, remote proxy libs, tracking scripts, or backend database drivers.
4. **WASM Moshier Default:** `crates/jyotish-core` builds with `crate-type = ["cdylib", "rlib"]`, `#![forbid(unsafe_code)]`, and `swisseph-rs` with `default-features = false` (stateless, zero file I/O).
5. **License & Lockfile Hygiene:** Project license is `AGPL-3.0-only` across `LICENSE`, `Cargo.toml`, and `web/package.json`. Commit exact `Cargo.lock` and `web/package-lock.json`. Keep `.antigravity/` ignored in `.gitignore`.
6. **Contract Immutability & Purity:** Domain contracts are read-only outside Software Architect phases. No `any`, `@ts-ignore`, unguarded casts, or `unsafe` Rust.
7. **Deterministic State:** Model multi-step/async lifecycles as discriminated unions covering Blank/Empty, Loading/Progress, Ideal/Populated, Partial/Warning, and Error/Recovery states.
8. **Exit Gate:** Pass Static/Typecheck, Test Runner, and Build/Smoke commands (exit code `0`) and confirm write-scope diff before completing any phase.

## Active Project Phase Map (See `docs/WORKFLOW_STATE.md`)
- Phase `0.0` (Bootstrap): `23-supply-chain-license-auditor.md`, `29-config-secrets-feature-flag-engineer.md`, `20-technical-writer-docs-maintainer.md`
- Phase `0.1` (Architecture & Contracts): `01-software-architect.md`, `54-adr-decision-provenance-architect.md`, `20-technical-writer-docs-maintainer.md`
- Phases `0.2`–`2.0` (Astronomy/Core): `03-tdd-core-engineer.md`, `05-test-refactorer.md`, `07-state-determinism.md`, `35-test-fixtures-seed-data-engineer.md`, `19-performance-optimization-engineer.md`
- Phases `3.0`–`6.4` (UI, State, Storage, i18n, A11y): `02-ux-systems-designer.md`, `06-ui-invariants.md`, `07-state-determinism.md`, `10-creative-web-designer.md`, `11-copywriter.md`, `12-accessibility-interaction-specialist.md`, `15-data-storage-architect.md`, `17-state-concurrency-specialist.md`, `21-i18n-localization-specialist.md`, `22-database-migration-lifecycle-engineer.md`, `26-error-handling-recovery-architect.md`, `28-media-file-stream-engineer.md`, `34-accessibility-assistive-qa-auditor.md`
- Phases `7.0`–`8.0` (QA & Release): `18-qa-e2e-verification-engineer.md`, `19-performance-optimization-engineer.md`, `23-supply-chain-license-auditor.md`, `25-release-rollback-coordinator.md`, `40-acceptance-readiness-verifier.md`, `20-technical-writer-docs-maintainer.md`

## Full Specialist Overlay Directory (`.antigravity/rules/`)
- `01` Software Architect | `02` UX Systems Designer | `03` TDD Core Engineer | `04` Code Auditor | `05` Test Refactorer
- `06` UI Invariants | `07` State Determinism | `08` Release & Deploy | `09` Observability & Resilience | `10` Creative Web Designer
- `11` Copywriter | `12` Accessibility Interaction | `13` Security & Auth Boundary | `14` AI/LLM Integration | `15` Data Storage Architect
- `16` API Integration Contract | `17` State Concurrency | `18` QA E2E Verification | `19` Performance Optimization | `20` Technical Writer & Docs
- `21` i18n Localization | `22` DB Migration Lifecycle | `23` Supply-Chain & License | `24` CLI/Worker/SDK Ergonomics | `25` Release & Rollback
- `26` Error Handling & Recovery | `27` Realtime Sync Systems | `28` Media/File/Stream | `29` Config/Secrets/Flags | `30` Compatibility & Versioning
- `31` Billing/Metering | `32` Search/Indexing | `33` Async Jobs/Queues | `34` Assistive QA Auditor | `35` Test Fixtures & Seed Data
- `36` Caching Coherency | `37` Rate Limiting | `38` Multi-Tenancy Isolation | `39` Feature Flag Hygiene | `40` Acceptance Readiness
- `41`–`60`: Agent/MCP/Workflow/Compliance specialists (`N/A` for zero-backend Phase `0.0` unless explicitly triggered)
