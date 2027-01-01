import { useEffect, useState, type FormEvent } from "react"; import type { AiSummaryCacheEntry, SessionStorageLike } from "../ai/aiSummaryCache"; import type { LlmProviderId } from "../ai/llmClient";
import { GocharaDashaTimeline } from "../components/GocharaDashaTimeline";
import { HouseholdKundaliStrip } from "../components/kutumba/HouseholdKundaliStrip"; import { HouseMeshInspector } from "../components/kutumba/HouseMeshInspector";
import { KutumbaAshtakavarga } from "../components/kutumba/KutumbaAshtakavarga"; import { KutumbaInsights } from "../components/kutumba/KutumbaInsights"; import { StackedFamilyCharts, type StackedFamilyChartEntry } from "../components/kutumba/StackedFamilyCharts";
import { ChartToggleSwitch } from "../components/shared/ChartToggleSwitch"; import { DateInput } from "../components/shared/DateInput"; import { geocodePlaceWithStatus, lookupOfflineLocations, type GeocodingResult, type LocationSource } from "../data/geocoder";
import { getNakshatraName, getRashiName, getRelationLabel, translate } from "../i18n/i18n";
import { setChartModePreference } from "../state/chartPreferences";
import { SOLE_KUTUMBA_ROLES, computeMemberChart, deriveHouseMesh, deriveMemberKundalis, deriveMuhurtaSeeds, getActiveConsultationState, resolveMemberCharts, validateAddKutumbaMember, type ChartDisplayMode, type ConsultationStore, type KutumbaMemberRecord, type MuhurtaMemberSeed } from "../state/consultationStore";
import { type PlaybackStatus, type TimeStepUnit, type TransitBoundaryKind } from "../state/timeTravel";
import { IMMEDIATE_RELATIONS, type ChartOutput, type FamilyImpactEdge, type ImmediateRelation, type Language } from "../types/contracts";
import type { ByokRequestState } from "../types/state";
import { formatDDMMYYYY } from "../utils/dateFormat"; import { to24HourTime, type Meridiem } from "../utils/timeFormat"; import { NAKSHATRA_NAMES_EN as NAKSHATRAS, RASHI_NAMES_EN as RASHIS } from "../utils/clientNormalize";

export interface KutumbaPageProps {
  readonly store?: ConsultationStore; readonly members: readonly KutumbaMemberRecord[]; readonly edges: readonly FamilyImpactEdge[];
  readonly kutumbaError?: string | null; readonly cursorDateIso: string; readonly language?: Language;
  readonly chartMode?: ChartDisplayMode; readonly onChartModeChange?: (next: ChartDisplayMode) => void;
  readonly playback: PlaybackStatus; readonly stepUnit: TimeStepUnit;
  readonly birthDateIso?: string; readonly moonLongitudeDeg?: number; readonly primaryId?: string;
  readonly primaryName?: string; readonly primaryChart?: ChartOutput; readonly memberChartsById?: Readonly<Record<string, ChartOutput>>;
  readonly aiConfigured?: boolean; readonly aiProvider?: LlmProviderId; readonly aiProviderLabel?: string; readonly aiModelId?: string;
  readonly aiApiKey?: string; readonly aiEndpointUrl?: string; readonly aiState?: ByokRequestState; readonly aiCachedEntry?: AiSummaryCacheEntry | null;
  readonly sessionStorage?: SessionStorageLike | null;
  readonly onGenerateAi?: () => void; readonly onRefreshAi?: () => void; readonly onOpenAiSettings?: () => void;
  readonly onAddMember: (entry: KutumbaMemberRecord) => void; readonly onDeleteMember: (memberId: string) => void;
  readonly onClearMembers?: () => void; readonly onScanFamilyMuhurta?: (members: readonly MuhurtaMemberSeed[]) => void; readonly onCursorChange: (dateIso: string) => void;
  readonly onStep: (delta: number) => void; readonly onUnitChange: (unit: TimeStepUnit) => void;
  readonly onTogglePlayback: () => void; readonly onTick?: () => void; readonly onJumpBoundary: (kind: TransitBoundaryKind) => void;
}

