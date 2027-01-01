/**
 * Local-only IndexedDB client follow-up queue (`TaraYantraFollowUpQueue`).
 * Stores follow-up tags keyed by `clientId` alongside Vault records; zero network/telemetry.
 */
import { MAX_TIMELINE_ISO_DATE, clampTimelineIsoDate, getLocalTodayIso } from "../utils/dateFormat";

export const FOLLOW_UP_DB_NAME = "TaraYantraFollowUpQueue" as const;
export const FOLLOW_UP_DB_VERSION = 1 as const;
export const FOLLOW_UP_STORE_NAME = "followUps" as const;
export const FOLLOW_UP_TAGS = ["Dasha Shift Due", "Muhurta Pending", "Remedy Review"] as const;
export type FollowUpTag = (typeof FOLLOW_UP_TAGS)[number];
export type FollowUpPriority = "high" | "normal" | "low";
export type FollowUpSortBy = "due_asc" | "due_desc" | "priority" | "updated_desc" | "name_asc";

export const FOLLOW_UP_INDEXES = [
  { name: "byDueDateIso", keyPath: "dueDateIso", unique: false, multiEntry: false },
  { name: "byUpdatedAtIso", keyPath: "updatedAtIso", unique: false, multiEntry: false },
  { name: "byPriority", keyPath: "priorityRank", unique: false, multiEntry: false },
  { name: "byTag", keyPath: "tags", unique: false, multiEntry: true },
] as const;

export const FOLLOW_UP_RETENTION_POLICY = {
  classification: "PERSONAL_IDENTIFIER", localOnly: true, exportableInBackup: false,
  erasableOnClientPurge: true, note: "Local-only IndexedDB queue; never transmitted.",
} as const;
export interface FollowUpQueueRecord {
  readonly clientId: string; readonly clientLabel: string; readonly tags: readonly FollowUpTag[];
  readonly priority: FollowUpPriority; readonly priorityRank: 1 | 2 | 3;
  readonly dueDateIso: string; readonly note?: string; readonly updatedAtIso: string;
}
export interface FollowUpUpsertInput {
  readonly clientId: string; readonly clientLabel: string; readonly tags: readonly FollowUpTag[];
  readonly priority?: FollowUpPriority; readonly dueDateIso?: string;
  readonly note?: string; readonly updatedAtIso?: string;
}
export interface FollowUpFilterOptions {
  readonly tag?: FollowUpTag | "ALL"; readonly search?: string; readonly sortBy?: FollowUpSortBy;
}
export type FollowUpErrorCode = "IdbUnavailable" | "InvalidSchema" | "InvalidTag" | "NotFound" | "TransactionFailed";
export interface FollowUpError { readonly code: FollowUpErrorCode; readonly message: string; }
export type FollowUpResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: FollowUpError };
export type FollowUpQueueState =
  | { readonly status: "IDLE" } | { readonly status: "INITIALIZING" } | { readonly status: "PROCESSING" }
  | { readonly status: "SUCCESS"; readonly records: readonly FollowUpQueueRecord[] }
  | { readonly status: "FAILURE"; readonly message: string };

const PRIORITY_RANK: Readonly<Record<FollowUpPriority, 1 | 2 | 3>> = { high: 1, normal: 2, low: 3 };
const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const fail = <T>(code: FollowUpErrorCode, message: string): FollowUpResult<T> => ({ ok: false, error: { code, message } });
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const errMsg = (e: unknown, fallback: string): string => (e instanceof Error ? e.message : fallback);

export const isFollowUpTag = (value: unknown): value is FollowUpTag =>
  typeof value === "string" && FOLLOW_UP_TAGS.some((tag) => tag === value);

function normalizeTags(raw: unknown): FollowUpResult<readonly FollowUpTag[]> {
  if (!Array.isArray(raw)) return fail("InvalidTag", "Follow-up tags must be an array.");
  const seen = new Set<FollowUpTag>();
  for (const item of raw) {
    if (!isFollowUpTag(item)) return fail("InvalidTag", "Unsupported follow-up tag.");
    seen.add(item);
  }
  return { ok: true, value: [...seen] };
}

function normalizePriority(raw: unknown): FollowUpPriority {
  return raw === "high" || raw === "low" ? raw : "normal";
}

