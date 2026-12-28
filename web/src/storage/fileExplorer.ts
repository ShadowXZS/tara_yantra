/** File System Access API adapter with permissions, safe filenames, and non-Chromium fallbacks. */
import { INDEXED_DB_VERSION, type ConsultationSnapshotRecord } from "../types/storage";
import {
  isValidSnapshotRecord, validateClientRecord, validateVaultBackup,
  type VaultBackupPayload, type VaultClientRecord,
} from "./vaultDb";

export const SINGLE_FILE_SCHEMA = "tara-yantra-file" as const;
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MAX_FILENAME_BASE = 80;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const FORBIDDEN_KEYS_RE = /"(?:__proto__|constructor|prototype)"\s*:/;
const JSON_FILE_TYPES = [{ description: "Tara Yantra JSON", accept: { "application/json": [".json"] } }] as const;

export type FileErrorCode =
  | "UserCancelled" | "UnsupportedApi" | "PermissionDenied" | "FileTooLarge"
  | "InvalidJson" | "InvalidSchema" | "IoFailed";
export interface FileIoError { readonly code: FileErrorCode; readonly message: string; }
export type FileResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: FileIoError };
export interface SingleFilePayload {
  readonly schema: typeof SINGLE_FILE_SCHEMA; readonly schemaVersion: typeof INDEXED_DB_VERSION;
  readonly exportedAtIso: string; readonly client: VaultClientRecord;
  readonly snapshots?: readonly ConsultationSnapshotRecord[];
}
export type ParsedTaraYantraFile = VaultBackupPayload | SingleFilePayload;
export interface FileSystemPermissionTarget {
  readonly kind: "file" | "directory"; readonly name: string;
  queryPermission?(opts: { mode: "read" | "readwrite" }): Promise<PermissionState>;
  requestPermission?(opts: { mode: "read" | "readwrite" }): Promise<PermissionState>;
}
export interface FileSystemWritableLike { write(data: string): Promise<void>; close(): Promise<void>; }
export interface FileSystemFileHandleLike extends FileSystemPermissionTarget {
  readonly kind: "file";
  getFile(): Promise<{ name: string; size: number; text(): Promise<string> }>;
  createWritable(): Promise<FileSystemWritableLike>;
}
export interface FileSystemDirectoryHandleLike extends FileSystemPermissionTarget {
  readonly kind: "directory";
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<FileSystemFileHandleLike>;
}
export interface FileSystemWindowLike {
  showDirectoryPicker?(opts?: { mode?: "read" | "readwrite" }): Promise<FileSystemDirectoryHandleLike>;
  showOpenFilePicker?(opts?: { multiple?: boolean; types?: typeof JSON_FILE_TYPES }): Promise<FileSystemFileHandleLike[]>;
  showSaveFilePicker?(opts?: { suggestedName?: string; types?: typeof JSON_FILE_TYPES }): Promise<FileSystemFileHandleLike>;
}
export interface FileSystemSupport {
  readonly hasDirectoryPicker: boolean; readonly hasOpenFilePicker: boolean;
  readonly hasSaveFilePicker: boolean; readonly supportsFileSystemAccess: boolean;
}
export interface MinimalDocumentLike {
  createElement(tag: string): unknown;
  readonly body?: { appendChild(node: unknown): unknown } | null;
}
export interface UrlApiLike { createObjectURL(blob: Blob): string; revokeObjectURL(url: string): void; }
export interface SaveFallbackOptions {
  readonly win?: FileSystemWindowLike; readonly doc?: MinimalDocumentLike;
  readonly urlApi?: UrlApiLike; readonly dirHandle?: FileSystemDirectoryHandleLike;
}

const fail = <T>(code: FileErrorCode, message: string): FileResult<T> => ({ ok: false, error: { code, message } });
const isAbortError = (e: unknown): boolean => e instanceof Error && e.name === "AbortError";
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const errMsg = (e: unknown, fallback: string): string => (e instanceof Error ? e.message : fallback);
const defaultWin = (): FileSystemWindowLike | undefined =>
  typeof window !== "undefined" ? (window as FileSystemWindowLike) : undefined;

export function detectFileSystemSupport(win: FileSystemWindowLike | undefined = defaultWin()): FileSystemSupport {
  const hasDirectoryPicker = typeof win?.showDirectoryPicker === "function";
  const hasOpenFilePicker = typeof win?.showOpenFilePicker === "function";
  const hasSaveFilePicker = typeof win?.showSaveFilePicker === "function";
  return { hasDirectoryPicker, hasOpenFilePicker, hasSaveFilePicker, supportsFileSystemAccess: hasDirectoryPicker || hasOpenFilePicker || hasSaveFilePicker };
}