const SRC_KEY: Record<LocationSource, string> = { online: "onboarding.srcOnline", offline: "onboarding.srcOffline", manual: "onboarding.srcManual" };
const locRashi = (name: string, lang: Language): string => { const i = RASHIS.findIndex((r) => r.toLowerCase() === name.trim().toLowerCase()); return i >= 0 ? getRashiName(i, lang) : name; }; const locNak = (name: string, lang: Language): string => { const i = NAKSHATRAS.findIndex((n) => n.toLowerCase() === name.trim().toLowerCase()); return i >= 0 ? getNakshatraName(i, lang) : name; };
const KT_CSS = `.ty-kt{box-sizing:border-box;max-width:100%;overflow-x:hidden;min-width:0;display:grid;gap:var(--space-5);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-kt-card{box-sizing:border-box;max-width:100%;min-width:0;background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-5);display:grid;gap:var(--space-4);box-shadow:var(--shadow-elevation-2);overflow-wrap:anywhere}.ty-kt-title{margin:0;font-size:var(--text-h2);font-weight:600}.ty-kt-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-kt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(148px,100%),1fr));gap:var(--space-3);align-items:end}.ty-kt-full{grid-column:1 / -1}.ty-kt-place{grid-column:1 / -1;width:100%;max-width:460px;min-width:0}.ty-kt-place-row{display:flex;flex-wrap:wrap;gap:var(--space-2);min-width:0;max-width:100%}.ty-kt-place-row .ty-kt-inp{flex:1 1 220px;min-width:0}.ty-kt-field{display:grid;gap:var(--space-1);position:relative;min-width:0}.ty-kt-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:var(--tracking-label)}.ty-kt-inp{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-kt-tob{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-kt-seg{width:54px;min-width:44px;text-align:center;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-1);font-size:var(--text-body-sm)}.ty-kt-ampm{display:inline-flex;padding:2px;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-muted);gap:2px}.ty-kt-ap{min-width:44px;border:1px solid transparent;border-radius:var(--radius-sm);background:transparent;color:var(--color-text-muted);font-size:var(--text-label);font-weight:600;cursor:pointer;padding:0 var(--space-2)}.ty-kt-ap[aria-pressed="true"]{background:var(--color-surface-elevated);border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-kt-sugg{position:absolute;top:100%;left:0;right:0;z-index:var(--z-modal);background:var(--color-surface-elevated);border:1px solid var(--color-border-accent);border-radius:var(--radius-md);box-shadow:var(--shadow-elevation-4);display:grid;max-height:200px;overflow-y:auto}.ty-kt-opt{width:100%;text-align:left;padding:var(--space-2) var(--space-3);border:0;border-bottom:1px solid var(--color-border-subtle);background:var(--color-surface-elevated);color:var(--color-text-primary);cursor:pointer;font-size:var(--text-body-sm)}.ty-kt-btn{padding:0 var(--space-4);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer;flex:0 0 auto}.ty-kt-btn:disabled{opacity:0.5;cursor:not-allowed}.ty-kt-btn:hover:not(:disabled){border-color:var(--color-border-accent)}.ty-kt-cta{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}.ty-kt-dng{border-color:var(--color-error-text);color:var(--color-error-text)}.ty-kt-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);min-width:0}.ty-kt-guard{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);padding:var(--space-2) var(--space-3);border:1px solid var(--color-error-text);border-radius:var(--radius-md);background:var(--color-surface-muted)}.ty-kt-item{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2);padding:var(--space-3) var(--space-4);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted);min-width:0;overflow-wrap:anywhere}.ty-kt-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-kt-err{padding:var(--space-2) var(--space-3);border:1px solid var(--color-error-text);border-radius:var(--radius-md);color:var(--color-error-text);font-size:var(--text-caption);margin:0}.ty-kt-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption);line-height:var(--leading-normal)}`;
const BLANK_DRAFT: KutumbaMemberRecord = { memberId: "", name: "", role: "Father", birthDateIso: "", tobUnknown: false, birthTimeLocal: "09:00:00", placeLabel: "", latitudeDeg: 0, longitudeDeg: 0, timezoneOffsetMinutes: 330, fallbackNakshatra: "Rohini", fallbackRashi: "Taurus" };
const digits2 = (raw: string): string => raw.replace(/\D+/g, "").slice(0, 2);
const safe24 = (hh: string, mm: string, ss: string, m: Meridiem): string => { try { return to24HourTime(hh, mm, ss || "00", m); } catch { return ""; } };
function KutumbaTobField(p: { readonly hh: string; readonly mm: string; readonly ss: string; readonly meridiem: Meridiem; readonly disabled: boolean; readonly lang: Language; readonly onChange: (hh: string, mm: string, ss: string, m: Meridiem) => void }) {
  const t24 = p.disabled ? "" : safe24(p.hh, p.mm, p.ss, p.meridiem);
  return (
    <div className="ty-kt-field ty-kt-full" data-time-24h={t24}>
      <label className="ty-kt-lbl" htmlFor="kt-tob-hh">{translate("onboarding.tob", p.lang)}</label>
      <div className="ty-kt-tob">
        <input id="kt-tob-hh" className="ty-touch-target ty-kt-seg ty-numeric" type="text" inputMode="numeric" maxLength={2} disabled={p.disabled} aria-label="Birth hour" value={p.hh} onChange={(e) => p.onChange(digits2(e.target.value), p.mm, p.ss, p.meridiem)} /><span aria-hidden="true">:</span>
        <input id="kt-tob-mm" className="ty-touch-target ty-kt-seg ty-numeric" type="text" inputMode="numeric" maxLength={2} disabled={p.disabled} aria-label="Birth minute" value={p.mm} onChange={(e) => p.onChange(p.hh, digits2(e.target.value), p.ss, p.meridiem)} /><span aria-hidden="true">:</span>
        <input id="kt-tob-ss" className="ty-touch-target ty-kt-seg ty-numeric" type="text" inputMode="numeric" maxLength={2} disabled={p.disabled} aria-label="Birth second" value={p.ss} onChange={(e) => p.onChange(p.hh, p.mm, digits2(e.target.value), p.meridiem)} />
        <div role="group" aria-label="AM or PM" className="ty-kt-ampm">{(["AM", "PM"] as const).map((m) => <button key={m} type="button" disabled={p.disabled} className="ty-touch-target ty-kt-ap" aria-pressed={p.meridiem === m} onClick={() => p.onChange(p.hh, p.mm, p.ss, m)}>{m}</button>)}</div>
        {t24 ? <span className="ty-kt-muted ty-numeric">{`24h: ${t24}`}</span> : null}
      </div>
    </div>
  );
}

