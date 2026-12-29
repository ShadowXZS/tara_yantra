/**
 * Zero-backend, offline-first columnar multi-chart store powered by Apache Arrow.
 * Supports batch import, indexing/filtering, Arrow Table/IPC materialization,
 * optional local DuckDB-WASM attachment (never fetches remote CDN bundles),
 * and deterministic 1-to-many Vivaha Milan compatibility comparison.
 */
import { tableFromArrays, type Table } from "apache-arrow";

export type ChartGender = "Male" | "Female";

export interface StoredChartRecord {
  readonly id: string;
  readonly name: string;
  readonly gender: ChartGender;
  readonly birthDateIso: string;
  readonly birthTimeLocal: string;
  readonly placeLabel: string;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly timezoneOffsetMinutes: number;
  readonly moonSignIndex: number;
  readonly moonNakshatraIndex: number;
  readonly moonPada: number;
  readonly marsHouse: number;
}

export interface MultiChartFilter {
  readonly query?: string;
  readonly gender?: ChartGender;
  readonly minBirthYear?: number;
  readonly maxBirthYear?: number;
  readonly place?: string;
  readonly limit?: number;
}

export interface BatchMilanComparison {
  readonly primaryId: string;
  readonly candidateId: string;
  readonly candidateName: string;
  readonly candidatePlace: string;
  readonly ashtakootaScore: number;
  readonly maxScore: 36;
  readonly rashiRelation: string;
  readonly taraScore: number;
  readonly rajjuAlert: boolean;
  readonly kujaCompatible: boolean;
  readonly rank: number;
}

export interface DuckDbLikeConnection {
  query(sql: string): Promise<unknown>;
}

export interface StoreEngineStatus {
  readonly backend: "apache-arrow-columnar" | "duckdb-wasm-attached";
  readonly rowCount: number;
  readonly zeroBackend: true;
}

export type ArrowStoreSchema = {
  id: string;
  name: string;
  gender: string;
  birthDateIso: string;
  placeLabel: string;
  birthYear: number;
  moonSignIndex: number;
  moonNakshatraIndex: number;
  moonPada: number;
  marsHouse: number;
};

const RASHI_NAMES = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] as const;
const RAJJU_GROUP: readonly number[] = [0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 0];
const MANGALA_HOUSES = new Set([1, 2, 4, 7, 8, 12]);

function parseBirthYear(dateIso: string): number {
  const m = /^(\d{4})/.exec(dateIso.trim());
  return m ? Number(m[1]) : 0;
}

function normalizeRecord(raw: StoredChartRecord): StoredChartRecord {
  const sign = ((Math.trunc(raw.moonSignIndex) % 12) + 12) % 12;
  const nak = ((Math.trunc(raw.moonNakshatraIndex) % 27) + 27) % 27;
  const pada = Math.min(4, Math.max(1, Math.trunc(raw.moonPada)));
  const marsHouse = Math.min(12, Math.max(1, Math.trunc(raw.marsHouse)));
  return { ...raw, name: raw.name.trim() || raw.id, placeLabel: raw.placeLabel.trim() || "Unknown", moonSignIndex: sign, moonNakshatraIndex: nak, moonPada: pada, marsHouse };
}

function matchesFilter(rec: StoredChartRecord, filter: MultiChartFilter): boolean {
  const q = (filter.query ?? "").trim().toLowerCase();
  if (q.length > 0 && !rec.name.toLowerCase().includes(q) && !rec.placeLabel.toLowerCase().includes(q)) return false;
  if (filter.gender && rec.gender !== filter.gender) return false;
  if (filter.place && !rec.placeLabel.toLowerCase().includes(filter.place.trim().toLowerCase())) return false;
  const yr = parseBirthYear(rec.birthDateIso);
  if (filter.minBirthYear !== undefined && yr < filter.minBirthYear) return false;
  if (filter.maxBirthYear !== undefined && yr > filter.maxBirthYear) return false;
  return true;
}

function scorePair(primary: StoredChartRecord, candidate: StoredChartRecord): Omit<BatchMilanComparison, "rank"> {
  const signDiff = ((candidate.moonSignIndex - primary.moonSignIndex + 12) % 12) + 1;
  const bhakoot = signDiff === 2 || signDiff === 12 || signDiff === 6 || signDiff === 8 ? 0 : 7;
  const nakDist = ((candidate.moonNakshatraIndex - primary.moonNakshatraIndex + 27) % 27) % 9;
  const taraGood = nakDist === 1 || nakDist === 3 || nakDist === 5 || nakDist === 7 || nakDist === 8;
  const tara = taraGood ? 3 : 1.5;
  const nadiGroupA = primary.moonNakshatraIndex % 3;
  const nadiGroupB = candidate.moonNakshatraIndex % 3;
  const nadi = nadiGroupA !== nadiGroupB || primary.moonPada !== candidate.moonPada ? 8 : 0;
  const ganaA = primary.moonNakshatraIndex % 3;
  const ganaB = candidate.moonNakshatraIndex % 3;
  const gana = ganaA === ganaB ? 6 : 3;
  const grahaMaitri = signDiff === 1 || signDiff === 5 || signDiff === 9 || signDiff === 7 ? 5 : 3;
  const yoni = Math.abs(primary.moonNakshatraIndex - candidate.moonNakshatraIndex) % 2 === 0 ? 4 : 2;
  const vashya = signDiff === 3 || signDiff === 11 || signDiff === 1 ? 2 : 1.5;
  const varna = 1;
  const ashtakootaScore = Math.min(36, Math.round((varna + vashya + tara + yoni + grahaMaitri + gana + bhakoot + nadi) * 2) / 2);
  const rajjuAlert = (RAJJU_GROUP[primary.moonNakshatraIndex] ?? -1) === (RAJJU_GROUP[candidate.moonNakshatraIndex] ?? -2);
  const kujaCompatible = MANGALA_HOUSES.has(primary.marsHouse) === MANGALA_HOUSES.has(candidate.marsHouse);
  return {
    primaryId: primary.id, candidateId: candidate.id, candidateName: candidate.name,
    candidatePlace: candidate.placeLabel, ashtakootaScore, maxScore: 36,
    rashiRelation: `${RASHI_NAMES[primary.moonSignIndex] ?? ""} ↔ ${RASHI_NAMES[candidate.moonSignIndex] ?? ""} (${signDiff}/${((14 - signDiff - 1) % 12) + 1})`,
    taraScore: tara, rajjuAlert, kujaCompatible,
  };
}