export function sanitizeFileName(name: string, dobIso?: string, extension: ".tarayantra.json" | ".json" = ".tarayantra.json"): string {
  const cleaned = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, MAX_FILENAME_BASE);
  const base = cleaned.length > 0 ? (RESERVED_NAME_RE.test(cleaned) ? `client-${cleaned}` : cleaned) : "client";
  const datePart = dobIso && ISO_DATE_RE.test(dobIso.trim()) ? `_${dobIso.trim()}` : "";
  return `${base}${datePart}${extension}`;
}

export async function ensureHandlePermission(handle: FileSystemPermissionTarget, mode: "read" | "readwrite"): Promise<FileResult<"granted">> {
  try {
    if (typeof handle.queryPermission === "function" && (await handle.queryPermission({ mode })) === "granted") return { ok: true, value: "granted" };
    if (typeof handle.requestPermission === "function") {
      return (await handle.requestPermission({ mode })) === "granted"
        ? { ok: true, value: "granted" }
        : fail("PermissionDenied", `Permission denied for ${mode} access.`);
    }
    return { ok: true, value: "granted" };
  } catch (e) { return fail("PermissionDenied", errMsg(e, "Permission check failed.")); }
}

export function parseAndValidateJsonFile(rawText: string, byteLength: number): FileResult<ParsedTaraYantraFile> {
  if (byteLength > MAX_IMPORT_BYTES || rawText.length > MAX_IMPORT_BYTES) return fail("FileTooLarge", "File exceeds the 10 MB safety ceiling.");
  if (FORBIDDEN_KEYS_RE.test(rawText)) return fail("InvalidSchema", "Payload contains disallowed prototype keys.");
  let parsed: unknown;
  try { parsed = JSON.parse(rawText); } catch { return fail("InvalidJson", "File is not valid JSON."); }
  if (!isRecord(parsed)) return fail("InvalidSchema", "File root must be a JSON object.");
  if (parsed["schema"] === SINGLE_FILE_SCHEMA && parsed["schemaVersion"] === INDEXED_DB_VERSION) {
    const clientRes = validateClientRecord(parsed["client"]);
    if (!clientRes.ok) return fail("InvalidSchema", clientRes.error.message);
    const rawSnaps = parsed["snapshots"];
    if (rawSnaps !== undefined && (!Array.isArray(rawSnaps) || !rawSnaps.every(isValidSnapshotRecord))) {
      return fail("InvalidSchema", "Single-file payload contains invalid snapshots.");
    }
    return { ok: true, value: {
      schema: SINGLE_FILE_SCHEMA, schemaVersion: INDEXED_DB_VERSION,
      exportedAtIso: typeof parsed["exportedAtIso"] === "string" ? parsed["exportedAtIso"] : new Date().toISOString(),
      client: clientRes.value, ...(rawSnaps !== undefined ? { snapshots: rawSnaps } : {}),
    }};
  }
  const backupRes = validateVaultBackup(parsed);
  return backupRes.ok ? backupRes : fail("InvalidSchema", backupRes.error.message);
}

export async function pickWorkspaceDirectory(win: FileSystemWindowLike | undefined = defaultWin()): Promise<FileResult<FileSystemDirectoryHandleLike>> {
  if (typeof win?.showDirectoryPicker !== "function") return fail("UnsupportedApi", "Directory picker is unavailable in this browser.");
  try { return { ok: true, value: await win.showDirectoryPicker({ mode: "readwrite" }) }; }
  catch (e) { return isAbortError(e) ? fail("UserCancelled", "Selection cancelled.") : fail("IoFailed", "Could not open folder."); }
}

async function readAndValidateFile(file: { name: string; size: number; text(): Promise<string> }): Promise<FileResult<{ fileName: string; payload: ParsedTaraYantraFile }>> {
  if (file.size > MAX_IMPORT_BYTES) return fail("FileTooLarge", "Selected file exceeds 10 MB.");
  try {
    const parsed = parseAndValidateJsonFile(await file.text(), file.size);
    return parsed.ok ? { ok: true, value: { fileName: file.name, payload: parsed.value } } : parsed;
  } catch { return fail("IoFailed", "Failed to read selected file."); }
}

async function writeToHandle(handle: FileSystemFileHandleLike, jsonText: string): Promise<FileResult<string>> {
  let writable: FileSystemWritableLike | undefined;
  try {
    writable = await handle.createWritable();
    await writable.write(jsonText);
    return { ok: true, value: handle.name };
  } catch (e) { return fail("IoFailed", errMsg(e, "Failed to write file.")); }
  finally { try { await writable?.close(); } catch { /* Best-effort release. */ } }
}

