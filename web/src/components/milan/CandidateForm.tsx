import { useEffect, useRef, useState, type FormEvent } from "react";
import { buildManualLocation, geocodePlaceWithStatus, lookupOfflineLocations, type GeocodingResult, type LocationSource } from "../../data/geocoder";
import { formatUtcOffset, searchCityLocations } from "../../data/locations";
import { translate } from "../../i18n/i18n";
import type { MilanCandidate } from "../../pages/MilanPage";
import type { Language } from "../../types/contracts";
import { to24HourTime, type Meridiem } from "../../utils/timeFormat";
import { DateInput } from "../shared/DateInput";

export interface CandidateDraft {
  readonly name: string; readonly gender: "Male" | "Female"; readonly dob: string;
  readonly hh: string; readonly mm: string; readonly ss: string; readonly meridiem: Meridiem;
  readonly placeLabel: string; readonly latitudeDeg: number | null; readonly longitudeDeg: number | null;
  readonly timezoneOffsetMinutes: number; readonly tzRuleNote: string; readonly locationSource: LocationSource;
}
export interface CandidateFormProps { readonly language?: Language; readonly onAdd: (c: MilanCandidate) => void; readonly onImportBatch?: (rows: readonly MilanCandidate[]) => void; readonly defaultCsvOpen?: boolean }
type LookupState = { readonly status: "idle" | "searching" | "ready"; readonly results: readonly GeocodingResult[]; readonly note: string };

const DEBOUNCE_MS = 280;
const SRC_BADGE: Record<LocationSource, { readonly label: string; readonly tone: string }> = {
  online: { label: "Online", tone: "var(--color-success-text)" }, offline: { label: "Offline", tone: "var(--color-warning-text)" }, manual: { label: "Manual", tone: "var(--color-text-accent)" },
};
const CF_CSS = `.ty-cf{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2)}.ty-cf-h3{margin:0;font-size:var(--text-h3);font-weight:600;letter-spacing:var(--tracking-tight)}.ty-cf-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:var(--space-2);align-items:end}.ty-cf-full{grid-column:1 / -1}.ty-cf-place{grid-column:1 / -1;width:100%;max-width:460px;min-width:0}.ty-cf-place-row{display:flex;flex-wrap:wrap;gap:var(--space-2);min-width:0;max-width:100%}.ty-cf-place-row .ty-cf-inp{flex:1 1 220px;min-width:0}.ty-cf-field{display:grid;gap:var(--space-1);position:relative;min-width:0}.ty-cf-lbl{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:var(--tracking-label)}.ty-cf-inp,.ty-cf-ta{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}.ty-cf-ta{min-height:76px;padding:var(--space-2) var(--space-3);font-family:var(--font-sans)}.ty-cf-tob{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-1)}.ty-cf-seg{width:52px;min-width:44px;text-align:center;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-1);font-size:var(--text-body-sm)}.ty-cf-ampm{display:inline-flex;padding:2px;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-muted);gap:2px}.ty-cf-ap{min-width:44px;border:1px solid transparent;border-radius:var(--radius-sm);background:transparent;color:var(--color-text-muted);font-size:var(--text-label);font-weight:600;cursor:pointer;padding:0 var(--space-2)}.ty-cf-ap[aria-pressed="true"]{background:var(--color-surface-elevated);border-color:var(--color-border-accent);color:var(--color-text-accent)}.ty-cf-sugg{position:absolute;top:100%;left:0;right:0;z-index:var(--z-modal);background:var(--color-surface-elevated);border:1px solid var(--color-border-accent);border-radius:var(--radius-md);box-shadow:var(--shadow-elevation-4);margin-top:var(--space-1);display:grid;max-height:220px;overflow-y:auto}.ty-cf-opt{width:100%;text-align:left;padding:var(--space-2) var(--space-3);border:0;border-bottom:1px solid var(--color-border-subtle);background:var(--color-surface-elevated);color:var(--color-text-primary);cursor:pointer;font-size:var(--text-body-sm)}.ty-cf-opt:hover,.ty-cf-opt:focus-visible{background:var(--color-surface-muted);color:var(--color-text-accent)}.ty-cf-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}.ty-cf-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:600}.ty-cf-btn{padding:0 var(--space-3);border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:600;cursor:pointer;flex:0 0 auto}.ty-cf-cta{background:var(--color-brand-primary);border-color:var(--color-brand-primary);color:var(--color-brand-on-primary)}.ty-cf-csv{border-top:1px solid var(--color-border-subtle);padding-top:var(--space-3);display:grid;gap:var(--space-2)}.ty-cf-note{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}.ty-cf-err{margin:0;color:var(--color-error-text);font-size:var(--text-caption);font-weight:500}`;

