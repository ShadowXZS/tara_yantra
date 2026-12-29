/**
 * Online/offline Place of Birth geocoder with deterministic offline fallback.
 * Uses Open-Meteo geocoding API when online (zero API key required), and falls
 * back cleanly to bundled `locations.ts` or manual coordinates when offline.
 */
import {
  formatUtcOffset,
  resolveHistoricalOffsetMinutes,
  searchCityLocations,
  type CityLocation,
} from "./locations";

export type LocationSource = "online" | "offline" | "manual";

export interface GeocodingResult {
  readonly id: string;
  readonly name: string;
  readonly region: string;
  readonly country: string;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly timezoneOffsetMinutes: number;
  readonly tzLabel: string;
  readonly historicalRule: string;
  readonly source: LocationSource;
}

interface OpenMeteoPlace {
  readonly id?: number;
  readonly name?: string;
  readonly admin1?: string;
  readonly country?: string;
  readonly latitude?: number;
  readonly longitude?: number;
  readonly timezone?: string;
}

interface OpenMeteoResponse {
  readonly results?: readonly OpenMeteoPlace[];
}

const GEOCODER_ENDPOINT = "https://geocoding-api.open-meteo.com/v1/search";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cityToResult(
  city: CityLocation,
  birthDateIso: string,
  birthTimeLocal: string,
  source: LocationSource,
): GeocodingResult {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(birthDateIso) ? birthDateIso : "2000-01-01";
  const resolved = resolveHistoricalOffsetMinutes(city, safeDate, birthTimeLocal || "12:00:00");
  return {
    id: city.id,
    name: city.name,
    region: city.region,
    country: city.country,
    latitudeDeg: city.latitudeDeg,
    longitudeDeg: city.longitudeDeg,
    timezoneOffsetMinutes: resolved.offsetMinutes,
    tzLabel: resolved.label,
    historicalRule: resolved.historicalRule,
    source,
  };
}

function estimateStandardOffsetMin(longitudeDeg: number): number {
  return Math.round((longitudeDeg / 15) * 4) * 15;
}

function parseOnlinePlace(
  item: unknown,
  birthDateIso: string,
  birthTimeLocal: string,
): GeocodingResult | null {
  if (!isRecord(item)) return null;
  const name = typeof item["name"] === "string" ? item["name"].trim() : "";
  const lat = typeof item["latitude"] === "number" && Number.isFinite(item["latitude"]) ? item["latitude"] : null;
  const lon = typeof item["longitude"] === "number" && Number.isFinite(item["longitude"]) ? item["longitude"] : null;
  if (!name || lat === null || lon === null) return null;
  const place = item as OpenMeteoPlace;
  const city: CityLocation = {
    id: `online-${place.id ?? `${lat.toFixed(2)}-${lon.toFixed(2)}`}`,
    name,
    region: typeof place.admin1 === "string" ? place.admin1 : "",
    country: typeof place.country === "string" ? place.country : "",
    latitudeDeg: Math.round(lat * 10000) / 10000,
    longitudeDeg: Math.round(lon * 10000) / 10000,
    ianaTz: typeof place.timezone === "string" && place.timezone ? place.timezone : "UTC",
    standardOffsetMin: estimateStandardOffsetMin(lon),
  };
  return cityToResult(city, birthDateIso, birthTimeLocal, "online");
}

export function isBrowserOnline(): boolean {
  if (typeof navigator === "undefined") return false;
  return navigator.onLine !== false;
}

export function lookupOfflineLocations(
  query: string,
  birthDateIso: string,
  birthTimeLocal = "12:00:00",
  limit = 6,
): readonly GeocodingResult[] {
  return searchCityLocations(query, limit).map((city) =>
    cityToResult(city, birthDateIso, birthTimeLocal, "offline"),
  );
}

export function buildManualLocation(
  placeLabel: string,
  latitudeDeg: number,
  longitudeDeg: number,
  timezoneOffsetMinutes: number,
): GeocodingResult {
  const safeLat = Number.isFinite(latitudeDeg) ? Math.max(-90, Math.min(90, latitudeDeg)) : 0;
  const safeLon = Number.isFinite(longitudeDeg) ? Math.max(-180, Math.min(180, longitudeDeg)) : 0;
  const safeTz = Number.isFinite(timezoneOffsetMinutes) ? Math.round(timezoneOffsetMinutes) : 0;
  const label = formatUtcOffset(safeTz);
  return {
    id: `manual-${safeLat.toFixed(3)}-${safeLon.toFixed(3)}`,
    name: placeLabel.trim() || "Manual Coordinates",
    region: "",
    country: "",
    latitudeDeg: safeLat,
    longitudeDeg: safeLon,
    timezoneOffsetMinutes: safeTz,
    tzLabel: label,
    historicalRule: `${label} · Manual override`,
    source: "manual",
  };
}

export async function geocodePlace(
  query: string,
  birthDateIso: string,
  birthTimeLocal = "12:00:00",
  fetchImpl?: typeof fetch,
  limit = 6,
): Promise<readonly GeocodingResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return lookupOfflineLocations(trimmed, birthDateIso, birthTimeLocal, limit);
  const canQueryOnline = fetchImpl !== undefined || isBrowserOnline();
  const activeFetch = fetchImpl ?? (typeof fetch === "function" ? fetch : null);
  if (!canQueryOnline || !activeFetch) {
    return lookupOfflineLocations(trimmed, birthDateIso, birthTimeLocal, limit);
  }
  const url = `${GEOCODER_ENDPOINT}?name=${encodeURIComponent(trimmed)}&count=${limit}&language=en&format=json`;
  try {
    const response = await activeFetch(url);
    if (!response.ok) return lookupOfflineLocations(trimmed, birthDateIso, birthTimeLocal, limit);
    const json = (await response.json()) as OpenMeteoResponse;
    const rawList = Array.isArray(json.results) ? json.results : [];
    const parsed = rawList
      .map((entry) => parseOnlinePlace(entry, birthDateIso, birthTimeLocal))
      .filter((entry): entry is GeocodingResult => entry !== null);
    return parsed.length > 0 ? parsed : lookupOfflineLocations(trimmed, birthDateIso, birthTimeLocal, limit);
  } catch {
    return lookupOfflineLocations(trimmed, birthDateIso, birthTimeLocal, limit);
  }
}
