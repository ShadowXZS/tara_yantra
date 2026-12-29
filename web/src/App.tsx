import { useEffect, useMemo, useState } from "react";
import { BirthInputBar, type ConsultationProfile } from "./components/BirthInputBar";
import { ConsultationChrome, type AppPageId } from "./components/ConsultationChrome";
import { HouseInspector } from "./components/HouseInspector";
import { SingleChartView, type ChartLayoutStyle } from "./components/SingleChartView";
import { translate } from "./i18n/i18n";
import { KutumbaPage, type KutumbaEntry } from "./pages/KutumbaPage";
import { MilanPage } from "./pages/MilanPage";
import { PRINT_PRESETS, PrintReportSheet, type PrintPresetId } from "./print/PrintReportSheet";
import { ShareActions } from "./print/ShareActions";
import {
  consultationReducer, createInitialConsultationState,
  type ConsultationAction, type ConsultationState, type ConsultationStore,
} from "./state/consultationStore";
import { openTaraYantraJson, saveTaraYantraJson } from "./storage/fileExplorer";
import { clearByokConfig, getClinicLetterhead, saveActiveLanguage, saveByokConfig, type StorageLike } from "./storage/localPrefs";
import { MultiChartArrowStore } from "./storage/multiChartArrowStore";
import type { ChartInput, FamilyImpactEdge } from "./types/contracts";
import { MilanAndMuhurtaBench, type MuhurtaEvent } from "./workbenches/MilanAndMuhurtaBench";
import { NumerologyAndKutumbaBench } from "./workbenches/NumerologyAndKutumbaBench";
import { PrashnaAndRectifyBench, type HoraryScheme, type RemedyActionKind, type SignificatorFilterMode } from "./workbenches/PrashnaAndRectifyBench";
import { VaultAndByokPanel } from "./workbenches/VaultAndByokPanel";

export interface AppProps {
  readonly store?: ConsultationStore; readonly initialState?: ConsultationState;
  readonly storage?: StorageLike | null; readonly viewportMode?: "desktop" | "mobile";
  readonly baseUrl?: string; readonly initialPage?: AppPageId;
  readonly onComputeChart?: (input: ChartInput) => void;
}
const NUDGE_DELTA = { MinusOneMinute: -60, MinusFiveSeconds: -5, PlusFiveSeconds: 5, PlusOneMinute: 60 } as const;
const DEFAULT_PROFILE: ConsultationProfile = {
  fullName: "Arjun Rao", gender: "Male", birthDateIso: "1992-05-14", birthTimeLocal: "06:30:00",
  birthTimeApproximate: false, placeLabel: "Bengaluru", latitudeDeg: 12.9716, longitudeDeg: 77.5946,
  timezoneOffsetMinutes: 330, tzRuleNote: "UTC+05:30 · Asia/Kolkata Standard Time",
};
const APP_CSS = `.ty-shell{min-height:100dvh;background:var(--color-surface-base);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-btn,.ty-sel{border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-label);cursor:pointer}.ty-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-wrap{max-width:var(--size-container-max);margin:0 auto;padding:var(--space-4);display:grid;gap:var(--space-4)}.ty-col{display:grid;gap:var(--space-4)}@media (min-width:768px){.ty-grid{display:grid;grid-template-columns:minmax(0,1fr) var(--size-inspector-rail);gap:var(--space-4);align-items:start}}.ty-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);margin:0}.ty-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-warn{border-color:var(--color-warning-text);color:var(--color-warning-text)}.ty-err{border-color:var(--color-error-text);color:var(--color-error-text)}`;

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
function mapInitialPage(state: ConsultationState, override?: AppPageId): AppPageId {
  if (override) return override;
  if (state.activeView === "library" || state.activeView === "settings") return "vault";
  return "chart";
}
function ChartStatusBanner(p: { readonly state: ConsultationState }) {
  const { chart, wasm, language } = p.state;
  if (wasm.status === "FAILURE") return <p className="ty-card ty-err" role="alert">{wasm.error.message} {wasm.recoveryHint}</p>;
  if (chart.status === "FAILURE") return <p className="ty-card ty-err" role="alert">{chart.error.message} {chart.recoveryHint}</p>;
  if (chart.status === "IDLE") return <p className="ty-card" role="status" aria-live="polite">{translate("states.consultation.idle", language)}</p>;
  if (chart.status === "PROCESSING" || chart.status === "INITIALIZING" || wasm.status === "INITIALIZING") return <p className="ty-card" role="status" aria-live="polite">{translate("states.consultation.loading", language)}</p>;
  return chart.warning ? <p className="ty-card ty-warn" role="status" aria-live="polite">{chart.warning.message}</p> : null;
}

