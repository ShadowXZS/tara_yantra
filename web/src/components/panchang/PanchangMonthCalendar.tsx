import { useRef, useState, type KeyboardEvent } from "react";
import { formatLocalizedDate, getTithiName, getVaraName, translate } from "../../i18n/i18n";
import type { Language } from "../../types/contracts";
import type { DailyPanchang } from "../../workbenches/MilanAndMuhurtaBench";
import { MAX_TIMELINE_ISO_DATE, MIN_TIMELINE_ISO_DATE, clampTimelineIsoDate, formatDDMMYYYY } from "../../utils/dateFormat";
import { addUtcDays } from "../../utils/muhurtaWindow";

export interface CalendarGridCell { readonly isoDate: string; readonly dayNum: number; readonly inMonth: boolean; }
export interface PanchangMonthCalendarProps {
  readonly selectedDateIso: string; readonly natalMoonSignIndex: number; readonly natalMoonNakshatraIndex: number;
  readonly latitudeDeg: number; readonly longitudeDeg: number; readonly timezoneOffsetMinutes: number;
  readonly language: Language; readonly onSelectDate: (isoDate: string) => void;
  readonly computeDay?: (isoDate: string) => DailyPanchang;
}

const CAL_CSS = `.ty-cal-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:var(--space-2)}.ty-cal-month{margin:0;font-size:var(--text-h3);font-weight:600}.ty-cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:var(--space-1)}.ty-cal-dow{text-align:center;font-size:var(--text-caption);font-weight:600;color:var(--color-text-muted);padding:var(--space-1) 0}.ty-cal-cell{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:var(--size-touch-min);min-height:var(--size-touch-min);padding:var(--space-1);border:1px solid var(--color-border-subtle);border-radius:var(--radius-md);background:var(--color-surface-elevated);color:var(--color-text-primary);font-size:var(--text-body-sm);cursor:pointer;transition:opacity var(--duration-fast) var(--ease-standard)}.ty-cal-cell:hover{border-color:var(--color-border-accent)}.ty-cal-cell[aria-selected="true"]{border:2px solid var(--color-border-accent);background:var(--color-orb-glow);font-weight:700}.ty-cal-cell:focus-visible{outline:var(--focus-ring-width) solid var(--color-border-accent);outline-offset:var(--focus-ring-offset)}.ty-cal-out{opacity:0.42;background:var(--color-surface-muted)}.ty-cal-dot{width:6px;height:6px;border-radius:var(--radius-full);background:var(--color-success-text)}.ty-cal-dot-warn{background:var(--color-warning-text)}.ty-cal-dot-err{background:var(--color-error-text)}.ty-cal-legend{display:flex;flex-wrap:wrap;gap:var(--space-3);font-size:var(--text-caption);color:var(--color-text-muted);align-items:center}.ty-cal-leg-item{display:inline-flex;align-items:center;gap:var(--space-1)}@media (prefers-reduced-motion:reduce){.ty-cal-cell{transition:none}}`;

const parseIsoParts = (iso: string): readonly [number, number, number] => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [2027, 1, 1];
};
const pad2 = (n: number): string => String(n).padStart(2, "0");
const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();
const monthKey = (iso: string): string => iso.slice(0, 7);

export function shiftMonthIso(isoDate: string, deltaMonths: number): string {
  const base = clampTimelineIsoDate(isoDate);
  const [y, m, d] = parseIsoParts(base);
  const total = y * 12 + (m - 1) + Math.trunc(deltaMonths);
  const ny = Math.floor(total / 12); const nm = (total % 12) + 1;
  const candidateKey = `${String(ny).padStart(4, "0")}-${pad2(nm)}`;
  if (candidateKey < monthKey(MIN_TIMELINE_ISO_DATE) || candidateKey > monthKey(MAX_TIMELINE_ISO_DATE)) return base;
  return clampTimelineIsoDate(`${candidateKey}-${pad2(Math.min(d, daysInMonth(ny, nm)))}`);
}

export function buildMonthGridCells(anchorIso: string): readonly CalendarGridCell[] {
  const [y, m] = parseIsoParts(clampTimelineIsoDate(anchorIso));
  const firstIso = `${String(y).padStart(4, "0")}-${pad2(m)}-01`;
  const leadDays = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const totalDays = daysInMonth(y, m);
  const totalCells = Math.ceil((leadDays + totalDays) / 7) * 7;
  const startIso = addUtcDays(firstIso, -leadDays);
  return Array.from({ length: totalCells }, (_, idx) => {
    const isoDate = addUtcDays(startIso, idx);
    const [, cm, cd] = parseIsoParts(isoDate);
    return { isoDate, dayNum: cd, inMonth: cm === m };
  });
}

