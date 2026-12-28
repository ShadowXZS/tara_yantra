/** Local-first IndexedDB Client Vault (`TaraYantraVault`), Duplicate & Merge, and Backup I/O. */
import { IMMEDIATE_RELATIONS, type GrahaId, type ImmediateRelation, type RemedyGuardrailClass } from "../types/contracts";
import {
  INDEXED_DB_NAME, INDEXED_DB_SCHEMA_DEFS, INDEXED_DB_STORES, INDEXED_DB_VERSION,
  type ClientRecord, type ConsultationSnapshotRecord, type FamilyLinkRecord,
  type IndexedDbStoreName, type RemedyNoteRecord,
} from "../types/storage";

export type VaultErrorCode =
  | "IdbUnavailable" | "InvalidRelation" | "SelfReference" | "SnapshotImmutable"
  | "InvalidSchema" | "NotFound" | "TransactionFailed";
export interface VaultError { readonly code: VaultErrorCode; readonly message: string; }
export type VaultResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: VaultError };
export interface VaultClientRecord extends ClientRecord { readonly phone?: string; }
export type DuplicateReason = "name_and_dob" | "phone" | "both";
export interface DuplicateMatch { readonly client: VaultClientRecord; readonly reason: DuplicateReason; }
export type SaveResolution =
  | { readonly mode: "check" } | { readonly mode: "update_existing"; readonly targetClientId: string } | { readonly mode: "save_as_new" };
export type SaveClientOutcome =
  | { readonly status: "saved"; readonly client: VaultClientRecord } | { readonly status: "duplicates_found"; readonly matches: readonly DuplicateMatch[] };
