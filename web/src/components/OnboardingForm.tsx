import { useEffect, useRef, useState, type FormEvent } from "react";
import { buildManualLocation, geocodePlaceWithStatus, lookupOfflineLocations, type GeocodingResult } from "../data/geocoder";
import { formatUtcOffset } from "../data/locations";
import { translate } from "../i18n/i18n";
import { isClientProfileComplete, type ActiveClientProfile, type ClientGender } from "../state/consultationStore";
import type { ChartInput, Language } from "../types/contracts";
import { to24HourTime, type Meridiem } from "../utils/timeFormat";
import { DateInput } from "./shared/DateInput";

export interface OnboardingFormProps {
  readonly profile: ActiveClientProfile; readonly language: Language;
  readonly onChange: (next: ActiveClientProfile) => void;
  readonly onSubmit: (input: ChartInput, profile: ActiveClientProfile) => void;
}
type LookupState = { readonly status: "idle" | "searching" | "ready"; readonly results: readonly GeocodingResult[]; readonly note: string };
interface TobDraft { readonly hh: string; readonly mm: string; readonly ss: string; readonly meridiem: Meridiem }

const DEBOUNCE_MS = 280;
const SRC_KEY: Record<ActiveClientProfile["locationSource"], { readonly key: string; readonly tone: string }> = {
  online: { key: "onboarding.srcOnline", tone: "var(--color-success-text)" }, offline: { key: "onboarding.srcOffline", tone: "var(--color-warning-text)" },
  manual: { key: "onboarding.srcManual", tone: "var(--color-text-accent)" }, unset: { key: "onboarding.srcUnset", tone: "var(--color-text-muted)" },
};
const FORM_CSS = `.ty-ob-wrap{min-height:100dvh;display:grid;place-items:center;padding:var(--space-6) var(--space-4);background:var(--color-surface-base);color:var(--color-text-primary);font-family:var(--font-sans)}.ty-ob{width:100%;max-width:720px;background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-xl);padding:var(--space-6);box-shadow:var(--shadow-elevation-3);display:grid;gap:var(--space-4)}.ty-ob-brand{display:flex;align-items:center;gap:var(--space-3)}.ty-ob-logo{width:44px;height:44px;display:block}.ty-ob-title{margin:0;font-size:var(--text-display);font-weight:700;letter-spacing:var(--tracking-tight)}.ty-ob-desc{margin:0;font-size:var(--text-body-sm);color:var(--color-text-muted)}.ty-ob-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:var(--space-3)}.ty-ob-field{display:grid;gap:var(--space-1);position:relative;min-width:0}.ty-ob-full{grid-column:1 / -1}.ty-ob-place{grid-column:1 / -1;width:100%;max-width:460px;min-width:0}.ty-ob-place-row{display:flex;flex-wrap:wrap;gap:var(--space-2);min-width:0;max-width:100%}.ty-ob-place-row .ty-ob-inp{flex:1 1 220px;min-width:0}.ty-ob-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:var(--tracking-label)}.ty-ob-inp{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-ob-tob{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-1)}.ty-ob-seg-inp{width:54px;min-width:44px;text-align:center;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-1);font-size:var(--text-body-sm)}.ty-ob-colon{font-weight:700;color:var(--color-text-muted)}.ty-ob-ampm{display:inline-flex;padding:2px;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-muted);gap:2px;margin-left:var(--space-1)}.ty-ob-ap{min-width:44px;border:1px solid transparent;border-radius:var(--radius-sm);background:transparent;color:var(--color-text-muted);font-size:var(--text-label);font-weight:600;cursor:pointer;padding:0 var(--space-2)}.ty-ob-ap[aria-pressed="true"]{background:var(--color-surface-elevated);border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-ob-sugg{position:absolute;top:100%;left:0;right:0;z-index:var(--z-modal);background:var(--color-surface-elevated);border:1px solid var(--color-border-accent);border-radius:var(--radius-md);box-shadow:var(--shadow-elevation-4);margin-top:var(--space-1);display:grid;max-height:240px;overflow-y:auto}.ty-ob-opt{width:100%;text-align:left;padding:var(--space-2) var(--space-3);border:0;border-bottom:1px solid var(--color-border-subtle);background:var(--color-surface-elevated);color:var(--color-text-primary);cursor:pointer;font-size:var(--text-body-sm)}.ty-ob-opt:hover,.ty-ob-opt:focus-visible{background:var(--color-surface-muted);color:var(--color-text-accent)}.ty-ob-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-ob-pill{display:inline-flex;align-items:center;gap:var(--space-1);padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:600}.ty-ob-note{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}.ty-ob-err{margin:0;color:var(--color-error-text);font-size:var(--text-caption);font-weight:500}.ty-ob-cta{border:1px solid var(--color-brand-primary);border-radius:var(--radius-md);background:var(--color-brand-primary);color:var(--color-brand-on-primary);padding:0 var(--space-6);font-size:var(--text-body-sm);font-weight:600;cursor:pointer}.ty-ob-sec{border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-label);font-weight:600;cursor:pointer;flex:0 0 auto}`;

