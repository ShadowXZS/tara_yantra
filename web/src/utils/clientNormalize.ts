/**
 * Shared canonical client/date/coordinate normalization, circular astro math,
 * and recursive personal-name stripping helpers.
 * Pure TypeScript: zero React, DOM, storage, or network dependencies.
 */

export const DATE_ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const DMY_DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
export const TIME_24H_RE = /^\d{2}:\d{2}(?::\d{2})?$/;

export const NAME_PII_KEY_RE =
  /^(full[_-]?name|display[_-]?name|client[_-]?name|candidate[_-]?name|member[_-]?name|from[_-]?name|to[_-]?name|name|client[_-]?id|phone|email)$/i;

export const RASHI_NAMES_EN = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
] as const;

export const NAKSHATRA_NAMES_EN = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni",
  "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha",
  "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
] as const;

export const LO_SHU_PLANES: ReadonlyArray<readonly [string, readonly [number, number, number]]> = [
  ["4-9-2", [4, 9, 2]], ["3-5-7", [3, 5, 7]], ["8-1-6", [8, 1, 6]], ["4-3-8", [4, 3, 8]],
  ["9-5-1", [9, 5, 1]], ["2-7-6", [2, 7, 6]], ["4-5-6", [4, 5, 6]], ["2-5-8", [2, 5, 8]],
];

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const strTrim = (v: unknown): string =>
  typeof v === "string" ? v.trim() : "";

export const finNum = (v: unknown): number | null => {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (trimmed.length > 0 && Number.isFinite(Number(trimmed))) return Number(trimmed);
  }
  return null;
};

/** Normalizes `YYYY-MM-DD` or `DD/MM/YYYY` into `YYYY-MM-DD` (returns trimmed raw input if neither matches). */
export const normalizeDateIso = (raw: string): string => {
  const s = raw.trim();
  const dmy = DMY_DATE_RE.exec(s);
  if (DATE_ISO_RE.test(s)) return s;
  return dmy ? `${dmy[3]}-${dmy[2]}-${dmy[1]}` : s;
};

export const pickTrimmedString = (sources: readonly unknown[], keys: readonly string[]): string => {
  for (const src of sources) {
    if (!isRecord(src)) continue;
    for (const key of keys) {
      const val = strTrim(src[key]);
      if (val) return val;
    }
  }
  return "";
};

export const pickFiniteNumber = (sources: readonly unknown[], keys: readonly string[]): number | null => {
  for (const src of sources) {
    if (!isRecord(src)) continue;
    for (const key of keys) {
      const val = finNum(src[key]);
      if (val !== null) return val;
    }
  }
  return null;
};

/** Wraps an angle in degrees cleanly into `[0, 360)`. */
export const normalizeDeg360 = (deg: number): number => ((deg % 360) + 360) % 360;

/** Shortest circular arc separation in `[0, 180]` degrees (`359° <-> 0° = 1°`). */
export const circularOrbDeg = (lonA: number, lonB: number): number => {
  const d = Math.abs(normalizeDeg360(lonA) - normalizeDeg360(lonB));
  return Math.min(d, 360 - d);
};

/** Relative whole-sign house overlay (`1..=12`): `((signA - lagnaB + 12) % 12) + 1`. */
export const relativeHouseOverlay = (signA: number, lagnaB: number): number =>
  (((Math.trunc(signA) - Math.trunc(lagnaB)) % 12) + 12) % 12 + 1;

/** Collects personal name strings (`>= 2` chars, tokens `>= 3` chars) for prompt redaction. */
export function collectNameTokens(value: unknown, out: Set<string>, depth = 0): void {
  if (depth > 8 || value === null || value === undefined || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) collectNameTokens(item, out, depth + 1);
    return;
  }
  for (const [k, v] of Object.entries(value)) {
    if (NAME_PII_KEY_RE.test(k) && typeof v === "string") {
      const full = v.trim();
      if (full.length >= 2 && full.toLowerCase() !== "client") out.add(full);
      for (const part of full.split(/\s+/)) {
        if (part.length >= 3 && part.toLowerCase() !== "client") out.add(part);
      }
    } else {
      collectNameTokens(v, out, depth + 1);
    }
  }
}

const scrubNameText = (text: string, names: readonly string[]): string =>
  names.reduce(
    (acc, name) => acc.replace(new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"), "[redacted]"),
    text,
  );

/** Recursively removes PII/name keys and scrubs collected name tokens from prompt payloads. */
export function stripPersonalNamesRecursive(value: unknown, names?: readonly string[], depth = 0): unknown {
  const active = names ?? (() => {
    const s = new Set<string>();
    collectNameTokens(value, s);
    return [...s].sort((a, b) => b.length - a.length);
  })();
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === "string") return active.length > 0 ? scrubNameText(value, active) : value;
  if (Array.isArray(value)) return value.map((item) => stripPersonalNamesRecursive(item, active, depth + 1));
  if (typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (!NAME_PII_KEY_RE.test(k) && v !== undefined) out[k] = stripPersonalNamesRecursive(v, active, depth + 1);
  }
  return out;
}