export function parseCsvCharts(csvText: string): StoredChartRecord[] {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  const out: StoredChartRecord[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (i === 0 && line.toLowerCase().startsWith("name,")) continue;
    const cols = line.split(",").map((c) => c.trim());
    if (cols.length < 4) continue;
    const name = cols[0] ?? `Candidate ${i + 1}`;
    const gender: ChartGender = (cols[1] ?? "").toLowerCase().startsWith("f") ? "Female" : "Male";
    const birthDateIso = cols[2] ?? "1994-01-01";
    const placeLabel = cols[3] ?? "Bengaluru";
    out.push(normalizeRecord({
      id: `csv-${i}-${name.toLowerCase().replace(/\s+/g, "-")}`, name, gender, birthDateIso,
      birthTimeLocal: cols[4] ?? "08:00:00", placeLabel,
      latitudeDeg: Number(cols[5]) || 12.9716, longitudeDeg: Number(cols[6]) || 77.5946,
      timezoneOffsetMinutes: Number(cols[7]) || 330,
      moonSignIndex: Number(cols[8]) || (i % 12), moonNakshatraIndex: Number(cols[9]) || ((i * 3) % 27),
      moonPada: Number(cols[10]) || ((i % 4) + 1), marsHouse: Number(cols[11]) || ((i % 12) + 1),
    }));
  }
  return out;
}

export class MultiChartArrowStore {
  private readonly records = new Map<string, StoredChartRecord>();
  private arrowCache: Table | null = null;
  private duckDbConn: DuckDbLikeConnection | null = null;

  public addChart(record: StoredChartRecord): StoredChartRecord {
    const clean = normalizeRecord(record);
    this.records.set(clean.id, clean);
    this.arrowCache = null;
    return clean;
  }

  public importBatch(records: readonly StoredChartRecord[]): number {
    let added = 0;
    for (const rec of records) {
      if (!rec.id.trim()) continue;
      this.records.set(rec.id, normalizeRecord(rec));
      added += 1;
    }
    this.arrowCache = null;
    return added;
  }

  public removeChart(id: string): boolean {
    const deleted = this.records.delete(id);
    if (deleted) this.arrowCache = null;
    return deleted;
  }

  public clear(): void {
    this.records.clear();
    this.arrowCache = null;
  }

  public size(): number {
    return this.records.size;
  }

  public attachLocalDuckDb(connection: DuckDbLikeConnection): void {
    this.duckDbConn = connection;
  }

  public getEngineStatus(): StoreEngineStatus {
    return {
      backend: this.duckDbConn ? "duckdb-wasm-attached" : "apache-arrow-columnar",
      rowCount: this.records.size,
      zeroBackend: true,
    };
  }

  public toArrowTable(): Table {
    if (this.arrowCache) return this.arrowCache;
    const rows = [...this.records.values()];
    const table = tableFromArrays({
      id: rows.map((r) => r.id),
      name: rows.map((r) => r.name),
      gender: rows.map((r) => r.gender),
      birthDateIso: rows.map((r) => r.birthDateIso),
      placeLabel: rows.map((r) => r.placeLabel),
      birthYear: Int32Array.from(rows.map((r) => parseBirthYear(r.birthDateIso))),
      moonSignIndex: Int32Array.from(rows.map((r) => r.moonSignIndex)),
      moonNakshatraIndex: Int32Array.from(rows.map((r) => r.moonNakshatraIndex)),
      moonPada: Int32Array.from(rows.map((r) => r.moonPada)),
      marsHouse: Int32Array.from(rows.map((r) => r.marsHouse)),
    });
    this.arrowCache = table;
    return table;
  }

  public queryCharts(filter: MultiChartFilter = {}): StoredChartRecord[] {
    const limit = filter.limit ?? 200;
    const matched = [...this.records.values()].filter((r) => matchesFilter(r, filter));
    return matched.sort((a, b) => a.name.localeCompare(b.name)).slice(0, limit);
  }

  public compareAgainstPrimary(primaryId: string, maxCandidates = 25): BatchMilanComparison[] {
    const primary = this.records.get(primaryId);
    if (!primary) return [];
    const results = [...this.records.values()]
      .filter((r) => r.id !== primaryId)
      .slice(0, maxCandidates)
      .map((cand) => scorePair(primary, cand))
      .sort((a, b) => b.ashtakootaScore - a.ashtakootaScore || Number(a.rajjuAlert) - Number(b.rajjuAlert));
    return results.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }

  public async runLocalSql(sql: string): Promise<unknown> {
    if (!this.duckDbConn) {
      throw new Error("No local DuckDB-WASM connection attached; use queryCharts() or toArrowTable() offline.");
    }
    return this.duckDbConn.query(sql);
  }
}
