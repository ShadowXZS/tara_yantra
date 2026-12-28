import { useEffect, useState, type FormEvent } from "react";
import { ConsultationChrome } from "./components/ConsultationChrome";
import { HouseInspector } from "./components/HouseInspector";
import { NorthIndianChart } from "./components/NorthIndianChart";
import { SouthIndianChart } from "./components/SouthIndianChart";
import { translate } from "./i18n/i18n";
import { PRINT_PRESETS, PrintReportSheet, type PrintPresetId } from "./print/PrintReportSheet";
import { ShareActions } from "./print/ShareActions";
import {
  consultationReducer, createInitialConsultationState, type ConsultationAction,
  type ConsultationState, type ConsultationStore, type WorkspaceView,
} from "./state/consultationStore";
import { clearByokConfig, getClinicLetterhead, saveActiveLanguage, saveByokConfig, type StorageLike } from "./storage/localPrefs";
import { openTaraYantraJson, saveTaraYantraJson } from "./storage/fileExplorer";
import type { ChartInput, Language } from "./types/contracts";
import { MilanAndMuhurtaBench, type MuhurtaEvent } from "./workbenches/MilanAndMuhurtaBench";
import { NumerologyAndKutumbaBench } from "./workbenches/NumerologyAndKutumbaBench";
import { PrashnaAndRectifyBench, type HoraryScheme, type RemedyActionKind, type SignificatorFilterMode } from "./workbenches/PrashnaAndRectifyBench";
import { VaultAndByokPanel } from "./workbenches/VaultAndByokPanel";

export interface AppProps {
  readonly store?: ConsultationStore; readonly initialState?: ConsultationState;
  readonly storage?: StorageLike | null; readonly viewportMode?: "desktop" | "mobile";
  readonly baseUrl?: string; readonly onComputeChart?: (input: ChartInput) => void;
}
const VIEWS: readonly WorkspaceView[] = ["consultation", "library", "settings"];
const NUDGE_DELTA = { MinusOneMinute: -60, MinusFiveSeconds: -5, PlusFiveSeconds: 5, PlusOneMinute: 60 } as const;
const DEFAULT_INPUT: ChartInput = {
  clientId: "primary", birthDateIso: "1992-05-14", birthTimeLocal: "06:30:00",
  timezoneOffsetMinutes: 330, latitudeDeg: 12.9716, longitudeDeg: 77.5946,
  placeLabel: "Bengaluru", birthTimeApproximate: false, ayanamsha: "Lahiri",
  nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier", language: "en",
};
const APP_CSS = `.ty-shell{min-height:100dvh;background:var(--color-surface-base);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-nav{display:flex;flex-wrap:wrap;gap:var(--space-2);padding:var(--space-2) var(--space-4);border-bottom:1px solid var(--color-border-subtle);background:var(--color-surface-muted)}.ty-btn,.ty-sel,.ty-inp{border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-label);cursor:pointer}.ty-btn[aria-current="page"],.ty-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-wrap{max-width:var(--size-container-max);margin:0 auto;padding:var(--space-4);display:grid;gap:var(--space-4)}.ty-col{display:grid;gap:var(--space-4)}@media (min-width:768px){.ty-grid{display:grid;grid-template-columns:minmax(0,1fr) var(--size-inspector-rail);gap:var(--space-4);align-items:start}}.ty-charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:var(--space-4);justify-items:center}.ty-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);margin:0}.ty-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-err{border-color:var(--color-error-text);color:var(--color-error-text)}`;

