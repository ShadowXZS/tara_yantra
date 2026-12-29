import { useEffect, useRef, useState, type FormEvent } from "react";
import { buildManualLocation, geocodePlaceWithStatus, lookupOfflineLocations, type GeocodingResult } from "../data/geocoder";
import { formatUtcOffset } from "../data/locations";
import { isClientProfileComplete, type ActiveClientProfile, type ClientGender } from "../state/consultationStore";
import type { ChartInput, Language } from "../types/contracts";

export interface OnboardingFormProps {
  readonly profile: ActiveClientProfile;
  readonly language: Language;
  readonly onChange: (next: ActiveClientProfile) => void;
  readonly onSubmit: (input: ChartInput, profile: ActiveClientProfile) => void;
}
type LookupState =
  | { readonly status: "idle" | "searching" | "ready"; readonly results: readonly GeocodingResult[]; readonly note: string };

const FORM_CSS = `.ty-ob-wrap{min-height:100dvh;display:grid;place-items:center;padding:var(--space-6) var(--space-4);background:var(--color-surface-base);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-ob{width:100%;max-width:680px;background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-xl);padding:var(--space-6);box-shadow:var(--shadow-elevation-3);display:grid;gap:var(--space-4)}.ty-ob-brand{display:flex;align-items:center;gap:var(--space-3)}.ty-ob-logo{width:44px;height:44px;display:block}.ty-ob-title{margin:0;font-size:var(--text-display);font-weight:700;letter-spacing:var(--tracking-tight)}.ty-ob-desc{margin:0;font-size:var(--text-body-sm);color:var(--color-text-muted)}.ty-ob-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:var(--space-3)}.ty-ob-field{display:grid;gap:var(--space-1);position:relative}.ty-ob-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:var(--tracking-label)}.ty-ob-inp{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-ob-sugg{position:absolute;top:100%;left:0;right:0;z-index:var(--z-modal);background:var(--color-surface-elevated);border:1px solid var(--color-border-accent);border-radius:var(--radius-md);box-shadow:var(--shadow-elevation-4);margin-top:var(--space-1);display:grid;max-height:240px;overflow-y:auto}.ty-ob-opt{width:100%;text-align:left;padding:var(--space-2) var(--space-3);border:0;border-bottom:1px solid var(--color-border-subtle);background:var(--color-surface-elevated);color:var(--color-text-primary);cursor:pointer;font-size:var(--text-body-sm)}.ty-ob-opt:hover,.ty-ob-opt:focus-visible{background:var(--color-surface-muted);color:var(--color-text-accent)}.ty-ob-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-ob-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500}.ty-ob-note{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}.ty-ob-err{margin:0;color:var(--color-error-text);font-size:var(--text-caption);font-weight:500}.ty-ob-cta{border:1px solid var(--color-brand-primary);border-radius:var(--radius-md);background:var(--color-brand-primary);color:var(--color-brand-on-primary);padding:0 var(--space-6);font-size:var(--text-body-sm);font-weight:600;cursor:pointer}.ty-ob-sec{border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-label);font-weight:600;cursor:pointer}`;
const DEBOUNCE_MS = 280;

export function activeProfileToChartInput(profile: ActiveClientProfile, language: Language): ChartInput {
  return {
    clientId: profile.fullName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") || "primary",
    birthDateIso: profile.birthDateIso,
    birthTimeLocal: profile.birthTimeLocal.length === 5 ? `${profile.birthTimeLocal}:00` : profile.birthTimeLocal,
    timezoneOffsetMinutes: profile.timezoneOffsetMinutes,
    latitudeDeg: profile.latitudeDeg ?? 0, longitudeDeg: profile.longitudeDeg ?? 0,
    placeLabel: profile.placeLabel, birthTimeApproximate: profile.birthTimeApproximate,
    ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier", language,
  };
}

function applyGeoResult(profile: ActiveClientProfile, res: GeocodingResult): ActiveClientProfile {
  return {
    ...profile, placeLabel: res.region ? `${res.name}, ${res.region}` : res.name,
    latitudeDeg: res.latitudeDeg, longitudeDeg: res.longitudeDeg,
    timezoneOffsetMinutes: res.timezoneOffsetMinutes,
    tzRuleNote: `${res.tzLabel} · ${res.historicalRule}`, locationSource: res.source,
  };
}

