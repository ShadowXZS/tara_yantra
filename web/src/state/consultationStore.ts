/**
 * Headless deterministic consultation store & pure reducer.
 * Enforces discriminated-union lifecycles (zero competing booleans),
 * Kutumba `focusId`/`overlayIds` self-exclusion, and strict 5-role relation caps.
 */
import {
  IMMEDIATE_RELATIONS,
  type Ayanamsha, type ChartOutput, type DomainError, type EphemerisBackend,
  type FamilyImpactEdge, type GrahaId, type HouseSystem, type Language, type NodeMode,
} from "../types/contracts";
import type {
  AsyncState, ByokRequestState, ChartComputeState, EventBacktestState,
  FilePickerState, LifecycleWarning, MuhurtaScanState, WasmInitState, WasmRuntimeInfo,
} from "../types/state";
import type { ReduceMotionPreference } from "../types/storage";
import {
  getActiveLanguage, getClinicLetterhead, getMaskedByokConfig, getReduceMotionPreference,
  type ClinicLetterheadPrefs, type MaskedByokConfig, type StorageLike,
} from "../storage/localPrefs";
import {
  createInitialTimeTravelState, jumpToBoundary, setCursorDate, setPlayback, setStepUnit,
  stepTimeTravel, tickTimeTravel, type BoundaryEvent, type PlaybackStatus,
  type TimeStepUnit, type TimeTravelState, type TransitBoundaryKind,
} from "./timeTravel";

export type InspectorTab = "summary" | "planets" | "dasha" | "transits";
export type WorkspaceView = "consultation" | "library" | "settings";
export type SheetDetent = "peek" | "half" | "full";

export interface ConsultationState {
  readonly wasm: WasmInitState;
  readonly chart: ChartComputeState;
  readonly muhurta: MuhurtaScanState;
  readonly backtest: EventBacktestState;
  readonly filePicker: FilePickerState;
  readonly byok: ByokRequestState;
  readonly language: Language;
  readonly reduceMotion: ReduceMotionPreference;
  readonly activeView: WorkspaceView;
  readonly activeInspectorTab: InspectorTab;
  readonly sheetDetent: SheetDetent;
  readonly selectedHouseNumber: number | null;
  readonly selectedGraha: GrahaId | null;
  readonly focusId: string | null;
  readonly overlayIds: readonly string[];
  readonly familyEdges: readonly FamilyImpactEdge[];
  readonly timeTravel: TimeTravelState;
  readonly boundaryEvents: readonly BoundaryEvent[];
  readonly activeAyanamsha: Ayanamsha;
  readonly activeNodeMode: NodeMode;
  readonly activeHouseSystem: HouseSystem;
  readonly activeBackend: EphemerisBackend;
  readonly clinicLetterhead?: ClinicLetterheadPrefs;
  readonly byokMasked?: MaskedByokConfig;
}

export type ConsultationAction =
  | { readonly type: "WASM_INIT_START"; readonly stage: string }
  | { readonly type: "WASM_INIT_SUCCESS"; readonly runtime: WasmRuntimeInfo; readonly completedAtMs: number }
  | { readonly type: "WASM_INIT_FAILURE"; readonly error: DomainError; readonly recoveryHint: string; readonly failedAtMs: number }
  | { readonly type: "CHART_START"; readonly progress: string; readonly startedAtMs: number }
  | { readonly type: "CHART_SUCCESS"; readonly data: ChartOutput; readonly warning?: LifecycleWarning; readonly completedAtMs: number }
  | { readonly type: "CHART_FAILURE"; readonly error: DomainError; readonly recoveryHint: string; readonly failedAtMs: number }
  | { readonly type: "CHART_RESET" }
  | { readonly type: "SET_LANGUAGE"; readonly language: Language }
  | { readonly type: "SET_REDUCE_MOTION"; readonly reduceMotion: ReduceMotionPreference }
  | { readonly type: "SET_VIEW"; readonly activeView: WorkspaceView }
  | { readonly type: "SET_INSPECTOR_TAB"; readonly tab: InspectorTab }
  | { readonly type: "SET_SHEET_DETENT"; readonly detent: SheetDetent }
  | { readonly type: "SELECT_HOUSE"; readonly houseNumber: number | null }
  | { readonly type: "SELECT_GRAHA"; readonly graha: GrahaId | null }
  | { readonly type: "SET_FOCUS"; readonly clientId: string | null }
  | { readonly type: "ADD_OVERLAY"; readonly clientId: string }
  | { readonly type: "REMOVE_OVERLAY"; readonly clientId: string }
  | { readonly type: "CLEAR_OVERLAYS" }
  | { readonly type: "SET_FAMILY_EDGES"; readonly edges: readonly FamilyImpactEdge[] }
  | { readonly type: "SET_BOUNDARY_EVENTS"; readonly events: readonly BoundaryEvent[] }
  | { readonly type: "TIME_SET_CURSOR"; readonly dateIso: string }
  | { readonly type: "TIME_SET_UNIT"; readonly stepUnit: TimeStepUnit }
  | { readonly type: "TIME_SET_PLAYBACK"; readonly playback: PlaybackStatus }
  | { readonly type: "TIME_STEP"; readonly delta: number; readonly unitOverride?: TimeStepUnit }
  | { readonly type: "TIME_TICK" }
  | { readonly type: "TIME_JUMP_BOUNDARY"; readonly kind: TransitBoundaryKind; readonly direction?: 1 | -1 }
  | { readonly type: "HYDRATE_PREFS"; readonly prefs: HydratedPreferences };