function ChartPagePane(p: { readonly state: ConsultationState; readonly profile: ConsultationProfile; readonly viewport: "desktop" | "mobile"; readonly dispatch: (a: ConsultationAction) => void; readonly onProfile: (n: ConsultationProfile) => void; readonly onComputeChart?: (input: ChartInput) => void }) {
  const [layout, setLayout] = useState<ChartLayoutStyle>("south");
  const chart = p.state.chart.status === "SUCCESS" ? p.state.chart.data : null;
  const house = p.state.selectedHouseNumber ?? 1;
  return (
    <div className={chart ? "ty-grid" : "ty-col"}>
      <div className="ty-col">
        <BirthInputBar profile={p.profile} language={p.state.language} onProfileChange={p.onProfile} onSubmit={(input, prof) => { p.onProfile(prof); p.onComputeChart?.(input); }} />
        <ChartStatusBanner state={p.state} />
        {chart ? <SingleChartView chart={chart} language={p.state.language} layout={layout} selectedHouseNumber={house} onLayoutChange={setLayout} onSelectHouse={(n) => p.dispatch({ type: "SELECT_HOUSE", houseNumber: n })} motionReduced={p.state.reduceMotion === "reduce"} /> : null}
      </div>
      {chart ? <HouseInspector chart={chart} language={p.state.language} selectedHouseNumber={house} selectedGraha={p.state.selectedGraha} activeTab={p.state.activeInspectorTab} sheetDetent={p.state.sheetDetent} viewportMode={p.viewport} onSelectHouse={(n) => p.dispatch({ type: "SELECT_HOUSE", houseNumber: n })} onSelectGraha={(g) => p.dispatch({ type: "SELECT_GRAHA", graha: g })} onTabChange={(t) => p.dispatch({ type: "SET_INSPECTOR_TAB", tab: t })} onDetentChange={(d) => p.dispatch({ type: "SET_SHEET_DETENT", detent: d })} /> : null}
    </div>
  );
}

function VaultAndPrintPane(p: { readonly state: ConsultationState; readonly storage?: StorageLike | null; readonly baseUrl: string }) {
  const [search, setSearch] = useState("");
  const [preset, setPreset] = useState<PrintPresetId>("single_kundali");
  const [showLh, setShowLh] = useState(true);
  const lh = p.state.clinicLetterhead ?? getClinicLetterhead(p.storage);
  const chart = p.state.chart.status === "SUCCESS" ? p.state.chart.data : undefined;
  const meta = PRINT_PRESETS.find((x) => x.id === preset) ?? { id: "single_kundali", label: "Clinic Kundali", heading: "Single Kundali" };
  const onExport = (): void => { void saveTaraYantraJson({ schema: "tara-yantra-vault-backup", schemaVersion: 1, exportedAtIso: new Date().toISOString(), clients: [], familyLinks: [], consultationSnapshots: [], remedyNotes: [] }, "tara-yantra-vault"); };
  return (
    <div className="ty-col">
      <VaultAndByokPanel clients={[]} searchQuery={search} offlineSummary={translate("app.privacyNote", p.state.language)} byokProvider={p.state.byokMasked?.providerLabel === "OpenAI" ? "OpenAI" : "Gemini"} byokMaskedKey={p.state.byokMasked?.keyHint ?? ""} byokState={p.state.byok} onSearchChange={setSearch} onSaveClient={() => undefined} onResolveDuplicate={() => undefined} onSaveSnapshot={() => undefined} onRestoreSnapshot={() => undefined} onExportFile={onExport} onImportFile={() => { void openTaraYantraJson(); }} onCopyPrompt={() => undefined} onSaveByok={(prov, key) => { saveByokConfig({ enabled: true, providerLabel: prov, apiKey: key, persistLocally: false }, p.storage); }} onClearByok={() => { clearByokConfig(p.storage); }} />
      <div className="ty-row no-print" role="group" aria-label="Report presets">{PRINT_PRESETS.map((it) => <button key={it.id} type="button" className="ty-touch-target ty-btn" aria-pressed={preset === it.id} onClick={() => setPreset(it.id)}>{it.label}</button>)}</div>
      <ShareActions language={p.state.language} title={lh.clinicName || "Tara Yantra"} presetLabel={meta.label} summary={translate("app.privacyNote", p.state.language)} baseUrl={p.baseUrl} letterhead={lh} />
      <PrintReportSheet preset={preset} language={p.state.language} title={lh.clinicName || "Tara Yantra"} letterhead={lh} showLetterhead={showLh} onToggleLetterhead={setShowLh} verificationUrl={p.baseUrl} ayanamsha={p.state.activeAyanamsha} {...(chart ? { chart } : {})} />
    </div>
  );
}

function PrashnaPane(p: { readonly state: ConsultationState }) {
  const [scheme, setScheme] = useState<HoraryScheme>("Kp249");
  const [seed, setSeed] = useState(108);
  const [house, setHouse] = useState(7);
  const [filter, setFilter] = useState<SignificatorFilterMode>("all");
  const [offsetSec, setOffsetSec] = useState(0);
  const [remedy, setRemedy] = useState<RemedyActionKind>("Daana");
  return <PrashnaAndRectifyBench horaryScheme={scheme} horarySeed={seed} queryHouse={house} significatorFilter={filter} arudhaSignLabel="Pisces" applyingAspect="Cast from clinic coordinates on device." rpFlags={[]} rectifyScanMs={null} rectifyOffsetSec={offsetSec} candidates={[]} selectedGraha={p.state.selectedGraha ?? "Saturn"} remedyClass="Yogakaraka" housesRuled={[9, 10]} requestedRemedyKind={remedy} onHoraryChange={(s, n, h) => { setScheme(s); setSeed(n); setHouse(h); }} onFilterChange={setFilter} onNudge={(st) => setOffsetSec((v) => v + NUDGE_DELTA[st])} onRunBacktest={() => undefined} onRemedyChange={setRemedy} />;
}