const digits2 = (raw: string): string => raw.replace(/\D+/g, "").slice(0, 2);
const parseNum = (raw: string): number | null => { const t = raw.trim(); const n = Number(t); return t && t !== "-" && t !== "+" && Number.isFinite(n) ? n : null; };
const resolveSafe24 = (d: CandidateDraft, fallback = ""): string => { try { return to24HourTime(d.hh, d.mm, d.ss.trim() || "00", d.meridiem); } catch { return fallback; } };

export const createEmptyCandidateDraft = (): CandidateDraft => ({
  name: "", gender: "Female", dob: "", hh: "09", mm: "00", ss: "00", meridiem: "AM",
  placeLabel: "", latitudeDeg: null, longitudeDeg: null, timezoneOffsetMinutes: 330, tzRuleNote: "", locationSource: "offline",
});
export function applyGeoToCandidateDraft(draft: CandidateDraft, res: GeocodingResult): CandidateDraft {
  return {
    ...draft, placeLabel: res.region ? `${res.name}, ${res.region}` : res.name,
    latitudeDeg: res.latitudeDeg, longitudeDeg: res.longitudeDeg, timezoneOffsetMinutes: res.timezoneOffsetMinutes,
    tzRuleNote: `${res.tzLabel} · ${res.historicalRule}`, locationSource: res.source,
  };
}
export function buildCandidateFromDraft(draft: CandidateDraft): MilanCandidate | null {
  const tob = resolveSafe24(draft);
  if (!draft.name.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(draft.dob) || !tob) return null;
  const h = draft.name.split("").reduce((a, ch) => a + ch.charCodeAt(0), draft.dob.length);
  return {
    id: `cand-${Date.now()}-${h}`, name: draft.name.trim(), gender: draft.gender, birthDateIso: draft.dob,
    birthTimeLocal: tob, placeLabel: draft.placeLabel.trim() || "Manual Coordinates",
    latitudeDeg: draft.latitudeDeg ?? 12.9716, longitudeDeg: draft.longitudeDeg ?? 77.5946,
    timezoneOffsetMinutes: draft.timezoneOffsetMinutes, moonSignIndex: h % 12, moonNakshatraIndex: h % 27, moonPada: (h % 4) + 1, marsHouse: (h % 12) + 1,
  };
}
export function parseCsvCandidates(csv: string): MilanCandidate[] {
  return csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).flatMap((line, idx) => {
    if (idx === 0 && line.toLowerCase().startsWith("name,")) return [];
    const cols = line.split(",").map((c) => c.trim()); if (cols.length < 4) return [];
    const city = searchCityLocations(cols[3] ?? "", 1)[0]; const h = (cols[0] ?? "").split("").reduce((a, ch) => a + ch.charCodeAt(0), idx);
    return [{ id: `csv-${Date.now()}-${idx}`, name: cols[0] || `Candidate ${idx + 1}`, gender: (cols[1] ?? "").toLowerCase().startsWith("m") ? "Male" as const : "Female" as const, birthDateIso: cols[2] || "1995-01-01", birthTimeLocal: cols[4] || "08:00:00", placeLabel: city?.name ?? (cols[3] || "Unknown"), latitudeDeg: city?.latitudeDeg ?? 12.9716, longitudeDeg: city?.longitudeDeg ?? 77.5946, timezoneOffsetMinutes: city?.standardOffsetMin ?? 330, moonSignIndex: h % 12, moonNakshatraIndex: (h * 3) % 27, moonPada: (h % 4) + 1, marsHouse: (h % 12) + 1 }];
  });
}
function useCandidatePlaceLookup(dob: string, time24: string, onType: (val: string) => void) {
  const [lookup, setLookup] = useState<LookupState>({ status: "idle", results: [], note: "" });
  const abortRef = useRef<AbortController | null>(null); const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = (): void => { if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; } abortRef.current?.abort(); abortRef.current = null; };
  useEffect(() => cancel, []);
  const run = async (query: string): Promise<void> => {
    cancel(); const ctrl = new AbortController(); abortRef.current = ctrl;
    setLookup({ status: "searching", results: lookupOfflineLocations(query, dob, time24, 6), note: "Searching locations…" });
    const out = await geocodePlaceWithStatus(query, dob, time24, undefined, { limit: 6, signal: ctrl.signal });
    if (!ctrl.signal.aborted) setLookup({ status: "ready", results: out.results, note: out.notice });
  };
  const type = (val: string): void => {
    onType(val); cancel(); setLookup({ status: "ready", results: val.trim() ? lookupOfflineLocations(val, dob, time24, 6) : [], note: "" });
    if (val.trim().length >= 2) timerRef.current = setTimeout(() => { void run(val); }, DEBOUNCE_MS);
  };
  return { lookup, run, type, clear: (note = ""): void => { cancel(); setLookup({ status: "idle", results: [], note }); } };
}
function TobField(p: { readonly draft: CandidateDraft; readonly lang: Language; readonly onPatch: (patch: Partial<CandidateDraft>) => void }) {
  const resolved = resolveSafe24(p.draft);
  return (
    <div className="ty-cf-field ty-cf-full" data-time-24h={resolved}>
      <label className="ty-cf-lbl" htmlFor="ml-tob-hh">{translate("onboarding.tob", p.lang)}</label>
      <div className="ty-cf-tob">
        <input id="ml-tob-hh" className="ty-touch-target ty-cf-seg ty-numeric" type="text" inputMode="numeric" maxLength={2} aria-label="Candidate birth hour" value={p.draft.hh} onChange={(e) => p.onPatch({ hh: digits2(e.target.value) })} /><span aria-hidden="true">:</span>
        <input id="ml-tob-mm" className="ty-touch-target ty-cf-seg ty-numeric" type="text" inputMode="numeric" maxLength={2} aria-label="Candidate birth minute" value={p.draft.mm} onChange={(e) => p.onPatch({ mm: digits2(e.target.value) })} /><span aria-hidden="true">:</span>
        <input id="ml-tob-ss" className="ty-touch-target ty-cf-seg ty-numeric" type="text" inputMode="numeric" maxLength={2} aria-label="Candidate birth second" value={p.draft.ss} onChange={(e) => p.onPatch({ ss: digits2(e.target.value) })} />
        <div role="group" aria-label="AM or PM" className="ty-cf-ampm">{(["AM", "PM"] as const).map((m) => <button key={m} type="button" className="ty-touch-target ty-cf-ap ty-seg-opt" aria-pressed={p.draft.meridiem === m} onClick={() => p.onPatch({ meridiem: m })}>{m}</button>)}</div>
        {resolved ? <span className="ty-cf-note ty-numeric">{`24h: ${resolved}`}</span> : null}
      </div>
    </div>
  );
}
function PlaceField(p: { readonly draft: CandidateDraft; readonly lang: Language; readonly onApply: (res: GeocodingResult) => void; readonly onType: (val: string) => void }) {
  const badge = SRC_BADGE[p.draft.locationSource];
  const srcKey = p.draft.locationSource === "online" ? "onboarding.srcOnline" : p.draft.locationSource === "manual" ? "onboarding.srcManual" : "onboarding.srcOffline";
  const { lookup, run, type, clear } = useCandidatePlaceLookup(p.draft.dob, resolveSafe24(p.draft, "09:00:00"), p.onType);
  return (
    <div className="ty-cf-field ty-cf-place" data-place-field="true">
      <div className="ty-cf-row"><label className="ty-cf-lbl" htmlFor="ml-place">{translate("onboarding.place", p.lang)}</label><span className="ty-cf-pill" data-location-source={p.draft.locationSource} style={{ color: badge.tone }}>{translate(srcKey, p.lang)}</span></div>
      <div className="ty-cf-place-row">
        <input id="ml-place" className="ty-touch-target ty-cf-inp" type="text" autoComplete="off" aria-autocomplete="list" aria-expanded={lookup.results.length > 0} aria-controls="ml-place-list" placeholder={translate("familyUi.placeCityStateCountry", p.lang)} value={p.draft.placeLabel} onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") clear(); }} />
        <button type="button" className="ty-touch-target ty-cf-btn ty-seg-opt" onClick={() => { void run(p.draft.placeLabel); }}>{translate(lookup.status === "searching" ? "onboarding.finding" : "onboarding.lookup", p.lang)}</button>
      </div>
      {lookup.note ? <p className="ty-cf-note" role="status">{lookup.note}</p> : null}
      {lookup.results.length > 0 ? <div id="ml-place-list" role="listbox" aria-label={translate("onboarding.place", p.lang)} className="ty-cf-sugg">{lookup.results.map((r) => <button key={r.id} type="button" role="option" aria-selected={false} className="ty-touch-target ty-cf-opt" onClick={() => { p.onApply(r); clear(translate("onboarding.selected", p.lang, { name: r.name, source: r.source })); }}><strong>{r.name}</strong>{r.region || r.country ? ` · ${[r.region, r.country].filter(Boolean).join(", ")}` : ""} · <span className="ty-numeric">{r.tzLabel}</span> ({r.source})</button>)}</div> : null}
    </div>
  );
}
function CsvDrawer(p: { readonly defaultOpen: boolean; readonly lang: Language; readonly onImport?: (rows: readonly MilanCandidate[]) => void }) {
  const [open, setOpen] = useState(p.defaultOpen); const [csv, setCsv] = useState("");
  const importBatch = (): void => { const parsed = parseCsvCandidates(csv); if (parsed.length > 0 && p.onImport) { p.onImport(parsed); setCsv(""); setOpen(false); } };
  return (
    <div className="ty-cf-csv">
      <div className="ty-cf-row"><button type="button" className="ty-touch-target ty-cf-btn ty-seg-opt" aria-expanded={open} aria-controls="ml-csv-drawer" onClick={() => setOpen((v) => !v)}>{translate(open ? "ui.hideCsv" : "ui.bulkCsv", p.lang)}</button></div>
      {open ? <div id="ml-csv-drawer" className="ty-expand-panel" style={{ display: "grid", gap: "var(--space-2)" }}><textarea className="ty-cf-ta" aria-label={translate("ui.bulkCsv", p.lang)} placeholder="Name,Gender,DOB(YYYY-MM-DD),Place,TOB(HH:MM:SS)" value={csv} onChange={(e) => setCsv(e.target.value)} /><div className="ty-cf-row"><button type="button" className="ty-touch-target ty-cf-btn ty-cf-cta ty-seg-opt" onClick={importBatch}>{translate("ui.importCsv", p.lang)}</button></div></div> : null}
    </div>
  );
}
export function CandidateForm(props: CandidateFormProps) {
  const lang: Language = props.language ?? "en";
  const [draft, setDraft] = useState<CandidateDraft>(createEmptyCandidateDraft); const [err, setErr] = useState("");
  const patch = (next: Partial<CandidateDraft>): void => { setErr(""); setDraft((prev) => ({ ...prev, ...next })); };
  const handleManual = (latS: string, lonS: string, tzS: string): void => {
    const [lat, lon, pTz] = [parseNum(latS), parseNum(lonS), parseNum(tzS)];
    const tz = pTz !== null ? Math.round(pTz) : draft.timezoneOffsetMinutes;
    const man = lat !== null && lon !== null ? buildManualLocation(draft.placeLabel, lat, lon, tz) : null;
    patch({ latitudeDeg: lat, longitudeDeg: lon, timezoneOffsetMinutes: tz, tzRuleNote: man ? man.historicalRule : formatUtcOffset(tz), locationSource: man ? "manual" : draft.locationSource });
  };
  const submit = (e: FormEvent<HTMLFormElement>): void => {
    e.preventDefault(); const built = buildCandidateFromDraft(draft);
    if (!built) { setErr(translate("onboarding.errFields", lang)); return; }
    props.onAdd(built); setDraft(createEmptyCandidateDraft());
  };
  return (
    <><style>{CF_CSS}</style><form className="ty-cf" onSubmit={submit} aria-label={translate("ui.addCandidate", lang)}>
      <div className="ty-cf-row"><h3 className="ty-cf-h3">{translate("ui.addCandidate", lang)}</h3>{draft.tzRuleNote ? <span className="ty-cf-note ty-numeric">{draft.tzRuleNote}</span> : null}</div>
      <div className="ty-cf-grid">
        <div className="ty-cf-field"><label className="ty-cf-lbl" htmlFor="ml-name">{translate("onboarding.name", lang)}</label><input id="ml-name" className="ty-touch-target ty-cf-inp" type="text" required placeholder={translate("onboarding.namePlaceholder", lang)} value={draft.name} onChange={(e) => patch({ name: e.target.value })} /></div>
        <div className="ty-cf-field"><label className="ty-cf-lbl" htmlFor="ml-gen">{translate("onboarding.gender", lang)}</label><select id="ml-gen" className="ty-touch-target ty-cf-inp" value={draft.gender} onChange={(e) => patch({ gender: e.target.value === "Male" ? "Male" : "Female" })}><option value="Female">{translate("onboarding.female", lang)}</option><option value="Male">{translate("onboarding.male", lang)}</option></select></div>
        <div className="ty-cf-field"><label className="ty-cf-lbl" htmlFor="ml-dob">{translate("onboarding.dob", lang)}</label><DateInput id="ml-dob" className="ty-cf-inp" required value={draft.dob} ariaLabel={translate("onboarding.dob", lang)} onChange={(iso) => patch({ dob: iso })} /></div>
        <TobField draft={draft} lang={lang} onPatch={patch} />
        <PlaceField draft={draft} lang={lang} onApply={(r) => { setErr(""); setDraft((prev) => applyGeoToCandidateDraft(prev, r)); }} onType={(v) => patch({ placeLabel: v })} />
        <div className="ty-cf-field"><label className="ty-cf-lbl" htmlFor="ml-lat">{translate("onboarding.latitude", lang)}</label><input id="ml-lat" className="ty-touch-target ty-cf-inp ty-numeric" type="number" step="0.0001" placeholder="12.9716" value={draft.latitudeDeg ?? ""} onChange={(e) => handleManual(e.target.value, String(draft.longitudeDeg ?? ""), String(draft.timezoneOffsetMinutes))} /></div>
        <div className="ty-cf-field"><label className="ty-cf-lbl" htmlFor="ml-lon">{translate("onboarding.longitude", lang)}</label><input id="ml-lon" className="ty-touch-target ty-cf-inp ty-numeric" type="number" step="0.0001" placeholder="77.5946" value={draft.longitudeDeg ?? ""} onChange={(e) => handleManual(String(draft.latitudeDeg ?? ""), e.target.value, String(draft.timezoneOffsetMinutes))} /></div>
        <div className="ty-cf-field"><label className="ty-cf-lbl" htmlFor="ml-tz">{translate("onboarding.tzOffset", lang)}</label><input id="ml-tz" className="ty-touch-target ty-cf-inp ty-numeric" type="number" step="15" value={draft.timezoneOffsetMinutes} onChange={(e) => handleManual(String(draft.latitudeDeg ?? ""), String(draft.longitudeDeg ?? ""), e.target.value)} /></div>
      </div>
      {err ? <p className="ty-cf-err" role="alert">{err}</p> : null}
      <div className="ty-cf-row"><button type="submit" className="ty-touch-target ty-cf-btn ty-cf-cta ty-seg-opt">{translate("ui.addCandidate", lang)}</button></div>
      <CsvDrawer defaultOpen={props.defaultCsvOpen ?? false} lang={lang} {...(props.onImportBatch ? { onImport: props.onImportBatch } : {})} />
    </form></>
  );
}