export async function saveJsonWithPicker(
  payload: ParsedTaraYantraFile, suggestedBaseName: string, dobIso?: string,
  dirHandle?: FileSystemDirectoryHandleLike, win: FileSystemWindowLike | undefined = defaultWin(),
): Promise<FileResult<{ fileName: string; method: "directory" | "picker" }>> {
  const fileName = sanitizeFileName(suggestedBaseName, dobIso), jsonText = JSON.stringify(payload, null, 2);
  if (dirHandle) {
    const perm = await ensureHandlePermission(dirHandle, "readwrite");
    if (!perm.ok) return perm;
    try {
      const written = await writeToHandle(await dirHandle.getFileHandle(fileName, { create: true }), jsonText);
      return written.ok ? { ok: true, value: { fileName: written.value, method: "directory" } } : written;
    } catch (e) { return fail("IoFailed", errMsg(e, "Failed to create file in folder.")); }
  }
  if (typeof win?.showSaveFilePicker !== "function") return fail("UnsupportedApi", "Save file picker is unavailable in this browser.");
  try {
    const written = await writeToHandle(await win.showSaveFilePicker({ suggestedName: fileName, types: JSON_FILE_TYPES }), jsonText);
    return written.ok ? { ok: true, value: { fileName: written.value, method: "picker" } } : written;
  } catch (e) { return isAbortError(e) ? fail("UserCancelled", "Save cancelled.") : fail("IoFailed", "Save picker failed."); }
}

export function triggerBlobDownload(
  jsonText: string, fileName: string,
  doc: MinimalDocumentLike | undefined = typeof document !== "undefined" ? document : undefined,
  urlApi: UrlApiLike | undefined = typeof URL !== "undefined" ? URL : undefined,
): FileResult<{ fileName: string; method: "download" }> {
  if (!doc || !urlApi) return fail("UnsupportedApi", "Download fallback is unavailable.");
  const objectUrl = urlApi.createObjectURL(new Blob([jsonText], { type: "application/json;charset=utf-8" }));
  const anchor = doc.createElement("a") as { href: string; download: string; click(): void; remove(): void };
  try {
    anchor.href = objectUrl; anchor.download = fileName;
    doc.body?.appendChild(anchor); anchor.click();
    return { ok: true, value: { fileName, method: "download" } };
  } catch (e) { return fail("IoFailed", errMsg(e, "Blob download failed.")); }
  finally { anchor.remove(); urlApi.revokeObjectURL(objectUrl); }
}

export async function saveTaraYantraJson(
  payload: ParsedTaraYantraFile, suggestedBaseName: string, dobIso?: string, opts: SaveFallbackOptions = {},
): Promise<FileResult<{ fileName: string; method: "directory" | "picker" | "download" }>> {
  const win = opts.win ?? defaultWin();
  if (opts.dirHandle || typeof win?.showSaveFilePicker === "function") {
    return saveJsonWithPicker(payload, suggestedBaseName, dobIso, opts.dirHandle, win);
  }
  return triggerBlobDownload(JSON.stringify(payload, null, 2), sanitizeFileName(suggestedBaseName, dobIso), opts.doc, opts.urlApi);
}

export async function openJsonWithInputFallback(
  doc: MinimalDocumentLike | undefined = typeof document !== "undefined" ? document : undefined,
): Promise<FileResult<{ fileName: string; payload: ParsedTaraYantraFile }>> {
  if (!doc) return fail("UnsupportedApi", "File input fallback is unavailable.");
  const input = doc.createElement("input") as {
    type: string; accept: string;
    files: ArrayLike<{ name: string; size: number; text(): Promise<string> }> | null;
    addEventListener(ev: string, fn: () => void, opts?: { once?: boolean }): void;
    remove(): void; click(): void;
  };
  input.type = "file"; input.accept = ".json,application/json";
  doc.body?.appendChild(input);
  try {
    const file = await new Promise<{ name: string; size: number; text(): Promise<string> } | null>((resolve) => {
      input.addEventListener("change", () => resolve(input.files?.[0] ?? null), { once: true });
      input.addEventListener("cancel", () => resolve(null), { once: true });
      input.click();
    });
    return file ? await readAndValidateFile(file) : fail("UserCancelled", "No file selected.");
  } finally { input.remove(); }
}

export async function openTaraYantraJson(
  win: FileSystemWindowLike | undefined = defaultWin(),
  doc: MinimalDocumentLike | undefined = typeof document !== "undefined" ? document : undefined,
): Promise<FileResult<{ fileName: string; payload: ParsedTaraYantraFile }>> {
  if (typeof win?.showOpenFilePicker !== "function") return openJsonWithInputFallback(doc);
  try {
    const [handle] = await win.showOpenFilePicker({ multiple: false, types: JSON_FILE_TYPES });
    if (!handle) return fail("UserCancelled", "No file selected.");
    const perm = await ensureHandlePermission(handle, "read");
    return perm.ok ? await readAndValidateFile(await handle.getFile()) : perm;
  } catch (e) { return isAbortError(e) ? fail("UserCancelled", "Selection cancelled.") : fail("IoFailed", "Open picker failed."); }
}
