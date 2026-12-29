/** Local-first `localStorage` preferences, canonical BYOK config, masking, subscriptions, and magic links. */
import type { Language } from "../types/contracts";
import { LOCAL_STORAGE_KEYS, LOCAL_STORAGE_RETENTION, type ReduceMotionPreference } from "../types/storage";

export type LetterheadEmblem = "om" | "swastika" | "ganesha" | "custom";
export type ByokProviderId = "gemini" | "openai" | "anthropic" | "openrouter" | "ollama";
export interface ClinicLetterheadPrefs {
  readonly clinicName: string; readonly titleQualifications: string; readonly phoneWhatsapp: string;
  readonly addressCity: string; readonly emblem: LetterheadEmblem; readonly customEmblemDataUrl?: string;
  readonly logoPath: "/logo.svg"; readonly updatedAtIso: string;
}
export type ClinicLetterheadInput = Omit<ClinicLetterheadPrefs, "logoPath" | "updatedAtIso">;
export interface ByokConfigInput {
  readonly enabled: boolean; readonly provider?: ByokProviderId; readonly providerLabel?: string;
  readonly modelId?: string; readonly discoveredModel?: string; readonly discoveredModels?: readonly string[]; readonly isValidated?: boolean;
  readonly baseUrl?: string; readonly endpointUrl?: string; readonly endpoint?: string;
  readonly apiKey?: string; readonly persistLocally: boolean;
}
export interface MaskedByokConfig {
  readonly enabled: boolean; readonly provider?: ByokProviderId; readonly providerLabel?: string;
  readonly modelId?: string; readonly discoveredModel?: string; readonly discoveredModels?: readonly string[]; readonly isValidated?: boolean;
  readonly baseUrl?: string; readonly endpointUrl?: string; readonly endpoint?: string;
  readonly keyHint?: string; readonly hasKey: boolean; readonly persistLocally: boolean;
}
export interface ActiveByokConfig extends MaskedByokConfig { readonly apiKey?: string; }
export interface MagicSetupParams {
  readonly clinic?: string; readonly title?: string; readonly phone?: string;
  readonly city?: string; readonly lang?: Language; readonly emblem?: LetterheadEmblem;
}
export interface MagicHydrationResult {
  readonly hydrated: boolean; readonly updatedLetterhead: boolean;
  readonly updatedLang: boolean; readonly appliedParams: readonly string[];
}
export interface StorageLike {
  getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void;
}
export interface LocationLike {
  readonly href: string; readonly pathname: string; readonly search: string; readonly hash: string;
}
export interface HistoryLike {
  replaceState(data: unknown, unused: string, url?: string | URL | null): void;
}

