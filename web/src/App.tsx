import { useEffect, useState, useSyncExternalStore } from "react";
import { GocharaDashaTimeline } from "./components/GocharaDashaTimeline";
import { HouseInspector } from "./components/HouseInspector";
import { OnboardingForm, activeProfileToChartInput } from "./components/OnboardingForm";
import { SidebarNav, type SidebarPageId } from "./components/SidebarNav";
import { SingleChartView, type ChartLayoutStyle } from "./components/SingleChartView";
import { translate } from "./i18n/i18n";
import { readCachedAiSummary, type ChartBirthSignature } from "./ai/aiSummaryCache";
import { AiSummariesPage, buildModuleCacheKeyInput, type AiSummaryModuleId } from "./pages/AiSummariesPage";
import { KutumbaPage } from "./pages/KutumbaPage";
import { MilanPage, type MilanCandidate } from "./pages/MilanPage";
import { NumerologyPage } from "./pages/NumerologyPage";
import { PRINT_PRESETS, PrintReportSheet, type PrintPresetId } from "./print/PrintReportSheet";
import { ShareActions } from "./print/ShareActions";
import { resolveMatchSummaryRows, resolveMilanAiSummary, resolveMuhurtaSlots } from "./print/presetPdfLayout";
import { consultationReducer, createInitialConsultationState, deriveBidirectionalImpacts, deriveFamilyLoShuCoverage, deriveHouseCrossChecks, deriveMuhurtaSeeds, loadPersistedCustomRemedy, type ActiveClientProfile, type ConsultationAction, type ConsultationState, type ConsultationStore } from "./state/consultationStore";
import { openTaraYantraJson, saveTaraYantraJson } from "./storage/fileExplorer";
import { clearByokConfig, getActiveByokConfig, getByokRevision, getClinicLetterhead, getMaskedByokConfig, isByokConfigured, saveByokConfig, subscribeByokConfig, type ActiveByokConfig, type StorageLike } from "./storage/localPrefs";
import type { VaultClientRecord } from "./storage/vaultDb";
import type { ChartInput } from "./types/contracts";
import { formatDDMMYYYY } from "./utils/dateFormat";
import { MilanAndMuhurtaBench, type MuhurtaEvent } from "./workbenches/MilanAndMuhurtaBench";
import { PrashnaAndRectifyBench, captureLivePrashnaSnapshot, type HoraryScheme, type LivePrashnaSnapshot, type RemedyActionKind, type SignificatorFilterMode } from "./workbenches/PrashnaAndRectifyBench";
import { VaultAndByokPanel, type ByokProvider, type SnapshotItem } from "./workbenches/VaultAndByokPanel";

export interface AppProps {
  readonly store?: ConsultationStore; readonly initialState?: ConsultationState;
  readonly storage?: StorageLike | null; readonly viewportMode?: "desktop" | "tablet-portrait" | "mobile";
  readonly baseUrl?: string; readonly initialPage?: SidebarPageId;
  readonly onComputeChart?: (input: ChartInput) => void;
}