export interface HydratedPreferences {
  readonly language: Language;
  readonly reduceMotion: ReduceMotionPreference;
  readonly clinicLetterhead: ClinicLetterheadPrefs;
  readonly byokMasked: MaskedByokConfig;
}

const IDLE_STATE = { status: "IDLE" } as const;

export function hydrateConsultationPreferences(storage?: StorageLike | null): HydratedPreferences {
  return {
    language: getActiveLanguage(storage),
    reduceMotion: getReduceMotionPreference(storage),
    clinicLetterhead: getClinicLetterhead(storage),
    byokMasked: getMaskedByokConfig(storage),
  };
}

export function createInitialConsultationState(cursorDateIso?: string): ConsultationState {
  return {
    wasm: IDLE_STATE, chart: IDLE_STATE, muhurta: IDLE_STATE,
    backtest: IDLE_STATE, filePicker: IDLE_STATE, byok: IDLE_STATE,
    language: "en", reduceMotion: "system",
    activeView: "consultation", activeInspectorTab: "summary", sheetDetent: "peek",
    selectedHouseNumber: null, selectedGraha: null,
    focusId: null, overlayIds: [], familyEdges: [],
    timeTravel: createInitialTimeTravelState(cursorDateIso), boundaryEvents: [],
    activeAyanamsha: "Lahiri", activeNodeMode: "MeanNode",
    activeHouseSystem: "WholeSign", activeBackend: "Moshier",
  };
}

function transitionAsync<TData, TError, TProgress>(
  current: AsyncState<TData, TError, TProgress>,
  next: AsyncState<TData, TError, TProgress>,
): AsyncState<TData, TError, TProgress> {
  if (next.status === "IDLE") return next;
  if (next.status === "INITIALIZING") return current.status === "PROCESSING" ? current : next;
  if (next.status === "PROCESSING") return next;
  return current.status === "INITIALIZING" || current.status === "PROCESSING" ? next : current;
}

function sanitizeOverlays(focusId: string | null, overlayIds: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const id of overlayIds) {
    if (id.length === 0 || id === focusId || seen.has(id)) continue;
    seen.add(id);
    clean.push(id);
  }
  return clean;
}

function filterValidFamilyEdges(edges: readonly FamilyImpactEdge[]): readonly FamilyImpactEdge[] {
  return edges.filter(
    (edge) =>
      edge.edgeId.length > 0 &&
      edge.fromId.length > 0 &&
      edge.toId.length > 0 &&
      edge.fromId !== edge.toId &&
      IMMEDIATE_RELATIONS.some((rel) => rel === edge.relation),
  );
}