function parseFiniteOrNull(raw: string): number | null {
  const t = raw.trim();
  if (!t || t === "-" || t === "+") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function usePlaceLookup(birthDateIso: string, birthTimeLocal: string, onType: (val: string) => void) {
  const [lookup, setLookup] = useState<LookupState>({ status: "idle", results: [], note: "" });
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = (): void => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    abortRef.current?.abort(); abortRef.current = null;
  };
  useEffect(() => cancel, []);
  const run = async (query: string): Promise<void> => {
    cancel();
    const ctrl = new AbortController(); abortRef.current = ctrl;
    setLookup({ status: "searching", results: lookupOfflineLocations(query, birthDateIso, birthTimeLocal, 6), note: "Searching online locations…" });
    const out = await geocodePlaceWithStatus(query, birthDateIso, birthTimeLocal, undefined, { limit: 6, signal: ctrl.signal });
    if (!ctrl.signal.aborted) setLookup({ status: "ready", results: out.results, note: out.notice });
  };
  const type = (val: string): void => {
    onType(val); cancel();
    setLookup({ status: "ready", results: val.trim() ? lookupOfflineLocations(val, birthDateIso, birthTimeLocal, 6) : [], note: "" });
    if (val.trim().length >= 2) timerRef.current = setTimeout(() => { void run(val); }, DEBOUNCE_MS);
  };
  const clear = (note = ""): void => { cancel(); setLookup({ status: "idle", results: [], note }); };
  return { lookup, run, type, clear };
}