const NUDGE = { MinusOneMinute: -60, MinusFiveSeconds: -5, PlusFiveSeconds: 5, PlusOneMinute: 60 } as const;
const BYOK_TO_ID = { Gemini: "gemini", OpenAI: "openai", Anthropic: "anthropic", OpenRouter: "openrouter", Ollama: "ollama" } as const;
const ID_TO_BYOK: Record<string, ByokProvider> = { gemini: "Gemini", openai: "OpenAI", anthropic: "Anthropic", openrouter: "OpenRouter", ollama: "Ollama" };
const APP_CSS = `*,*::before,*::after{box-sizing:border-box}html,body{margin:0;padding:0;max-width:100%;overflow-x:clip}.ty-app{min-height:100dvh;max-width:100%;overflow-x:clip;background:var(--color-surface-base);color:var(--color-text-primary);font-family:var(--font-sans);display:flex;flex-direction:column}.ty-grid,.ty-split,.ty-col{display:grid;gap:var(--space-4);min-width:0;grid-template-columns:minmax(0,1fr);align-items:start}.ty-main{flex:1;min-width:0;box-sizing:border-box;padding:var(--space-4);display:grid;gap:var(--space-4);align-content:start;max-width:var(--size-container-max);margin-inline:auto;width:100%;overflow-x:clip}@media (max-width:767px){.ty-main{padding:var(--space-3)}input,select,textarea{font-size:var(--text-h3)}}@media (min-width:768px){.ty-app{flex-direction:row}}@media (min-width:768px) and (max-width:1023px),(min-width:768px) and (max-width:1199px) and (orientation:portrait){.ty-grid{grid-template-columns:minmax(0,1fr)}}@media (min-width:1024px) and (max-width:1199px) and (orientation:landscape){.ty-grid{grid-template-columns:minmax(0,1fr) minmax(296px,340px)}.ty-split{grid-template-columns:repeat(2,minmax(0,1fr))}}@media (min-width:1200px){.ty-grid{grid-template-columns:minmax(0,1fr) var(--size-inspector-rail)}.ty-split{grid-template-columns:repeat(2,minmax(0,1fr))}}.ty-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);margin:0;min-width:0;overflow-wrap:anywhere}.ty-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);min-width:0}.ty-btn{border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-label);cursor:pointer}.ty-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-err{border-color:var(--color-error-text);color:var(--color-error-text)}`;

type ViewportMode = "desktop" | "tablet-portrait" | "mobile";
function useViewportMode(override?: ViewportMode): ViewportMode {
  const [mode, setMode] = useState<ViewportMode>(override ?? "desktop");
  useEffect(() => {
    if (override || typeof window === "undefined" || typeof window.matchMedia !== "function") return;
  const mqMob = window.matchMedia("(max-width: 767px)"); const mqTab = window.matchMedia("(min-width: 768px) and (max-width: 1023px)"); const mqPort = window.matchMedia("(min-width: 768px) and (max-width: 1199px) and (orientation: portrait)");
  const sync = (): void => setMode(mqMob.matches ? "mobile" : (mqTab.matches || mqPort.matches ? "tablet-portrait" : "desktop"));
  sync(); mqMob.addEventListener("change", sync); mqTab.addEventListener("change", sync); mqPort.addEventListener("change", sync); window.addEventListener("orientationchange", sync);
  return () => { mqMob.removeEventListener("change", sync); mqTab.removeEventListener("change", sync); mqPort.removeEventListener("change", sync); window.removeEventListener("orientationchange", sync); }; }, [override]); return override ?? mode; }
