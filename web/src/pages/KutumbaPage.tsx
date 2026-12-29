import { useEffect, useState, type FormEvent } from "react";
import type { AiSummaryCacheEntry, SessionStorageLike } from "../ai/aiSummaryCache";
import type { LlmProviderId } from "../ai/llmClient";
import { GocharaDashaTimeline } from "../components/GocharaDashaTimeline";
import { KutumbaInsights } from "../components/kutumba/KutumbaInsights";
import { geocodePlaceWithStatus, lookupOfflineLocations, type GeocodingResult, type LocationSource } from "../data/geocoder";
import { SOLE_KUTUMBA_ROLES, validateAddKutumbaMember, type ConsultationStore, type KutumbaMemberRecord } from "../state/consultationStore";
import { type PlaybackStatus, type TimeStepUnit, type TransitBoundaryKind } from "../state/timeTravel";
import { IMMEDIATE_RELATIONS, type FamilyImpactEdge, type ImmediateRelation, type Language } from "../types/contracts";
import type { ByokRequestState } from "../types/state";
import { formatDDMMYYYY } from "../utils/dateFormat";
import { to24HourTime, type Meridiem } from "../utils/timeFormat";

export interface KutumbaPageProps {
  readonly store?: ConsultationStore; readonly members: readonly KutumbaMemberRecord[]; readonly edges: readonly FamilyImpactEdge[];
  readonly kutumbaError?: string | null; readonly cursorDateIso: string; readonly language?: Language;
  readonly playback: PlaybackStatus; readonly stepUnit: TimeStepUnit;
  readonly birthDateIso?: string; readonly moonLongitudeDeg?: number; readonly primaryId?: string;
  readonly aiConfigured?: boolean; readonly aiProvider?: LlmProviderId; readonly aiProviderLabel?: string; readonly aiModelId?: string;
  readonly aiApiKey?: string; readonly aiEndpointUrl?: string; readonly aiState?: ByokRequestState; readonly aiCachedEntry?: AiSummaryCacheEntry | null;
  readonly sessionStorage?: SessionStorageLike | null;
  readonly onGenerateAi?: () => void; readonly onRefreshAi?: () => void; readonly onOpenAiSettings?: () => void;
  readonly onAddMember: (entry: KutumbaMemberRecord) => void; readonly onDeleteMember: (memberId: string) => void;
  readonly onClearMembers?: () => void; readonly onCursorChange: (dateIso: string) => void;
  readonly onStep: (delta: number) => void; readonly onUnitChange: (unit: TimeStepUnit) => void;
  readonly onTogglePlayback: () => void; readonly onTick?: () => void; readonly onJumpBoundary: (kind: TransitBoundaryKind) => void;
}

