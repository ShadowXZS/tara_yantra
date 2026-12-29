/**
 * Online/offline Place of Birth geocoder with timeout abort, bounded caching,
 * and deterministic fallback to bundled `locations.ts` or manual coordinates.
 * Privacy: sends ONLY public place-name text (never birth dates, names, or BYOK keys).
 */
import { formatUtcOffset, resolveHistoricalOffsetMinutes, searchCityLocations, type CityLocation } from "./locations";

export type LocationSource = "online" | "offline" | "manual";
export interface GeocodingResult {
  readonly id: string; readonly name: string; readonly region: string; readonly country: string;
  readonly latitudeDeg: number; readonly longitudeDeg: number; readonly timezoneOffsetMinutes: number;
  readonly tzLabel: string; readonly historicalRule: string; readonly source: LocationSource;
}
export type GeocodingLookupOutcome =
  | { readonly status: "online"; readonly results: readonly GeocodingResult[]; readonly notice: string }
  | { readonly status: "offline"; readonly results: readonly GeocodingResult[]; readonly notice: string }
  | { readonly status: "timeout"; readonly results: readonly GeocodingResult[]; readonly notice: string }
  | { readonly status: "error"; readonly results: readonly GeocodingResult[]; readonly notice: string };
export interface GeocodingOptions { readonly limit?: number; readonly timeoutMs?: number; readonly signal?: AbortSignal; }
interface OpenMeteoPlace {
  readonly id?: number; readonly name?: string; readonly admin1?: string; readonly country?: string;
  readonly latitude?: number; readonly longitude?: number; readonly timezone?: string;
}
interface OpenMeteoResponse { readonly results?: readonly OpenMeteoPlace[]; }

const GEOCODER_ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";
const DEFAULT_TIMEOUT_MS = 3500;
const MAX_CACHE_ENTRIES = 50;
const KNOWN_TZ_OFFSETS: Readonly<Record<string, number>> = {
  "Asia/Kolkata": 330, "Asia/Colombo": 330, "Asia/Kathmandu": 345,
  "Asia/Tehran": 210, "Asia/Kabul": 270, "Asia/Yangon": 390, "Australia/Adelaide": 570,
};
const placeCache = new Map<string, readonly CityLocation[]>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function estimateStandardOffsetMin(longitudeDeg: number, ianaTz: string): number {
  const known = KNOWN_TZ_OFFSETS[ianaTz];
  return known !== undefined ? known : Math.round((longitudeDeg / 15) * 4) * 15;
}

function cityToResult(city: CityLocation, birthDateIso: string, birthTimeLocal: string, source: LocationSource): GeocodingResult {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(birthDateIso) ? birthDateIso : "2000-01-01";
  const resolved = resolveHistoricalOffsetMinutes(city, safeDate, birthTimeLocal || "12:00:00");
  return {
    id: city.id, name: city.name, region: city.region, country: city.country,
    latitudeDeg: city.latitudeDeg, longitudeDeg: city.longitudeDeg,
    timezoneOffsetMinutes: resolved.offsetMinutes, tzLabel: resolved.label,
    historicalRule: resolved.historicalRule, source,
  };
}

function parseOnlineCity(item: unknown): CityLocation | null {
  if (!isRecord(item)) return null;
  const name = typeof item["name"] === "string" ? item["name"].trim() : "";
  const lat = typeof item["latitude"] === "number" && Number.isFinite(item["latitude"]) ? item["latitude"] : null;
  const lon = typeof item["longitude"] === "number" && Number.isFinite(item["longitude"]) ? item["longitude"] : null;
  if (!name || lat === null || lon === null) return null;
  const place = item as OpenMeteoPlace;
  const ianaTz = typeof place.timezone === "string" && place.timezone ? place.timezone : "UTC";
  return {
    id: `online-${place.id ?? `${lat.toFixed(2)}-${lon.toFixed(2)}`}`, name,
    region: typeof place.admin1 === "string" ? place.admin1 : "",
    country: typeof place.country === "string" ? place.country : "",
    latitudeDeg: Math.round(lat * 10000) / 10000,
    longitudeDeg: Math.round(lon * 10000) / 10000,
    ianaTz, standardOffsetMin: estimateStandardOffsetMin(lon, ianaTz),
  };
}

function cachePlaces(key: string, places: readonly CityLocation[]): void {
  if (placeCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = placeCache.keys().next().value;
    if (oldest !== undefined) placeCache.delete(oldest);
  }
  placeCache.set(key, places);
}

function createLinkedController(timeoutMs: number, externalSignal?: AbortSignal): {
  readonly controller: AbortController; readonly didTimeout: () => boolean; readonly cleanup: () => void;
} {
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = (): void => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, Math.max(10, timeoutMs));
  return {
    controller, didTimeout: () => timedOut,
    cleanup: () => { clearTimeout(timer); externalSignal?.removeEventListener("abort", onExternalAbort); },
  };
}

