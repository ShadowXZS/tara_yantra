import type { ChangeEvent } from "react";
import { getRashiName, translate } from "../../i18n/i18n";
import type { Language } from "../../types/contracts";
import { MAX_TIMELINE_ISO_DATE, formatDDMMYYYY, formatIsoDatesInText } from "../../utils/dateFormat";
import { MUHURTA_STEP_DAYS, MUHURTA_YEAR_STEP_DAYS, addUtcDays, diffUtcDays, type MuhurtaWindowState } from "../../utils/muhurtaWindow";
import type { MarkerKind, MuhurtaEvent, MuhurtaMetricsSummary, MuhurtaSlotSummary, TimelineMarkerSummary } from "../../workbenches/MilanAndMuhurtaBench";

export type MuhurtaScanLifecycle =
  | { readonly status: "IDLE" }
  | { readonly status: "INITIALIZING" }
  | { readonly status: "PROCESSING" }
  | { readonly status: "SUCCESS"; readonly slots: readonly MuhurtaSlotSummary[]; readonly metrics: MuhurtaMetricsSummary }
  | { readonly status: "FAILURE"; readonly error: string };

export interface MuhurtaScanSectionProps {
  readonly language: Language; readonly muhurtaEvent: MuhurtaEvent; readonly allowRikta: boolean;
  readonly slots: readonly MuhurtaSlotSummary[]; readonly metrics: MuhurtaMetricsSummary | null;
  readonly markers: readonly TimelineMarkerSummary[]; readonly win: MuhurtaWindowState;
  readonly familyMembers?: ReadonlyArray<{ readonly moonSignIndex: number; readonly moonNakshatraIndex: number; readonly name?: string; readonly role?: string }>;
  readonly selectedNotice: string; readonly selectedSlotKey?: string; readonly lifecycle?: MuhurtaScanLifecycle;
  readonly onEventChange: (event: MuhurtaEvent) => void; readonly onToggleRikta: (allow: boolean) => void;
  readonly onShiftWindow: (deltaDays: number) => void; readonly onSelectMuhurta: (slot: MuhurtaSlotSummary) => void;
}

const EVENTS: readonly MuhurtaEvent[] = ["Marriage", "GrihaPravesh", "BusinessLaunch", "VehiclePurchase"];
const RASHIS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const SCAN_CSS = `.ty-mh-slot{display:grid;gap:var(--space-2);padding:var(--space-3);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-muted)}.ty-mh-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--space-2)}.ty-mh-rat{display:inline-flex;align-items:center;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:var(--space-1) var(--space-2);border-radius:var(--radius-sm);border:1px solid var(--color-border-standard);background:var(--color-surface-elevated);color:var(--color-text-muted);font-size:var(--text-caption);font-weight:500}`;

/** Clamps any Muhurta scan window strictly inside `MAX_TIMELINE_ISO_DATE` (`2040-12-31`). */
export function clampMuhurtaWindowToMax(win: MuhurtaWindowState): MuhurtaWindowState {
  const effectiveHorizonEnd = win.horizonEndIso > MAX_TIMELINE_ISO_DATE ? MAX_TIMELINE_ISO_DATE : win.horizonEndIso;
  const maxStart = addUtcDays(effectiveHorizonEnd, -(win.windowDays - 1));
  const safeMaxStart = maxStart < win.horizonStartIso ? win.horizonStartIso : maxStart;
  const startDateIso = win.startDateIso > safeMaxStart ? safeMaxStart : win.startDateIso;
  const rawEnd = addUtcDays(startDateIso, win.windowDays - 1);
  const endDateIso = rawEnd > effectiveHorizonEnd ? effectiveHorizonEnd : rawEnd;
  const displayStart = formatDDMMYYYY(startDateIso);
  const displayEnd = formatDDMMYYYY(endDateIso);
  const isAtMaxBound = startDateIso >= safeMaxStart || endDateIso >= MAX_TIMELINE_ISO_DATE;
  const clampedMax = win.clampedMax || win.startDateIso > safeMaxStart || win.endDateIso > MAX_TIMELINE_ISO_DATE;
  return {
    ...win, startDateIso, endDateIso, horizonEndIso: effectiveHorizonEnd, maxStartDateIso: safeMaxStart,
    offsetDays: Math.max(0, diffUtcDays(win.baselineDateIso, startDateIso)), displayStart, displayEnd,
    displayRange: `${displayStart} – ${displayEnd}`, displayHorizonEnd: formatDDMMYYYY(effectiveHorizonEnd),
    isAtMaxBound, canStepForward: !isAtMaxBound, clampedMax,
  };
}