export const VAULT_BACKUP_SCHEMA = "tara-yantra-vault-backup" as const;
export const MAX_BACKUP_RECORDS = 10_000;
export interface VaultBackupPayload {
  readonly schema: typeof VAULT_BACKUP_SCHEMA; readonly schemaVersion: typeof INDEXED_DB_VERSION;
  readonly exportedAtIso: string; readonly clients: readonly VaultClientRecord[];
  readonly familyLinks: readonly FamilyLinkRecord[]; readonly consultationSnapshots: readonly ConsultationSnapshotRecord[];
  readonly remedyNotes: readonly RemedyNoteRecord[];
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const GRAHAS: readonly GrahaId[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
const GUARDRAILS: readonly RemedyGuardrailClass[] = ["Yogakaraka", "FunctionalBenefic", "FunctionalMalefic", "Maraka", "Badhaka"];
const err = <T>(code: VaultErrorCode, message: string): VaultResult<T> => ({ ok: false, error: { code, message } });
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNonEmptyStr = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isRange = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
const errMsg = (e: unknown, fallback: string): string => (e instanceof Error ? e.message : fallback);

export const isImmediateRelation = (v: unknown): v is ImmediateRelation =>
  typeof v === "string" && IMMEDIATE_RELATIONS.some((rel) => rel === v);
export const normalizeName = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, " ");
export const normalizePhone = (phone?: string): string => {
  const digits = (phone ?? "").replace(/\D+/g, "");
  return digits.length >= 6 ? digits : "";
};

export function findDuplicateClients(
  candidate: Pick<VaultClientRecord, "clientId" | "displayName" | "birthDateIso" | "phone">,
  existingClients: readonly VaultClientRecord[],
): DuplicateMatch[] {
  const candName = normalizeName(candidate.displayName), candDob = candidate.birthDateIso.trim();
  const candPhone = normalizePhone(candidate.phone);
  const matches: DuplicateMatch[] = [];
  for (const existing of existingClients) {
    if (existing.clientId === candidate.clientId) continue;
    const nameDob = candName.length > 0 && candDob.length > 0 &&
      normalizeName(existing.displayName) === candName && existing.birthDateIso.trim() === candDob;
    const phone = candPhone.length >= 6 && normalizePhone(existing.phone) === candPhone;
    if (nameDob || phone) matches.push({ client: existing, reason: nameDob && phone ? "both" : phone ? "phone" : "name_and_dob" });
  }
  return matches;
}

export function validateClientRecord(raw: unknown): VaultResult<VaultClientRecord> {
  if (!isRecord(raw)) return err("InvalidSchema", "Client record must be an object.");
  const { clientId, displayName, birthDateIso, birthTimeLocal, placeLabel, birthTimeApproximate: approx } = raw;
  const tz = raw["timezoneOffsetMinutes"], lat = raw["latitudeDeg"], lon = raw["longitudeDeg"];
  const createdAtIso = raw["createdAtIso"], updatedAtIso = raw["updatedAtIso"];
  if (!isNonEmptyStr(clientId) || !isNonEmptyStr(displayName) || typeof birthDateIso !== "string" ||
      !ISO_DATE_RE.test(birthDateIso) || !isNonEmptyStr(birthTimeLocal) || !isRange(tz, -720, 840) ||
      !isRange(lat, -90, 90) || !isRange(lon, -180, 180) || !isNonEmptyStr(placeLabel) ||
      typeof approx !== "boolean" || typeof createdAtIso !== "string" || typeof updatedAtIso !== "string") {
    return err("InvalidSchema", "Client record has missing fields or invalid coordinates.");
  }
  const phone = typeof raw["phone"] === "string" ? raw["phone"] : undefined;
  const notes = typeof raw["notes"] === "string" ? raw["notes"] : undefined;
  return { ok: true, value: {
    clientId, displayName, birthDateIso, birthTimeLocal, timezoneOffsetMinutes: tz,
    latitudeDeg: lat, longitudeDeg: lon, placeLabel, birthTimeApproximate: approx,
    ...(phone !== undefined ? { phone } : {}), ...(notes !== undefined ? { notes } : {}),
    createdAtIso, updatedAtIso,
  }};
}

export function validateFamilyLink(raw: unknown): VaultResult<FamilyLinkRecord> {
  if (!isRecord(raw)) return err("InvalidSchema", "Family link must be an object.");
  const { relation, edgeId, fromId, toId } = raw;
  if (!isImmediateRelation(relation)) return err("InvalidRelation", "Relation must be Father, Mother, Son, Daughter, or Wife.");
  if (!isNonEmptyStr(edgeId) || !isNonEmptyStr(fromId) || !isNonEmptyStr(toId)) return err("InvalidSchema", "Family link requires edgeId, fromId, and toId.");
  if (fromId === toId) return err("SelfReference", "Family link cannot reference the same clientId.");
  const alt = typeof raw["alternateNote"] === "string" ? raw["alternateNote"] : undefined;
  const shared = typeof raw["sharedAxisNote"] === "string" ? raw["sharedAxisNote"] : undefined;
  return { ok: true, value: {
    edgeId, fromId, toId, relation,
    ...(alt !== undefined ? { alternateNote: alt } : {}), ...(shared !== undefined ? { sharedAxisNote: shared } : {}),
    createdAtIso: typeof raw["createdAtIso"] === "string" ? raw["createdAtIso"] : "",
    updatedAtIso: typeof raw["updatedAtIso"] === "string" ? raw["updatedAtIso"] : "",
  }};
}

export const isValidSnapshotRecord = (raw: unknown): raw is ConsultationSnapshotRecord =>
  isRecord(raw) && isNonEmptyStr(raw["snapshotId"]) && isNonEmptyStr(raw["clientId"]) &&
  isNonEmptyStr(raw["chartId"]) && raw["schemaVersion"] === INDEXED_DB_VERSION &&
  isRecord(raw["badge"]) && isRecord(raw["chart"]) && Array.isArray(raw["familyEdges"]);

export const isValidRemedyNote = (raw: unknown): raw is RemedyNoteRecord =>
  isRecord(raw) && isNonEmptyStr(raw["noteId"]) && isNonEmptyStr(raw["clientId"]) &&
  typeof raw["noteText"] === "string" && typeof raw["graha"] === "string" &&
  GRAHAS.some((g) => g === raw["graha"]) && typeof raw["guardrailClass"] === "string" &&
  GUARDRAILS.some((c) => c === raw["guardrailClass"]);

function validateAll<T>(items: unknown[], fn: (item: unknown) => VaultResult<T>): VaultResult<T[]> {
  const out: T[] = [];
  for (const item of items) { const r = fn(item); if (!r.ok) return r; out.push(r.value); }
  return { ok: true, value: out };
}

export function validateVaultBackup(raw: unknown): VaultResult<VaultBackupPayload> {
  if (!isRecord(raw) || raw["schema"] !== VAULT_BACKUP_SCHEMA || raw["schemaVersion"] !== INDEXED_DB_VERSION) {
    return err("InvalidSchema", "Unsupported backup schema or version.");
  }
  const c = raw["clients"], l = raw["familyLinks"], s = raw["consultationSnapshots"], n = raw["remedyNotes"];
  if (!Array.isArray(c) || !Array.isArray(l) || !Array.isArray(s) || !Array.isArray(n)) return err("InvalidSchema", "Backup arrays are missing or malformed.");
  if (c.length + l.length + s.length + n.length > MAX_BACKUP_RECORDS) return err("InvalidSchema", "Backup exceeds maximum allowed record count.");
  const clients = validateAll(c, validateClientRecord);
  if (!clients.ok) return clients;
  const familyLinks = validateAll(l, validateFamilyLink);
  if (!familyLinks.ok) return familyLinks;
  if (!s.every(isValidSnapshotRecord) || !n.every(isValidRemedyNote)) return err("InvalidSchema", "Backup contains invalid snapshots or remedy notes.");
  return { ok: true, value: {
    schema: VAULT_BACKUP_SCHEMA, schemaVersion: INDEXED_DB_VERSION,
    exportedAtIso: typeof raw["exportedAtIso"] === "string" ? raw["exportedAtIso"] : new Date().toISOString(),
    clients: clients.value, familyLinks: familyLinks.value, consultationSnapshots: s, remedyNotes: n,
  }};
}

const reqToPromise = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed")); });

function buildSchema(db: IDBDatabase): void {
  for (const storeName of Object.values(INDEXED_DB_STORES) as IndexedDbStoreName[]) {
    if (db.objectStoreNames.contains(storeName)) continue;
    const spec = INDEXED_DB_SCHEMA_DEFS[storeName];
    const store = db.createObjectStore(storeName, { keyPath: spec.keyPath, autoIncrement: spec.autoIncrement });
    for (const idx of spec.indexes) store.createIndex(idx.name, idx.keyPath as string | string[], { unique: idx.unique });
  }
}

export async function openVaultDb(idbFactory: IDBFactory | undefined = typeof indexedDB !== "undefined" ? indexedDB : undefined): Promise<VaultResult<IDBDatabase>> {
  if (!idbFactory) return err("IdbUnavailable", "IndexedDB is unavailable in this environment.");
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = idbFactory.open(INDEXED_DB_NAME, INDEXED_DB_VERSION);
      req.onupgradeneeded = () => buildSchema(req.result);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB"));
    });
    return { ok: true, value: db };
  } catch (e) { return err("IdbUnavailable", errMsg(e, "Failed to open IndexedDB.")); }
}