export function isBrowserOnline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine !== false;
}

export function lookupOfflineLocations(query: string, birthDateIso: string, birthTimeLocal = "12:00:00", limit = 6): readonly GeocodingResult[] {
  return searchCityLocations(query, limit).map((city) => cityToResult(city, birthDateIso, birthTimeLocal, "offline"));
}

export function buildManualLocation(placeLabel: string, latitudeDeg: number, longitudeDeg: number, timezoneOffsetMinutes: number): GeocodingResult {
  const safeLat = Number.isFinite(latitudeDeg) ? Math.max(-90, Math.min(90, latitudeDeg)) : 0;
  const safeLon = Number.isFinite(longitudeDeg) ? Math.max(-180, Math.min(180, longitudeDeg)) : 0;
  const safeTz = Number.isFinite(timezoneOffsetMinutes) ? Math.round(timezoneOffsetMinutes) : 0;
  const label = formatUtcOffset(safeTz);
  return {
    id: `manual-${safeLat.toFixed(3)}-${safeLon.toFixed(3)}`,
    name: placeLabel.trim() || "Manual Coordinates", region: "", country: "",
    latitudeDeg: safeLat, longitudeDeg: safeLon, timezoneOffsetMinutes: safeTz,
    tzLabel: label, historicalRule: `${label} · Manual override`, source: "manual",
  };
}

async function fetchOnlineCities(
  trimmed: string, limit: number, activeFetch: typeof fetch, timeoutMs: number, signal?: AbortSignal,
): Promise<{ readonly kind: "ok"; readonly cities: readonly CityLocation[] } | { readonly kind: "timeout" | "error" | "http" }> {
  const url = `${GEOCODER_ENDPOINT}?name=${encodeURIComponent(trimmed)}&count=${limit}&language=en&format=json`;
  const guard = createLinkedController(timeoutMs, signal);
  try {
    const response = await activeFetch(url, { signal: guard.controller.signal });
    if (!response.ok) return { kind: "http" };
    const json = (await response.json()) as OpenMeteoResponse;
    const rawList = Array.isArray(json.results) ? json.results : [];
    return { kind: "ok", cities: rawList.map(parseOnlineCity).filter((c): c is CityLocation => c !== null) };
  } catch {
    return { kind: guard.didTimeout() ? "timeout" : "error" };
  } finally {
    guard.cleanup();
  }
}

export async function geocodePlaceWithStatus(
  query: string, birthDateIso: string, birthTimeLocal = "12:00:00", fetchImpl?: typeof fetch, options?: GeocodingOptions,
): Promise<GeocodingLookupOutcome> {
  const trimmed = query.trim();
  const limit = options?.limit ?? 6;
  const offline = (): readonly GeocodingResult[] => lookupOfflineLocations(trimmed, birthDateIso, birthTimeLocal, limit);
  if (trimmed.length < 2) return { status: "offline", results: offline(), notice: "Showing bundled offline cities." };
  const canQuery = fetchImpl !== undefined || isBrowserOnline();
  const activeFetch = fetchImpl ?? (typeof fetch === "function" ? fetch : null);
  if (!canQuery || !activeFetch) return { status: "offline", results: offline(), notice: "Offline mode: showing bundled cities or enter coordinates manually." };
  const cacheKey = `${trimmed.toLowerCase()}|${limit}`;
  const cached = fetchImpl === undefined ? placeCache.get(cacheKey) : undefined;
  if (cached && cached.length > 0) return { status: "online", results: cached.map((c) => cityToResult(c, birthDateIso, birthTimeLocal, "online")), notice: "Online suggestions (cached)." };
  const fetched = await fetchOnlineCities(trimmed, limit, activeFetch, options?.timeoutMs ?? DEFAULT_TIMEOUT_MS, options?.signal);
  if (fetched.kind !== "ok") {
    if (fetched.kind === "timeout") return { status: "timeout", results: offline(), notice: "Lookup timed out; showing offline cities or edit coordinates manually." };
    if (fetched.kind === "http") return { status: "error", results: offline(), notice: "Lookup service unavailable; showing offline cities." };
    return { status: "error", results: offline(), notice: "Network unavailable; showing offline cities or edit coordinates manually." };
  }
  if (fetched.cities.length === 0) return { status: "offline", results: offline(), notice: "No online matches; showing offline cities." };
  if (fetchImpl === undefined) cachePlaces(cacheKey, fetched.cities);
  return { status: "online", results: fetched.cities.map((c) => cityToResult(c, birthDateIso, birthTimeLocal, "online")), notice: "Online location suggestions." };
}

export async function geocodePlace(
  query: string, birthDateIso: string, birthTimeLocal = "12:00:00", fetchImpl?: typeof fetch, limit = 6,
): Promise<readonly GeocodingResult[]> {
  return (await geocodePlaceWithStatus(query, birthDateIso, birthTimeLocal, fetchImpl, { limit })).results;
}