export function App(props: AppProps) {
  const [state, setState] = useState<ConsultationState>(() => props.store ? props.store.getState() : (props.initialState ?? createInitialConsultationState()));
  const [page, setPage] = useState<AppPageId>(() => mapInitialPage(state, props.initialPage));
  const [profile, setProfile] = useState<ConsultationProfile>(DEFAULT_PROFILE);
  const [members, setMembers] = useState<readonly KutumbaEntry[]>([]);
  const [edges, setEdges] = useState<readonly FamilyImpactEdge[]>([]);
  const [event, setEvent] = useState<MuhurtaEvent>("GrihaPravesh");
  const [allowRikta, setAllowRikta] = useState(false);
  const arrowStore = useMemo(() => {
    const s = new MultiChartArrowStore();
    s.addChart({ id: "primary", name: DEFAULT_PROFILE.fullName, gender: DEFAULT_PROFILE.gender, birthDateIso: DEFAULT_PROFILE.birthDateIso, birthTimeLocal: DEFAULT_PROFILE.birthTimeLocal, placeLabel: DEFAULT_PROFILE.placeLabel, latitudeDeg: DEFAULT_PROFILE.latitudeDeg, longitudeDeg: DEFAULT_PROFILE.longitudeDeg, timezoneOffsetMinutes: DEFAULT_PROFILE.timezoneOffsetMinutes, moonSignIndex: 6, moonNakshatraIndex: 13, moonPada: 4, marsHouse: 12 });
    return s;
  }, []);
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
  const onAddMember = (entry: KutumbaEntry): void => { setMembers((prev) => [...prev, entry]); setEdges((prev) => [...prev, { edgeId: `e-${entry.memberId}`, fromId: "primary", toId: entry.memberId, relation: entry.role }]); };
  return (
    <div className="ty-shell" lang={state.language}>
      <style>{APP_CSS}</style>
      <ConsultationChrome ayanamsha={state.activeAyanamsha} language={state.language} reduceMotion={state.reduceMotion} activePage={page} onNavigatePage={setPage} birthTimeApproximate={state.chart.status === "SUCCESS" && state.chart.data.badge.birthTimeApproximate} onReduceMotionChange={(m) => dispatch({ type: "SET_REDUCE_MOTION", reduceMotion: m })} {...(props.storage !== undefined ? { storage: props.storage } : {})} rightSlot={langSlot} />
      <main className="ty-wrap">
        {page === "chart" ? <ChartPagePane state={state} profile={profile} viewport={viewport} dispatch={dispatch} onProfile={setProfile} {...(props.onComputeChart ? { onComputeChart: props.onComputeChart } : {})} /> : null}
        {page === "milan" ? <MilanPage store={arrowStore} primaryId="primary" primaryName={profile.fullName} /> : null}
        {page === "kutumba" ? <KutumbaPage members={members} edges={[...state.familyEdges, ...edges]} cursorDateIso={state.timeTravel.cursorDateIso} onAddMember={onAddMember} onCursorChange={(d) => dispatch({ type: "TIME_SET_CURSOR", dateIso: d })} onJumpBoundary={(k) => dispatch({ type: "TIME_JUMP_BOUNDARY", kind: k })} /> : null}
        {page === "panchang" ? <MilanAndMuhurtaBench pair={null} batchRankings={[]} muhurtaEvent={event} allowRikta={allowRikta} slots={[]} metrics={null} markers={[]} onEventChange={setEvent} onToggleRikta={setAllowRikta} onSelectCandidate={() => undefined} /> : null}
        {page === "numerology" ? <NumerologyAndKutumbaBench fullName={profile.fullName} gender={profile.gender} birthDateIso={profile.birthDateIso} onIdentityChange={(fullName, gender) => setProfile((prev) => ({ ...prev, fullName, gender }))} numerology={null} members={[]} edges={[...state.familyEdges, ...edges]} matrix={[]} heatmap={[]} saturnStatuses={[]} cursorDateIso={state.timeTravel.cursorDateIso} onCursorChange={(d) => dispatch({ type: "TIME_SET_CURSOR", dateIso: d })} onJumpBoundary={(k) => dispatch({ type: "TIME_JUMP_BOUNDARY", kind: k })} onSelectMatrixEdge={() => undefined} onAddMemberRole={() => undefined} /> : null}
        {page === "prashna" ? <PrashnaPane state={state} /> : null}
        {page === "vault" ? <VaultAndPrintPane state={state} {...(props.storage !== undefined ? { storage: props.storage } : {})} baseUrl={baseUrl} /> : null}
      </main>
    </div>
  );
}