function reduceLifecycle(state: ConsultationState, action: ConsultationAction): ConsultationState | null {
  switch (action.type) {
    case "WASM_INIT_START":
      return { ...state, wasm: transitionAsync(state.wasm, { status: "INITIALIZING", stage: action.stage }) };
    case "WASM_INIT_SUCCESS":
      return { ...state, wasm: transitionAsync(state.wasm, { status: "SUCCESS", data: action.runtime, completedAtMs: action.completedAtMs }) };
    case "WASM_INIT_FAILURE":
      return { ...state, wasm: transitionAsync(state.wasm, { status: "FAILURE", error: action.error, recoveryHint: action.recoveryHint, failedAtMs: action.failedAtMs }) };
    case "CHART_START":
      return { ...state, chart: transitionAsync(state.chart, { status: "PROCESSING", progress: action.progress, startedAtMs: action.startedAtMs }) };
    case "CHART_SUCCESS":
      return { ...state, chart: transitionAsync(state.chart, { status: "SUCCESS", data: action.data, ...(action.warning !== undefined ? { warning: action.warning } : {}), completedAtMs: action.completedAtMs }) };
    case "CHART_FAILURE":
      return { ...state, chart: transitionAsync(state.chart, { status: "FAILURE", error: action.error, recoveryHint: action.recoveryHint, failedAtMs: action.failedAtMs }) };
    case "CHART_RESET":
      return { ...state, chart: IDLE_STATE };
    default:
      return null;
  }
}

function reduceSelection(state: ConsultationState, action: ConsultationAction): ConsultationState | null {
  switch (action.type) {
    case "SET_LANGUAGE": return { ...state, language: action.language };
    case "SET_REDUCE_MOTION": return { ...state, reduceMotion: action.reduceMotion };
    case "SET_VIEW": return { ...state, activeView: action.activeView };
    case "SET_INSPECTOR_TAB": return { ...state, activeInspectorTab: action.tab };
    case "SET_SHEET_DETENT": return { ...state, sheetDetent: action.detent };
    case "SELECT_HOUSE":
      return { ...state, selectedHouseNumber: action.houseNumber !== null && action.houseNumber >= 1 && action.houseNumber <= 12 ? action.houseNumber : null };
    case "SELECT_GRAHA": return { ...state, selectedGraha: action.graha };
    case "SET_FOCUS": return { ...state, focusId: action.clientId, overlayIds: sanitizeOverlays(action.clientId, state.overlayIds) };
    case "ADD_OVERLAY": return { ...state, overlayIds: sanitizeOverlays(state.focusId, [...state.overlayIds, action.clientId]) };
    case "REMOVE_OVERLAY": return { ...state, overlayIds: state.overlayIds.filter((id) => id !== action.clientId) };
    case "CLEAR_OVERLAYS": return { ...state, overlayIds: [] };
    case "SET_FAMILY_EDGES": return { ...state, familyEdges: filterValidFamilyEdges(action.edges) };
    case "HYDRATE_PREFS":
      return { ...state, language: action.prefs.language, reduceMotion: action.prefs.reduceMotion, clinicLetterhead: action.prefs.clinicLetterhead, byokMasked: action.prefs.byokMasked };
    default: return null;
  }
}

function reduceTime(state: ConsultationState, action: ConsultationAction): ConsultationState {
  switch (action.type) {
    case "SET_BOUNDARY_EVENTS": return { ...state, boundaryEvents: action.events };
    case "TIME_SET_CURSOR": return { ...state, timeTravel: setCursorDate(state.timeTravel, action.dateIso) };
    case "TIME_SET_UNIT": return { ...state, timeTravel: setStepUnit(state.timeTravel, action.stepUnit) };
    case "TIME_SET_PLAYBACK": return { ...state, timeTravel: setPlayback(state.timeTravel, action.playback) };
    case "TIME_STEP": return { ...state, timeTravel: stepTimeTravel(state.timeTravel, action.delta, action.unitOverride) };
    case "TIME_TICK": return { ...state, timeTravel: tickTimeTravel(state.timeTravel) };
    case "TIME_JUMP_BOUNDARY": return { ...state, timeTravel: jumpToBoundary(state.timeTravel, action.kind, state.boundaryEvents, action.direction ?? 1) };
    default: return state;
  }
}

export function consultationReducer(state: ConsultationState, action: ConsultationAction): ConsultationState {
  return reduceLifecycle(state, action) ?? reduceSelection(state, action) ?? reduceTime(state, action);
}

export interface ConsultationStore {
  getState(): ConsultationState;
  dispatch(action: ConsultationAction): void;
  subscribe(listener: () => void): () => void;
}

export function createConsultationStore(initialState: ConsultationState = createInitialConsultationState()): ConsultationStore {
  let current = initialState;
  const listeners = new Set<() => void>();
  return {
    getState: () => current,
    dispatch(action: ConsultationAction): void {
      const next = consultationReducer(current, action);
      if (next === current) return;
      current = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
