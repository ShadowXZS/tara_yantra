/**
 * Deterministic `DD/MM/YYYY`, local-today ISO, and duration helpers.
 * Pure TypeScript: zero React, DOM, storage, or network dependencies.
 */
export const MIN_TIMELINE_ISO_DATE = "2026-01-01" as const;
export const MAX_TIMELINE_ISO_DATE = "2040-12-31" as const;
const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;
const DMY_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const EMBEDDED_ISO_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
const DURATION_UNITS: Readonly<Record<"en" | "kn" | "hi", readonly [string, string, string]>> = {
  en: ["y", "m", "d"], kn: ["ವ", "ತಿ", "ದಿ"], hi: ["व", "म", "दि"],
};
const pad2 = (value: number): string => String(value).padStart(2, "0");
const isLeapYear = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || year < 1 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12) return false;
  const maxDays = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  return Number.isInteger(day) && day >= 1 && day <= maxDays;
}
function formatDateObject(date: Date, useUtc: boolean): string {
  if (Number.isNaN(date.getTime())) return "";
  const day = useUtc ? date.getUTCDate() : date.getDate();
  const month = (useUtc ? date.getUTCMonth() : date.getMonth()) + 1;
  const year = useUtc ? date.getUTCFullYear() : date.getFullYear();
  return `${pad2(day)}/${pad2(month)}/${String(year).padStart(4, "0")}`;
}
/** Formats a `Date` using local calendar fields (`getFullYear`/`getMonth`/`getDate`) as `YYYY-MM-DD`. */
export function formatLocalIsoDate(date: Date): string {
  if (Number.isNaN(date.getTime())) return "";
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}
/** Clamps an ISO `YYYY-MM-DD` date strictly within `[minIso, maxIso]`. */
export function clampTimelineIsoDate(isoDate: string, minIso: string = MIN_TIMELINE_ISO_DATE, maxIso: string = MAX_TIMELINE_ISO_DATE): string {
  const m = ISO_DATE_PREFIX_RE.exec(isoDate.trim());
  if (!m || !isValidCalendarDate(Number(m[1]), Number(m[2]), Number(m[3]))) return minIso;
  const normalized = `${m[1]}-${m[2]}-${m[3]}`;
  return normalized < minIso ? minIso : normalized > maxIso ? maxIso : normalized;
}
/** Resolves today's local calendar date (`YYYY-MM-DD`) clamped to `[minIso, maxIso]` without UTC shift. */
export function getLocalTodayIso(maxIso: string = MAX_TIMELINE_ISO_DATE, minIso: string = MIN_TIMELINE_ISO_DATE, now: Date = new Date()): string {
  return clampTimelineIsoDate(formatLocalIsoDate(now), minIso, maxIso);
}

/** Formats ISO-8601 string or `Date` into strict `DD/MM/YYYY` with zero timezone drift. */
export function formatDDMMYYYY(isoOrDate: string | Date, options?: { readonly useUtc?: boolean }): string {
  if (isoOrDate instanceof Date) return formatDateObject(isoOrDate, options?.useUtc ?? true);
  const trimmed = isoOrDate.trim();
  if (trimmed.length === 0) return "";
  const isoMatch = ISO_DATE_PREFIX_RE.exec(trimmed);
  if (isoMatch) {
    const [yStr = "", mStr = "", dStr = ""] = [isoMatch[1], isoMatch[2], isoMatch[3]];
    return isValidCalendarDate(Number(yStr), Number(mStr), Number(dStr)) ? `${dStr}/${mStr}/${yStr}` : trimmed;
  }
  const dmyMatch = DMY_DATE_RE.exec(trimmed);
  if (dmyMatch && isValidCalendarDate(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]))) return trimmed;
  return trimmed;
}

/** Converts every valid standalone `YYYY-MM-DD` substring in display prose to `DD/MM/YYYY`. */
export function formatIsoDatesInText(text: string): string {
  if (text.length === 0) return "";
  return text.replace(EMBEDDED_ISO_RE, (match, year: string, month: string, day: string) =>
    isValidCalendarDate(Number(year), Number(month), Number(day)) ? `${day}/${month}/${year}` : match,
  );
}

/** Formats signed minutes east of UTC into deterministic `UTC±HH:MM` notation. */
export function formatUtcOffsetLabel(offsetMinutes: number): string {
  const safe = Number.isFinite(offsetMinutes) ? Math.trunc(offsetMinutes) : 0;
  const clamped = Math.max(-840, Math.min(840, safe));
  const sign = clamped < 0 ? "-" : "+";
  const abs = Math.abs(clamped);
  return `UTC${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
}

/** Formats local date and time strings as `YYYY-MM-DDTHH:MM[:SS]`. */
export function formatLocalTimestampIso(dateIso: string, timeLocal: string): string {
  const d = dateIso.trim();
  const t = timeLocal.trim();
  return t ? `${d}T${t.length === 5 ? `${t}:00` : t}` : d;
}

/** Formats a positive day span into a concise localized duration (e.g., `1y 2m`, `3m 12d`, `14d`). */
export function formatDurationCompact(durationDays: number, lang: "en" | "kn" | "hi" = "en"): string {
  const [yUnit, mUnit, dUnit] = DURATION_UNITS[lang];
  const safeDays = Math.max(0, Math.round(Number.isFinite(durationDays) ? durationDays : 0));
  if (safeDays === 0) return `0${dUnit}`;
  const years = Math.floor(safeDays / 365);
  const rem = safeDays - years * 365;
  const months = Math.floor(rem / 30);
  const days = rem - months * 30;
  if (years > 0) return months > 0 ? `${years}${yUnit} ${months}${mUnit}` : `${years}${yUnit}`;
  if (months > 0) return days > 0 ? `${months}${mUnit} ${days}${dUnit}` : `${months}${mUnit}`;
  return `${safeDays}${dUnit}`;
}

/** Formats a Dasha period range strictly as `DD/MM/YYYY – DD/MM/YYYY`. */
export function formatDashaPeriodRange(
  startIso: string,
  endIso: string,
  startDisplay?: string,
  endDisplay?: string,
): string {
  const s = startDisplay && DMY_DATE_RE.test(startDisplay) ? startDisplay : formatDDMMYYYY(startIso);
  const e = endDisplay && DMY_DATE_RE.test(endDisplay) ? endDisplay : formatDDMMYYYY(endIso);
  return `${s} – ${e}`;
}
