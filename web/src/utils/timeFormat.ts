/** Pure, deterministic 12-hour `AM/PM` to 24-hour `HH:MM:SS` conversion helpers. */

export type Meridiem = "AM" | "PM";

function parseBoundedInt(
  raw: number | string,
  min: number,
  max: number,
  label: string,
): number {
  let value: number;
  if (typeof raw === "number") {
    value = raw;
  } else {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new RangeError(`${label} must be an integer between ${min} and ${max}.`);
    }
    value = Number(trimmed);
  }
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${label} must be an integer between ${min} and ${max}.`);
  }
  return value;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/**
 * Converts a 12-hour clock time (`1..=12`, `0..=59`, `0..=59`, `AM | PM`)
 * into canonical 24-hour `HH:MM:SS` format.
 *
 * Examples:
 * - `to24HourTime(9, 30, 0, "PM")` -> `"21:30:00"`
 * - `to24HourTime(12, 0, 0, "AM")` -> `"00:00:00"`
 * - `to24HourTime(12, 0, 0, "PM")` -> `"12:00:00"`
 */
export function to24HourTime(
  hh: number | string,
  mm: number | string,
  ss: number | string,
  meridiem: Meridiem,
): string {
  const hour12 = parseBoundedInt(hh, 1, 12, "hour");
  const minute = parseBoundedInt(mm, 0, 59, "minute");
  const second = parseBoundedInt(ss, 0, 59, "second");
  const hour24 = meridiem === "AM" ? hour12 % 12 : (hour12 % 12) + 12;
  return `${pad2(hour24)}:${pad2(minute)}:${pad2(second)}`;
}