function PlaceLookupField(p: { readonly profile: ActiveClientProfile; readonly onApply: (res: GeocodingResult) => void; readonly onType: (val: string) => void }) {
  const { lookup, run, type, clear } = usePlaceLookup(p.profile.birthDateIso, p.profile.birthTimeLocal, p.onType);
  return (
    <div className="ty-ob-field" style={{ gridColumn: "1 / -1" }}>
      <label className="ty-ob-lbl" htmlFor="ob-place">Place of Birth</label>
      <div style={{ display: "flex", gap: "var(--space-2)" }}>
        <input id="ob-place" className="ty-touch-target ty-ob-inp" type="text" required autoComplete="off" aria-autocomplete="list" aria-expanded={lookup.results.length > 0} aria-controls="ob-place-list" placeholder="Type city name for live suggestions" value={p.profile.placeLabel} onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") clear(); }} />
        <button type="button" className="ty-touch-target ty-ob-sec" onClick={() => { void run(p.profile.placeLabel); }}>{lookup.status === "searching" ? "Finding…" : "Lookup"}</button>
      </div>
      {lookup.note ? <p className="ty-ob-note" role="status">{lookup.note}</p> : null}
      {lookup.results.length > 0 ? (
        <div id="ob-place-list" role="listbox" aria-label="Place of birth suggestions" className="ty-ob-sugg">
          {lookup.results.map((r) => (
            <button key={r.id} type="button" role="option" aria-selected={false} className="ty-touch-target ty-ob-opt" onClick={() => { p.onApply(r); clear(`${r.name} selected (${r.source}).`); }}>
              <strong>{r.name}</strong>{r.region || r.country ? ` · ${[r.region, r.country].filter(Boolean).join(", ")}` : ""} · <span className="ty-numeric">{r.tzLabel}</span> ({r.source})
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function OnboardingForm(props: OnboardingFormProps) {
  const { profile } = props;
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const patch = (next: Partial<ActiveClientProfile>): void => { setErrorMsg(null); props.onChange({ ...profile, ...next }); };
  const handleManual = (latVal: string, lonVal: string, tzVal: string): void => {
    const lat = parseFiniteOrNull(latVal); const lon = parseFiniteOrNull(lonVal);
    const parsedTz = parseFiniteOrNull(tzVal);
    const safeTz = parsedTz !== null ? Math.round(parsedTz) : profile.timezoneOffsetMinutes;
    const manual = lat !== null && lon !== null ? buildManualLocation(profile.placeLabel, lat, lon, safeTz) : null;
    patch({ latitudeDeg: lat, longitudeDeg: lon, timezoneOffsetMinutes: safeTz, tzRuleNote: manual ? manual.historicalRule : `${formatUtcOffset(safeTz)} · Manual override`, locationSource: manual ? "manual" : profile.locationSource });
  };
  const onSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    if (!isClientProfileComplete(profile)) { setErrorMsg("Enter Name, Gender, Date of Birth, Time of Birth, and select or enter Place coordinates."); return; }
    props.onSubmit(activeProfileToChartInput(profile, props.language), profile);
  };
  return (
    <><style>{FORM_CSS}</style>
      <div className="ty-ob-wrap">
        <form className="ty-ob" onSubmit={onSubmit} aria-label="Client onboarding form">
          <div className="ty-ob-brand"><img src="/logo.svg" alt="Tara Yantra" width="44" height="44" className="ty-ob-logo" /><h1 className="ty-ob-title">Tara Yantra</h1></div>
          <p className="ty-ob-desc">Enter birth details to begin a private, local-first consultation on this device.</p>
          <div className="ty-ob-grid">
            <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-name">Name</label><input id="ob-name" className="ty-touch-target ty-ob-inp" type="text" required placeholder="Full name" value={profile.fullName} onChange={(e) => patch({ fullName: e.target.value })} /></div>
            <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-gender">Gender</label><select id="ob-gender" className="ty-touch-target ty-ob-inp" required value={profile.gender} onChange={(e) => patch({ gender: (e.target.value === "Male" || e.target.value === "Female" ? e.target.value : "") as ClientGender })}><option value="">Select gender</option><option value="Male">Male</option><option value="Female">Female</option></select></div>
            <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-dob">Date of Birth</label><input id="ob-dob" className="ty-touch-target ty-ob-inp ty-numeric" type="date" required value={profile.birthDateIso} onChange={(e) => patch({ birthDateIso: e.target.value })} /></div>
            <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-tob">Time of Birth</label><input id="ob-tob" className="ty-touch-target ty-ob-inp ty-numeric" type="time" step="1" required value={profile.birthTimeLocal} onChange={(e) => patch({ birthTimeLocal: e.target.value })} /></div>
            <PlaceLookupField profile={profile} onApply={(res) => { setErrorMsg(null); props.onChange(applyGeoResult(profile, res)); }} onType={(val) => patch({ placeLabel: val })} />
            <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-lat">Latitude</label><input id="ob-lat" className="ty-touch-target ty-ob-inp ty-numeric" type="number" step="0.0001" required placeholder="e.g. 12.9716" value={profile.latitudeDeg ?? ""} onChange={(e) => handleManual(e.target.value, String(profile.longitudeDeg ?? ""), String(profile.timezoneOffsetMinutes))} /></div>
            <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-lon">Longitude</label><input id="ob-lon" className="ty-touch-target ty-ob-inp ty-numeric" type="number" step="0.0001" required placeholder="e.g. 77.5946" value={profile.longitudeDeg ?? ""} onChange={(e) => handleManual(String(profile.latitudeDeg ?? ""), e.target.value, String(profile.timezoneOffsetMinutes))} /></div>
            <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-tz">TZ Offset (min)</label><input id="ob-tz" className="ty-touch-target ty-ob-inp ty-numeric" type="number" step="15" value={profile.timezoneOffsetMinutes} onChange={(e) => handleManual(String(profile.latitudeDeg ?? ""), String(profile.longitudeDeg ?? ""), e.target.value)} /></div>
          </div>
          {errorMsg ? <p className="ty-ob-err" role="alert">{errorMsg}</p> : null}
          <div className="ty-ob-row"><span className="ty-ob-pill ty-numeric">{profile.tzRuleNote || `Coordinates source: ${profile.locationSource}`}</span><button type="submit" className="ty-touch-target ty-ob-cta">Start Consultation</button></div>
        </form>
      </div>
    </>
  );
}