function normalizeDueDate(raw: unknown): string {
  const str = typeof raw === "string" ? raw.trim() : "";
  if (!ISO_DAY_RE.test(str)) return getLocalTodayIso();
  return clampTimelineIsoDate(str, "2026-01-01", MAX_TIMELINE_ISO_DATE);
}

/** Validates and normalizes a follow-up queue record before IndexedDB persistence. */
export function validateFollowUpRecord(raw: unknown): FollowUpResult<FollowUpQueueRecord> {
  if (!isRec(raw)) return fail("InvalidSchema", "Follow-up record must be an object.");
  const clientId = typeof raw["clientId"] === "string" ? raw["clientId"].trim() : "";
  const clientLabel = typeof raw["clientLabel"] === "string" ? raw["clientLabel"].trim() : "";
  if (!clientId || !clientLabel) return fail("InvalidSchema", "Follow-up record requires clientId and clientLabel.");
  const tags = normalizeTags(raw["tags"]);
  if (!tags.ok) return tags;
  const priority = normalizePriority(raw["priority"]);
  const dueDateIso = normalizeDueDate(raw["dueDateIso"]);
  const note = typeof raw["note"] === "string" && raw["note"].trim() ? raw["note"].trim() : undefined;
  const updatedAtIso = typeof raw["updatedAtIso"] === "string" && raw["updatedAtIso"].trim() ? raw["updatedAtIso"].trim() : new Date().toISOString();
  return { ok: true, value: { clientId, clientLabel, tags: tags.value, priority, priorityRank: PRIORITY_RANK[priority], dueDateIso, ...(note !== undefined ? { note } : {}), updatedAtIso } };
}
/** Pure filter and sort helper for the follow-up queue. */
export function filterAndSortFollowUps(records: readonly FollowUpQueueRecord[], options: FollowUpFilterOptions = {}): readonly FollowUpQueueRecord[] {
  const tagFilter = options.tag ?? "ALL"; const q = (options.search ?? "").trim().toLowerCase(); const sortBy: FollowUpSortBy = options.sortBy ?? "due_asc";
  const filtered = records.filter((rec) => (tagFilter === "ALL" || rec.tags.includes(tagFilter)) && (!q || `${rec.clientLabel} ${rec.tags.join(" ")} ${rec.note ?? ""}`.toLowerCase().includes(q)));
  return [...filtered].sort((a, b) => {
    if (sortBy === "due_desc") return b.dueDateIso.localeCompare(a.dueDateIso) || a.priorityRank - b.priorityRank;
    if (sortBy === "priority") return a.priorityRank - b.priorityRank || a.dueDateIso.localeCompare(b.dueDateIso);
    if (sortBy === "updated_desc") return b.updatedAtIso.localeCompare(a.updatedAtIso) || a.dueDateIso.localeCompare(b.dueDateIso);
    if (sortBy === "name_asc") return a.clientLabel.localeCompare(b.clientLabel) || a.dueDateIso.localeCompare(b.dueDateIso);
    return a.dueDateIso.localeCompare(b.dueDateIso) || a.priorityRank - b.priorityRank;
  });
}
const reqToPromise = <T>(req: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed."));
});
function buildFollowUpSchema(db: IDBDatabase): void {
  if (db.objectStoreNames.contains(FOLLOW_UP_STORE_NAME)) return;
  const store = db.createObjectStore(FOLLOW_UP_STORE_NAME, { keyPath: "clientId", autoIncrement: false });
  for (const idx of FOLLOW_UP_INDEXES) store.createIndex(idx.name, idx.keyPath, { unique: idx.unique, multiEntry: idx.multiEntry });
}

export async function openFollowUpDb(idbFactory: IDBFactory | undefined = typeof indexedDB !== "undefined" ? indexedDB : undefined): Promise<FollowUpResult<IDBDatabase>> {
  if (!idbFactory) return fail("IdbUnavailable", "IndexedDB is unavailable in this environment.");
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = idbFactory.open(FOLLOW_UP_DB_NAME, FOLLOW_UP_DB_VERSION);
      req.onupgradeneeded = () => buildFollowUpSchema(req.result);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Failed to open follow-up database."));
    });
    return { ok: true, value: db };
  } catch (e) { return fail("IdbUnavailable", errMsg(e, "Failed to open follow-up database.")); }
}