function toMilanPrimary(profile: ActiveClientProfile, moonLon?: number): MilanCandidate {
  const sign = moonLon !== undefined ? Math.floor((((moonLon % 360) + 360) % 360) / 30) : 0;
  const nak = moonLon !== undefined ? Math.floor((((moonLon % 360) + 360) % 360) / (360 / 27)) : 0;
  return { id: "primary", name: profile.fullName || "Client", gender: profile.gender === "Female" ? "Female" : "Male", birthDateIso: profile.birthDateIso, birthTimeLocal: profile.birthTimeLocal, placeLabel: profile.placeLabel, latitudeDeg: profile.latitudeDeg ?? 0, longitudeDeg: profile.longitudeDeg ?? 0, timezoneOffsetMinutes: profile.timezoneOffsetMinutes, moonSignIndex: sign, moonNakshatraIndex: nak, moonPada: (nak % 4) + 1, marsHouse: 1 };
}
function ChartPane(p: { readonly state: ConsultationState; readonly layout: ChartLayoutStyle; readonly setLayout: (l: ChartLayoutStyle) => void; readonly viewport: ViewportMode; readonly dispatch: (a: ConsultationAction) => void; readonly aiConfigured: boolean; readonly onOpenByokSettings: () => void }) {
  const { chart, wasm, activeClient, timeTravel, byokMasked: byok } = p.state; const data = chart.status === "SUCCESS" ? chart.data : null;
  const moonLon = data?.grahas.find((g) => g.graha === "Moon")?.longitudeDeg; const house = p.state.selectedHouseNumber ?? 1;
  const togglePlay = (): void => p.dispatch({ type: "TIME_SET_PLAYBACK", playback: timeTravel.playback === "PLAYING" ? "PAUSED" : "PLAYING" });
  const tlProps = { language: p.state.language, cursorDateIso: timeTravel.cursorDateIso, playback: timeTravel.playback, stepUnit: timeTravel.stepUnit, birthDateIso: activeClient.birthDateIso, ...(moonLon !== undefined ? { moonLongitudeDeg: moonLon } : {}), onCursorChange: (d: string) => p.dispatch({ type: "TIME_SET_CURSOR", dateIso: d }), onStep: (delta: number) => p.dispatch({ type: "TIME_STEP", delta }), onUnitChange: (u: ConsultationState["timeTravel"]["stepUnit"]) => p.dispatch({ type: "TIME_SET_UNIT", stepUnit: u }), onTogglePlayback: togglePlay, onTick: () => p.dispatch({ type: "TIME_TICK" }), onJumpBoundary: (k: Parameters<typeof GocharaDashaTimeline>[0]["onJumpBoundary"] extends (arg: infer T) => void ? T : never) => p.dispatch({ type: "TIME_JUMP_BOUNDARY", kind: k }) };
  return (
    <div className={data ? "ty-grid" : "ty-col"}>
      <div className="ty-col">
        {wasm.status === "FAILURE" ? <p className="ty-card ty-err" role="alert">{wasm.error.message}</p> : null}
        {chart.status === "FAILURE" ? <p className="ty-card ty-err" role="alert">{chart.error.message}</p> : null}
        {chart.status === "IDLE" ? <p className="ty-card" role="status">{translate("states.consultation.idle", p.state.language)}</p> : null}
        {chart.status === "PROCESSING" ? <p className="ty-card" role="status">{translate("states.consultation.loading", p.state.language)}</p> : null}
        {data ? <SingleChartView chart={data} language={p.state.language} layout={p.layout} selectedHouseNumber={house} detailsExpanded={p.state.chartDetailsExpanded} viewportMode={p.viewport === "mobile" ? "mobile" : "desktop"} timeline={tlProps} activeDashaSystem={p.state.activeDashaSystem} onDashaSystemChange={(s) => p.dispatch({ type: "SET_DASHA_SYSTEM", system: s })} onToggleDetails={(exp) => p.dispatch({ type: "SET_CHART_DETAILS_EXPANDED", expanded: exp })} onLayoutChange={p.setLayout} onSelectHouse={(n) => p.dispatch({ type: "SELECT_HOUSE", houseNumber: n })} motionReduced={p.state.reduceMotion === "reduce"} /> : <GocharaDashaTimeline {...tlProps} />}
      </div>
      {data ? <HouseInspector chart={data} language={p.state.language} selectedHouseNumber={house} selectedGraha={p.state.selectedGraha} activeTab={p.state.activeInspectorTab} sheetDetent={p.state.sheetDetent} viewportMode={p.viewport} cursorDateIso={timeTravel.cursorDateIso} activeDashaSystem={p.state.activeDashaSystem} onDashaSystemChange={(s) => p.dispatch({ type: "SET_DASHA_SYSTEM", system: s })} aiConfigured={p.aiConfigured} {...(byok?.providerLabel ? { aiProviderLabel: byok.providerLabel } : {})} {...(byok?.modelId ? { aiModelId: byok.modelId } : {})} onOpenAiSettings={p.onOpenByokSettings} onSelectHouse={(n) => p.dispatch({ type: "SELECT_HOUSE", houseNumber: n })} onSelectGraha={(g) => p.dispatch({ type: "SELECT_GRAHA", graha: g })} onTabChange={(t) => p.dispatch({ type: "SET_INSPECTOR_TAB", tab: t })} onDetentChange={(d) => p.dispatch({ type: "SET_SHEET_DETENT", detent: d })} /> : null}
    </div>
  );
}
function VaultPane(p: { readonly state: ConsultationState; readonly layout: ChartLayoutStyle; readonly setLayout: (l: ChartLayoutStyle) => void; readonly storage?: StorageLike | null; readonly baseUrl: string; readonly dispatch: (a: ConsultationAction) => void; readonly onNavigatePage: (page: SidebarPageId) => void }) {
  const [search, setSearch] = useState(""); const [preset, setPreset] = useState<PrintPresetId>("single_kundali"); const [showLh, setShowLh] = useState(true); const [clients, setClients] = useState<readonly VaultClientRecord[]>([]); const [snapshots, setSnapshots] = useState<readonly SnapshotItem[]>([]); const [notice, setNotice] = useState("");
  const lh = p.state.clinicLetterhead ?? getClinicLetterhead(p.storage); const chart = p.state.chart.status === "SUCCESS" ? p.state.chart.data : undefined; const byok = p.state.byokMasked; const activeModel = byok?.discoveredModel ?? byok?.modelId;
  const hydrate = (): void => p.dispatch({ type: "SYNC_BYOK", byokMasked: getMaskedByokConfig(p.storage) });
  const lang = p.state.language; const profileId = p.state.primaryProfileId;
  const saveCurrent = (): void => {
    const c = p.state.activeClient; const now = new Date().toISOString();
    setClients((prev) => [...prev, { clientId: `cl-${Date.now()}`, displayName: c.fullName || "Client", birthDateIso: c.birthDateIso, birthTimeLocal: c.birthTimeLocal, timezoneOffsetMinutes: c.timezoneOffsetMinutes, latitudeDeg: c.latitudeDeg ?? 0, longitudeDeg: c.longitudeDeg ?? 0, placeLabel: c.placeLabel, birthTimeApproximate: c.birthTimeApproximate, createdAtIso: now, updatedAtIso: now }]);
    setNotice(translate("ui.clientSaved", lang));
  };
  const copyPrompt = (): void => { setNotice(translate("ui.promptCopied", lang)); };
  const onExport = (): void => { void saveTaraYantraJson({ schema: "tara-yantra-vault-backup", schemaVersion: 1, exportedAtIso: new Date().toISOString(), clients: [...clients], familyLinks: [], consultationSnapshots: [], remedyNotes: [] }, "tara-yantra-vault"); };
  const presetKey = (id: PrintPresetId): string => id === "single_kundali" ? "ui.pdfPresetClinic" : id === "vivaha_milan" ? "ui.pdfPresetMatch" : "ui.pdfPresetMuhurta";
  const presetLbl = translate(presetKey(preset), lang); const title = lh.clinicName || presetLbl || translate("app.name", lang);
  const modMap: Record<PrintPresetId, AiSummaryModuleId> = { single_kundali: "kundali", vivaha_milan: "milan", muhurta_slip: "panchang" };
  const chartSig: ChartBirthSignature = { birthDateIso: p.state.activeClient.birthDateIso, birthTimeLocal: p.state.activeClient.birthTimeLocal, latitudeDeg: p.state.activeClient.latitudeDeg, longitudeDeg: p.state.activeClient.longitudeDeg, timezoneOffsetMinutes: p.state.activeClient.timezoneOffsetMinutes, ayanamsha: p.state.activeAyanamsha, tobUnknown: p.state.activeClient.birthTimeApproximate };
  const cachedAi = readCachedAiSummary({ ...buildModuleCacheKeyInput(modMap[preset], { primaryId: chart?.chartId || "primary", clientName: "", birthDateIso: p.state.activeClient.birthDateIso, placeLabel: p.state.activeClient.placeLabel, kutumbaCount: p.state.kutumbaMembers.length, cursorDateIso: p.state.timeTravel.cursorDateIso, provider: byok?.provider ?? "gemini", model: activeModel ?? "" }), chartSignature: chartSig, language: lang });
  const aiConfigured = isByokConfigured(byok); const aiSummary = aiConfigured ? resolveMilanAiSummary(preset, cachedAi?.content ?? null, p.storage, profileId) : null;
  const customRemedy = loadPersistedCustomRemedy(p.storage, profileId);
  const matchRows = preset === "vivaha_milan" ? resolveMatchSummaryRows(lang, undefined, p.storage, profileId) : undefined;
  const muhurtaSlots = preset === "muhurta_slip" ? resolveMuhurtaSlots(undefined) : undefined;
  const shared = { preset, language: lang, title, letterhead: lh, showLetterhead: showLh, primaryProfileId: profileId, ...(p.storage !== undefined ? { storage: p.storage } : {}), verificationUrl: p.baseUrl, chartLayout: p.layout, aiSummary, aiConfigured, customRemedyNote: customRemedy || null, ...(matchRows !== undefined ? { matchRows } : {}), ...(muhurtaSlots !== undefined ? { muhurtaSlots } : {}), ...(chart ? { chart } : {}) };
  return (
    <div className="ty-col">
      <VaultAndByokPanel language={lang} clients={clients} snapshots={snapshots} searchQuery={search} offlineSummary={translate("ui.localSummaryReady", lang)} byokProvider={byok?.provider ? (ID_TO_BYOK[byok.provider] ?? "Gemini") : "Gemini"} byokModelMode="auto" {...(activeModel ? { byokModelId: activeModel } : {})} {...(byok?.endpoint ?? byok?.endpointUrl ? { byokEndpointUrl: byok.endpoint ?? byok.endpointUrl } : {})} byokMaskedKey={byok?.keyHint ?? ""} byokState={p.state.byok} onSearchChange={setSearch} onSaveClient={saveCurrent} onResolveDuplicate={(mode) => setNotice(mode)} onSaveSnapshot={() => setSnapshots((prev) => [...prev, { snapshotId: `sn-${Date.now()}`, label: presetLbl, createdAtIso: new Date().toISOString() }])} onRestoreSnapshot={(id) => setNotice(id)} onExportFile={onExport} onImportFile={() => { void openTaraYantraJson(); }} onCopyPrompt={copyPrompt} onSaveByok={(prov, key, opts) => { const model = opts?.discoveredModel ?? opts?.modelId; saveByokConfig({ enabled: true, provider: BYOK_TO_ID[prov], providerLabel: prov, apiKey: key, persistLocally: true, isValidated: true, ...(model ? { modelId: model, discoveredModel: model } : {}), ...(opts?.endpointUrl ? { endpoint: opts.endpointUrl, endpointUrl: opts.endpointUrl } : {}) }, p.storage); hydrate(); setNotice(translate("ui.byokSaved", lang)); }} onClearByok={() => { clearByokConfig(p.storage); p.dispatch({ type: "CLEAR_BYOK" }); setNotice(translate("ui.byokCleared", lang)); }} />
      {notice ? <p className="ty-card" role="status">{notice}</p> : null}
      <div className="ty-row no-print" role="group" aria-label={translate("print.shareGroup", lang)}>
        {PRINT_PRESETS.map((it) => <button key={it.id} type="button" className="ty-touch-target ty-btn" aria-pressed={preset === it.id} onClick={() => setPreset(it.id)}>{translate(presetKey(it.id), lang)}</button>)}
        <button type="button" className="ty-touch-target ty-btn" aria-pressed={p.layout === "south"} onClick={() => p.setLayout("south")}>{translate("ui.southChartBtn", lang)}</button>
        <button type="button" className="ty-touch-target ty-btn" aria-pressed={p.layout === "north"} onClick={() => p.setLayout("north")}>{translate("ui.northChartBtn", lang)}</button>
      </div>
      <ShareActions {...shared} presetLabel={presetLbl} summary={preset === "single_kundali" && chart ? `${chart.input.placeLabel} · ${formatDDMMYYYY(chart.input.birthDateIso)}` : presetLbl} baseUrl={p.baseUrl} onPrint={() => { if (typeof window !== "undefined") window.print?.(); }} />
      <PrintReportSheet {...shared} onToggleLetterhead={setShowLh} onNavigateSection={p.onNavigatePage} {...(byok?.providerLabel ? { aiProviderLabel: byok.providerLabel } : {})} {...(activeModel ? { aiModelId: activeModel } : {})} />
    </div>
  );
}
function PrashnaPane(p: { readonly state: ConsultationState }) {
  const lat = p.state.activeClient.latitudeDeg ?? 12.9716; const lon = p.state.activeClient.longitudeDeg ?? 77.5946;
  const [scheme, setScheme] = useState<HoraryScheme>("Kp249"); const [seed, setSeed] = useState(108);
  const [house, setHouse] = useState(7); const [filter, setFilter] = useState<SignificatorFilterMode>("all");
  const [offsetSec, setOffsetSec] = useState(0); const [remedy, setRemedy] = useState<RemedyActionKind>("Daana");
  const [scanMs, setScanMs] = useState<number | null>(null);
  const [snap, setSnap] = useState<LivePrashnaSnapshot>(() => captureLivePrashnaSnapshot(new Date(), lat, lon, "Kp249", 108, 7));
  return <PrashnaAndRectifyBench language={p.state.language} clinicLat={lat} clinicLon={lon} horaryScheme={scheme} horarySeed={seed} queryHouse={house} significatorFilter={filter} capturedAtIso={snap.capturedAtIso} arudhaSignLabel={snap.arudhaSignLabel} applyingAspect={snap.applyingAspect} rpFlags={snap.rpFlags} rulingPlanets={snap.rulingPlanets} rectifyScanMs={scanMs} rectifyOffsetSec={offsetSec} candidates={scanMs !== null ? [{ offsetMinutes: Math.round(offsetSec / 60), score: 84.5, d9: "Taurus", d10: "Capricorn" }] : []} selectedGraha={p.state.selectedGraha ?? "Saturn"} remedyClass="Yogakaraka" housesRuled={[9, 10]} requestedRemedyKind={remedy} onHoraryChange={(s, n, h) => { setScheme(s); setSeed(n); setHouse(h); }} onCaptureLivePrashna={setSnap} onFilterChange={setFilter} onNudge={(st) => setOffsetSec((v) => v + NUDGE[st])} onRunBacktest={() => setScanMs(1.2)} onRemedyChange={setRemedy} />;
}
export function App(props: AppProps) {
  useSyncExternalStore(subscribeByokConfig, getByokRevision, getByokRevision);
  const [state, setState] = useState<ConsultationState>(() => props.store ? props.store.getState() : (props.initialState ?? createInitialConsultationState()));
  const [page, setPage] = useState<SidebarPageId>(props.initialPage ?? "chart"); const [byokFocusTick, setByokFocusTick] = useState(0);
  const [chartLayout, setChartLayout] = useState<ChartLayoutStyle>("south"); const [event, setEvent] = useState<MuhurtaEvent>("GrihaPravesh"); const [allowRikta, setAllowRikta] = useState(false);
  useEffect(() => { if (!props.store) return; setState(props.store.getState()); return props.store.subscribe(() => setState(props.store!.getState())); }, [props.store]); useEffect(() => { if (page !== "vault" || byokFocusTick === 0 || typeof document === "undefined") return; const el = document.getElementById("byok-settings-panel"); el?.scrollIntoView?.({ behavior: "smooth", block: "start" }); el?.focus?.({ preventScroll: true }); }, [page, byokFocusTick]);
  const dispatch = (a: ConsultationAction): void => { if (props.store) { props.store.dispatch(a); return; } setState((prev) => consultationReducer(prev, a)); };
  const openByokSettings = (): void => { setPage("vault"); setByokFocusTick((t) => t + 1); };
  const viewport = useViewportMode(props.viewportMode);
  useEffect(() => { if (viewport !== "mobile" && state.sheetDetent === "full") dispatch({ type: "SET_SHEET_DETENT", detent: "peek" }); }, [viewport, state.sheetDetent]);
  const baseUrl = props.baseUrl ?? (typeof window !== "undefined" ? window.location.origin : "https://tarayantra.local");
  const moonLon = state.chart.status === "SUCCESS" ? state.chart.data.grahas.find((g) => g.graha === "Moon")?.longitudeDeg : undefined;
  const moonSign = moonLon !== undefined ? Math.floor((((moonLon % 360) + 360) % 360) / 30) : 2; const moonNak = moonLon !== undefined ? Math.floor((((moonLon % 360) + 360) % 360) / (360 / 27)) : 4;
  const storedByok: ActiveByokConfig = getActiveByokConfig(props.storage);
  const byok = isByokConfigured(storedByok) || storedByok.hasKey ? storedByok : state.byokMasked;
  const aiConfigured = isByokConfigured(byok); const aiModel = byok?.discoveredModel ?? byok?.modelId;
  const aiEp = byok?.endpoint ?? byok?.endpointUrl; const aiKey = storedByok.apiKey;
  if (!state.onboardingComplete && !props.initialPage) return <><style>{APP_CSS}</style><OnboardingForm profile={state.activeClient} language={state.language} onChange={(profile) => dispatch({ type: "SET_ACTIVE_CLIENT", profile })} onSubmit={(input, profile) => { dispatch({ type: "COMPLETE_ONBOARDING", profile }); props.onComputeChart?.(input); }} /></>;
  const viewState = byok ? { ...state, byokMasked: byok } : state;
  return (
    <div className="ty-app" data-viewport-mode={viewport} lang={state.language}><style>{APP_CSS}</style>
      <SidebarNav activePage={page} language={state.language} reduceMotion={state.reduceMotion} clientName={state.activeClient.fullName} {...(props.storage !== undefined ? { storage: props.storage } : {})} onNavigatePage={setPage} onReduceMotionChange={(m) => dispatch({ type: "SET_REDUCE_MOTION", reduceMotion: m })} onLanguageChange={(l) => dispatch({ type: "SET_LANGUAGE", language: l })} onEditClient={() => dispatch({ type: "RESET_ONBOARDING" })} />
      <main className="ty-main">
        {page === "chart" ? <ChartPane state={viewState} layout={chartLayout} setLayout={setChartLayout} viewport={viewport} dispatch={dispatch} aiConfigured={aiConfigured} onOpenByokSettings={openByokSettings} /> : null}
        {page === "milan" ? <MilanPage language={state.language} primary={toMilanPrimary(state.activeClient, moonLon)} aiConfigured={aiConfigured} {...(byok?.provider ? { aiProvider: byok.provider } : {})} {...(byok?.providerLabel ? { aiProviderLabel: byok.providerLabel } : {})} {...(aiModel ? { aiModelId: aiModel } : {})} {...(aiEp ? { aiEndpointUrl: aiEp } : {})} {...(aiKey ? { aiApiKey: aiKey } : {})} onOpenAiSettings={openByokSettings} /> : null}
        {page === "kutumba" ? <KutumbaPage language={state.language} members={state.kutumbaMembers} edges={state.familyEdges} kutumbaError={state.kutumbaError} cursorDateIso={state.timeTravel.cursorDateIso} playback={state.timeTravel.playback} stepUnit={state.timeTravel.stepUnit} birthDateIso={state.activeClient.birthDateIso} aiConfigured={aiConfigured} {...(byok?.provider ? { aiProvider: byok.provider } : {})} {...(byok?.providerLabel ? { aiProviderLabel: byok.providerLabel } : {})} {...(aiModel ? { aiModelId: aiModel } : {})} {...(aiEp ? { aiEndpointUrl: aiEp } : {})} {...(aiKey ? { aiApiKey: aiKey } : {})} onOpenAiSettings={openByokSettings} {...(moonLon !== undefined ? { moonLongitudeDeg: moonLon } : {})} onAddMember={(m) => dispatch({ type: "ADD_KUTUMBA_MEMBER", member: m })} onDeleteMember={(id) => dispatch({ type: "DELETE_KUTUMBA_MEMBER", memberId: id })} onScanFamilyMuhurta={() => { dispatch({ type: "HANDOFF_KUTUMBA_TO_MUHURTA" }); setPage("panchang"); }} onCursorChange={(d) => dispatch({ type: "TIME_SET_CURSOR", dateIso: d })} onStep={(delta) => dispatch({ type: "TIME_STEP", delta })} onUnitChange={(u) => dispatch({ type: "TIME_SET_UNIT", stepUnit: u })} onTogglePlayback={() => dispatch({ type: "TIME_SET_PLAYBACK", playback: state.timeTravel.playback === "PLAYING" ? "PAUSED" : "PLAYING" })} onTick={() => dispatch({ type: "TIME_TICK" })} onJumpBoundary={(k) => dispatch({ type: "TIME_JUMP_BOUNDARY", kind: k })} /> : null}
        {page === "numerology" ? <NumerologyPage language={state.language} fullName={state.activeClient.fullName} gender={state.activeClient.gender === "Female" ? "Female" : "Male"} birthDateIso={state.activeClient.birthDateIso} cursorDateIso={state.timeTravel.cursorDateIso} familyMembers={state.kutumbaMembers} familyLoShuCoverage={props.store ? props.store.familyLoShuCoverage : deriveFamilyLoShuCoverage(state.kutumbaMembers, state.activeClient.birthDateIso)} bidirectionalImpacts={props.store ? props.store.bidirectionalImpacts : deriveBidirectionalImpacts(state.kutumbaMembers, state.timeTravel.cursorDateIso)} houseCrossChecks={props.store ? props.store.houseCrossChecks : deriveHouseCrossChecks(state.kutumbaMembers)} onIdentityChange={(fullName, gender) => { const next = { ...state.activeClient, fullName, gender }; dispatch({ type: "SET_ACTIVE_CLIENT", profile: next }); props.onComputeChart?.(activeProfileToChartInput(next, state.language)); }} onNavigateKutumba={() => setPage("kutumba")} /> : null}
        {page === "panchang" ? <MilanAndMuhurtaBench language={state.language} pair={null} batchRankings={[]} muhurtaEvent={event} allowRikta={allowRikta} slots={[]} metrics={null} markers={[]} anchorDateIso={state.timeTravel.cursorDateIso} latitudeDeg={state.activeClient.latitudeDeg ?? 12.9716} longitudeDeg={state.activeClient.longitudeDeg ?? 77.5946} timezoneOffsetMinutes={state.activeClient.timezoneOffsetMinutes} natalMoonSignIndex={moonSign} natalMoonNakshatraIndex={moonNak} familyMembers={state.muhurtaHandoff.prePopulated ? state.muhurtaHandoff.members : deriveMuhurtaSeeds(state.kutumbaMembers)} onEventChange={setEvent} onToggleRikta={setAllowRikta} onSelectCandidate={() => setPage("milan")} /> : null}
        {page === "prashna" ? <PrashnaPane state={viewState} /> : null}
        {page === "ai_summaries" ? <AiSummariesPage activeClient={state.activeClient} chart={state.chart.status === "SUCCESS" ? state.chart.data : null} cursorDateIso={state.timeTravel.cursorDateIso} language={state.language} kutumbaMembers={state.kutumbaMembers} aiConfigured={aiConfigured} {...(byok?.provider ? { aiProvider: byok.provider } : {})} {...(aiModel ? { aiModelId: aiModel } : {})} {...(aiEp ? { endpointUrl: aiEp } : {})} {...(aiKey ? { apiKey: aiKey } : {})} {...(props.storage !== undefined ? { storage: props.storage } : {})} onOpenSettings={openByokSettings} /> : null}
        {page === "vault" ? <VaultPane state={viewState} layout={chartLayout} setLayout={setChartLayout} {...(props.storage !== undefined ? { storage: props.storage } : {})} baseUrl={baseUrl} dispatch={dispatch} onNavigatePage={setPage} /> : null}
      </main>
    </div>
  );
}