function KutumbaPlaceField(p: { readonly draft: KutumbaMemberRecord; readonly src: LocationSource; readonly results: readonly GeocodingResult[]; readonly note: string; readonly lang: Language; readonly onType: (val: string) => void; readonly onLookup: () => void; readonly onPick: (r: GeocodingResult) => void }) {
  return (
    <div className="ty-kt-field ty-kt-place" data-place-field="true">
      <div className="ty-kt-row" style={{ justifyContent: "space-between" }}><label className="ty-kt-lbl" htmlFor="kt-place">{translate("onboarding.place", p.lang)}</label><span className="ty-kt-pill" data-location-source={p.src}>{translate(SRC_KEY[p.src], p.lang)}</span></div>
      <div className="ty-kt-place-row"><input id="kt-place" className="ty-touch-target ty-kt-inp" type="text" autoComplete="off" aria-autocomplete="list" placeholder={translate("familyUi.placeCityStateCountry", p.lang)} value={p.draft.placeLabel} onChange={(e) => p.onType(e.target.value)} /><button type="button" className="ty-touch-target ty-kt-btn" onClick={p.onLookup}>{translate("onboarding.lookup", p.lang)}</button></div>
      {p.note ? <p className="ty-kt-muted" role="status">{p.note}</p> : null}
      {p.results.length > 0 ? <div role="listbox" aria-label={translate("onboarding.place", p.lang)} className="ty-kt-sugg">{p.results.map((r) => <button key={r.id} type="button" role="option" aria-selected={false} className="ty-touch-target ty-kt-opt" onClick={() => p.onPick(r)}>{`${r.name}${r.region ? `, ${r.region}` : ""} · ${r.tzLabel} (${translate(SRC_KEY[r.source], p.lang)})`}</button>)}</div> : null}
    </div>
  );
}