export async function listFollowUpRecords(db: IDBDatabase): Promise<FollowUpResult<readonly FollowUpQueueRecord[]>> {
  try {
    const store = db.transaction(FOLLOW_UP_STORE_NAME, "readonly").objectStore(FOLLOW_UP_STORE_NAME);
    const raw = (await reqToPromise(store.getAll())) as unknown[];
    const valid: FollowUpQueueRecord[] = [];
    for (const item of raw) { const checked = validateFollowUpRecord(item); if (checked.ok) valid.push(checked.value); }
    return { ok: true, value: valid };
  } catch (e) { return fail("TransactionFailed", errMsg(e, "Failed to read follow-up queue.")); }
}

export async function queryFollowUpsByTag(db: IDBDatabase, tag: FollowUpTag): Promise<FollowUpResult<readonly FollowUpQueueRecord[]>> {
  if (!isFollowUpTag(tag)) return fail("InvalidTag", "Unsupported follow-up tag.");
  try {
    const store = db.transaction(FOLLOW_UP_STORE_NAME, "readonly").objectStore(FOLLOW_UP_STORE_NAME);
    const rows = typeof store.index === "function"
      ? ((await reqToPromise(store.index("byTag").getAll(tag))) as unknown[])
      : ((await reqToPromise(store.getAll())) as unknown[]);
    const out: FollowUpQueueRecord[] = [];
    for (const item of rows) {
      const checked = validateFollowUpRecord(item);
      if (checked.ok && checked.value.tags.includes(tag)) out.push(checked.value);
    }
    return { ok: true, value: out };
  } catch (e) { return fail("TransactionFailed", errMsg(e, "Failed to query follow-up tag.")); }
}

export async function upsertFollowUpRecord(db: IDBDatabase, input: FollowUpUpsertInput): Promise<FollowUpResult<FollowUpQueueRecord>> {
  const checked = validateFollowUpRecord(input);
  if (!checked.ok) return checked;
  try {
    await reqToPromise(db.transaction(FOLLOW_UP_STORE_NAME, "readwrite").objectStore(FOLLOW_UP_STORE_NAME).put(checked.value));
    return { ok: true, value: checked.value };
  } catch (e) { return fail("TransactionFailed", errMsg(e, "Failed to save follow-up record.")); }
}

export async function removeFollowUpRecord(db: IDBDatabase, clientId: string): Promise<FollowUpResult<void>> {
  if (!clientId.trim()) return fail("NotFound", "clientId is required.");
  try {
    await reqToPromise(db.transaction(FOLLOW_UP_STORE_NAME, "readwrite").objectStore(FOLLOW_UP_STORE_NAME).delete(clientId.trim()));
    return { ok: true, value: undefined };
  } catch (e) { return fail("TransactionFailed", errMsg(e, "Failed to delete follow-up record.")); }
}

export async function toggleFollowUpTag(db: IDBDatabase, clientId: string, clientLabel: string, tag: FollowUpTag, dueDateIso?: string): Promise<FollowUpResult<FollowUpQueueRecord | null>> {
  if (!isFollowUpTag(tag)) return fail("InvalidTag", "Unsupported follow-up tag.");
  try {
    const store = db.transaction(FOLLOW_UP_STORE_NAME, "readwrite").objectStore(FOLLOW_UP_STORE_NAME);
    const existingRaw = (await reqToPromise(store.get(clientId))) as unknown;
    const existing = existingRaw ? validateFollowUpRecord(existingRaw) : null;
    const currentTags = existing && existing.ok ? existing.value.tags : [];
    const nextTags = currentTags.includes(tag) ? currentTags.filter((t) => t !== tag) : [...currentTags, tag];
    if (nextTags.length === 0) { await reqToPromise(store.delete(clientId)); return { ok: true, value: null }; }
    const checked = validateFollowUpRecord({
      clientId, clientLabel, tags: nextTags,
      priority: existing?.ok ? existing.value.priority : "normal",
      dueDateIso: dueDateIso ?? (existing?.ok ? existing.value.dueDateIso : getLocalTodayIso()),
      ...(existing?.ok && existing.value.note ? { note: existing.value.note } : {}),
      updatedAtIso: new Date().toISOString(),
    });
    if (!checked.ok) return checked;
    await reqToPromise(store.put(checked.value));
    return { ok: true, value: checked.value };
  } catch (e) { return fail("TransactionFailed", errMsg(e, "Failed to toggle follow-up tag.")); }
}
