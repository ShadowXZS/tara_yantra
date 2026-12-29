/**
 * Offline India, Karnataka & Global city lookup with historical TZ/DST/War-Time offset resolver.
 * Zero network calls, zero external APIs.
 */

export interface CityLocation {
  readonly id: string;
  readonly name: string;
  readonly region: string;
  readonly country: string;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly ianaTz: string;
  readonly standardOffsetMin: number;
}

export interface ResolvedTimezoneOffset {
  readonly offsetMinutes: number;
  readonly label: string;
  readonly historicalRule: string;
}

export const CITY_LOCATIONS: readonly CityLocation[] = [
  { id: "in-blr", name: "Bengaluru", region: "Karnataka", country: "India", latitudeDeg: 12.9716, longitudeDeg: 77.5946, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-mys", name: "Mysuru", region: "Karnataka", country: "India", latitudeDeg: 12.2958, longitudeDeg: 76.6394, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-mng", name: "Mangaluru", region: "Karnataka", country: "India", latitudeDeg: 12.9141, longitudeDeg: 74.8560, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-hub", name: "Hubballi-Dharwad", region: "Karnataka", country: "India", latitudeDeg: 15.3647, longitudeDeg: 75.1240, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-udp", name: "Udupi", region: "Karnataka", country: "India", latitudeDeg: 13.3409, longitudeDeg: 74.7421, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-bel", name: "Belagavi", region: "Karnataka", country: "India", latitudeDeg: 15.8497, longitudeDeg: 74.4977, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-shv", name: "Shivamogga", region: "Karnataka", country: "India", latitudeDeg: 13.9299, longitudeDeg: 75.5681, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-klb", name: "Kalaburagi", region: "Karnataka", country: "India", latitudeDeg: 17.3297, longitudeDeg: 76.8343, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-tum", name: "Tumakuru", region: "Karnataka", country: "India", latitudeDeg: 13.3379, longitudeDeg: 77.1173, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-dvg", name: "Davanagere", region: "Karnataka", country: "India", latitudeDeg: 14.4644, longitudeDeg: 75.9218, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-blr-has", name: "Hassan", region: "Karnataka", country: "India", latitudeDeg: 13.0033, longitudeDeg: 76.1004, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-mum", name: "Mumbai", region: "Maharashtra", country: "India", latitudeDeg: 19.0760, longitudeDeg: 72.8777, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-del", name: "New Delhi", region: "Delhi", country: "India", latitudeDeg: 28.6139, longitudeDeg: 77.2090, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-chn", name: "Chennai", region: "Tamil Nadu", country: "India", latitudeDeg: 13.0827, longitudeDeg: 80.2707, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-hyd", name: "Hyderabad", region: "Telangana", country: "India", latitudeDeg: 17.3850, longitudeDeg: 78.4867, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-kol", name: "Kolkata", region: "West Bengal", country: "India", latitudeDeg: 22.5726, longitudeDeg: 88.3639, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-pun", name: "Pune", region: "Maharashtra", country: "India", latitudeDeg: 18.5204, longitudeDeg: 73.8567, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-koc", name: "Kochi", region: "Kerala", country: "India", latitudeDeg: 9.9312, longitudeDeg: 76.2673, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-vns", name: "Varanasi", region: "Uttar Pradesh", country: "India", latitudeDeg: 25.3176, longitudeDeg: 82.9739, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-ahm", name: "Ahmedabad", region: "Gujarat", country: "India", latitudeDeg: 23.0225, longitudeDeg: 72.5714, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-jpr", name: "Jaipur", region: "Rajasthan", country: "India", latitudeDeg: 26.9124, longitudeDeg: 75.7873, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-ujn", name: "Ujjain", region: "Madhya Pradesh", country: "India", latitudeDeg: 23.1765, longitudeDeg: 75.7885, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "in-goa", name: "Panaji", region: "Goa", country: "India", latitudeDeg: 15.4909, longitudeDeg: 73.8278, ianaTz: "Asia/Kolkata", standardOffsetMin: 330 },
  { id: "us-nyc", name: "New York", region: "New York", country: "USA", latitudeDeg: 40.7128, longitudeDeg: -74.0060, ianaTz: "America/New_York", standardOffsetMin: -300 },
  { id: "us-sfo", name: "San Francisco", region: "California", country: "USA", latitudeDeg: 37.7749, longitudeDeg: -122.4194, ianaTz: "America/Los_Angeles", standardOffsetMin: -480 },
  { id: "us-chi", name: "Chicago", region: "Illinois", country: "USA", latitudeDeg: 41.8781, longitudeDeg: -87.6298, ianaTz: "America/Chicago", standardOffsetMin: -360 },
  { id: "us-sea", name: "Seattle", region: "Washington", country: "USA", latitudeDeg: 47.6062, longitudeDeg: -122.3321, ianaTz: "America/Los_Angeles", standardOffsetMin: -480 },
  { id: "uk-lon", name: "London", region: "England", country: "UK", latitudeDeg: 51.5072, longitudeDeg: -0.1276, ianaTz: "Europe/London", standardOffsetMin: 0 },
  { id: "sg-sin", name: "Singapore", region: "Central", country: "Singapore", latitudeDeg: 1.3521, longitudeDeg: 103.8198, ianaTz: "Asia/Singapore", standardOffsetMin: 480 },
  { id: "ae-dxb", name: "Dubai", region: "Dubai", country: "UAE", latitudeDeg: 25.2048, longitudeDeg: 55.2708, ianaTz: "Asia/Dubai", standardOffsetMin: 240 },
  { id: "au-syd", name: "Sydney", region: "NSW", country: "Australia", latitudeDeg: -33.8688, longitudeDeg: 151.2093, ianaTz: "Australia/Sydney", standardOffsetMin: 600 },
  { id: "de-ber", name: "Berlin", region: "Berlin", country: "Germany", latitudeDeg: 52.5200, longitudeDeg: 13.4050, ianaTz: "Europe/Berlin", standardOffsetMin: 60 },
  { id: "ca-tor", name: "Toronto", region: "Ontario", country: "Canada", latitudeDeg: 43.6532, longitudeDeg: -79.3832, ianaTz: "America/Toronto", standardOffsetMin: -300 },
  { id: "jp-tyo", name: "Tokyo", region: "Kanto", country: "Japan", latitudeDeg: 35.6762, longitudeDeg: 139.6503, ianaTz: "Asia/Tokyo", standardOffsetMin: 540 },
  { id: "lk-cmb", name: "Colombo", region: "Western", country: "Sri Lanka", latitudeDeg: 6.9271, longitudeDeg: 79.8612, ianaTz: "Asia/Colombo", standardOffsetMin: 330 },
  { id: "np-ktm", name: "Kathmandu", region: "Bagmati", country: "Nepal", latitudeDeg: 27.7172, longitudeDeg: 85.3240, ianaTz: "Asia/Kathmandu", standardOffsetMin: 345 },
];

export function searchCityLocations(query: string, limit = 6): readonly CityLocation[] {
  const q = query.trim().toLowerCase();
  if (q.length === 0) return CITY_LOCATIONS.slice(0, limit);
  const scored: Array<{ readonly city: CityLocation; readonly rank: number }> = [];
  for (const city of CITY_LOCATIONS) {
    const name = city.name.toLowerCase();
    const region = city.region.toLowerCase();
    const country = city.country.toLowerCase();
    const rank = name.startsWith(q) ? 0 : name.includes(q) ? 1 : region.includes(q) ? 2 : country.includes(q) ? 3 : -1;
    if (rank >= 0) scored.push({ city, rank });
  }
  return scored.sort((a, b) => a.rank - b.rank || a.city.name.localeCompare(b.city.name)).slice(0, limit).map((s) => s.city);
}

export function findCityByLabel(label: string): CityLocation | undefined {
  const q = label.trim().toLowerCase();
  return CITY_LOCATIONS.find((c) => c.name.toLowerCase() === q || `${c.name}, ${c.region}`.toLowerCase() === q);
}

export function formatUtcOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(Math.trunc(offsetMinutes));
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `UTC${sign}${hh}:${mm}`;
}