export function activeProfileToChartInput(profile: ActiveClientProfile, language: Language): ChartInput {
  return {
    clientId: profile.fullName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") || "primary",
    birthDateIso: profile.birthDateIso,
    birthTimeLocal: profile.birthTimeLocal.length === 5 ? `${profile.birthTimeLocal}:00` : profile.birthTimeLocal,
    timezoneOffsetMinutes: profile.timezoneOffsetMinutes, latitudeDeg: profile.latitudeDeg ?? 0, longitudeDeg: profile.longitudeDeg ?? 0,
    placeLabel: profile.placeLabel, birthTimeApproximate: profile.birthTimeApproximate,
    ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier", language,
  };
}
function parse24To12(time24: string): TobDraft {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time24.trim());
  if (!m) return { hh: "", mm: "", ss: "", meridiem: "AM" };
  const h24 = Number(m[1]); const meridiem: Meridiem = h24 >= 12 ? "PM" : "AM";
  return { hh: String(h24 % 12 === 0 ? 12 : h24 % 12).padStart(2, "0"), mm: m[2] ?? "00", ss: m[3] ?? "00", meridiem };
}
function tryResolve24(d: TobDraft): string | null {
  if (!d.hh.trim() || !d.mm.trim()) return null;
  try { return to24HourTime(d.hh, d.mm, d.ss.trim() || "00", d.meridiem); } catch { return null; }
}
const digits2 = (raw: string): string => raw.replace(/\D+/g, "").slice(0, 2);
const parseFiniteOrNull = (raw: string): number | null => { const t = raw.trim(); const n = Number(t); return t && t !== "-" && t !== "+" && Number.isFinite(n) ? n : null; };
function applyGeoResult(profile: ActiveClientProfile, res: GeocodingResult): ActiveClientProfile {
  return {
    ...profile, placeLabel: res.region ? `${res.name}, ${res.region}` : res.name,
    latitudeDeg: res.latitudeDeg, longitudeDeg: res.longitudeDeg, timezoneOffsetMinutes: res.timezoneOffsetMinutes,
    tzRuleNote: `${res.tzLabel} · ${res.historicalRule}`, locationSource: res.source,
  };
}
function usePlaceLookup(birthDateIso: string, birthTimeLocal: string, lang: Language, onType: (val: string) => void) {
  const [lookup, setLookup] = useState<LookupState>({ status: "idle", results: [], note: "" });
  const abortRef = useRef<AbortController | null>(null); const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = (): void => { if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; } abortRef.current?.abort(); abortRef.current = null; };
  useEffect(() => cancel, []);
  const run = async (query: string): Promise<void> => {
    cancel(); const ctrl = new AbortController(); abortRef.current = ctrl;
    setLookup({ status: "searching", results: lookupOfflineLocations(query, birthDateIso, birthTimeLocal, 6), note: translate("onboarding.searching", lang) });
    const out = await geocodePlaceWithStatus(query, birthDateIso, birthTimeLocal, undefined, { limit: 6, signal: ctrl.signal });
    if (!ctrl.signal.aborted) setLookup({ status: "ready", results: out.results, note: out.notice });
  };
  const type = (val: string): void => {
    onType(val); cancel(); setLookup({ status: "ready", results: val.trim() ? lookupOfflineLocations(val, birthDateIso, birthTimeLocal, 6) : [], note: "" });
    if (val.trim().length >= 2) timerRef.current = setTimeout(() => { void run(val); }, DEBOUNCE_MS);
  };
  return { lookup, run, type, clear: (note = ""): void => { cancel(); setLookup({ status: "idle", results: [], note }); } };
}
function LocationSourceBadge(p: { readonly source: ActiveClientProfile["locationSource"]; readonly lang: Language }) {
  const meta = SRC_KEY[p.source];
  return <span className="ty-ob-pill" data-location-source={p.source} style={{ color: meta.tone }}>{translate(meta.key, p.lang)}</span>;
}
function TimeOfBirthField(p: { readonly draft: TobDraft; readonly resolved24: string | null; readonly lang: Language; readonly onDraft: (next: TobDraft) => void }) {
  const set = (patch: Partial<TobDraft>): void => p.onDraft({ ...p.draft, ...patch });
  return (
    <div className="ty-ob-field ty-ob-full" data-time-24h={p.resolved24 ?? ""}>
      <label className="ty-ob-lbl" htmlFor="ob-tob-hh">{translate("onboarding.tob", p.lang)}</label>
      <div className="ty-ob-tob">
        <input id="ob-tob-hh" className="ty-touch-target ty-ob-seg-inp ty-numeric" type="text" inputMode="numeric" maxLength={2} required placeholder="HH" aria-label="Birth hour (01 to 12)" value={p.draft.hh} onChange={(e) => set({ hh: digits2(e.target.value) })} />
        <span className="ty-ob-colon" aria-hidden="true">:</span>
        <input id="ob-tob-mm" className="ty-touch-target ty-ob-seg-inp ty-numeric" type="text" inputMode="numeric" maxLength={2} required placeholder="MM" aria-label="Birth minute (00 to 59)" value={p.draft.mm} onChange={(e) => set({ mm: digits2(e.target.value) })} />
        <span className="ty-ob-colon" aria-hidden="true">:</span>
        <input id="ob-tob-ss" className="ty-touch-target ty-ob-seg-inp ty-numeric" type="text" inputMode="numeric" maxLength={2} placeholder="SS" aria-label="Birth second (00 to 59)" value={p.draft.ss} onChange={(e) => set({ ss: digits2(e.target.value) })} />
        <div role="group" aria-label="AM or PM" className="ty-ob-ampm">
          {(["AM", "PM"] as const).map((m) => <button key={m} type="button" className="ty-touch-target ty-ob-ap ty-seg-opt" aria-pressed={p.draft.meridiem === m} onClick={() => set({ meridiem: m })}>{m}</button>)}
        </div>
        {p.resolved24 ? <span className="ty-ob-note ty-numeric">{`24h: ${p.resolved24}`}</span> : null}
      </div>
    </div>
  );
}
function PlaceLookupField(p: { readonly profile: ActiveClientProfile; readonly lang: Language; readonly onApply: (res: GeocodingResult) => void; readonly onType: (val: string) => void }) {
  const { lookup, run, type, clear } = usePlaceLookup(p.profile.birthDateIso, p.profile.birthTimeLocal, p.lang, p.onType);
  return (
    <div className="ty-ob-field ty-ob-place" data-place-field="true">
      <div className="ty-ob-row"><label className="ty-ob-lbl" htmlFor="ob-place">{translate("onboarding.place", p.lang)}</label><LocationSourceBadge source={p.profile.locationSource} lang={p.lang} /></div>
      <div className="ty-ob-place-row">
        <input id="ob-place" className="ty-touch-target ty-ob-inp" type="text" required autoComplete="off" aria-autocomplete="list" aria-expanded={lookup.results.length > 0} aria-controls="ob-place-list" placeholder={translate("familyUi.placeCityStateCountry", p.lang)} value={p.profile.placeLabel} onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") clear(); }} />
        <button type="button" className="ty-touch-target ty-ob-sec ty-seg-opt" onClick={() => { void run(p.profile.placeLabel); }}>{translate(lookup.status === "searching" ? "onboarding.finding" : "onboarding.lookup", p.lang)}</button>
      </div>
      {lookup.note ? <p className="ty-ob-note" role="status">{lookup.note}</p> : null}
      {lookup.results.length > 0 ? <div id="ob-place-list" role="listbox" aria-label={translate("onboarding.place", p.lang)} className="ty-ob-sugg">{lookup.results.map((r) => <button key={r.id} type="button" role="option" aria-selected={false} className="ty-touch-target ty-ob-opt" onClick={() => { p.onApply(r); clear(translate("onboarding.selected", p.lang, { name: r.name, source: translate(SRC_KEY[r.source].key, p.lang) })); }}><strong>{r.name}</strong>{r.region || r.country ? ` · ${[r.region, r.country].filter(Boolean).join(", ")}` : ""} · <span className="ty-numeric">{r.tzLabel}</span> ({translate(SRC_KEY[r.source].key, p.lang)})</button>)}</div> : null}
    </div>
  );
}
function OnboardingGrid(p: { readonly profile: ActiveClientProfile; readonly lang: Language; readonly tob: TobDraft; readonly resolved24: string | null; readonly patch: (n: Partial<ActiveClientProfile>) => void; readonly onTob: (n: TobDraft) => void; readonly onApplyGeo: (r: GeocodingResult) => void; readonly onManual: (la: string, lo: string, tz: string) => void }) {
  const t = (k: string): string => translate(`onboarding.${k}`, p.lang);
  return (
    <div className="ty-ob-grid">
      <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-name">{t("name")}</label><input id="ob-name" className="ty-touch-target ty-ob-inp" type="text" required placeholder={t("namePlaceholder")} value={p.profile.fullName} onChange={(e) => p.patch({ fullName: e.target.value })} /></div>
      <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-gender">{t("gender")}</label><select id="ob-gender" className="ty-touch-target ty-ob-inp" required value={p.profile.gender} onChange={(e) => p.patch({ gender: (e.target.value === "Male" || e.target.value === "Female" ? e.target.value : "") as ClientGender })}><option value="">{t("selectGender")}</option><option value="Male">{t("male")}</option><option value="Female">{t("female")}</option></select></div>
      <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-dob">{t("dob")}</label><DateInput id="ob-dob" className="ty-ob-inp" required value={p.profile.birthDateIso} ariaLabel={t("dob")} onChange={(iso) => p.patch({ birthDateIso: iso })} /></div>
      <TimeOfBirthField draft={p.tob} resolved24={p.resolved24} lang={p.lang} onDraft={p.onTob} />
      <PlaceLookupField profile={p.profile} lang={p.lang} onApply={p.onApplyGeo} onType={(val) => p.patch({ placeLabel: val })} />
      <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-lat">{t("latitude")}</label><input id="ob-lat" className="ty-touch-target ty-ob-inp ty-numeric" type="number" step="0.0001" required placeholder="12.9716" value={p.profile.latitudeDeg ?? ""} onChange={(e) => p.onManual(e.target.value, String(p.profile.longitudeDeg ?? ""), String(p.profile.timezoneOffsetMinutes))} /></div>
      <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-lon">{t("longitude")}</label><input id="ob-lon" className="ty-touch-target ty-ob-inp ty-numeric" type="number" step="0.0001" required placeholder="77.5946" value={p.profile.longitudeDeg ?? ""} onChange={(e) => p.onManual(String(p.profile.latitudeDeg ?? ""), e.target.value, String(p.profile.timezoneOffsetMinutes))} /></div>
      <div className="ty-ob-field"><label className="ty-ob-lbl" htmlFor="ob-tz">{t("tzOffset")}</label><input id="ob-tz" className="ty-touch-target ty-ob-inp ty-numeric" type="number" step="15" value={p.profile.timezoneOffsetMinutes} onChange={(e) => p.onManual(String(p.profile.latitudeDeg ?? ""), String(p.profile.longitudeDeg ?? ""), e.target.value)} /></div>
    </div>
  );
}
export function OnboardingForm(props: OnboardingFormProps) {
  const { profile, language: lang } = props; const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tob, setTob] = useState<TobDraft>(() => parse24To12(profile.birthTimeLocal));
  const patch = (next: Partial<ActiveClientProfile>): void => { setErrorMsg(null); props.onChange({ ...profile, ...next }); };
  const handleManual = (latVal: string, lonVal: string, tzVal: string): void => {
    const [lat, lon, pTz] = [parseFiniteOrNull(latVal), parseFiniteOrNull(lonVal), parseFiniteOrNull(tzVal)];
    const safeTz = pTz !== null ? Math.round(pTz) : profile.timezoneOffsetMinutes;
    const manual = lat !== null && lon !== null ? buildManualLocation(profile.placeLabel, lat, lon, safeTz) : null;
    patch({ latitudeDeg: lat, longitudeDeg: lon, timezoneOffsetMinutes: safeTz, tzRuleNote: manual ? manual.historicalRule : formatUtcOffset(safeTz), locationSource: manual ? "manual" : profile.locationSource });
  };
  const onSubmit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault(); const time24 = tryResolve24(tob);
    if (!time24) { setErrorMsg(translate("onboarding.errTob", lang)); return; }
    const nextProfile: ActiveClientProfile = { ...profile, birthTimeLocal: time24 };
    if (!isClientProfileComplete(nextProfile)) { setErrorMsg(translate("onboarding.errFields", lang)); return; }
    props.onSubmit(activeProfileToChartInput(nextProfile, lang), nextProfile);
  };
  return (
    <><style>{FORM_CSS}</style><div className="ty-ob-wrap"><form className="ty-ob ty-view-enter" onSubmit={onSubmit} aria-label={translate("onboarding.formAria", lang)}>
      <div className="ty-ob-brand"><img src="/logo.svg" alt={translate("app.name", lang)} width="44" height="44" className="ty-ob-logo" /><h1 className="ty-ob-title">{translate("app.name", lang)}</h1></div>
      <p className="ty-ob-desc">{translate("onboarding.desc", lang)}</p>
      <OnboardingGrid profile={profile} lang={lang} tob={tob} resolved24={tryResolve24(tob)} patch={patch} onTob={(n) => { setTob(n); patch({ birthTimeLocal: tryResolve24(n) ?? "" }); }} onApplyGeo={(r) => { setErrorMsg(null); props.onChange(applyGeoResult(profile, r)); }} onManual={handleManual} />
      {errorMsg ? <p className="ty-ob-err" role="alert">{errorMsg}</p> : null}
      <div className="ty-ob-row"><span className="ty-ob-pill ty-numeric">{profile.tzRuleNote || translate("onboarding.coordsSource", lang, { source: translate(SRC_KEY[profile.locationSource].key, lang) })}</span><button type="submit" className="ty-touch-target ty-ob-cta ty-seg-opt">{translate("onboarding.startBtn", lang)}</button></div>
    </form></div></>
  );
}
