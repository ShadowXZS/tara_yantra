import { useEffect, useState } from "react";
import { ShastricTermHint } from "./common/ShastricTermHint";
import {
  MAX_TIME_TRAVEL_DATE, MIN_TIME_TRAVEL_DATE, RASHI_NAMES, computeActiveDashaInfo,
  cursorToNormalizedProgress, getTransitStateAt, normalizedProgressToCursor, resolveBoundaryJump,
  type BoundaryEvent, type PlaybackStatus, type TimeStepUnit, type TransitBoundaryKind,
} from "../state/timeTravel";
import type { Language } from "../types/contracts";
import { formatDDMMYYYY } from "../utils/dateFormat";

export interface GocharaDashaTimelineProps {
  readonly cursorDateIso: string;
  readonly playback: PlaybackStatus;
  readonly stepUnit: TimeStepUnit;
  readonly language?: Language;
  readonly birthDateIso?: string;
  readonly moonLongitudeDeg?: number;
  readonly boundaryNotice?: string;
  readonly boundaryEvents?: readonly BoundaryEvent[];
  readonly onCursorChange: (dateIso: string) => void;
  readonly onStep: (delta: number) => void;
  readonly onUnitChange: (unit: TimeStepUnit) => void;
  readonly onTogglePlayback: () => void;
  readonly onTick?: () => void;
  readonly onJumpBoundary: (kind: TransitBoundaryKind) => void;
}

const UNITS: readonly TimeStepUnit[] = ["day", "week", "month", "year"];
const TL_CSS = `
.ty-tl{background:var(--color-surface-elevated);border:1px solid var(--color-border-standard);border-radius:var(--radius-lg);padding:var(--space-4);display:grid;gap:var(--space-3);box-shadow:var(--shadow-elevation-2);font-family:var(--font-sans);color:var(--color-text-primary)}
.ty-tl-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--space-2)}
.ty-tl-h3{margin:0;font-size:var(--text-h3);font-weight:600}
.ty-tl-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-2)}
.ty-tl-pill{display:inline-flex;align-items:center;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-muted);font-size:var(--text-caption);font-weight:500}
.ty-tl-notice{margin:0;padding:var(--space-2) var(--space-3);border-radius:var(--radius-md);border:1px solid var(--color-warning-text);background:var(--color-surface-elevated);color:var(--color-warning-text);font-size:var(--text-caption);font-weight:500}
.ty-tl-btn,.ty-tl-sel{border:1px solid var(--color-border-standard);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);padding:0 var(--space-3);font-size:var(--text-label);font-weight:500;cursor:pointer}
.ty-tl-btn:hover,.ty-tl-sel:hover{border-color:var(--color-border-accent)}
.ty-tl-btn[aria-pressed="true"]{border-color:var(--color-border-accent);color:var(--color-text-accent)}
.ty-tl-range{width:100%}
.ty-tl-muted{margin:0;color:var(--color-text-muted);font-size:var(--text-caption)}
`;

function daysSinceJ2000(dateIso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  const ms = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : Date.UTC(2026, 0, 1);
  return (ms - Date.UTC(2000, 0, 1)) / 86_400_000;
}
const normDeg = (deg: number): number => ((deg % 360) + 360) % 360;

export function computeLiveGocharaSnapshot(cursorDateIso: string): {
  readonly saturn: string; readonly jupiter: string; readonly rahu: string; readonly sun: string;
} {
  const d = daysSinceJ2000(cursorDateIso);
  const sat = getTransitStateAt("Saturn", cursorDateIso);
  const jup = getTransitStateAt("Jupiter", cursorDateIso);
  const rah = normDeg(819.7 - d * 0.05295);
  const sun = normDeg(256.4 + d * 0.98564);
  const fmt = (lon: number): string => `${RASHI_NAMES[Math.floor(lon / 30)] ?? "Aries"} ${(lon % 30).toFixed(1)}°`;
  return {
    saturn: `${sat.signName}${sat.isRetrograde ? " (Rx)" : ""}`,
    jupiter: `${jup.signName}${jup.isRetrograde ? " (Rx)" : ""}`,
    rahu: fmt(rah),
    sun: fmt(sun),
  };
}

export function computeActiveDashaLabel(birthDateIso: string | undefined, moonLongitudeDeg: number | undefined, cursorDateIso: string): string {
  const info = computeActiveDashaInfo(birthDateIso, moonLongitudeDeg, cursorDateIso);
  return info ? info.label : "Enter birth date to calculate active Dasha";
}