const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const NAKSHATRAS = ["Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra", "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni", "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha", "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati"] as const;
const SRC_BADGE: Record<LocationSource, string> = { online: "Online", offline: "Offline", manual: "Manual" };
const KT_CSS = `.ty-kt{display:grid;gap:var(--space-5);font-family:var(--font-sans);color:var(--color-text-primary)}.ty-kt-card{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-5);display:grid;gap:var(--space-4);box-shadow:var(--shadow-elevation-2)}.ty-kt-title{margin:0;font-size:var(--text-h2);font-weight:600}.ty-kt-h3{margin:0;font-size:var(--text-h3);font-weight:600}.ty-kt-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(148px,1fr));gap:var(--space-3);align-items:end}.ty-kt-full{grid-column:1 / -1}.ty-kt-field{display:grid;gap:var(--space-1);position:relative}.ty-kt-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:var(--tracking-label)}.ty-kt-inp{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-kt-tob{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-kt-seg{width:54px;min-width:44px;text-align:center;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-1);font-size:var(--text-body-sm)}.ty-kt-ampm{display:inline-flex;padding:2px;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-muted);gap:2px}.ty-kt-ap{min-width:44px;border:1px solid transparent;border-radius:var(--radius-sm);background:transparent;color:var(--color-text-muted);font-size:var(--text-label);font-weight:600;cursor:pointer;padding:0 var(--space-2)}.ty-kt-ap[aria-pressed="true"]{background:var(--color-surface-elevated);border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-kt-sugg{position:absolute;top:100%;left:0;right:0;z-index:var(--z-modal);background:var(--color-surface-elevated);border:1px solid var(--color-border-accent);border-radius:var(--radius-md);box-shadow:var(--shadow-elevation-4);display:grid;max-height:200px;overflow-y:auto}.ty-kt-opt{width:100%;text-align:left;padding:var(--space-2) var(--space-3);border:0;border-bottom:1px solid var(--color-border-subtle);background:var(--color-surface-elevated);color:var(--color-text-primary);cursor:pointer;font-size:var(--text-body-sm)}.ty-kt-btn{padding:0 var(--space-4);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer}.ty-kt-btn:disabled{opacity:0.5;cursor:not-allowed}.ty-kt-btn:hover:not(:disabled){border-color:var(--color-border-accent)}.ty-kt-cta{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}.ty-kt-dng{border-color:var(--color-error-text);color:var(--color-error-text)}.ty-kt-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}.ty-kt-guard{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2);padding:var(--space-2) var(--space-3);border:1px solid var(--color-error-text);border-radius:var(--radius-md);background:var(--color-surface-muted)}.ty-kt-item{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2);padding:var(--space-3) var(--space-4);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted)}.ty-kt-pill{display:inline-flex;align-items:center;padding:2px var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);font-size:var(--text-caption);font-weight:600}.ty-kt-err{padding:var(--space-2) var(--space-3);border:1px solid var(--color-error-text);border-radius:var(--radius-md);color:var(--color-error-text);font-size:var(--text-caption);margin:0}.ty-kt-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption);line-height:var(--leading-normal)}`;
const BLANK_DRAFT: KutumbaMemberRecord = {
  memberId: "", name: "", role: "Father", birthDateIso: "", tobUnknown: false, birthTimeLocal: "09:00:00",
  placeLabel: "", latitudeDeg: 0, longitudeDeg: 0, timezoneOffsetMinutes: 330, fallbackNakshatra: "Rohini", fallbackRashi: "Taurus",
};
const digits2 = (raw: string): string => raw.replace(/\D+/g, "").slice(0, 2);
const safe24 = (hh: string, mm: string, ss: string, m: Meridiem): string => { try { return to24HourTime(hh, mm, ss || "00", m); } catch { return ""; } };

function KutumbaTobField(p: {
  readonly hh: string; readonly mm: string; readonly ss: string; readonly meridiem: Meridiem; readonly disabled: boolean;
  readonly onChange: (hh: string, mm: string, ss: string, m: Meridiem) => void;
}) {
  const t24 = p.disabled ? "" : safe24(p.hh, p.mm, p.ss, p.meridiem);
  return (
    <div className="ty-kt-field ty-kt-full" data-time-24h={t24}>
      <label className="ty-kt-lbl" htmlFor="kt-tob-hh">TOB (HH:MM:SS + AM/PM)</label>
      <div className="ty-kt-tob">
        <input id="kt-tob-hh" className="ty-touch-target ty-kt-seg ty-numeric" type="text" inputMode="numeric" maxLength={2} disabled={p.disabled} aria-label="Member birth hour" value={p.hh} onChange={(e) => p.onChange(digits2(e.target.value), p.mm, p.ss, p.meridiem)} /><span aria-hidden="true">:</span>
        <input id="kt-tob-mm" className="ty-touch-target ty-kt-seg ty-numeric" type="text" inputMode="numeric" maxLength={2} disabled={p.disabled} aria-label="Member birth minute" value={p.mm} onChange={(e) => p.onChange(p.hh, digits2(e.target.value), p.ss, p.meridiem)} /><span aria-hidden="true">:</span>
        <input id="kt-tob-ss" className="ty-touch-target ty-kt-seg ty-numeric" type="text" inputMode="numeric" maxLength={2} disabled={p.disabled} aria-label="Member birth second" value={p.ss} onChange={(e) => p.onChange(p.hh, p.mm, digits2(e.target.value), p.meridiem)} />
        <div role="group" aria-label="AM or PM" className="ty-kt-ampm">{(["AM", "PM"] as const).map((m) => <button key={m} type="button" disabled={p.disabled} className="ty-touch-target ty-kt-ap" aria-pressed={p.meridiem === m} onClick={() => p.onChange(p.hh, p.mm, p.ss, m)}>{m}</button>)}</div>
        {t24 ? <span className="ty-kt-muted ty-numeric">{`24h: ${t24}`}</span> : null}
      </div>
    </div>
  );
}