/** Builds a concise one-line conflict/filter rationale string for a ranked Muhurta window. */
export function buildMuhurtaRationale(slot: MuhurtaSlotSummary, metrics: MuhurtaMetricsSummary | null, allowRikta: boolean, lang: Language): string {
  const chandraClear = translate("panchangam.rationaleClear", lang, { item: translate("panchangam.ashtamaChandra", lang) });
  if (slot.filteredFlags.length > 0) {
    const allowed = slot.filteredFlags.map((f) => f === "Rikta" ? translate("panchangam.riktaTithi", lang) : f).join(" / ");
    return `${translate("panchangam.rationaleAllowed", lang, { reasons: allowed })} · ${chandraClear}`;
  }
  const excluded: string[] = [];
  if (!metrics || metrics.rejectedVishti > 0) excluded.push(translate("panchangam.vishtiKarana", lang));
  excluded.push(translate("panchangam.rahuKalam", lang));
  if (!allowRikta && metrics && metrics.rejectedRikta > 0) excluded.push(translate("panchangam.riktaTithi", lang));
  return excluded.length > 0
    ? `${translate("panchangam.rationaleExcluded", lang, { reasons: excluded.join(" / ") })} · ${chandraClear}`
    : translate("panchangam.rationaleAllClear", lang);
}

const markerTooltip = (kind: MarkerKind, lang: Language): string =>
  kind === "Panchaka" ? translate("panchangam.panchakaTooltip", lang) : kind === "Sankranti" ? translate("panchangam.sankrantiTooltip", lang) : kind;

function WindowHeader(props: { readonly win: MuhurtaWindowState; readonly lang: Language; readonly onShift: (deltaDays: number) => void }) {
  const { win, lang, onShift } = props;
  const notice = win.isAtMaxBound || win.clampedMax ? translate("panchangam.atMaxBound", lang, { date: win.displayHorizonEnd }) : win.isAtMinBound || win.clampedMin ? translate("panchangam.atMinBound", lang, { date: formatDDMMYYYY(win.horizonStartIso) }) : "";
  return (
    <div style={{ display: "grid", gap: "var(--space-2)" }} data-section="muhurta-window-header">
      <div className="ty-wb-row" style={{ justifyContent: "space-between" }}>
        <span className="ty-wb-pill ty-numeric" data-window-range={win.displayRange}>{translate("panchangam.windowRangeLabel", lang, { start: win.displayStart, end: win.displayEnd })}</span>
        <span className="ty-wb-pill ty-numeric" data-horizon-end={win.displayHorizonEnd}>{translate("panchangam.horizonLimit", lang, { date: win.displayHorizonEnd })}</span>
      </div>
      <div className="ty-wb-row" role="group" aria-label={translate("panchangam.windowNavAria", lang)}>
        <button type="button" className="ty-touch-target ty-wb-btn" data-window-btn="prev-60" disabled={!win.canStepBack} onClick={() => onShift(-MUHURTA_STEP_DAYS)}>{translate("panchangam.prev60Days", lang)}</button>
        <button type="button" className="ty-touch-target ty-wb-btn" data-window-btn="next-60" disabled={!win.canStepForward} onClick={() => onShift(MUHURTA_STEP_DAYS)}>{translate("panchangam.next60Days", lang)}</button>
        <button type="button" className="ty-touch-target ty-wb-btn" data-window-btn="next-year" disabled={!win.canStepForward} onClick={() => onShift(MUHURTA_YEAR_STEP_DAYS)}>{translate("panchangam.nextYear", lang)}</button>
      </div>
      {notice ? <p className="ty-wb-pill ty-wb-warn ty-numeric" role="status">{notice}</p> : null}
    </div>
  );
}

