import { useState, type FormEvent } from "react";
import { formatUtcOffset, resolveHistoricalOffsetMinutes, searchCityLocations, type CityLocation } from "../data/locations";
import type { ChartInput, Language } from "../types/contracts";

export type GenderOption = "Male" | "Female";
export interface ConsultationProfile {
  readonly fullName: string; readonly gender: GenderOption; readonly birthDateIso: string;
  readonly birthTimeLocal: string; readonly birthTimeApproximate: boolean; readonly placeLabel: string;
  readonly latitudeDeg: number; readonly longitudeDeg: number; readonly timezoneOffsetMinutes: number; readonly tzRuleNote: string;
}
export interface BirthInputBarProps {
  readonly profile: ConsultationProfile; readonly language: Language;
  readonly onProfileChange: (next: ConsultationProfile) => void;
  readonly onSubmit: (input: ChartInput, profile: ConsultationProfile) => void;
}

const BAR_CSS = `
.ty-bib{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2);font-family:var(--font-sans)}
.ty-bib-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:var(--space-3);align-items:end}
.ty-bib-field{display:grid;gap:var(--space-1);position:relative}
.ty-bib-label{font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);text-transform:uppercase;letter-spacing:var(--tracking-label)}
.ty-bib-inp{width:100%;box-sizing:border-box;border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-base);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-body-sm)}
.ty-bib-inp:focus-visible{border-color:var(--color-border-accent)}
.ty-bib-sugg{position:absolute;top:100%;left:0;right:0;z-index:var(--z-modal);background:var(--color-surface-elevated);border:1px solid var(--color-border-accent);border-radius:var(--radius-md);box-shadow:var(--shadow-elevation-4);margin-top:var(--space-1);display:grid;overflow:hidden}
.ty-bib-opt{width:100%;text-align:left;padding:var(--space-2) var(--space-3);border:0;border-bottom:1px solid var(--color-border-subtle);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-body-sm);cursor:pointer}
.ty-bib-opt:hover{background:var(--color-surface-muted);color:var(--color-text-accent)}
.ty-bib-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}
.ty-bib-meta{margin:0;font-size:var(--text-caption);color:var(--color-text-muted)}
.ty-bib-cta{border:1px solid var(--color-brand-primary);border-radius:var(--radius-md);background:var(--color-brand-primary);color:var(--color-brand-on-primary);padding:0 var(--space-5);font-size:var(--text-label);font-weight:600;cursor:pointer}
.ty-bib-cta:hover{background:var(--color-brand-primary-hover)}
.ty-bib-check{display:inline-flex;align-items:center;gap:var(--space-2);font-size:var(--text-label);color:var(--color-text-primary);cursor:pointer}
`;

export function applyCityToProfile(profile: ConsultationProfile, city: CityLocation): ConsultationProfile {
  const resolved = resolveHistoricalOffsetMinutes(city, profile.birthDateIso, profile.birthTimeLocal);
  return { ...profile, placeLabel: city.name, latitudeDeg: city.latitudeDeg, longitudeDeg: city.longitudeDeg, timezoneOffsetMinutes: resolved.offsetMinutes, tzRuleNote: `${resolved.label} · ${resolved.historicalRule}` };
}

export function profileToChartInput(profile: ConsultationProfile, language: Language): ChartInput {
  return {
    clientId: profile.fullName.trim().toLowerCase().replace(/\s+/g, "-") || "primary",
    birthDateIso: profile.birthDateIso,
    birthTimeLocal: profile.birthTimeLocal.length === 5 ? `${profile.birthTimeLocal}:00` : profile.birthTimeLocal,
    timezoneOffsetMinutes: profile.timezoneOffsetMinutes, latitudeDeg: profile.latitudeDeg, longitudeDeg: profile.longitudeDeg,
    placeLabel: profile.placeLabel, birthTimeApproximate: profile.birthTimeApproximate,
    ayanamsha: "Lahiri", nodeMode: "TrueNode", houseSystem: "Sripati", backend: "Moshier", language,
  };
}

function LocationField(p: { readonly profile: ConsultationProfile; readonly onPick: (c: CityLocation) => void; readonly onType: (l: string) => void }) {
  const [open, setOpen] = useState(false);
  const matches = open ? searchCityLocations(p.profile.placeLabel, 5) : [];
  return (
    <div className="ty-bib-field">
      <label className="ty-bib-label" htmlFor="ty-birth-place">Place of Birth</label>
      <input id="ty-birth-place" className="ty-touch-target ty-bib-inp" type="text" autoComplete="off" aria-label="Place of birth" aria-autocomplete="list" value={p.profile.placeLabel} onFocus={() => setOpen(true)} onChange={(e) => { setOpen(true); p.onType(e.target.value); }} />
      {matches.length > 0 ? <div role="listbox" aria-label="Location suggestions" className="ty-bib-sugg">{matches.map((city) => <button key={city.id} type="button" role="option" aria-selected={false} className="ty-touch-target ty-bib-opt" onClick={() => { p.onPick(city); setOpen(false); }}><strong>{city.name}</strong> · {city.region}, {city.country}</button>)}</div> : null}
    </div>
  );
}