function parseUtcApproxDate(dateIso: string, timeLocal: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso.trim());
  if (!m) return null;
  const tm = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeLocal.trim());
  const hh = tm ? Number(tm[1]) : 12;
  const mm = tm ? Number(tm[2]) : 0;
  const ss = tm && tm[3] ? Number(tm[3]) : 0;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hh, mm, ss));
}

function isIndiaWarTime(dateIso: string): boolean {
  return dateIso >= "1942-09-01" && dateIso <= "1945-10-15";
}

function resolveIntlOffsetMinutes(ianaTz: string, refUtc: Date): number | null {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone: ianaTz, timeZoneName: "shortOffset" });
    const part = fmt.formatToParts(refUtc).find((p) => p.type === "timeZoneName")?.value ?? "";
    if (part === "GMT" || part === "UTC") return 0;
    const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(part);
    if (!match) return null;
    const sign = match[1] === "-" ? -1 : 1;
    return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
  } catch {
    return null;
  }
}

export function resolveHistoricalOffsetMinutes(
  city: CityLocation,
  dateIso: string,
  timeLocal = "12:00:00",
): ResolvedTimezoneOffset {
  if (city.country === "India" && isIndiaWarTime(dateIso)) {
    return { offsetMinutes: 390, label: formatUtcOffset(390), historicalRule: "Indian War Time (+06:30, 1942–1945)" };
  }
  if (city.country === "India" && dateIso < "1906-01-01") {
    const lmtMin = Math.round(city.longitudeDeg * 4);
    return { offsetMinutes: lmtMin, label: formatUtcOffset(lmtMin), historicalRule: "Pre-1906 Local Mean Time" };
  }
  if (city.country === "USA" && dateIso >= "1942-02-09" && dateIso <= "1945-09-30") {
    const warMin = city.standardOffsetMin + 60;
    return { offsetMinutes: warMin, label: formatUtcOffset(warMin), historicalRule: "US War Time (+1h DST, 1942–1945)" };
  }
  if (city.country === "UK" && dateIso >= "1941-05-04" && dateIso <= "1945-07-15") {
    return { offsetMinutes: 120, label: formatUtcOffset(120), historicalRule: "British Double Summer Time (1941–1945)" };
  }
  const refDate = parseUtcApproxDate(dateIso, timeLocal);
  const intlMin = refDate ? resolveIntlOffsetMinutes(city.ianaTz, refDate) : null;
  const offsetMinutes = intlMin ?? city.standardOffsetMin;
  const isDst = intlMin !== null && intlMin !== city.standardOffsetMin;
  const historicalRule = isDst
    ? `${city.ianaTz} Daylight Saving Time`
    : `${city.ianaTz} Standard Time`;
  return { offsetMinutes, label: formatUtcOffset(offsetMinutes), historicalRule };
}