function MemberForm(p: { readonly members: readonly KutumbaMemberRecord[]; readonly lang: Language; readonly onAdd: (m: KutumbaMemberRecord) => void; readonly onClearAll: () => void }) {
  const { lang } = p;
  const [draft, setDraft] = useState<KutumbaMemberRecord>(BLANK_DRAFT);
  const [hh, setHh] = useState("09"); const [mm, setMm] = useState("00"); const [ss, setSs] = useState("00"); const [mer, setMer] = useState<Meridiem>("AM");
  const [src, setSrc] = useState<LocationSource>("offline"); const [results, setResults] = useState<readonly GeocodingResult[]>([]);
  const [note, setNote] = useState(""); const [localErr, setLocalErr] = useState<string | null>(null); const [confirmClear, setConfirmClear] = useState(false);
  const patch = (next: Partial<KutumbaMemberRecord>): void => { setLocalErr(null); setDraft((prev) => ({ ...prev, ...next })); };
  const onTob = (nh: string, nm: string, ns: string, nmer: Meridiem): void => { setHh(nh); setMm(nm); setSs(ns); setMer(nmer); patch({ birthTimeLocal: safe24(nh, nm, ns, nmer) }); };
  const runLookup = (): void => { void geocodePlaceWithStatus(draft.placeLabel, draft.birthDateIso, draft.birthTimeLocal).then((out) => { setResults(out.results); setNote(out.notice); setSrc(out.status === "online" ? "online" : "offline"); }); };
  const pickPlace = (r: GeocodingResult): void => { patch({ placeLabel: r.region ? `${r.name}, ${r.region}` : r.name, latitudeDeg: r.latitudeDeg, longitudeDeg: r.longitudeDeg, timezoneOffsetMinutes: r.timezoneOffsetMinutes }); setSrc(r.source); setNote(translate("onboarding.selected", lang, { name: r.name, source: translate(SRC_KEY[r.source], lang) })); setResults([]); };
  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault(); const tob = draft.tobUnknown ? "" : safe24(hh, mm, ss, mer);
    if (!draft.name.trim() || !draft.birthDateIso) { setLocalErr(translate("onboarding.errFields", lang)); return; }
    if (!draft.tobUnknown && !tob) { setLocalErr(translate("onboarding.errTob", lang)); return; }
    const candidate: KutumbaMemberRecord = { ...draft, birthTimeLocal: tob, memberId: `kt-${Date.now()}-${p.members.length}`, name: draft.name.trim() };
    const check = validateAddKutumbaMember(p.members, candidate); if (!check.ok) { setLocalErr(check.reason); return; }
    p.onAdd(candidate); setDraft({ ...BLANK_DRAFT, role: SOLE_KUTUMBA_ROLES.includes(draft.role) ? "Sister" : draft.role }); setResults([]); setNote("");
  };
  const used = (rel: ImmediateRelation): boolean => SOLE_KUTUMBA_ROLES.includes(rel) && p.members.some((m) => m.role === rel);
  return (
    <form className="ty-kt-card" onSubmit={submit} aria-label={translate("ui.addFamilyMember", lang)}><h3 className="ty-kt-h3">{translate("ui.addFamilyMember", lang)}</h3>
      <div className="ty-kt-grid">
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-role">{translate("family.focusLabel", lang)}</label><select id="kt-role" className="ty-touch-target ty-kt-inp" aria-label={translate("family.focusLabel", lang)} value={draft.role} onChange={(e) => { const r = IMMEDIATE_RELATIONS.find((x) => x === e.target.value); if (r) patch({ role: r }); }}>{IMMEDIATE_RELATIONS.map((rel) => <option key={rel} value={rel}>{`${getRelationLabel(rel, lang)}${used(rel) ? " (1/1)" : ""}`}</option>)}</select></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-name">{translate("onboarding.name", lang)}</label><input id="kt-name" className="ty-touch-target ty-kt-inp" type="text" required placeholder={translate("onboarding.namePlaceholder", lang)} value={draft.name} onChange={(e) => patch({ name: e.target.value })} /></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-dob">{translate("onboarding.dob", lang)}</label><DateInput id="kt-dob" className="ty-kt-inp" required value={draft.birthDateIso} ariaLabel={translate("onboarding.dob", lang)} onChange={(iso) => patch({ birthDateIso: iso })} /></div>
        <KutumbaTobField hh={hh} mm={mm} ss={ss} meridiem={mer} disabled={draft.tobUnknown} lang={lang} onChange={onTob} />
        <KutumbaPlaceField draft={draft} src={src} results={results} note={note} lang={lang} onType={(val) => { patch({ placeLabel: val }); setResults(lookupOfflineLocations(val, draft.birthDateIso, draft.birthTimeLocal, 5)); }} onLookup={runLookup} onPick={pickPlace} />
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-lat">{translate("onboarding.latitude", lang)}</label><input id="kt-lat" className="ty-touch-target ty-kt-inp ty-numeric" type="number" step="0.0001" value={draft.latitudeDeg} onChange={(e) => { patch({ latitudeDeg: Number(e.target.value) }); setSrc("manual"); }} /></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-lon">{translate("onboarding.longitude", lang)}</label><input id="kt-lon" className="ty-touch-target ty-kt-inp ty-numeric" type="number" step="0.0001" value={draft.longitudeDeg} onChange={(e) => { patch({ longitudeDeg: Number(e.target.value) }); setSrc("manual"); }} /></div>
      </div>
      <label className="ty-kt-row ty-touch-target" style={{ cursor: "pointer", fontSize: "var(--text-label)" }}><input type="checkbox" checked={draft.tobUnknown} onChange={(e) => patch({ tobUnknown: e.target.checked })} /><span>{translate("ui.tobUnknown", lang)}</span></label>
      {draft.tobUnknown ? <div className="ty-kt-grid"><div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-nak">{translate("chartView.nakshatra", lang)}</label><select id="kt-nak" className="ty-touch-target ty-kt-inp" value={draft.fallbackNakshatra} onChange={(e) => patch({ fallbackNakshatra: e.target.value })}>{NAKSHATRAS.map((n, i) => <option key={n} value={n}>{getNakshatraName(i, lang)}</option>)}</select></div><div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-rashi">{translate("glossary.rashi.label", lang)}</label><select id="kt-rashi" className="ty-touch-target ty-kt-inp" value={draft.fallbackRashi} onChange={(e) => patch({ fallbackRashi: e.target.value })}>{RASHIS.map((r, i) => <option key={r} value={r}>{getRashiName(i, lang)}</option>)}</select></div></div> : null}
      {localErr ? <p className="ty-kt-err" role="alert">{localErr}</p> : null}
      <div className="ty-kt-row"><button type="submit" className="ty-touch-target ty-kt-btn ty-kt-cta">{translate("ui.saveFamilyMember", lang)}</button><button type="button" className="ty-touch-target ty-kt-btn ty-kt-dng" disabled={p.members.length === 0} onClick={() => setConfirmClear(true)}>{translate("ui.clearFamilyRecords", lang)}</button>{confirmClear ? <div role="alertdialog" aria-label={translate("ui.confirmClear", lang)} className="ty-kt-guard"><span className="ty-kt-muted">{translate("ui.confirmClearMsg", lang)}</span><button type="button" className="ty-touch-target ty-kt-btn ty-kt-dng" onClick={() => { p.onClearAll(); setConfirmClear(false); }}>{translate("ui.confirmClear", lang)}</button><button type="button" className="ty-touch-target ty-kt-btn" onClick={() => setConfirmClear(false)}>{translate("ui.cancel", lang)}</button></div> : null}</div>
    </form>
  );
}