function KutumbaPlaceField(p: {
  readonly draft: KutumbaMemberRecord; readonly src: LocationSource; readonly results: readonly GeocodingResult[]; readonly note: string;
  readonly onType: (val: string) => void; readonly onLookup: () => void; readonly onPick: (r: GeocodingResult) => void;
}) {
  return (
    <div className="ty-kt-field ty-kt-full">
      <div className="ty-kt-row" style={{ justifyContent: "space-between" }}><label className="ty-kt-lbl" htmlFor="kt-place">Place of Birth</label><span className="ty-kt-pill" data-location-source={p.src}>{SRC_BADGE[p.src]}</span></div>
      <div style={{ display: "flex", gap: "var(--space-2)" }}><input id="kt-place" className="ty-touch-target ty-kt-inp" type="text" autoComplete="off" aria-autocomplete="list" placeholder="Search city (live or offline)" value={p.draft.placeLabel} onChange={(e) => p.onType(e.target.value)} /><button type="button" className="ty-touch-target ty-kt-btn" onClick={p.onLookup}>Lookup</button></div>
      {p.note ? <p className="ty-kt-muted" role="status">{p.note}</p> : null}
      {p.results.length > 0 ? <div role="listbox" aria-label="Kutumba location suggestions" className="ty-kt-sugg">{p.results.map((r) => <button key={r.id} type="button" role="option" aria-selected={false} className="ty-touch-target ty-kt-opt" onClick={() => p.onPick(r)}>{`${r.name}${r.region ? `, ${r.region}` : ""} · ${r.tzLabel} (${r.source})`}</button>)}</div> : null}
    </div>
  );
}

