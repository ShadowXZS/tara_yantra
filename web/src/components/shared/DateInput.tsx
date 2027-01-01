import { useEffect, useRef, useState } from "react";
import { clampTimelineIsoDate, formatDDMMYYYY } from "../../utils/dateFormat";

export interface DateInputProps {
  readonly id?: string;
  readonly value: string;
  readonly onChange: (isoDate: string) => void;
  readonly required?: boolean;
  readonly min?: string;
  readonly max?: string;
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly disabled?: boolean;
}

const DMY_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_CSS = `.ty-dmy{position:relative;display:flex;align-items:center;min-width:0;width:100%}.ty-dmy-inp{flex:1 1 auto;min-width:0;padding-inline-end:calc(var(--size-touch-min) + var(--space-1))}.ty-dmy-pick{position:absolute;inset-inline-end:0;top:50%;transform:translateY(-50%);display:inline-flex;align-items:center;justify-content:center;width:var(--size-touch-min);height:var(--size-touch-min);border:0;background:transparent;color:var(--color-text-muted);cursor:pointer;border-radius:var(--radius-md)}.ty-dmy-pick:hover:not(:disabled){color:var(--color-text-accent)}.ty-dmy-pick:focus-visible{outline:var(--focus-ring-width) solid var(--color-border-accent);outline-offset:var(--focus-ring-offset)}.ty-dmy-native{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;inset-inline-end:0;bottom:0}`;

const isLeapYear = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const isCalendarDate = (y: number, m: number, d: number): boolean => {
  if (!Number.isInteger(y) || y < 1 || y > 9999 || m < 1 || m > 12) return false;
  const maxD = [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0;
  return d >= 1 && d <= maxD;
};
const formatDmyMask = (raw: string): string => {
  const digits = raw.replace(/\D+/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};
const parseDmyToIso = (dmy: string): string | null => {
  const m = DMY_RE.exec(dmy.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return isCalendarDate(y, mo, d) ? `${m[3]}-${m[2]}-${m[1]}` : null;
};
const clampOptional = (iso: string, min?: string, max?: string): string =>
  min || max ? clampTimelineIsoDate(iso, min ?? "0001-01-01", max ?? "9999-12-31") : iso;
const toDisplay = (iso: string): string => (ISO_RE.test(iso.trim()) ? formatDDMMYYYY(iso) : "");

/** Accessible DD/MM/YYYY input with uppercase placeholder and native calendar picker trigger. */
export function DateInput(props: DateInputProps) {
  const [draft, setDraft] = useState<string>(() => toDisplay(props.value));
  const pickerRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => { setDraft(toDisplay(props.value)); }, [props.value]);
  const handleText = (raw: string): void => {
    const masked = formatDmyMask(raw); setDraft(masked);
    if (!masked) { props.onChange(""); return; }
    const parsed = parseDmyToIso(masked);
    if (!parsed) return;
    const clamped = clampOptional(parsed, props.min, props.max);
    if (clamped !== parsed) setDraft(formatDDMMYYYY(clamped));
    props.onChange(clamped);
  };
  const handleNative = (iso: string): void => {
    if (!iso) { setDraft(""); props.onChange(""); return; }
    const clamped = clampOptional(iso, props.min, props.max);
    setDraft(formatDDMMYYYY(clamped)); props.onChange(clamped);
  };
  const openPicker = (): void => {
    const el = pickerRef.current; if (!el || props.disabled) return;
    const withPicker = el as HTMLInputElement & { readonly showPicker?: () => void };
    if (typeof withPicker.showPicker === "function") { try { withPicker.showPicker(); return; } catch { /* ignore */ } }
    el.click();
  };
  const inpCls = ["ty-touch-target", "ty-numeric", "ty-dmy-inp", props.className].filter(Boolean).join(" ");
  return (
    <span className="ty-dmy">
      <style>{DATE_CSS}</style>
      <input id={props.id} className={inpCls} type="text" inputMode="numeric" autoComplete="bday" maxLength={10} pattern="\d{2}/\d{2}/\d{4}" placeholder="DD/MM/YYYY" aria-label={props.ariaLabel} required={props.required} disabled={props.disabled} value={draft} onChange={(e) => handleText(e.target.value)} onBlur={() => { if (draft && !parseDmyToIso(draft)) setDraft(toDisplay(props.value)); }} />
      <input ref={pickerRef} className="ty-dmy-native" type="date" tabIndex={-1} aria-hidden="true" min={props.min} max={props.max} value={ISO_RE.test(props.value) ? props.value : ""} onChange={(e) => handleNative(e.target.value)} />
      <button type="button" className="ty-touch-target ty-dmy-pick" tabIndex={-1} disabled={props.disabled} aria-label="Open calendar" onClick={openPicker}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
      </button>
    </span>
  );
}