function useLiveKutumba(props: KutumbaPageProps) {
  const [, bump] = useState(0); const [localMode, setLocalMode] = useState<ChartDisplayMode>("natal");
  useEffect(() => { if (!props.store) return; return props.store.subscribe(() => bump((n) => n + 1)); }, [props.store]);
  const st = props.store?.getState() ?? getActiveConsultationState(); const members = props.store ? props.store.getState().kutumbaMembers : props.members;
  const lang: Language = props.language ?? st?.language ?? "en"; const aya = st?.activeAyanamsha ?? "Lahiri";
  const pName = props.primaryName ?? st?.activeClient.fullName ?? ""; const pDob = props.birthDateIso ?? st?.activeClient.birthDateIso ?? "";
  const pPlace = st?.activeClient.placeLabel ?? ""; const pTime = st?.activeClient.birthTimeLocal ?? ""; const pLat = st?.activeClient.latitudeDeg ?? 12.9716; const pLon = st?.activeClient.longitudeDeg ?? 77.5946;
  const pTobUnk = Boolean(st?.activeClient.birthTimeApproximate || props.primaryChart?.input.birthTimeApproximate);
  const pSeed: KutumbaMemberRecord = { memberId: props.primaryId ?? st?.primaryProfileId ?? "primary", name: pName, role: "Father", birthDateIso: pDob, tobUnknown: pTobUnk, birthTimeLocal: pTime, placeLabel: pPlace, latitudeDeg: pLat, longitudeDeg: pLon, timezoneOffsetMinutes: st?.activeClient.timezoneOffsetMinutes ?? 330, fallbackNakshatra: "Ashwini", fallbackRashi: "Aries" };
  const pChart = props.primaryChart ?? (st?.chart.status === "SUCCESS" ? st.chart.data : undefined) ?? (computeMemberChart(pSeed, lang, aya) ?? undefined);
  const memberChartsById = resolveMemberCharts(members, props.memberChartsById, lang, aya); const chartMode: ChartDisplayMode = props.chartMode ?? st?.chartMode ?? localMode;
  const setChartMode = (next: ChartDisplayMode): void => { setChartModePreference(next); if (props.store) props.store.setChartMode(next); if (props.chartMode === undefined) setLocalMode(next); props.onChartModeChange?.(next); };
  return { members, error: props.store ? props.store.getState().kutumbaError : props.kutumbaError, chartMode, setChartMode, primaryDob: pDob, primaryId: pSeed.memberId, primaryName: pName, primaryChart: pChart, primaryTobUnknown: pTobUnk, primaryPlace: pPlace, primaryTime: pTime, primaryLat: pLat, primaryLon: pLon, memberChartsById, addMember: (m: KutumbaMemberRecord) => { if (props.store) props.store.addMember(m); else props.onAddMember(m); }, deleteMember: (id: string) => { if (props.store) props.store.deleteMember(id); else props.onDeleteMember(id); }, clearMembers: () => { if (props.store) props.store.clearFamilyRecords(); else if (props.onClearMembers) props.onClearMembers(); else for (const m of members) props.onDeleteMember(m.memberId); } };
}
export function KutumbaPage(props: KutumbaPageProps) {
  const live = useLiveKutumba(props); const lang: Language = props.language ?? "en";
  const kundalis = deriveMemberKundalis(live.members, live.memberChartsById, props.cursorDateIso);
  const primaryRec: KutumbaMemberRecord = { memberId: live.primaryId || "primary", name: live.primaryName || translate("mesh.activeClient", lang), role: "Father", birthDateIso: live.primaryDob || "1990-01-01", tobUnknown: live.primaryTobUnknown, birthTimeLocal: live.primaryTime, placeLabel: live.primaryPlace, latitudeDeg: live.primaryLat, longitudeDeg: live.primaryLon, fallbackNakshatra: "Ashwini", fallbackRashi: "Aries" };
  const meshPairs = live.members.length > 0 ? deriveHouseMesh(primaryRec, live.members, props.cursorDateIso, live.primaryChart, live.memberChartsById) : [];
  const pKundali = deriveMemberKundalis([primaryRec], live.primaryChart ? { [primaryRec.memberId]: live.primaryChart } : undefined, props.cursorDateIso)[0];
  const stackedEntries: readonly StackedFamilyChartEntry[] = [...(pKundali ? [{ id: "__client__", name: primaryRec.name, roleLabel: translate("mesh.activeClient", lang), birthDateIso: live.primaryDob, tobUnknown: live.primaryTobUnknown, moonSignIndex: pKundali.moonSignIndex, moonNakshatra: locNak(pKundali.moonNakshatra, lang), moonPada: pKundali.moonPada, lagnaSignIndex: pKundali.lagnaSignIndex, activeMd: pKundali.activeMd, activeAd: pKundali.activeAd, chart: live.primaryChart }] : []), ...kundalis.map((k) => ({ id: k.memberId, name: k.name, roleLabel: getRelationLabel(k.role, lang), birthDateIso: k.birthDateIso, tobUnknown: k.tobUnknown, moonSignIndex: k.moonSignIndex, moonNakshatra: locNak(k.moonNakshatra, lang), moonPada: k.moonPada, lagnaSignIndex: k.lagnaSignIndex, activeMd: k.activeMd, activeAd: k.activeAd, chart: k.chart ?? live.memberChartsById[k.memberId] }))];
  const handleScan = (): void => { const seeds = props.store ? props.store.scanFamilyMuhurta() : deriveMuhurtaSeeds(live.members); props.onScanFamilyMuhurta?.(seeds); };
  return (
    <><style>{KT_CSS}</style><div className="ty-kt" lang={lang} data-kutumba-chart-mode={live.chartMode}>
      <div className="ty-kt-card">
        <div className="ty-kt-row" style={{ justifyContent: "space-between" }}><h2 className="ty-kt-title">{translate("ui.kutumbaHeading", lang)}</h2><div className="ty-kt-row no-print"><ChartToggleSwitch checked={live.chartMode === "gochara"} offLabel={translate("chartView.modeNatal", lang)} onLabel={translate("chartView.modeGochara", lang)} ariaLabel={translate("chartView.modeSwitchAria", lang)} testId="kutumba-chart-mode" onChange={(c) => live.setChartMode(c ? "gochara" : "natal")} />{live.chartMode === "gochara" ? <span className="ty-kt-pill ty-numeric">{formatDDMMYYYY(props.cursorDateIso)}</span> : null}<button type="button" className="ty-touch-target ty-kt-btn ty-kt-cta" disabled={live.members.length === 0} onClick={handleScan}>{translate("ui.scanFamilyMuhurta", lang)}</button></div></div>
        <p className="ty-kt-muted">{translate("ui.kutumbaDesc", lang)}</p>
        {live.error ? <p className="ty-kt-err" role="alert">{live.error}</p> : null}
      </div>
      <MemberForm members={live.members} lang={lang} onAdd={live.addMember} onClearAll={live.clearMembers} />
      <section className="ty-kt-card" aria-label={translate("ui.savedFamilyTitle", lang, { count: live.members.length })}>
        <h3 className="ty-kt-h3">{translate("ui.savedFamilyTitle", lang, { count: live.members.length })}</h3>
        {live.members.length === 0 ? <p className="ty-kt-muted">{translate("ui.noFamilySaved", lang)}</p> : live.members.map((m, idx) => { const k = kundalis[idx]; const lLbl = k?.lagnaSignName ? `${translate("ui.memberLagna", lang)}: ${locRashi(k.lagnaSignName, lang)}` : m.tobUnknown ? translate("mesh.tobUnknownBadge", lang) : `${translate("ui.memberLagna", lang)}: ${translate("chartView.pending", lang)}`; const rLbl = locRashi(k?.moonSignName ?? m.fallbackRashi, lang); const nLbl = locNak(k?.moonNakshatra ?? m.fallbackNakshatra, lang); return (
          <div key={m.memberId} className="ty-kt-item"><div><strong>{`${m.name} (${getRelationLabel(m.role, lang)})`}</strong><p className="ty-kt-muted ty-numeric">{`${formatDDMMYYYY(m.birthDateIso)} · ${m.tobUnknown ? `${locNak(m.fallbackNakshatra, lang)} / ${locRashi(m.fallbackRashi, lang)}` : (m.birthTimeLocal || "—")} · ${m.placeLabel || "—"}`}</p><p className="ty-kt-muted">{`${lLbl} · ${rLbl} / ${nLbl}`}</p></div><button type="button" className="ty-touch-target ty-kt-btn" onClick={() => live.deleteMember(m.memberId)}>{translate("ui.delete", lang)}</button></div>
        ); })}
      </section>
      <HouseholdKundaliStrip clientName={live.primaryName} clientBirthDateIso={live.primaryDob} clientChart={live.primaryChart} clientTobUnknown={live.primaryTobUnknown} memberKundalis={kundalis} chartsById={live.memberChartsById} chartMode={live.chartMode} cursorDateIso={props.cursorDateIso} onChartModeChange={live.setChartMode} language={lang} />
      <StackedFamilyCharts entries={stackedEntries} cursorDateIso={props.cursorDateIso} language={lang} chartMode={live.chartMode} />
      <KutumbaAshtakavarga entries={stackedEntries} language={lang} />
      <HouseMeshInspector pairs={meshPairs} clientName={primaryRec.name} showPriorityBands={false} cursorDateIso={props.cursorDateIso} language={lang} />
      {live.members.length > 0 ? <KutumbaInsights members={live.members} memberKundalis={kundalis} meshPairs={meshPairs} memberChartsById={live.memberChartsById} primaryChart={live.primaryChart} primaryTobUnknown={live.primaryTobUnknown} primaryName={primaryRec.name} cursorDateIso={props.cursorDateIso} language={lang} primaryId={live.primaryId} {...(live.primaryDob ? { primaryBirthDateIso: live.primaryDob } : {})} /> : null}
      <GocharaDashaTimeline cursorDateIso={props.cursorDateIso} playback={props.playback} stepUnit={props.stepUnit} language={lang} onCursorChange={props.onCursorChange} onStep={props.onStep} onUnitChange={props.onUnitChange} onTogglePlayback={props.onTogglePlayback} onJumpBoundary={props.onJumpBoundary} {...(live.primaryDob ? { birthDateIso: live.primaryDob } : {})} {...(props.moonLongitudeDeg !== undefined ? { moonLongitudeDeg: props.moonLongitudeDeg } : {})} {...(props.onTick ? { onTick: props.onTick } : {})} />
    </div></>
  );
}