export function resolveCalendarKeyDate(currentIso: string, key: string): string | null {
  const base = clampTimelineIsoDate(currentIso);
  const [y, m] = parseIsoParts(base);
  if (key === "ArrowLeft") return clampTimelineIsoDate(addUtcDays(base, -1));
  if (key === "ArrowRight") return clampTimelineIsoDate(addUtcDays(base, 1));
  if (key === "ArrowUp") return clampTimelineIsoDate(addUtcDays(base, -7));
  if (key === "ArrowDown") return clampTimelineIsoDate(addUtcDays(base, 7));
  if (key === "Home") return clampTimelineIsoDate(`${String(y).padStart(4, "0")}-${pad2(m)}-01`);
  if (key === "End") return clampTimelineIsoDate(`${String(y).padStart(4, "0")}-${pad2(m)}-${pad2(daysInMonth(y, m))}`);
  if (key === "PageUp") return shiftMonthIso(base, -1);
  if (key === "PageDown") return shiftMonthIso(base, 1);
  return null;
}

function classifyDayTone(day: DailyPanchang | null, natalSign: number, natalNak: number): "ok" | "warn" | "err" {
  if (!day) return "ok";
  const chHouse = ((day.moonSign - natalSign) % 12 + 12) % 12 + 1;
  if (chHouse === 8 || day.isAmavasya) return "err";
  const tIdx = ((day.nakIndex - natalNak) % 27 + 27) % 27 % 9;
  return day.isVishti || day.isRikta || ![1, 3, 5, 7, 8].includes(tIdx) ? "warn" : "ok";
}

function buildDayAria(iso: string, day: DailyPanchang | null, tone: "ok" | "warn" | "err", lang: Language): string {
  const dmy = formatDDMMYYYY(iso);
  const status = translate(tone === "err" ? "panchangam.dayStatusAvoid" : tone === "warn" ? "panchangam.dayStatusCaution" : "panchangam.dayStatusOk", lang);
  return day ? `${dmy}, ${getTithiName(day.tithiIndex, lang)}, ${status}` : `${dmy}, ${status}`;
}

function CalendarGridRow(props: {
  readonly cells: readonly CalendarGridCell[]; readonly clampedSelected: string; readonly focusedIso: string;
  readonly natalMoonSignIndex: number; readonly natalMoonNakshatraIndex: number; readonly lang: Language;
  readonly computeDay?: (isoDate: string) => DailyPanchang; readonly btnRefs: React.MutableRefObject<Map<string, HTMLButtonElement>>;
  readonly onPick: (iso: string) => void; readonly onKey: (ev: KeyboardEvent<HTMLButtonElement>, iso: string) => void;
}) {
  const { lang } = props;
  return (
    <div className="ty-cal-grid" role="grid" aria-label={translate("panchangam.calendarGridAria", lang)}>
      {Array.from({ length: 7 }, (_, d) => <div key={d} className="ty-cal-dow" role="columnheader">{getVaraName(d, lang).slice(0, 3)}</div>)}
      {props.cells.map((cell) => {
        const day = props.computeDay ? props.computeDay(cell.isoDate) : null;
        const tone = classifyDayTone(day, props.natalMoonSignIndex, props.natalMoonNakshatraIndex);
        const isSelected = cell.isoDate === props.clampedSelected;
        const outOfHorizon = cell.isoDate < MIN_TIMELINE_ISO_DATE || cell.isoDate > MAX_TIMELINE_ISO_DATE;
        return (
          <button key={cell.isoDate} ref={(el) => { if (el) props.btnRefs.current.set(cell.isoDate, el); else props.btnRefs.current.delete(cell.isoDate); }}
            type="button" role="gridcell" data-cal-day={cell.isoDate} aria-selected={isSelected} disabled={outOfHorizon}
            aria-label={buildDayAria(cell.isoDate, day, tone, lang)} tabIndex={cell.isoDate === props.focusedIso || isSelected ? 0 : -1}
            className={`ty-touch-target ty-cal-cell ty-numeric${cell.inMonth ? "" : " ty-cal-out"}`}
            onClick={() => props.onPick(cell.isoDate)} onKeyDown={(e) => props.onKey(e, cell.isoDate)}>
            <span>{String(cell.dayNum).padStart(2, "0")}</span>
            {day ? <span className={`ty-cal-dot${tone === "err" ? " ty-cal-dot-err" : tone === "warn" ? " ty-cal-dot-warn" : ""}`} aria-hidden="true" /> : null}
          </button>
        );
      })}
    </div>
  );
}

