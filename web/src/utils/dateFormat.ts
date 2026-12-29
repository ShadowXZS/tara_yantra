/**
 * Deterministic `DD/MM/YYYY` date formatting helpers without timezone drift.
 * Pure TypeScript: zero React, DOM, storage, or network dependencies.
 */

const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;
const DMY_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const EMBEDDED_ISO_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/g;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || year < 1 || year > 9999) return false;
  if (!Number.isInteger(month) || month < 1 || month > 12) return false;
  const maxDays = [
    31,
    isLeapYear(year) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ][month - 1] ?? 0;
  return Number.isInteger(day) && day >= 1 && day <= maxDays;
}

function formatDateObject(date: Date, useUtc: boolean): string {
  if (Number.isNaN(date.getTime())) return "";
  const day = useUtc ? date.getUTCDate() : date.getDate();
  const month = (useUtc ? date.getUTCMonth() : date.getMonth()) + 1;
  const year = useUtc ? date.getUTCFullYear() : date.getFullYear();
  return `${pad2(day)}/${pad2(month)}/${String(year).padStart(4, "0")}`;
}

/**
 * Formats an ISO-8601 date string (`YYYY-MM-DD` or `YYYY-MM-DDTHH:mm:ss...`)
 * or `Date` object into strict `DD/MM/YYYY` with zero timezone drift.
 *
 * - String inputs are parsed strictly by capture/reordering (never via `new Date()`).
 * - `Date` inputs default to UTC getters (`useUtc = true`) for deterministic output.
 * - Already-formatted valid `DD/MM/YYYY` strings are returned unchanged.
 */
export function formatDDMMYYYY(
  isoOrDate: string | Date,
  options?: { readonly useUtc?: boolean },
): string {
  if (isoOrDate instanceof Date) {
    return formatDateObject(isoOrDate, options?.useUtc ?? true);
  }
  const trimmed = isoOrDate.trim();
  if (trimmed.length === 0) return "";

  const isoMatch = ISO_DATE_PREFIX_RE.exec(trimmed);
  if (isoMatch) {
    const yearStr = isoMatch[1] ?? "";
    const monthStr = isoMatch[2] ?? "";
    const dayStr = isoMatch[3] ?? "";
    if (!isValidCalendarDate(Number(yearStr), Number(monthStr), Number(dayStr))) {
      return trimmed;
    }
    return `${dayStr}/${monthStr}/${yearStr}`;
  }

  const dmyMatch = DMY_DATE_RE.exec(trimmed);
  if (dmyMatch) {
    const dayStr = dmyMatch[1] ?? "";
    const monthStr = dmyMatch[2] ?? "";
    const yearStr = dmyMatch[3] ?? "";
    if (isValidCalendarDate(Number(yearStr), Number(monthStr), Number(dayStr))) {
      return trimmed;
    }
  }

  return trimmed;
}

/**
 * Converts every valid standalone `YYYY-MM-DD` substring in display prose to `DD/MM/YYYY`.
 */
export function formatIsoDatesInText(text: string): string {
  if (text.length === 0) return "";
  return text.replace(EMBEDDED_ISO_RE, (match, year: string, month: string, day: string) =>
    isValidCalendarDate(Number(year), Number(month), Number(day))
      ? `${day}/${month}/${year}`
      : match,
  );
}

/**
 * Formats signed minutes east of UTC into deterministic `UTC±HH:MM` notation.
 */
export function formatUtcOffsetLabel(offsetMinutes: number): string {
  const safe = Number.isFinite(offsetMinutes) ? Math.trunc(offsetMinutes) : 0;
  const clamped = Math.max(-840, Math.min(840, safe));
  const sign = clamped < 0 ? "-" : "+";
  const abs = Math.abs(clamped);
  return `UTC${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
}

/**
 * Formats local date and time strings as `YYYY-MM-DDTHH:MM[:SS]`.
 */
export function formatLocalTimestampIso(dateIso: string, timeLocal: string): string {
  const d = dateIso.trim();
  const t = timeLocal.trim();
  if (!t) return d;
  return `${d}T${t.length === 5 ? `${t}:00` : t}`;
}