export function BirthInputBar(props: BirthInputBarProps) {
  const { profile } = props;
  const patch = (next: Partial<ConsultationProfile>): void => props.onProfileChange({ ...profile, ...next });
  const handleSubmit = (e: FormEvent<HTMLFormElement>): void => { e.preventDefault(); props.onSubmit(profileToChartInput(profile, props.language), profile); };
  return (
    <><style>{BAR_CSS}</style>
      <form className="ty-bib no-print" onSubmit={handleSubmit} aria-label="Birth details">
        <div className="ty-bib-grid">
          <div className="ty-bib-field"><label className="ty-bib-label" htmlFor="ty-birth-name">Name</label><input id="ty-birth-name" className="ty-touch-target ty-bib-inp" type="text" aria-label="Full name" value={profile.fullName} onChange={(e) => patch({ fullName: e.target.value })} placeholder="Enter full name" /></div>
          <div className="ty-bib-field"><label className="ty-bib-label" htmlFor="ty-birth-gender">Gender</label><select id="ty-birth-gender" className="ty-touch-target ty-bib-inp" aria-label="Gender" value={profile.gender} onChange={(e) => patch({ gender: e.target.value === "Female" ? "Female" : "Male" })}><option value="Male">Male</option><option value="Female">Female</option></select></div>
          <div className="ty-bib-field"><label className="ty-bib-label" htmlFor="ty-birth-dob">Date of Birth</label><input id="ty-birth-dob" className="ty-touch-target ty-bib-inp ty-numeric" type="date" aria-label="Birth date" value={profile.birthDateIso} onChange={(e) => patch({ birthDateIso: e.target.value })} /></div>
          <div className="ty-bib-field"><label className="ty-bib-label" htmlFor="ty-birth-tob">Time of Birth</label><input id="ty-birth-tob" className="ty-touch-target ty-bib-inp ty-numeric" type="time" step="1" aria-label="Birth time" value={profile.birthTimeLocal} onChange={(e) => patch({ birthTimeLocal: e.target.value })} /></div>
          <LocationField profile={profile} onPick={(city) => props.onProfileChange(applyCityToProfile(profile, city))} onType={(label) => patch({ placeLabel: label })} />
          <div className="ty-bib-field"><label className="ty-bib-label" htmlFor="ty-birth-lat">Latitude</label><input id="ty-birth-lat" className="ty-touch-target ty-bib-inp ty-numeric" type="number" step="0.0001" aria-label="Latitude" value={profile.latitudeDeg} onChange={(e) => patch({ latitudeDeg: Number(e.target.value) })} /></div>
          <div className="ty-bib-field"><label className="ty-bib-label" htmlFor="ty-birth-lon">Longitude</label><input id="ty-birth-lon" className="ty-touch-target ty-bib-inp ty-numeric" type="number" step="0.0001" aria-label="Longitude" value={profile.longitudeDeg} onChange={(e) => patch({ longitudeDeg: Number(e.target.value) })} /></div>
          <div className="ty-bib-field"><label className="ty-bib-label" htmlFor="ty-birth-tz">TZ Offset (min)</label><input id="ty-birth-tz" className="ty-touch-target ty-bib-inp ty-numeric" type="number" step="15" aria-label="Timezone offset minutes" value={profile.timezoneOffsetMinutes} onChange={(e) => patch({ timezoneOffsetMinutes: Number(e.target.value), tzRuleNote: `${formatUtcOffset(Number(e.target.value))} · Manual offset` })} /></div>
        </div>
        <div className="ty-bib-foot">
          <label className="ty-bib-check ty-touch-target"><input type="checkbox" checked={profile.birthTimeApproximate} onChange={(e) => patch({ birthTimeApproximate: e.target.checked })} /><span>Approximate birth time</span></label>
          <p className="ty-bib-meta ty-numeric" role="status">{profile.tzRuleNote || formatUtcOffset(profile.timezoneOffsetMinutes)}</p>
          <button type="submit" className="ty-touch-target ty-bib-cta">Calculate Chart</button>
        </div>
      </form>
    </>
  );
}