function useViewportMode(override?: "desktop" | "mobile"): "desktop" | "mobile" {
  const [mode, setMode] = useState<"desktop" | "mobile">(override ?? "desktop");
  useEffect(() => {
    if (override || typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = (): void => setMode(mq.matches ? "mobile" : "desktop");
    sync(); mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [override]);
  return override ?? mode;
}
function BirthFormBar(p: { readonly lang: Language; readonly onSubmit: (input: ChartInput) => void }) {
  const [dateIso, setDateIso] = useState(DEFAULT_INPUT.birthDateIso);
  const [timeLocal, setTimeLocal] = useState(DEFAULT_INPUT.birthTimeLocal);
  const [place, setPlace] = useState(DEFAULT_INPUT.placeLabel);
  const onSubmit = (e: FormEvent<HTMLFormElement>): void => { e.preventDefault(); p.onSubmit({ ...DEFAULT_INPUT, birthDateIso: dateIso, birthTimeLocal: timeLocal, placeLabel: place, language: p.lang }); };
  return (
    <form className="ty-card no-print" onSubmit={onSubmit} aria-label="Birth details"><div className="ty-row">
      <input className="ty-touch-target ty-inp ty-numeric" type="date" aria-label="Birth date" value={dateIso} onChange={(e) => setDateIso(e.target.value)} />
      <input className="ty-touch-target ty-inp ty-numeric" type="time" step="1" aria-label="Birth time" value={timeLocal} onChange={(e) => setTimeLocal(e.target.value)} />
      <input className="ty-touch-target ty-inp" type="text" aria-label="Birth place" value={place} onChange={(e) => setPlace(e.target.value)} />
      <button type="submit" className="ty-touch-target ty-btn">{translate("actions.enterBirthDetails", p.lang)}</button>
    </div></form>
  );
}
function ChartStatusBanner(p: { readonly state: ConsultationState }) {
  const { chart, wasm, language } = p.state;
  if (wasm.status === "FAILURE") return <p className="ty-card ty-err" role="alert">{wasm.error.message} {wasm.recoveryHint}</p>;
  if (chart.status === "FAILURE") return <p className="ty-card ty-err" role="alert">{chart.error.message} {chart.recoveryHint}</p>;
  if (chart.status === "IDLE") return <p className="ty-card" role="status" aria-live="polite">{translate("states.consultation.idle", language)}</p>;
  if (chart.status === "PROCESSING" || chart.status === "INITIALIZING" || wasm.status === "INITIALIZING") return <p className="ty-card" role="status" aria-live="polite">{translate("states.consultation.loading", language)}</p>;
  return chart.warning ? <p className="ty-card ty-warn" role="status" aria-live="polite">{chart.warning.message}</p> : null;
}

function WorkbenchesPane(p: { readonly state: ConsultationState; readonly dispatch: (a: ConsultationAction) => void }) {
  const [event, setEvent] = useState<MuhurtaEvent>("GrihaPravesh");
  const [riktaPolicy, setRiktaPolicy] = useState<"filtered" | "allowed">("filtered");
  const [scheme, setScheme] = useState<HoraryScheme>("Kp249");
  const [seed, setSeed] = useState(108);
  const [queryHouse, setQueryHouse] = useState(7);
  const [filter, setFilter] = useState<SignificatorFilterMode>("all");
  const [offsetSec, setOffsetSec] = useState(0);
  const [remedy, setRemedy] = useState<RemedyActionKind>("Daana");
  return (
    <div className="ty-col">
      <MilanAndMuhurtaBench pair={null} batchRankings={[]} muhurtaEvent={event} allowRikta={riktaPolicy === "allowed"} slots={[]} metrics={null} markers={[]} onEventChange={setEvent} onToggleRikta={(v) => setRiktaPolicy(v ? "allowed" : "filtered")} onSelectCandidate={() => undefined} />
      <NumerologyAndKutumbaBench numerology={null} members={[]} edges={p.state.familyEdges} matrix={[]} heatmap={[]} saturnStatuses={[]} cursorDateIso={p.state.timeTravel.cursorDateIso} onCursorChange={(d) => p.dispatch({ type: "TIME_SET_CURSOR", dateIso: d })} onJumpBoundary={(k) => p.dispatch({ type: "TIME_JUMP_BOUNDARY", kind: k })} onSelectMatrixEdge={() => undefined} onAddMemberRole={() => undefined} />
      <PrashnaAndRectifyBench horaryScheme={scheme} horarySeed={seed} queryHouse={queryHouse} significatorFilter={filter} arudhaSignLabel="Pisces" applyingAspect="Cast from clinic coordinates on device." rpFlags={[]} rectifyScanMs={null} rectifyOffsetSec={offsetSec} candidates={[]} selectedGraha={p.state.selectedGraha ?? "Saturn"} remedyClass="Yogakaraka" housesRuled={[9, 10]} requestedRemedyKind={remedy} onHoraryChange={(s, n, h) => { setScheme(s); setSeed(n); setQueryHouse(h); }} onFilterChange={setFilter} onNudge={(st) => setOffsetSec((v) => v + NUDGE_DELTA[st])} onRunBacktest={() => undefined} onRemedyChange={setRemedy} />
    </div>
  );
}

function ConsultationPane(p: { readonly state: ConsultationState; readonly viewport: "desktop" | "mobile"; readonly dispatch: (a: ConsultationAction) => void; readonly onComputeChart?: (input: ChartInput) => void }) {
  const { state } = p;
  const chart = state.chart.status === "SUCCESS" ? state.chart.data : null;
  const house = state.selectedHouseNumber ?? 1;
  return (
    <div className={chart ? "ty-grid" : "ty-col"}>
      <div className="ty-col">
        {p.onComputeChart ? <BirthFormBar lang={state.language} onSubmit={p.onComputeChart} /> : null}
        <ChartStatusBanner state={state} />
        {chart ? <div className="ty-charts"><SouthIndianChart chart={chart} language={state.language} selectedHouseNumber={house} onSelectHouse={(n) => p.dispatch({ type: "SELECT_HOUSE", houseNumber: n })} motionReduced={state.reduceMotion === "reduce"} /><NorthIndianChart chart={chart} language={state.language} selectedHouseNumber={house} onSelectHouse={(n) => p.dispatch({ type: "SELECT_HOUSE", houseNumber: n })} motionReduced={state.reduceMotion === "reduce"} /></div> : null}
        {chart ? <WorkbenchesPane state={state} dispatch={p.dispatch} /> : null}
      </div>
      {chart ? <HouseInspector chart={chart} language={state.language} selectedHouseNumber={house} selectedGraha={state.selectedGraha} activeTab={state.activeInspectorTab} sheetDetent={state.sheetDetent} viewportMode={p.viewport} onSelectHouse={(n) => p.dispatch({ type: "SELECT_HOUSE", houseNumber: n })} onSelectGraha={(g) => p.dispatch({ type: "SELECT_GRAHA", graha: g })} onTabChange={(t) => p.dispatch({ type: "SET_INSPECTOR_TAB", tab: t })} onDetentChange={(d) => p.dispatch({ type: "SET_SHEET_DETENT", detent: d })} /> : null}
    </div>
  );
}

function SettingsPrintPane(p: { readonly state: ConsultationState; readonly storage?: StorageLike | null; readonly baseUrl: string }) {
  const [preset, setPreset] = useState<PrintPresetId>("single_kundali");
  const [lhVis, setLhVis] = useState<"shown" | "hidden">("shown");
  const lh = p.state.clinicLetterhead ?? getClinicLetterhead(p.storage);
  const chart = p.state.chart.status === "SUCCESS" ? p.state.chart.data : undefined;
  const meta = PRINT_PRESETS.find((x) => x.id === preset) ?? { id: "single_kundali", label: "Clinic Kundali", heading: "Single Kundali" };
  return (
    <div className="ty-col">
      <div className="ty-row no-print" role="group" aria-label="Report presets">{PRINT_PRESETS.map((it) => <button key={it.id} type="button" className="ty-touch-target ty-btn" aria-pressed={preset === it.id} onClick={() => setPreset(it.id)}>{it.label}</button>)}</div>
      <ShareActions language={p.state.language} title={lh.clinicName || "Tara Yantra"} presetLabel={meta.label} summary={translate("app.privacyNote", p.state.language)} baseUrl={p.baseUrl} letterhead={lh} />
      <PrintReportSheet preset={preset} language={p.state.language} title={lh.clinicName || "Tara Yantra"} letterhead={lh} showLetterhead={lhVis === "shown"} onToggleLetterhead={(v) => setLhVis(v ? "shown" : "hidden")} verificationUrl={p.baseUrl} ayanamsha={p.state.activeAyanamsha} {...(chart ? { chart } : {})} />
    </div>
  );
}

export function App(props: AppProps) {
  const [state, setState] = useState<ConsultationState>(() => props.store ? props.store.getState() : (props.initialState ?? createInitialConsultationState()));
  const [search, setSearch] = useState("");
  useEffect(() => {
    const store = props.store;
    if (!store) return;
    setState(store.getState());
    return store.subscribe(() => setState(store.getState()));
  }, [props.store]);
  const dispatch = (a: ConsultationAction): void => { if (props.store) { props.store.dispatch(a); return; } setState((prev) => consultationReducer(prev, a)); };
  const viewport = useViewportMode(props.viewportMode);
  const baseUrl = props.baseUrl ?? (typeof window !== "undefined" ? window.location.origin : "https://tarayantra.local");
  const langSlot = <select className="ty-touch-target ty-sel" aria-label={translate("app.languageLabel", state.language)} value={state.language} onChange={(e) => { const v = e.target.value; if (v === "en" || v === "kn" || v === "hi") { saveActiveLanguage(v, props.storage); dispatch({ type: "SET_LANGUAGE", language: v }); } }}><option value="en">EN</option><option value="kn">ಕನ್ನಡ</option><option value="hi">हिन्दी</option></select>;
  const onExport = (): void => { void saveTaraYantraJson({ schema: "tara-yantra-vault-backup", schemaVersion: 1, exportedAtIso: new Date().toISOString(), clients: [], familyLinks: [], consultationSnapshots: [], remedyNotes: [] }, "tara-yantra-vault"); };
  return (
    <div className="ty-shell" lang={state.language}>
      <style>{APP_CSS}</style>
      <ConsultationChrome ayanamsha={state.activeAyanamsha} language={state.language} reduceMotion={state.reduceMotion} birthTimeApproximate={state.chart.status === "SUCCESS" && state.chart.data.badge.birthTimeApproximate} onReduceMotionChange={(m) => dispatch({ type: "SET_REDUCE_MOTION", reduceMotion: m })} {...(props.storage !== undefined ? { storage: props.storage } : {})} rightSlot={langSlot} />
      <nav aria-label="Primary views" className="ty-nav no-print">{VIEWS.map((v) => <button key={v} type="button" className="ty-touch-target ty-btn" aria-current={state.activeView === v ? "page" : undefined} onClick={() => dispatch({ type: "SET_VIEW", activeView: v })}>{translate(`nav.${v}`, state.language)}</button>)}</nav>
      <main className="ty-wrap">
        {state.activeView === "consultation" ? <ConsultationPane state={state} viewport={viewport} dispatch={dispatch} {...(props.onComputeChart ? { onComputeChart: props.onComputeChart } : {})} /> : null}
        {state.activeView === "library" ? <VaultAndByokPanel clients={[]} searchQuery={search} offlineSummary={translate("app.privacyNote", state.language)} byokProvider={state.byokMasked?.providerLabel === "OpenAI" ? "OpenAI" : "Gemini"} byokMaskedKey={state.byokMasked?.keyHint ?? ""} byokState={state.byok} onSearchChange={setSearch} onSaveClient={() => undefined} onResolveDuplicate={() => undefined} onSaveSnapshot={() => undefined} onRestoreSnapshot={() => undefined} onExportFile={onExport} onImportFile={() => { void openTaraYantraJson(); }} onCopyPrompt={() => undefined} onSaveByok={(prov, key) => { saveByokConfig({ enabled: true, providerLabel: prov, apiKey: key, persistLocally: false }, props.storage); }} onClearByok={() => { clearByokConfig(props.storage); }} /> : null}
        {state.activeView === "settings" ? <SettingsPrintPane state={state} {...(props.storage !== undefined ? { storage: props.storage } : {})} baseUrl={baseUrl} /> : null}
      </main>
    </div>
  );
}