const VALID_LANGUAGES: readonly Language[] = ["en", "kn", "hi"];
const VALID_EMBLEMS: readonly LetterheadEmblem[] = ["om", "swastika", "ganesha", "custom"];
const VALID_MOTIONS: readonly ReduceMotionPreference[] = ["system", "reduce", "no-preference"];
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const MAGIC_PARAM_KEYS = ["clinic", "title", "phone", "city", "lang", "emblem"] as const;
const MAX_FIELD_LEN = 160;
const MAX_CUSTOM_DATA_URL_LEN = 262_144;
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/g;
const byokListeners = new Set<() => void>();
let byokRevision = 0;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isLanguage = (v: unknown): v is Language => typeof v === "string" && VALID_LANGUAGES.some((x) => x === v);
const isEmblem = (v: unknown): v is LetterheadEmblem => typeof v === "string" && VALID_EMBLEMS.some((x) => x === v);
const isReduceMotion = (v: unknown): v is ReduceMotionPreference => typeof v === "string" && VALID_MOTIONS.some((x) => x === v);
const sanitizeText = (v: unknown, maxLen = MAX_FIELD_LEN): string => typeof v === "string" ? v.replace(CONTROL_CHAR_RE, "").trim().slice(0, maxLen) : "";
const sanitizeModelList = (value: unknown, primary?: string): string[] => {
  const clean = Array.isArray(value) ? value.map((x) => sanitizeText(x, 96)).filter(Boolean) : [];
  return [...new Set(primary && !clean.includes(primary) ? [primary, ...clean] : clean)].slice(0, 64);
};
const defaultStorage = (): StorageLike | null => { try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; } };
const readJson = (key: string, storage: StorageLike | null): unknown => { if (!storage) return null; try { const raw = storage.getItem(key); return raw ? JSON.parse(raw) : null; } catch { return null; } };
const writeJson = (key: string, value: unknown, storage: StorageLike | null): boolean => { if (!storage) return false; try { storage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
const removeKey = (key: string, storage: StorageLike | null): boolean => { if (!storage) return false; try { storage.removeItem(key); return true; } catch { return false; } };
const notifyByokListeners = (): void => { byokRevision += 1; for (const listener of byokListeners) listener(); };
export const getByokRevision = (): number => byokRevision;
export function subscribeByokConfig(listener: () => void): () => void {
  byokListeners.add(listener);
  const onStorage = (ev: StorageEvent): void => {
    if (ev.key === null || ev.key === LOCAL_STORAGE_KEYS.byokConfig) { byokRevision += 1; listener(); }
  };
  const hasWin = typeof window !== "undefined" && typeof window.addEventListener === "function";
  if (hasWin) window.addEventListener("storage", onStorage);
  return () => {
    byokListeners.delete(listener);
    if (hasWin) window.removeEventListener("storage", onStorage);
  };
}
function normalizeProviderId(value: unknown): ByokProviderId | undefined {
  if (typeof value !== "string") return undefined;
  const low = value.trim().toLowerCase();
  if (low.includes("gemini")) return "gemini";
  if (low.includes("anthropic") || low.includes("claude")) return "anthropic";
  if (low.includes("openrouter") || low.includes("compatible")) return "openrouter";
  if (low.includes("ollama")) return "ollama";
  if (low.includes("openai")) return "openai";
  return undefined;
}
function sanitizeEndpointUrl(value: unknown, provider?: ByokProviderId): string | undefined {
  if (typeof value !== "string" || value.trim().length === 0) return undefined;
  try {
    const parsed = new URL(value.trim());
    const isHttps = parsed.protocol === "https:";
    const isLocalHttp = parsed.protocol === "http:" && LOOPBACK_HOSTS.has(parsed.hostname) && (provider === "ollama" || provider === "openrouter");
    return !isHttps && !isLocalHttp ? undefined : `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch { return undefined; }
}
function sanitizeCustomEmblem(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_CUSTOM_DATA_URL_LEN && SAFE_DATA_IMAGE_RE.test(trimmed) ? trimmed : undefined;
}
export function maskApiKey(rawKey?: string): string {
  const trimmed = (rawKey ?? "").trim();
  if (trimmed.length === 0) return "";
  return trimmed.length <= 4 ? "••••" : `••••${trimmed.slice(-4)}`;
}
export const resolveEmblemSrc = (letterhead: ClinicLetterheadPrefs): string =>
  letterhead.emblem === "custom" && letterhead.customEmblemDataUrl
    ? sanitizeCustomEmblem(letterhead.customEmblemDataUrl) ?? "/logo.svg" : "/logo.svg";
export const isByokConfigured = (cfg?: MaskedByokConfig | null): boolean =>
  Boolean(cfg?.enabled && (cfg.provider === "ollama" ? Boolean(cfg.endpoint ?? cfg.endpointUrl ?? cfg.baseUrl) : cfg.hasKey));

export function getClinicLetterhead(storage: StorageLike | null = defaultStorage()): ClinicLetterheadPrefs {
  const raw = readJson(LOCAL_STORAGE_KEYS.clinicLetterhead, storage);
  if (!isRecord(raw)) {
    return { clinicName: "", titleQualifications: "", phoneWhatsapp: "", addressCity: "", emblem: "om", logoPath: "/logo.svg", updatedAtIso: "" };
  }
  const custom = sanitizeCustomEmblem(raw["customEmblemDataUrl"]);
  return {
    clinicName: sanitizeText(raw["clinicName"]), titleQualifications: sanitizeText(raw["titleQualifications"] ?? raw["practitionerName"]),
    phoneWhatsapp: sanitizeText(raw["phoneWhatsapp"] ?? raw["phone"], 48), addressCity: sanitizeText(raw["addressCity"] ?? raw["addressLine"]),
    emblem: isEmblem(raw["emblem"]) ? raw["emblem"] : "om", ...(custom !== undefined ? { customEmblemDataUrl: custom } : {}),
    logoPath: "/logo.svg", updatedAtIso: sanitizeText(raw["updatedAtIso"], 40),
  };
}
export function saveClinicLetterhead(input: ClinicLetterheadInput, storage: StorageLike | null = defaultStorage()): ClinicLetterheadPrefs {
  const custom = sanitizeCustomEmblem(input.customEmblemDataUrl);
  const record: ClinicLetterheadPrefs = {
    clinicName: sanitizeText(input.clinicName), titleQualifications: sanitizeText(input.titleQualifications),
    phoneWhatsapp: sanitizeText(input.phoneWhatsapp, 48), addressCity: sanitizeText(input.addressCity),
    emblem: isEmblem(input.emblem) ? input.emblem : "om", ...(custom !== undefined ? { customEmblemDataUrl: custom } : {}),
    logoPath: "/logo.svg", updatedAtIso: new Date().toISOString(),
  };
  writeJson(LOCAL_STORAGE_KEYS.clinicLetterhead, record, storage);
  return record;
}
export const getActiveLanguage = (storage: StorageLike | null = defaultStorage()): Language => {
  const raw = readJson(LOCAL_STORAGE_KEYS.activeLang, storage);
  return isLanguage(raw) ? raw : "en";
};
export const saveActiveLanguage = (lang: Language, storage: StorageLike | null = defaultStorage()): boolean =>
  isLanguage(lang) ? writeJson(LOCAL_STORAGE_KEYS.activeLang, lang, storage) : false;
export const getReduceMotionPreference = (storage: StorageLike | null = defaultStorage()): ReduceMotionPreference => {
  const raw = readJson(LOCAL_STORAGE_KEYS.reduceMotion, storage);
  return isReduceMotion(raw) ? raw : "system";
};
export const saveReduceMotionPreference = (pref: ReduceMotionPreference, storage: StorageLike | null = defaultStorage()): boolean =>
  isReduceMotion(pref) ? writeJson(LOCAL_STORAGE_KEYS.reduceMotion, pref, storage) : false;

function parseByokRecord(raw: unknown, includeSecret: boolean): ActiveByokConfig {
  if (!isRecord(raw)) return { enabled: false, hasKey: false, isValidated: false, persistLocally: false };
  const provider = normalizeProviderId(raw["provider"] ?? raw["providerLabel"]);
  const providerLabel = sanitizeText(raw["providerLabel"], 64);
  const rawModel = sanitizeText(raw["discoveredModel"] ?? raw["modelId"], 96);
  const discoveredModels = sanitizeModelList(raw["discoveredModels"], rawModel);
  const discoveredModel = rawModel || discoveredModels[0] || "";
  const endpoint = sanitizeEndpointUrl(raw["endpoint"] ?? raw["endpointUrl"] ?? raw["baseUrl"], provider);
  const storedKey = typeof raw["apiKey"] === "string" ? raw["apiKey"].trim() : "";
  const keyHint = storedKey.length > 0 ? maskApiKey(storedKey) : sanitizeText(raw["keyHint"], 16);
  return {
    enabled: raw["enabled"] === true, persistLocally: raw["persistLocally"] === true, isValidated: raw["isValidated"] === true,
    ...(provider ? { provider } : {}), ...(providerLabel ? { providerLabel } : {}),
    ...(discoveredModel ? { modelId: discoveredModel, discoveredModel } : {}), ...(discoveredModels.length > 0 ? { discoveredModels } : {}),
    ...(endpoint !== undefined ? { baseUrl: endpoint, endpointUrl: endpoint, endpoint } : {}),
    ...(keyHint ? { keyHint } : {}), hasKey: storedKey.length > 0 || keyHint.length > 0, ...(includeSecret && storedKey ? { apiKey: storedKey } : {}),
  };
}
export const getActiveByokConfig = (storage: StorageLike | null = defaultStorage()): ActiveByokConfig => parseByokRecord(readJson(LOCAL_STORAGE_KEYS.byokConfig, storage), true);
export const getMaskedByokConfig = (storage: StorageLike | null = defaultStorage()): MaskedByokConfig => parseByokRecord(readJson(LOCAL_STORAGE_KEYS.byokConfig, storage), false);

export function saveByokConfig(input: ByokConfigInput, storage: StorageLike | null = defaultStorage()): MaskedByokConfig {
  const existing = parseByokRecord(readJson(LOCAL_STORAGE_KEYS.byokConfig, storage), true);
  const trimmedKey = (input.apiKey ?? "").trim();
  const keyHint = maskApiKey(trimmedKey);
  const provider = normalizeProviderId(input.provider ?? input.providerLabel);
  const providerLabel = sanitizeText(input.providerLabel, 64);
  const rawModel = sanitizeText(input.discoveredModel ?? input.modelId, 96);
  const keepList = input.discoveredModels === undefined && provider !== undefined && existing.provider === provider && (!rawModel || (existing.discoveredModels ?? []).includes(rawModel));
  const discoveredModels = sanitizeModelList(keepList ? existing.discoveredModels : input.discoveredModels, rawModel);
  const discoveredModel = rawModel || discoveredModels[0] || "";
  const endpoint = sanitizeEndpointUrl(input.endpoint ?? input.endpointUrl ?? input.baseUrl, provider);
  writeJson(LOCAL_STORAGE_KEYS.byokConfig, {
    enabled: input.enabled === true, persistLocally: input.persistLocally === true, isValidated: input.isValidated === true,
    ...(provider ? { provider } : {}), ...(providerLabel ? { providerLabel } : {}),
    ...(discoveredModel ? { modelId: discoveredModel, discoveredModel } : {}), ...(discoveredModels.length > 0 ? { discoveredModels } : {}),
    ...(endpoint !== undefined ? { baseUrl: endpoint, endpointUrl: endpoint, endpoint } : {}),
    ...(keyHint ? { keyHint } : {}), ...(input.persistLocally && trimmedKey ? { apiKey: trimmedKey } : {}),
  }, storage);
  notifyByokListeners();
  return getMaskedByokConfig(storage);
}
export const clearByokConfig = (storage: StorageLike | null = defaultStorage()): boolean => { const ok = removeKey(LOCAL_STORAGE_KEYS.byokConfig, storage); notifyByokListeners(); return ok; };
export function buildMagicSetupUrl(baseUrl: string, params: MagicSetupParams): string {
  const url = new URL(baseUrl);
  const entries: ReadonlyArray<readonly [string, string | undefined]> = [
    ["clinic", params.clinic], ["title", params.title], ["phone", params.phone],
    ["city", params.city], ["lang", params.lang], ["emblem", params.emblem],
  ];
  for (const [key, val] of entries) { const clean = sanitizeText(val); if (clean.length > 0) url.searchParams.set(key, clean); }
  return url.toString();
}
function hydrateLetterheadParams(params: URLSearchParams, storage: StorageLike | null): void {
  const cur = getClinicLetterhead(storage); const em = params.get("emblem");
  saveClinicLetterhead({
    clinicName: params.has("clinic") ? sanitizeText(params.get("clinic")) : cur.clinicName,
    titleQualifications: params.has("title") ? sanitizeText(params.get("title")) : cur.titleQualifications,
    phoneWhatsapp: params.has("phone") ? sanitizeText(params.get("phone"), 48) : cur.phoneWhatsapp,
    addressCity: params.has("city") ? sanitizeText(params.get("city")) : cur.addressCity,
    emblem: isEmblem(em) ? em : cur.emblem, ...(cur.customEmblemDataUrl !== undefined ? { customEmblemDataUrl: cur.customEmblemDataUrl } : {}),
  }, storage);
}
export function parseAndHydrateMagicLink(
  loc: LocationLike | null = typeof window !== "undefined" ? window.location : null,
  history: HistoryLike | null = typeof window !== "undefined" ? window.history : null,
  storage: StorageLike | null = defaultStorage(),
): MagicHydrationResult {
  if (!loc?.search) return { hydrated: false, updatedLetterhead: false, updatedLang: false, appliedParams: [] };
  const params = new URLSearchParams(loc.search); const presentKeys = MAGIC_PARAM_KEYS.filter((k) => params.has(k));
  if (presentKeys.length === 0) return { hydrated: false, updatedLetterhead: false, updatedLang: false, appliedParams: [] };
  const lhKeys = presentKeys.filter((k) => k !== "lang"); const updatedLetterhead = lhKeys.length > 0;
  if (updatedLetterhead) hydrateLetterheadParams(params, storage);
  const langParam = params.get("lang"); const updatedLang = isLanguage(langParam) ? saveActiveLanguage(langParam, storage) : false;
  const applied = [...lhKeys, ...(updatedLang ? ["lang"] : [])];
  for (const key of presentKeys) params.delete(key);
  const rest = params.toString();
  try { history?.replaceState(null, "", `${loc.pathname}${rest ? `?${rest}` : ""}${loc.hash}`); } catch { /* Sandboxed. */ }
  return { hydrated: applied.length > 0, updatedLetterhead, updatedLang, appliedParams: applied };
}
export function purgeLocalPiiPrefs(storage: StorageLike | null = defaultStorage()): void {
  for (const logicalKey of Object.keys(LOCAL_STORAGE_KEYS) as Array<keyof typeof LOCAL_STORAGE_KEYS>) {
    if (LOCAL_STORAGE_RETENTION[logicalKey].erasableOnClientPurge) removeKey(LOCAL_STORAGE_KEYS[logicalKey], storage);
  }
  notifyByokListeners();
}
