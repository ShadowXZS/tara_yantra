import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/motion.css";
import "./styles/kundaliDiagnostics.css";
import "./styles/print.css";
import { App } from "./App";
import {
  createConsultationStore,
  createInitialConsultationState,
  hydrateConsultationPreferences,
  type ConsultationStore,
} from "./state/consultationStore";
import { parseAndHydrateMagicLink } from "./storage/localPrefs";
import type { ChartInput, ChartOutput, DomainError } from "./types/contracts";
import initWasm, { compute_chart, ready } from "./wasm/pkg/jyotish_core";

const DEFAULT_BOOT_INPUT: ChartInput = {
  clientId: "primary",
  birthDateIso: "1992-05-14",
  birthTimeLocal: "06:30:00",
  timezoneOffsetMinutes: 330,
  latitudeDeg: 12.9716,
  longitudeDeg: 77.5946,
  placeLabel: "Bengaluru",
  birthTimeApproximate: false,
  ayanamsha: "Lahiri",
  nodeMode: "TrueNode",
  houseSystem: "Sripati",
  backend: "Moshier",
  language: "en",
};

function isChartOutput(value: unknown): value is ChartOutput {
  return typeof value === "object" && value !== null && "chartId" in value && "grahas" in value && Array.isArray(value.grahas);
}

function isDomainErrorCode(value: unknown): value is DomainError["code"] {
  return value === "InvalidInput" || value === "OutOfRangeDate" || value === "InvalidFamilyEdge"
    || value === "EphemerisUnavailable" || value === "SerializationError" || value === "InternalError";
}

function toDomainError(error: unknown): DomainError {
  if (typeof error === "object" && error !== null && "code" in error && "message" in error
    && isDomainErrorCode(error.code) && typeof error.message === "string") {
    return { code: error.code, message: error.message };
  }
  return { code: "InternalError", message: error instanceof Error ? error.message : "Could not calculate chart on this device." };
}

function runComputeChart(store: ConsultationStore, input: ChartInput): void {
  store.dispatch({ type: "CHART_START", progress: "Calculating planetary positions", startedAtMs: Date.now() });
  try {
    const raw: unknown = compute_chart(input);
    if (!isChartOutput(raw)) {
      throw new Error("Unexpected chart output returned from WASM engine.");
    }
    store.dispatch({ type: "CHART_SUCCESS", data: raw, completedAtMs: Date.now() });
  } catch (error) {
    store.dispatch({
      type: "CHART_FAILURE",
      error: toDomainError(error),
      recoveryHint: "Check birth date, time, and coordinates, then try again.",
      failedAtMs: Date.now(),
    });
  }
}

async function bootWasm(store: ConsultationStore): Promise<void> {
  store.dispatch({ type: "WASM_INIT_START", stage: "Loading local Moshier ephemeris" });
  try {
    await initWasm();
    const sentinel = ready();
    if (sentinel !== "tara-yantra-core-ready") {
      throw new Error("Unexpected WASM readiness sentinel.");
    }
    store.dispatch({
      type: "WASM_INIT_SUCCESS",
      runtime: { coreVersion: "0.1.0", activeBackend: "Moshier", loadedSe1Files: [] },
      completedAtMs: Date.now(),
    });
    const lang = store.getState().language;
    runComputeChart(store, { ...DEFAULT_BOOT_INPUT, language: lang });
  } catch (error) {
    store.dispatch({
      type: "WASM_INIT_FAILURE",
      error: toDomainError(error),
      recoveryHint: "Reload this page to retry local engine initialization.",
      failedAtMs: Date.now(),
    });
  }
}

parseAndHydrateMagicLink();
const store = createConsultationStore(createInitialConsultationState());
store.dispatch({ type: "HYDRATE_PREFS", prefs: hydrateConsultationPreferences() });
void bootWasm(store);

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error('Root mount element "#root" was not found.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App store={store} onComputeChart={(input) => runComputeChart(store, input)} />
  </StrictMode>,
);