function MuhurtaSlotList(props: {
  readonly slots: readonly MuhurtaSlotSummary[]; readonly metrics: MuhurtaMetricsSummary | null;
  readonly allowRikta: boolean; readonly lang: Language; readonly selectedSlotKey?: string; readonly onSelectMuhurta: (slot: MuhurtaSlotSummary) => void;
}) {
  const { lang } = props;
  return (
    <ul className="ty-wb-list" aria-label={translate("panchangam.muhurtaHeading", lang)}>
      {props.slots.map((s) => {
        const slotKey = `${s.rank}-${s.label}`; const isSelected = props.selectedSlotKey === slotKey;
        const ri = RASHIS.indexOf(s.lagnaLabel as (typeof RASHIS)[number]);
        const rationale = buildMuhurtaRationale(s, props.metrics, props.allowRikta, lang);
        return (
          <li key={slotKey} className="ty-mh-slot" data-selected={isSelected ? "true" : "false"}>
            <div className="ty-mh-top">
              <span className="ty-numeric">#{s.rank} · {formatIsoDatesInText(s.label)} · {ri >= 0 ? getRashiName(ri, lang) : s.lagnaLabel}</span>
              <span className="ty-wb-row">
                {s.abhijit ? <span className="ty-wb-pill ty-wb-ok">{translate("panchangam.abhijit", lang)}</span> : null}
                {s.beneficLagna ? <span className="ty-wb-pill ty-wb-ok">{translate("panchangam.benefic", lang)}</span> : null}
                <span className="ty-wb-pill ty-numeric">{s.score.toFixed(1)}</span>
                <button type="button" className="ty-touch-target ty-wb-btn ty-wb-btn-pri" data-select-muhurta="true" aria-pressed={isSelected} onClick={() => props.onSelectMuhurta(s)}>{translate("panchangam.selectMuhurta", lang)}</button>
              </span>
            </div>
            <span className="ty-mh-rat" data-slot-rationale={rationale} title={rationale}>{rationale}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function MuhurtaScanSection(props: MuhurtaScanSectionProps) {
  const { language: lang, muhurtaEvent, allowRikta, slots, metrics, markers, selectedNotice } = props;
  const win = clampMuhurtaWindowToMax(props.win);
  const lifecycle: MuhurtaScanLifecycle = props.lifecycle ?? (metrics ? { status: "SUCCESS", slots, metrics } : { status: "IDLE" });
  const onEvent = (ev: ChangeEvent<HTMLSelectElement>): void => { const f = EVENTS.find((x) => x === ev.target.value); if (f) props.onEventChange(f); };
  return (
    <section className="ty-wb-card" data-section="muhurta-results" aria-label={translate("panchangam.muhurtaHeading", lang)}>
      <style>{SCAN_CSS}</style>
      <div className="ty-wb-row" style={{ justifyContent: "space-between" }}>
        <h2 className="ty-wb-title">{translate("panchangam.muhurtaHeading", lang)}</h2>
        <div className="ty-wb-row">
          <select className="ty-touch-target ty-wb-select" aria-label={translate("panchangam.muhurtaHeading", lang)} value={muhurtaEvent} onChange={onEvent}>{EVENTS.map((ev) => <option key={ev} value={ev}>{translate(`astro.event.${ev}`, lang)}</option>)}</select>
          <button type="button" className="ty-touch-target ty-wb-btn" title={translate("panchangam.riktaTooltip", lang)} aria-pressed={!allowRikta} onClick={() => props.onToggleRikta(!allowRikta)}>{allowRikta ? translate("panchangam.riktaAllowed", lang) : translate("panchangam.riktaFiltered", lang)}</button>
        </div>
      </div>
      <WindowHeader win={win} lang={lang} onShift={props.onShiftWindow} />
      {props.familyMembers && props.familyMembers.length > 0 ? <div className="ty-wb-row" role="status" data-family-muhurta-count={props.familyMembers.length}><span className="ty-wb-pill ty-wb-ok">{translate("panchangam.familyScanActive", lang, { count: props.familyMembers.length })}</span>{props.familyMembers.map((fm, idx) => fm.name ? <span key={`${fm.name}-${idx}`} className="ty-wb-pill">{fm.name}</span> : null)}</div> : null}
      {metrics ? <div className="ty-wb-row ty-numeric"><span className="ty-wb-pill">{translate("panchangam.daysScanned", lang, { days: metrics.daysScanned, ms: metrics.scanMs.toFixed(1) })}</span><span className="ty-wb-pill" title={translate("panchangam.riktaTooltip", lang)}>{translate("panchangam.rikta", lang)} −{metrics.rejectedRikta}</span><span className="ty-wb-pill" title={translate("panchangam.vishtiTooltip", lang)}>{translate("panchangam.vishti", lang)} −{metrics.rejectedVishti}</span><span className="ty-wb-pill">{translate("panchangam.ashtamaChandra", lang)} −{metrics.rejectedAshtamaChandra}</span></div> : null}
      {lifecycle.status === "FAILURE" ? <p className="ty-wb-pill ty-wb-err" role="alert">{lifecycle.error || translate("panchangam.scanErrorFallback", lang)}</p> : null}
      {slots.length === 0 && lifecycle.status === "SUCCESS" ? <p className="ty-wb-muted" role="status">{translate("panchangam.noSlotsFound", lang)}</p> : null}
      <MuhurtaSlotList slots={slots} metrics={metrics} allowRikta={allowRikta} lang={lang} {...(props.selectedSlotKey ? { selectedSlotKey: props.selectedSlotKey } : {})} onSelectMuhurta={props.onSelectMuhurta} />
      {selectedNotice ? <p className="ty-wb-pill ty-wb-ok" role="status">{selectedNotice}</p> : null}
      {markers.length > 0 ? <div className="ty-wb-row" aria-label="Timeline markers">{markers.map((m) => <span key={`${m.kind}-${m.dateIso}`} className="ty-wb-pill ty-wb-warn ty-numeric" title={markerTooltip(m.kind, lang)}>{m.kind} · {formatDDMMYYYY(m.dateIso)} · {m.label}</span>)}</div> : null}
    </section>
  );
}
