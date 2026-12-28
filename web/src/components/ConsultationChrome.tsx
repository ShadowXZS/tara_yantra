import { useEffect, type ReactNode } from "react";
import { getDrikBadge, translate } from "../i18n/i18n";
import { saveReduceMotionPreference, type StorageLike } from "../storage/localPrefs";
import type { Ayanamsha, Language } from "../types/contracts";
import type { ReduceMotionPreference } from "../types/storage";

export interface ConsultationChromeProps {
  readonly ayanamsha: Ayanamsha;
  readonly language: Language;
  readonly reduceMotion: ReduceMotionPreference;
  readonly birthTimeApproximate?: boolean;
  readonly chartTitle?: string;
  readonly onReduceMotionChange: (next: ReduceMotionPreference) => void;
  readonly storage?: StorageLike | null;
  readonly rightSlot?: ReactNode;
}

const CHROME_CSS = `
.ty-chrome{position:sticky;top:0;z-index:var(--z-sticky);min-height:var(--size-header-height);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2) var(--space-4);padding:var(--space-2) var(--space-4);background:var(--color-surface-elevated);border-bottom:1px solid var(--color-border-standard);box-shadow:var(--shadow-elevation-3);color:var(--color-text-primary);font-family:var(--font-sans)}
.ty-chrome-brand{display:flex;align-items:center;gap:var(--space-3);min-width:0}
.ty-chrome-logo{width:var(--size-logo-header);height:var(--size-logo-header);display:block;flex-shrink:0}
.ty-chrome-title{margin:0;font-size:var(--text-h3);font-weight:600;line-height:var(--leading-tight);color:var(--color-text-primary)}
.ty-chrome-badges{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
.ty-chrome-badge{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);color:var(--color-text-primary);font-size:var(--text-caption);font-weight:500}
.ty-chrome-warn{background:var(--color-surface-elevated);border-color:var(--color-warning-text);color:var(--color-warning-text)}
.ty-chrome-controls{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
.ty-chrome-btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--space-2);padding:0 var(--space-3);border-radius:var(--radius-md);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-label);font-weight:500;cursor:pointer;transition:opacity var(--duration-fast) var(--ease-standard)}
.ty-chrome-btn:hover{opacity:0.88}
.ty-chrome-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}
.ty-chrome-note{font-size:var(--text-caption);color:var(--color-text-muted);margin:0}
@keyframes ty-cue-opacity{0%,100%{opacity:1}50%{opacity:0.48}}
@keyframes ty-orb-pulse{0%,100%{opacity:0.85;transform:scale(1)}50%{opacity:0.42;transform:scale(0.96)}}
.ty-cue-pulse{animation:ty-cue-opacity 2.8s var(--ease-standard) infinite}
.ty-orb-aura{transform-box:fill-box;transform-origin:center;animation:ty-orb-pulse 3.6s var(--ease-standard) infinite}
[data-motion="reduce"] .ty-cue-pulse,[data-motion="reduce"] .ty-orb-aura{animation:none;opacity:1;transform:none}
@media (prefers-reduced-motion: reduce){.ty-cue-pulse,.ty-orb-aura{animation:none!important;opacity:1!important;transform:none!important}}
@media print{.ty-chrome{position:static;box-shadow:none}.ty-chrome-logo{width:var(--size-logo-print);height:var(--size-logo-print)}.ty-cue-pulse,.ty-orb-aura{animation:none!important;opacity:1!important;transform:none!important}}
`;

function nextMotionState(current: ReduceMotionPreference): ReduceMotionPreference {
  return current === "reduce" ? "no-preference" : "reduce";
}

function syncMotionDataset(isReduced: boolean): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset["motion"] = isReduced ? "reduce" : "active";
}

function BadgeRow(props: {
  readonly ayanamsha: Ayanamsha;
  readonly language: Language;
  readonly birthTimeApproximate: boolean;
}) {
  return (
    <div className="ty-chrome-badges">
      <span className="ty-chrome-badge">{getDrikBadge(props.ayanamsha, props.language)}</span>
      {props.birthTimeApproximate ? (
        <span className="ty-chrome-badge ty-chrome-warn" role="status">
          {translate("badges.birthTimeApprox", props.language)}
        </span>
      ) : null}
    </div>
  );
}

function MotionControls(props: { readonly isReduced: boolean; readonly language: Language; readonly onToggle: () => void; readonly rightSlot: ReactNode }) {
  const label = props.isReduced ? "Resume motion" : "Reduce motion";
  return (
    <div className="ty-chrome-controls no-print">
      {props.isReduced ? <p className="ty-chrome-note">{translate("app.motionReduced", props.language)}</p> : null}
      <button type="button" className="ty-touch-target ty-chrome-btn" aria-pressed={props.isReduced} aria-label={label} onClick={props.onToggle}>{label}</button>
      {props.rightSlot}
    </div>
  );
}

export function ConsultationChrome(props: ConsultationChromeProps) {
  const isReduced = props.reduceMotion === "reduce";
  const appName = translate("app.name", props.language);
  useEffect(() => { syncMotionDataset(isReduced); }, [isReduced]);
  const handleToggle = (): void => {
    const next = nextMotionState(props.reduceMotion);
    saveReduceMotionPreference(next, props.storage);
    props.onReduceMotionChange(next);
  };
  return (
    <>
      <style>{CHROME_CSS}</style>
      <header className="ty-chrome" data-motion={isReduced ? "reduce" : "active"}>
        <div className="ty-chrome-brand">
          <img src="/logo.svg" alt={appName} width="28" height="28" className="ty-chrome-logo" />
          <div>
            <h1 className="ty-chrome-title">{props.chartTitle ?? appName}</h1>
            <BadgeRow ayanamsha={props.ayanamsha} language={props.language} birthTimeApproximate={props.birthTimeApproximate ?? false} />
          </div>
        </div>
        <MotionControls isReduced={isReduced} language={props.language} onToggle={handleToggle} rightSlot={props.rightSlot} />
      </header>
    </>
  );
}