function TimelineControls(p: {
  readonly props: GocharaDashaTimelineProps;
  readonly onClearNotice: () => void;
  readonly onJump: (kind: TransitBoundaryKind) => void;
}) {
  const { props } = p;
  return (
    <div className="ty-tl-row">
      <button type="button" className="ty-touch-target ty-tl-btn" onClick={() => { p.onClearNotice(); props.onStep(-1); }}>Step Back</button>
      <button type="button" className="ty-touch-target ty-tl-btn" aria-pressed={props.playback === "PLAYING"} onClick={props.onTogglePlayback}>{props.playback === "PLAYING" ? "Pause" : "Play"}</button>
      <button type="button" className="ty-touch-target ty-tl-btn" onClick={() => { p.onClearNotice(); props.onStep(1); }}>Step Forward</button>
      <select className="ty-touch-target ty-tl-sel" aria-label="Time step unit" value={props.stepUnit} onChange={(e) => { const u = UNITS.find((x) => x === e.target.value); if (u) props.onUnitChange(u); }}>{UNITS.map((u) => <option key={u} value={u}>{u}</option>)}</select>
      <button type="button" className="ty-touch-target ty-tl-btn" onClick={() => p.onJump("SATURN_SHIFT")}>Next Saturn Shift</button>
      <button type="button" className="ty-touch-target ty-tl-btn" onClick={() => p.onJump("JUPITER_SHIFT")}>Next Jupiter Shift</button>
      <button type="button" className="ty-touch-target ty-tl-btn" onClick={() => p.onJump("FAMILY_DASHA_CHANGE")}>Next Dasha Change</button>
    </div>
  );
}

function runBoundaryJump(props: GocharaDashaTimelineProps, kind: TransitBoundaryKind): string {
  const result = resolveBoundaryJump(
    { cursorDateIso: props.cursorDateIso, stepUnit: props.stepUnit, direction: 1, playback: props.playback },
    kind,
    {
      ...(props.boundaryEvents ? { events: props.boundaryEvents } : {}),
      ...(props.birthDateIso ? { birthDateIso: props.birthDateIso } : {}),
      ...(props.moonLongitudeDeg !== undefined ? { moonLongitudeDeg: props.moonLongitudeDeg } : {}),
    },
  );
  if (props.playback === "PLAYING") props.onTogglePlayback();
  props.onJumpBoundary(kind);
  if (result.status === "FOUND") {
    props.onCursorChange(result.event.dateIso);
    return `Jumped to ${result.event.label} (${formatDDMMYYYY(result.event.dateIso)}).`;
  }
  return result.message;
}

export function GocharaDashaTimeline(props: GocharaDashaTimelineProps) {
  const [localNotice, setLocalNotice] = useState<string>("");
  useEffect(() => {
    if (props.playback !== "PLAYING" || !props.onTick) return;
    const timer = setInterval(props.onTick, 700);
    return () => clearInterval(timer);
  }, [props.playback, props.onTick]);
  const progress = Math.round(cursorToNormalizedProgress(props.cursorDateIso) * 1000);
  const gochara = computeLiveGocharaSnapshot(props.cursorDateIso);
  const dasha = computeActiveDashaLabel(props.birthDateIso, props.moonLongitudeDeg, props.cursorDateIso);
  const notice = localNotice || props.boundaryNotice || "";
  const lang: Language = props.language ?? "en";
  return (
    <><style>{TL_CSS}</style>
      <section className="ty-tl no-print" aria-label="Gochara and Dasha Timeline">
        <div className="ty-tl-head"><h3 className="ty-tl-h3">Gochara &amp; Dasha Timeline</h3><span className="ty-tl-pill ty-numeric">{`Date: ${formatDDMMYYYY(props.cursorDateIso)}`}</span></div>
        <div className="ty-tl-row"><ShastricTermHint term="gochara" language={lang} /><ShastricTermHint term="mahadashaAntardasha" language={lang} /></div>
        <div className="ty-tl-row ty-numeric"><span className="ty-tl-pill">{`Dasha: ${dasha}`}</span><span className="ty-tl-pill">{`Gochara Sa: ${gochara.saturn}`}</span><span className="ty-tl-pill">{`Ju: ${gochara.jupiter}`}</span><span className="ty-tl-pill">{`Ra: ${gochara.rahu}`}</span><span className="ty-tl-pill">{`Su: ${gochara.sun}`}</span></div>
        <div className="ty-tl-row ty-numeric"><span className="ty-tl-muted">{formatDDMMYYYY(MIN_TIME_TRAVEL_DATE)}</span><input className="ty-touch-target ty-tl-range" type="range" aria-label="Gochara timeline scrubber 2026 to 2040" min={0} max={1000} value={progress} onChange={(e) => { setLocalNotice(""); props.onCursorChange(normalizedProgressToCursor(Number(e.target.value) / 1000)); }} /><span className="ty-tl-muted">{formatDDMMYYYY(MAX_TIME_TRAVEL_DATE)}</span></div>
        <TimelineControls props={props} onClearNotice={() => setLocalNotice("")} onJump={(kind) => setLocalNotice(runBoundaryJump(props, kind))} />
        {notice ? <p className="ty-tl-notice ty-numeric" role="status">{notice}</p> : null}
      </section>
    </>
  );
}