function MemberForm(p: { readonly members: readonly KutumbaMemberRecord[]; readonly onAdd: (m: KutumbaMemberRecord) => void; readonly onClearAll: () => void }) {
  const [draft, setDraft] = useState<KutumbaMemberRecord>(BLANK_DRAFT);
  const [hh, setHh] = useState("09"); const [mm, setMm] = useState("00"); const [ss, setSs] = useState("00"); const [mer, setMer] = useState<Meridiem>("AM");
  const [src, setSrc] = useState<LocationSource>("offline"); const [results, setResults] = useState<readonly GeocodingResult[]>([]);
  const [note, setNote] = useState(""); const [localErr, setLocalErr] = useState<string | null>(null); const [confirmClear, setConfirmClear] = useState(false);
  const patch = (next: Partial<KutumbaMemberRecord>): void => { setLocalErr(null); setDraft((prev) => ({ ...prev, ...next })); };
  const onTob = (nh: string, nm: string, ns: string, nmer: Meridiem): void => { setHh(nh); setMm(nm); setSs(ns); setMer(nmer); patch({ birthTimeLocal: safe24(nh, nm, ns, nmer) }); };
  const runLookup = (): void => { void geocodePlaceWithStatus(draft.placeLabel, draft.birthDateIso, draft.birthTimeLocal).then((out) => { setResults(out.results); setNote(out.notice); setSrc(out.status === "online" ? "online" : "offline"); }); };
  const pickPlace = (r: GeocodingResult): void => { patch({ placeLabel: r.region ? `${r.name}, ${r.region}` : r.name, latitudeDeg: r.latitudeDeg, longitudeDeg: r.longitudeDeg, timezoneOffsetMinutes: r.timezoneOffsetMinutes }); setSrc(r.source); setNote(`${r.name} selected (${r.source}).`); setResults([]); };
  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault(); const tob = draft.tobUnknown ? "" : safe24(hh, mm, ss, mer);
    if (!draft.name.trim() || !draft.birthDateIso) { setLocalErr("Enter member Name and DOB."); return; }
    if (!draft.tobUnknown && !tob) { setLocalErr("Enter valid TOB (HH 01–12, MM/SS 00–59)."); return; }
    const candidate: KutumbaMemberRecord = { ...draft, birthTimeLocal: tob, memberId: `kt-${Date.now()}-${p.members.length}`, name: draft.name.trim() };
    const check = validateAddKutumbaMember(p.members, candidate); if (!check.ok) { setLocalErr(check.reason); return; }
    p.onAdd(candidate); setDraft({ ...BLANK_DRAFT, role: SOLE_KUTUMBA_ROLES.includes(draft.role) ? "Sister" : draft.role }); setResults([]); setNote("");
  };
  const used = (rel: ImmediateRelation): boolean => SOLE_KUTUMBA_ROLES.includes(rel) && p.members.some((m) => m.role === rel);
  return (
    <form className="ty-kt-card" onSubmit={submit} aria-label="Add family member"><h3 className="ty-kt-h3">Add Family Member</h3>
      <div className="ty-kt-grid">
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-role">Role</label><select id="kt-role" className="ty-touch-target ty-kt-inp" aria-label="Role" value={draft.role} onChange={(e) => { const r = IMMEDIATE_RELATIONS.find((x) => x === e.target.value); if (r) patch({ role: r }); }}>{IMMEDIATE_RELATIONS.map((rel) => <option key={rel} value={rel}>{`${rel}${used(rel) ? " (1/1 used)" : ""}`}</option>)}</select></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-name">Name</label><input id="kt-name" className="ty-touch-target ty-kt-inp" type="text" required placeholder="Full name" value={draft.name} onChange={(e) => patch({ name: e.target.value })} /></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-dob">DOB</label><input id="kt-dob" className="ty-touch-target ty-kt-inp ty-numeric" type="date" required value={draft.birthDateIso} onChange={(e) => patch({ birthDateIso: e.target.value })} /></div>
        <KutumbaTobField hh={hh} mm={mm} ss={ss} meridiem={mer} disabled={draft.tobUnknown} onChange={onTob} />
        <KutumbaPlaceField draft={draft} src={src} results={results} note={note} onType={(val) => { patch({ placeLabel: val }); setResults(lookupOfflineLocations(val, draft.birthDateIso, draft.birthTimeLocal, 5)); }} onLookup={runLookup} onPick={pickPlace} />
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-lat">Latitude</label><input id="kt-lat" className="ty-touch-target ty-kt-inp ty-numeric" type="number" step="0.0001" value={draft.latitudeDeg} onChange={(e) => { patch({ latitudeDeg: Number(e.target.value) }); setSrc("manual"); }} /></div>
        <div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-lon">Longitude</label><input id="kt-lon" className="ty-touch-target ty-kt-inp ty-numeric" type="number" step="0.0001" value={draft.longitudeDeg} onChange={(e) => { patch({ longitudeDeg: Number(e.target.value) }); setSrc("manual"); }} /></div>
      </div>
      <label className="ty-kt-row ty-touch-target" style={{ cursor: "pointer", fontSize: "var(--text-label)" }}><input type="checkbox" checked={draft.tobUnknown} onChange={(e) => patch({ tobUnknown: e.target.checked })} /><span>TOB unknown — use Nakshatra &amp; Rashi fallback</span></label>
      {draft.tobUnknown ? <div className="ty-kt-grid"><div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-nak">Nakshatra</label><select id="kt-nak" className="ty-touch-target ty-kt-inp" value={draft.fallbackNakshatra} onChange={(e) => patch({ fallbackNakshatra: e.target.value })}>{NAKSHATRAS.map((n) => <option key={n} value={n}>{n}</option>)}</select></div><div className="ty-kt-field"><label className="ty-kt-lbl" htmlFor="kt-rashi">Rashi</label><select id="kt-rashi" className="ty-touch-target ty-kt-inp" value={draft.fallbackRashi} onChange={(e) => patch({ fallbackRashi: e.target.value })}>{RASHIS.map((r) => <option key={r} value={r}>{r}</option>)}</select></div></div> : null}
      {localErr ? <p className="ty-kt-err" role="alert">{localErr}</p> : null}
      <div className="ty-kt-row">
        <button type="submit" className="ty-touch-target ty-kt-btn ty-kt-cta">Save Family Member</button>
        <button type="button" className="ty-touch-target ty-kt-btn ty-kt-dng" disabled={p.members.length === 0} onClick={() => setConfirmClear(true)}>Clear Family Records</button>
        {confirmClear ? <div role="alertdialog" aria-label="Confirm clearing family records" className="ty-kt-guard"><span className="ty-kt-muted">Remove all saved relatives for this client only?</span><button type="button" className="ty-touch-target ty-kt-btn ty-kt-dng" onClick={() => { p.onClearAll(); setConfirmClear(false); }}>Confirm Clear</button><button type="button" className="ty-touch-target ty-kt-btn" onClick={() => setConfirmClear(false)}>Cancel</button></div> : null}
      </div>
    </form>
  );
}