export function PanchangMonthCalendar(props: PanchangMonthCalendarProps) {
  const lang = props.language; const clampedSelected = clampTimelineIsoDate(props.selectedDateIso);
  const [viewMonth, setViewMonth] = useState<string>(() => `${monthKey(clampedSelected)}-01`);
  const [focusedIso, setFocusedIso] = useState<string>(clampedSelected);
  const [prevSelMonth, setPrevSelMonth] = useState<string>(() => monthKey(clampedSelected));
  const btnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  if (monthKey(clampedSelected) !== prevSelMonth) { setPrevSelMonth(monthKey(clampedSelected)); setViewMonth(`${monthKey(clampedSelected)}-01`); setFocusedIso(clampedSelected); }
  const canPrev = monthKey(viewMonth) > monthKey(MIN_TIMELINE_ISO_DATE); const canNext = monthKey(viewMonth) < monthKey(MAX_TIMELINE_ISO_DATE);
  const monthLabel = formatLocalizedDate(viewMonth, lang, { month: "long", year: "numeric" });
  const shiftView = (delta: number): void => { const next = shiftMonthIso(viewMonth, delta); setViewMonth(`${monthKey(next)}-01`); setFocusedIso(next); };
  const handleCellKey = (ev: KeyboardEvent<HTMLButtonElement>, iso: string): void => {
    const next = resolveCalendarKeyDate(iso, ev.key); if (!next) return;
    ev.preventDefault(); setFocusedIso(next);
    if (monthKey(next) !== monthKey(viewMonth)) setViewMonth(`${monthKey(next)}-01`);
    props.onSelectDate(next); btnRefs.current.get(next)?.focus?.();
  };
  return (
    <section className="ty-wb-card" data-section="panchang-month-calendar" data-calendar-selected={clampedSelected} data-calendar-month={monthKey(viewMonth)} aria-label={translate("panchangam.calendarHeading", lang)}>
      <style>{CAL_CSS}</style>
      <div className="ty-cal-head">
        <div><h2 className="ty-wb-title">{translate("panchangam.calendarHeading", lang)}</h2><p className="ty-wb-muted ty-numeric">{translate("panchangam.selectedDay", lang)}: {formatDDMMYYYY(clampedSelected)}</p></div>
        <div className="ty-wb-row"><button type="button" className="ty-touch-target ty-wb-btn" data-cal-nav="prev-month" disabled={!canPrev} onClick={() => shiftView(-1)}>{translate("panchangam.prevMonth", lang)}</button><span className="ty-cal-month" data-cal-month-label={monthLabel}>{monthLabel}</span><button type="button" className="ty-touch-target ty-wb-btn" data-cal-nav="next-month" disabled={!canNext} onClick={() => shiftView(1)}>{translate("panchangam.nextMonth", lang)}</button></div>
      </div>
      <CalendarGridRow cells={buildMonthGridCells(viewMonth)} clampedSelected={clampedSelected} focusedIso={focusedIso} natalMoonSignIndex={props.natalMoonSignIndex} natalMoonNakshatraIndex={props.natalMoonNakshatraIndex} lang={lang} {...(props.computeDay ? { computeDay: props.computeDay } : {})} btnRefs={btnRefs} onPick={(iso) => { setFocusedIso(iso); props.onSelectDate(iso); }} onKey={handleCellKey} />
      <div className="ty-cal-legend"><span className="ty-cal-leg-item"><span className="ty-cal-dot" aria-hidden="true" />{translate("panchangam.dayStatusOk", lang)}</span><span className="ty-cal-leg-item"><span className="ty-cal-dot ty-cal-dot-warn" aria-hidden="true" />{translate("panchangam.dayStatusCaution", lang)}</span><span className="ty-cal-leg-item"><span className="ty-cal-dot ty-cal-dot-err" aria-hidden="true" />{translate("panchangam.dayStatusAvoid", lang)}</span><span>{translate("panchangam.calendarLegendHint", lang)}</span></div>
      {!canPrev || !canNext ? <p className="ty-wb-muted ty-numeric" role="status">{translate("panchangam.calendarAtBound", lang)}</p> : null}
    </section>
  );
}