export async function saveClientWithResolution(db: IDBDatabase, candidate: VaultClientRecord, resolution: SaveResolution): Promise<VaultResult<SaveClientOutcome>> {
  const checked = validateClientRecord(candidate);
  if (!checked.ok) return checked;
  try {
    const store = db.transaction(INDEXED_DB_STORES.clients, "readwrite").objectStore(INDEXED_DB_STORES.clients);
    if (resolution.mode === "check") {
      const matches = findDuplicateClients(checked.value, (await reqToPromise(store.getAll())) as VaultClientRecord[]);
      if (matches.length > 0) return { ok: true, value: { status: "duplicates_found", matches } };
    }
    if (resolution.mode === "update_existing") {
      const cur = (await reqToPromise(store.get(resolution.targetClientId))) as VaultClientRecord | undefined;
      if (!cur) return err("NotFound", "Target client not found for merge.");
      const merged: VaultClientRecord = { ...checked.value, clientId: cur.clientId, createdAtIso: cur.createdAtIso, updatedAtIso: new Date().toISOString() };
      await reqToPromise(store.put(merged));
      return { ok: true, value: { status: "saved", client: merged } };
    }
    await reqToPromise(store.put(checked.value));
    return { ok: true, value: { status: "saved", client: checked.value } };
  } catch (e) { return err("TransactionFailed", errMsg(e, "Failed to save client.")); }
}

async function putInStore<T>(db: IDBDatabase, store: IndexedDbStoreName, record: T): Promise<VaultResult<T>> {
  try { await reqToPromise(db.transaction(store, "readwrite").objectStore(store).put(record)); return { ok: true, value: record }; }
  catch (e) { return err("TransactionFailed", errMsg(e, `Failed to write ${store}.`)); }
}

export const putFamilyLink = async (db: IDBDatabase, link: FamilyLinkRecord): Promise<VaultResult<FamilyLinkRecord>> => {
  const checked = validateFamilyLink(link);
  return checked.ok ? putInStore(db, INDEXED_DB_STORES.familyLinks, checked.value) : checked;
};
export const putRemedyNote = async (db: IDBDatabase, note: RemedyNoteRecord): Promise<VaultResult<RemedyNoteRecord>> =>
  isValidRemedyNote(note) ? putInStore(db, INDEXED_DB_STORES.remedyNotes, note) : err("InvalidSchema", "Remedy note is invalid.");