function useLiveKutumba(props: KutumbaPageProps) {
  const [, bump] = useState(0);
  useEffect(() => { if (!props.store) return; return props.store.subscribe(() => bump((n) => n + 1)); }, [props.store]);
  const st = props.store?.getState(); const members = st ? st.kutumbaMembers : props.members;
  return { members, error: st ? st.kutumbaError : props.kutumbaError, primaryDob: props.birthDateIso ?? st?.activeClient.birthDateIso, primaryId: props.primaryId ?? st?.primaryProfileId, addMember: (m: KutumbaMemberRecord) => { if (props.store) props.store.addMember(m); else props.onAddMember(m); }, deleteMember: (id: string) => { if (props.store) props.store.deleteMember(id); else props.onDeleteMember(id); }, clearMembers: () => { if (props.store) props.store.clearFamilyRecords(); else if (props.onClearMembers) props.onClearMembers(); else for (const m of members) props.onDeleteMember(m.memberId); } };
}

export function KutumbaPage(props: KutumbaPageProps) {
  const live = useLiveKutumba(props);
  return (
    <><style>{KT_CSS}</style><div className="ty-kt">
      <div className="ty-kt-card">
        <h2 className="ty-kt-title">Family Reading (Kutumba)</h2>
        <p className="ty-kt-muted">Scoped to the active client profile. Max 1 each for Father, Mother, and Wife; multiple Son, Daughter, and Sister entries are supported. Changes sync directly to Numerology.</p>
        {live.error ? <p className="ty-kt-err" role="alert">{live.error}</p> : null}
      </div>
      <MemberForm members={live.members} onAdd={live.addMember} onClearAll={live.clearMembers} />
      <section className="ty-kt-card" aria-label="Saved family roster">
        <h3 className="ty-kt-h3">{`Saved Family Members (${live.members.length})`}</h3>
        {live.members.length === 0 ? <p className="ty-kt-muted">No family members saved for this client yet.</p> : live.members.map((m) => (
          <div key={m.memberId} className="ty-kt-item">
            <div><strong>{`${m.name} (${m.role})`}</strong><p className="ty-kt-muted ty-numeric">{`${formatDDMMYYYY(m.birthDateIso)} · ${m.tobUnknown ? `${m.fallbackNakshatra} / ${m.fallbackRashi}` : (m.birthTimeLocal || "Time not set")} · ${m.placeLabel || "Coords"}`}</p></div>
            <button type="button" className="ty-touch-target ty-kt-btn" onClick={() => live.deleteMember(m.memberId)}>Delete</button>
          </div>
        ))}
      </section>
      {live.members.length > 0 ? <KutumbaInsights members={live.members} cursorDateIso={props.cursorDateIso} {...(props.language ? { language: props.language } : {})} primaryId={live.primaryId} aiConfigured={props.aiConfigured} aiProvider={props.aiProvider} aiProviderLabel={props.aiProviderLabel} aiModelId={props.aiModelId} aiApiKey={props.aiApiKey} aiEndpointUrl={props.aiEndpointUrl} aiState={props.aiState} aiCachedEntry={props.aiCachedEntry} sessionStorage={props.sessionStorage} onGenerateAi={props.onGenerateAi} onRefreshAi={props.onRefreshAi} onOpenAiSettings={props.onOpenAiSettings} {...(live.primaryDob ? { primaryBirthDateIso: live.primaryDob } : {})} /> : null}
      <GocharaDashaTimeline cursorDateIso={props.cursorDateIso} playback={props.playback} stepUnit={props.stepUnit} onCursorChange={props.onCursorChange} onStep={props.onStep} onUnitChange={props.onUnitChange} onTogglePlayback={props.onTogglePlayback} onJumpBoundary={props.onJumpBoundary} {...(live.primaryDob ? { birthDateIso: live.primaryDob } : {})} {...(props.moonLongitudeDeg !== undefined ? { moonLongitudeDeg: props.moonLongitudeDeg } : {})} {...(props.onTick ? { onTick: props.onTick } : {})} />
    </div></>
  );
}
