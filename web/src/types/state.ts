/**
 * Deterministic discriminated-union state machines for all async, worker, and compute lifecycles.
 *
 * Invariants:
 * - Zero competing boolean flags (never use `isLoading`, `isError`, `isReady`, `isSuccess`).
 * - Zero React, DOM, storage, or network imports.
 * - Maps directly to Cooper's 5 UI states:
 *   Blank/Empty -> `IDLE`
 *   Loading/Progress -> `INITIALIZING | PROCESSING`
 *   Ideal/Populated -> `SUCCESS` (no `warning`)
 *   Partial/Warning -> `SUCCESS` (with `warning` populated)
 *   Error/Recovery -> `FAILURE` (with structured `error`)
 */

import type {
  ChartInput,
  ChartOutput,
  DomainError,
  EphemerisBackend,
  Language,
} from "./contracts";

export type LifecycleStatus =
  | "IDLE"
  | "INITIALIZING"
  | "PROCESSING"
  | "SUCCESS"
  | "FAILURE";

/** Typed warning attached to partial-success states (e.g., approximate birth time). */
export interface LifecycleWarning {
  readonly code: string;
  readonly message: string;
}

/** Generic 5-state discriminated union template. */
export type AsyncState<TData, TError = DomainError, TProgress = string> =
  | { readonly status: "IDLE" }
  | { readonly status: "INITIALIZING"; readonly stage: string }
  | {
      readonly status: "PROCESSING";
      readonly progress?: TProgress;
      readonly startedAtMs: number;
    }
  | {
      readonly status: "SUCCESS";
      readonly data: TData;
      readonly warning?: LifecycleWarning;
      readonly completedAtMs: number;
    }
  | {
      readonly status: "FAILURE";
      readonly error: TError;
      readonly recoveryHint: string;
      readonly failedAtMs: number;
    };

/** Metadata published when the Rust/WASM worker completes initialization. */
export interface WasmRuntimeInfo {
  readonly coreVersion: string;
  readonly activeBackend: EphemerisBackend;
  readonly loadedSe1Files: readonly string[];
}

/** 1. WASM core initialization lifecycle. */
export type WasmInitState = AsyncState<WasmRuntimeInfo, DomainError, string>;

/** 2. Natal/divisional chart computation lifecycle. */
export type ChartComputeState = AsyncState<ChartOutput, DomainError, string>;

/** Summary window emitted by Muhurta scanning (implementation deferred to Phases 1.1+). */
export interface MuhurtaWindow {
  readonly startIso: string;
  readonly endIso: string;
  readonly scoreLabel: string;
  readonly notes: readonly string[];
}

export interface MuhurtaScanResult {
  readonly windows: readonly MuhurtaWindow[];
  readonly scannedHours: number;
}

/** 3. Muhurta scan lifecycle. */
export type MuhurtaScanState = AsyncState<
  MuhurtaScanResult,
  DomainError,
  number
>;

/** Single historical event correlation entry for the Event Back-Tester. */
export interface BacktestEventMatch {
  readonly eventId: string;
  readonly eventDateIso: string;
  readonly label: string;
  readonly activePeriodLabel: string;
  readonly alignmentNote: string;
}

export interface EventBacktestResult {
  readonly chartId: string;
  readonly matches: readonly BacktestEventMatch[];
}

/** 4. Event Back-Tester lifecycle. */
export type EventBacktestState = AsyncState<
  EventBacktestResult,
  DomainError,
  number
>;

/** Non-PII metadata describing a user-selected local file (`.se1` or JSON backup). */
export interface SelectedFilePayload {
  readonly fileName: string;
  readonly byteLength: number;
  readonly mimeType: string;
  readonly kind: "Se1Ephemeris" | "VaultBackupJson";
}

export interface FilePickerError {
  readonly code: "UserCancelled" | "UnsupportedFormat" | "FileTooLarge" | "ReadFailed";
  readonly message: string;
}

/** 5. Local file picker lifecycle (`.se1` memory buffer or backup import). */
export type FilePickerState = AsyncState<
  SelectedFilePayload,
  FilePickerError,
  number
>;

/** Result payload for optional user-initiated BYOK explanation requests. */
export interface ByokResponsePayload {
  readonly requestId: string;
  readonly language: Language;
  readonly modelId: string;
  readonly content: string;
  readonly receivedAtIso: string;
}

export interface ByokError {
  readonly code: "NotConfigured" | "AuthRejected" | "RateLimited" | "NetworkFailed" | "Aborted";
  readonly message: string;
}

/** 6. Optional Bring-Your-Own-Key (BYOK) request lifecycle. */
export type ByokRequestState = AsyncState<
  ByokResponsePayload,
  ByokError,
  string
>;

/** Typed Web Worker request envelope (UI -> Worker). */
export type WorkerRequest =
  | { readonly requestId: string; readonly kind: "INIT_WASM"; readonly backend: EphemerisBackend }
  | { readonly requestId: string; readonly kind: "COMPUTE_CHART"; readonly input: ChartInput }
  | { readonly requestId: string; readonly kind: "CANCEL"; readonly targetRequestId: string };

/** Typed Web Worker response envelope (Worker -> UI). */
export type WorkerResponse =
  | { readonly requestId: string; readonly kind: "INIT_OK"; readonly runtime: WasmRuntimeInfo }
  | { readonly requestId: string; readonly kind: "COMPUTE_OK"; readonly output: ChartOutput; readonly warning?: LifecycleWarning }
  | { readonly requestId: string; readonly kind: "PROGRESS"; readonly stage: string }
  | { readonly requestId: string; readonly kind: "FAILED"; readonly error: DomainError; readonly recoveryHint: string };