export async function addConsultationSnapshot(db: IDBDatabase, snapshot: ConsultationSnapshotRecord): Promise<VaultResult<ConsultationSnapshotRecord>> {
  if (!isValidSnapshotRecord(snapshot)) return err("InvalidSchema", "Snapshot record is invalid.");
  try {
    await reqToPromise(db.transaction(INDEXED_DB_STORES.consultationSnapshots, "readwrite").objectStore(INDEXED_DB_STORES.consultationSnapshots).add(snapshot));
    return { ok: true, value: snapshot };
  } catch { return err("SnapshotImmutable", "Snapshot already exists and cannot be overwritten."); }
}

async function deleteByIndex(store: IDBObjectStore, indexName: string, keyValue: string, pk: string): Promise<void> {
  const rows = (await reqToPromise(store.index(indexName).getAll(keyValue))) as Array<Record<string, unknown>>;
  for (const row of rows) if (typeof row[pk] === "string") await reqToPromise(store.delete(row[pk]));
}

export async function deleteClientCascade(db: IDBDatabase, clientId: string): Promise<VaultResult<void>> {
  try {
    const tx = db.transaction(Object.values(INDEXED_DB_STORES), "readwrite");
    await reqToPromise(tx.objectStore(INDEXED_DB_STORES.clients).delete(clientId));
    const links = tx.objectStore(INDEXED_DB_STORES.familyLinks);
    await deleteByIndex(links, "byFromId", clientId, "edgeId");
    await deleteByIndex(links, "byToId", clientId, "edgeId");
    await deleteByIndex(tx.objectStore(INDEXED_DB_STORES.consultationSnapshots), "byClientId", clientId, "snapshotId");
    await deleteByIndex(tx.objectStore(INDEXED_DB_STORES.remedyNotes), "byClientId", clientId, "noteId");
    return { ok: true, value: undefined };
  } catch (e) { return err("TransactionFailed", errMsg(e, "Failed to purge client records.")); }
}

export async function exportVaultBackup(db: IDBDatabase): Promise<VaultResult<VaultBackupPayload>> {
  try {
    const tx = db.transaction(Object.values(INDEXED_DB_STORES), "readonly");
    const [clients, familyLinks, consultationSnapshots, remedyNotes] = await Promise.all([
      reqToPromise(tx.objectStore(INDEXED_DB_STORES.clients).getAll()) as Promise<VaultClientRecord[]>,
      reqToPromise(tx.objectStore(INDEXED_DB_STORES.familyLinks).getAll()) as Promise<FamilyLinkRecord[]>,
      reqToPromise(tx.objectStore(INDEXED_DB_STORES.consultationSnapshots).getAll()) as Promise<ConsultationSnapshotRecord[]>,
      reqToPromise(tx.objectStore(INDEXED_DB_STORES.remedyNotes).getAll()) as Promise<RemedyNoteRecord[]>,
    ]);
    return { ok: true, value: { schema: VAULT_BACKUP_SCHEMA, schemaVersion: INDEXED_DB_VERSION, exportedAtIso: new Date().toISOString(), clients, familyLinks, consultationSnapshots, remedyNotes } };
  } catch (e) { return err("TransactionFailed", errMsg(e, "Failed to export backup.")); }
}

export async function importVaultBackup(db: IDBDatabase, raw: unknown): Promise<VaultResult<VaultBackupPayload>> {
  const checked = validateVaultBackup(raw);
  if (!checked.ok) return checked;
  try {
    const tx = db.transaction(Object.values(INDEXED_DB_STORES), "readwrite");
    for (const c of checked.value.clients) await reqToPromise(tx.objectStore(INDEXED_DB_STORES.clients).put(c));
    for (const l of checked.value.familyLinks) await reqToPromise(tx.objectStore(INDEXED_DB_STORES.familyLinks).put(l));
    for (const s of checked.value.consultationSnapshots) await reqToPromise(tx.objectStore(INDEXED_DB_STORES.consultationSnapshots).put(s));
    for (const n of checked.value.remedyNotes) await reqToPromise(tx.objectStore(INDEXED_DB_STORES.remedyNotes).put(n));
    return { ok: true, value: checked.value };
  } catch (e) { return err("TransactionFailed", errMsg(e, "Failed to import backup.")); }
}
