/** Headless deterministic consultation store scoped by `primaryProfileId` (localStorage + IndexedDB mirror). */
import { IMMEDIATE_RELATIONS, type Ayanamsha, type ChartOutput, type DomainError, type EphemerisBackend, type FamilyImpactEdge, type GrahaId, type HouseSystem, type ImmediateRelation, type Language, type NodeMode } from "../types/contracts";
import type { AsyncState, ByokRequestState, ChartComputeState, EventBacktestState, FilePickerState, LifecycleWarning, MuhurtaScanState, WasmInitState, WasmRuntimeInfo } from "../types/state";
import type { ReduceMotionPreference } from "../types/storage";
import { getActiveLanguage, getClinicLetterhead, getMaskedByokConfig, getReduceMotionPreference, type ClinicLetterheadPrefs, type MaskedByokConfig, type StorageLike } from "../storage/localPrefs";
import { openVaultDb, putFamilyLink } from "../storage/vaultDb";
import { RASHI_NAMES, createInitialTimeTravelState, getTransitStateAt, jumpToBoundary, setCursorDate, setPlayback, setStepUnit, stepTimeTravel, tickTimeTravel, type BoundaryEvent, type PlaybackStatus, type TimeStepUnit, type TimeTravelState, type TransitBoundaryKind } from "./timeTravel";
import { DEFAULT_MUHURTA_BASELINE_ISO, createMuhurtaWindow, shiftMuhurtaWindow, type MuhurtaWindowState } from "../utils/muhurtaWindow";

export type InspectorTab = "summary" | "planets" | "dasha" | "transits"; export type WorkspaceView = "consultation" | "library" | "settings";
export type SheetDetent = "peek" | "half" | "full"; export type ClientGender = "Male" | "Female" | "";
export type SaturnPhaseName = "SadeSatiRising" | "SadeSatiPeak" | "SadeSatiSetting" | "AshtamaShani" | "None";
export const SOLE_KUTUMBA_ROLES: readonly ImmediateRelation[] = ["Father", "Mother", "Wife"] as const;
export const ACTIVE_PROFILE_STORAGE_KEY = "taraYantra.v1.activeProfileId" as const; export const KUTUMBA_STORAGE_KEY = "taraYantra.v1.kutumbaMembers" as const;
export const MILAN_STORAGE_KEY = "taraYantra.v1.milanMatches" as const; export const CUSTOM_REMEDY_STORAGE_KEY = "taraYantra.v1.customRemedyNote" as const;

export interface ActiveClientProfile { readonly fullName: string; readonly gender: ClientGender; readonly birthDateIso: string; readonly birthTimeLocal: string; readonly birthTimeApproximate: boolean; readonly placeLabel: string; readonly latitudeDeg: number | null; readonly longitudeDeg: number | null; readonly timezoneOffsetMinutes: number; readonly tzRuleNote: string; readonly locationSource: "unset" | "online" | "offline" | "manual"; }
export interface KutumbaMemberRecord { readonly memberId: string; readonly name: string; readonly role: ImmediateRelation; readonly birthDateIso: string; readonly tobUnknown: boolean; readonly birthTimeLocal: string; readonly placeLabel: string; readonly latitudeDeg: number; readonly longitudeDeg: number; readonly timezoneOffsetMinutes?: number; readonly fallbackNakshatra: string; readonly fallbackRashi: string; }
export interface MemberKundaliRecord { readonly memberId: string; readonly name: string; readonly role: ImmediateRelation; readonly birthDateIso: string; readonly tobUnknown: boolean; readonly lagnaSignIndex: number | null; readonly lagnaSignName: string | null; readonly moonSignIndex: number; readonly moonSignName: string; readonly moonNakshatra: string; readonly chartMode: "full" | "rashi-nakshatra-fallback"; readonly moonLongitudeDeg: number | null; readonly grahaLongitudes?: Readonly<Partial<Record<GrahaId, number>>>; }
export interface MilanCandidateSnapshot { readonly id: string; readonly name: string; readonly gender: "Male" | "Female"; readonly birthDateIso: string; readonly birthTimeLocal: string; readonly placeLabel: string; readonly latitudeDeg: number; readonly longitudeDeg: number; readonly timezoneOffsetMinutes: number; readonly moonSignIndex: number; readonly moonNakshatraIndex: number; readonly moonPada: number; readonly marsHouse: number; }
export interface PersistedMilanMatchSummary { readonly candidateId: string; readonly candidateName: string; readonly placeLabel: string; readonly rank: number; readonly ashtakootaScore: number; readonly maxScore: number; readonly dashakootaPassed: number; readonly rajjuSeverity: "Clear" | "Warning" | "Critical"; readonly vedhaAfflicted: boolean; readonly kujaCompatible: boolean; readonly papaBalanced: boolean; readonly dashaSandhiOverlap: boolean; readonly aiCacheKey?: string; readonly aiSummary?: string | null; }
export interface PersistedMilanState { readonly candidates: readonly MilanCandidateSnapshot[]; readonly rankedMatches: readonly PersistedMilanMatchSummary[]; readonly inspectedCandidateId: string | null; readonly updatedAtIso: string; }
export type KutumbaValidationResult = { readonly ok: true; readonly members: readonly KutumbaMemberRecord[] } | { readonly ok: false; readonly reason: string };
export interface FamilyLoShuCoverage { readonly gridCounts: readonly number[]; readonly totalDigits: number; readonly completedPlanes: readonly string[]; readonly missingDigits: readonly number[]; readonly memberContributions: ReadonlyArray<{ readonly memberId: string; readonly name: string; readonly role: ImmediateRelation; readonly digits: readonly number[] }>; }
export interface DrishtiLink { readonly fromGraha: GrahaId; readonly aspectHouse: number; readonly direction: "A->B" | "B->A"; }
export interface BidirectionalImpactItem { readonly pairKey: string; readonly fromId: string; readonly toId: string; readonly fromName: string; readonly toName: string; readonly fromRole: ImmediateRelation; readonly toRole: ImmediateRelation; readonly aToBHouse: number | null; readonly bToAHouse: number | null; readonly isTightConjunction: boolean; readonly drishtiAspects: readonly DrishtiLink[]; readonly houseLink: string; readonly orbDeg: number; readonly dashaRipple: string; }
export interface HouseCrossCheckItem { readonly relation: "Father" | "Mother"; readonly name: string; readonly house: 9 | 4; readonly karaka: "Sun" | "Moon"; readonly lineage: "Pitru" | "Matru"; readonly rashiLabel: string; readonly status: string; readonly explanation: string; }
export interface SisterCrossCheckItem { readonly memberId: string; readonly name: string; readonly relation: "Sister"; readonly houses: readonly [3, 11]; readonly karakas: readonly ["Mars", "Mercury"]; readonly rashiLabel: string; readonly nakshatraLabel: string; readonly lagnaAware: boolean; readonly status: string; readonly explanation: string; }
export interface SaturnOverlapWindow { readonly year: number; readonly startDateIso: string; readonly endDateIso: string; readonly saturnSignIndex: number; readonly saturnSignName: string; readonly affectedMembers: ReadonlyArray<{ readonly memberId: string; readonly name: string; readonly role: ImmediateRelation; readonly moonSignIndex: number; readonly phase: Exclude<SaturnPhaseName, "None"> }>; readonly isSimultaneousAlert: true; }
export interface MuhurtaMemberSeed { readonly memberId: string; readonly name: string; readonly role: ImmediateRelation; readonly moonSignIndex: number; readonly moonNakshatraIndex: number; readonly tobUnknown: boolean; }
export interface MuhurtaHandoffState { readonly prePopulated: boolean; readonly members: readonly MuhurtaMemberSeed[]; readonly requestedAtIso: string; }
export interface HydratedPreferences { readonly language: Language; readonly reduceMotion: ReduceMotionPreference; readonly clinicLetterhead: ClinicLetterheadPrefs; readonly byokMasked: MaskedByokConfig; readonly kutumbaMembers?: readonly KutumbaMemberRecord[]; readonly milanState?: PersistedMilanState; readonly customRemedyNote?: string; }
export interface ConsultationState {
  readonly wasm: WasmInitState; readonly chart: ChartComputeState; readonly muhurta: MuhurtaScanState; readonly backtest: EventBacktestState; readonly filePicker: FilePickerState; readonly byok: ByokRequestState;
  readonly language: Language; readonly reduceMotion: ReduceMotionPreference; readonly activeView: WorkspaceView; readonly activeInspectorTab: InspectorTab; readonly sheetDetent: SheetDetent;
  readonly selectedHouseNumber: number | null; readonly selectedGraha: GrahaId | null; readonly chartDetailsExpanded: boolean; readonly onboardingComplete: boolean;
  readonly primaryProfileId: string; readonly activeClient: ActiveClientProfile; readonly focusId: string | null; readonly overlayIds: readonly string[];
  readonly kutumbaMembers: readonly KutumbaMemberRecord[]; readonly kutumbaError: string | null; readonly milanState: PersistedMilanState; readonly muhurtaHandoff: MuhurtaHandoffState; readonly muhurtaWindow: MuhurtaWindowState; readonly customRemedyNote: string; readonly familyEdges: readonly FamilyImpactEdge[];
  readonly timeTravel: TimeTravelState; readonly boundaryEvents: readonly BoundaryEvent[]; readonly activeAyanamsha: Ayanamsha; readonly activeNodeMode: NodeMode;
  readonly activeHouseSystem: HouseSystem; readonly activeBackend: EphemerisBackend; readonly clinicLetterhead?: ClinicLetterheadPrefs; readonly byokMasked?: MaskedByokConfig;
}
export type ConsultationAction =
  | { readonly type: "WASM_INIT_START"; readonly stage: string } | { readonly type: "WASM_INIT_SUCCESS"; readonly runtime: WasmRuntimeInfo; readonly completedAtMs: number } | { readonly type: "WASM_INIT_FAILURE"; readonly error: DomainError; readonly recoveryHint: string; readonly failedAtMs: number }
  | { readonly type: "CHART_START"; readonly progress: string; readonly startedAtMs: number } | { readonly type: "CHART_SUCCESS"; readonly data: ChartOutput; readonly warning?: LifecycleWarning; readonly completedAtMs: number } | { readonly type: "CHART_FAILURE"; readonly error: DomainError; readonly recoveryHint: string; readonly failedAtMs: number } | { readonly type: "CHART_RESET" }
  | { readonly type: "SET_LANGUAGE"; readonly language: Language } | { readonly type: "SET_REDUCE_MOTION"; readonly reduceMotion: ReduceMotionPreference } | { readonly type: "SET_VIEW"; readonly activeView: WorkspaceView } | { readonly type: "SET_INSPECTOR_TAB"; readonly tab: InspectorTab } | { readonly type: "SET_SHEET_DETENT"; readonly detent: SheetDetent } | { readonly type: "SET_CHART_DETAILS_EXPANDED"; readonly expanded: boolean }
  | { readonly type: "SET_ACTIVE_CLIENT"; readonly profile: ActiveClientProfile } | { readonly type: "COMPLETE_ONBOARDING"; readonly profile: ActiveClientProfile } | { readonly type: "RESET_ONBOARDING" }
  | { readonly type: "SELECT_HOUSE"; readonly houseNumber: number | null } | { readonly type: "SELECT_GRAHA"; readonly graha: GrahaId | null } | { readonly type: "SET_FOCUS"; readonly clientId: string | null } | { readonly type: "ADD_OVERLAY"; readonly clientId: string } | { readonly type: "REMOVE_OVERLAY"; readonly clientId: string } | { readonly type: "CLEAR_OVERLAYS" } | { readonly type: "SET_FAMILY_EDGES"; readonly edges: readonly FamilyImpactEdge[] }
  | { readonly type: "ADD_KUTUMBA_MEMBER"; readonly member: KutumbaMemberRecord } | { readonly type: "UPDATE_KUTUMBA_MEMBER"; readonly member: KutumbaMemberRecord } | { readonly type: "DELETE_KUTUMBA_MEMBER"; readonly memberId: string } | { readonly type: "CLEAR_KUTUMBA_MEMBERS" } | { readonly type: "CLEAR_KUTUMBA_ERROR" }
  | { readonly type: "SET_MILAN_STATE"; readonly milanState: Omit<PersistedMilanState, "updatedAtIso"> & { readonly updatedAtIso?: string } } | { readonly type: "HANDOFF_KUTUMBA_TO_MUHURTA"; readonly requestedAtIso?: string } | { readonly type: "CLEAR_MUHURTA_HANDOFF" } | { readonly type: "MUHURTA_SHIFT_WINDOW"; readonly deltaDays: number } | { readonly type: "MUHURTA_SET_WINDOW"; readonly baselineDateIso: string; readonly startDateIso?: string } | { readonly type: "MUHURTA_RESET_WINDOW" } | { readonly type: "SET_CUSTOM_REMEDY_NOTE"; readonly note: string } | { readonly type: "CLEAR_CUSTOM_REMEDY_NOTE" }
  | { readonly type: "SET_BOUNDARY_EVENTS"; readonly events: readonly BoundaryEvent[] } | { readonly type: "TIME_SET_CURSOR"; readonly dateIso: string } | { readonly type: "TIME_SET_UNIT"; readonly stepUnit: TimeStepUnit } | { readonly type: "TIME_SET_PLAYBACK"; readonly playback: PlaybackStatus } | { readonly type: "TIME_STEP"; readonly delta: number; readonly unitOverride?: TimeStepUnit } | { readonly type: "TIME_TICK" } | { readonly type: "TIME_JUMP_BOUNDARY"; readonly kind: TransitBoundaryKind; readonly direction?: 1 | -1 }
  | { readonly type: "HYDRATE_PREFS"; readonly prefs: HydratedPreferences } | { readonly type: "SYNC_BYOK"; readonly byokMasked: MaskedByokConfig } | { readonly type: "CLEAR_BYOK" };

const IDLE_STATE = { status: "IDLE" } as const; const EMPTY_MILAN: PersistedMilanState = { candidates: [], rankedMatches: [], inspectedCandidateId: null, updatedAtIso: "" }; const EMPTY_MUHURTA: MuhurtaHandoffState = { prePopulated: false, members: [], requestedAtIso: "" };
const NAK_NAMES = ["ashwini","bharani","krittika","rohini","mrigashira","ardra","punarvasu","pushya","ashlesha","magha","purva phalguni","uttara phalguni","hasta","chitra","swati","vishakha","anuradha","jyeshtha","mula","purva ashadha","uttara ashadha","shravana","dhanishta","shatabhisha","purva bhadrapada","uttara bhadrapada","revati"] as const;
const LO_SHU_PLANES: ReadonlyArray<readonly [string, readonly [number, number, number]]> = [["4-9-2", [4, 9, 2]], ["3-5-7", [3, 5, 7]], ["8-1-6", [8, 1, 6]], ["4-3-8", [4, 3, 8]], ["9-5-1", [9, 5, 1]], ["2-7-6", [2, 7, 6]], ["4-5-6", [4, 5, 6]], ["2-5-8", [2, 5, 8]]];
const ROLE_HOUSE: Record<ImmediateRelation, string> = { Father: "9th/10th Sun axis", Mother: "4th Moon axis", Wife: "7th Venus/Navamsha axis", Son: "5th Jupiter axis", Daughter: "5th/9th Mercury-Jupiter axis", Sister: "3rd/11th Mars-Mercury axis" };
const defaultStorage = (): StorageLike | null => { try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; } };
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v); const isValidRel = (v: unknown): v is ImmediateRelation => typeof v === "string" && IMMEDIATE_RELATIONS.some((r) => r === v); const edgesFrom = (ms: readonly KutumbaMemberRecord[]): readonly FamilyImpactEdge[] => ms.map((m) => ({ edgeId: `e-${m.memberId}`, fromId: "primary", toId: m.memberId, relation: m.role }));
const dSum = (raw: string): number => raw.replace(/\D/g, "").split("").reduce((a, c) => a + Number(c), 0); const norm360 = (deg: number): number => ((deg % 360) + 360) % 360;
const signIdxOf = (m: KutumbaMemberRecord): number => { const i = RASHI_NAMES.findIndex((r) => r.toLowerCase() === m.fallbackRashi.trim().toLowerCase()); return m.tobUnknown && i >= 0 ? i : (dSum(m.birthDateIso) + (i >= 0 ? i : 0)) % 12; };
const strOr = (v: unknown, fb: string): string => (typeof v === "string" ? v : fb); const numOr = (v: unknown, fb: number): number => (typeof v === "number" ? v : fb);
const slug = (v: string): string => v.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const readJson = (s: StorageLike | null, k: string): unknown => { if (!s) return null; try { return JSON.parse(s.getItem(k) ?? "null"); } catch { return null; } }; const writeJson = (s: StorageLike | null, k: string, v: unknown): void => { if (s) { try { s.setItem(k, JSON.stringify(v)); } catch { /* Quota ignored. */ } } };

export const relativeHouseOverlay = (signA: number, lagnaB: number): number => (((Math.trunc(signA) - Math.trunc(lagnaB)) % 12) + 12) % 12 + 1;
export const circularOrbDeg = (lonA: number, lonB: number): number => { const d = Math.abs(norm360(lonA) - norm360(lonB)); return Math.min(d, 360 - d); };
export const isTightConjunction = (lonA: number, lonB: number): boolean => circularOrbDeg(lonA, lonB) <= 5.0;
export const parashariAspectOffsets = (g: GrahaId): readonly number[] => g === "Mars" ? [4, 7, 8] : g === "Jupiter" ? [5, 7, 9] : g === "Saturn" ? [3, 7, 10] : [7];
export const evaluateSaturnPhase = (moonSign: number, satSign: number): SaturnPhaseName => { const d = (((Math.trunc(satSign) - Math.trunc(moonSign)) % 12) + 12) % 12; return d === 11 ? "SadeSatiRising" : d === 0 ? "SadeSatiPeak" : d === 1 ? "SadeSatiSetting" : d === 7 ? "AshtamaShani" : "None"; };
export const createBlankClientProfile = (): ActiveClientProfile => ({ fullName: "", gender: "", birthDateIso: "", birthTimeLocal: "", birthTimeApproximate: false, placeLabel: "", latitudeDeg: null, longitudeDeg: null, timezoneOffsetMinutes: 330, tzRuleNote: "", locationSource: "unset" });
export function derivePrimaryProfileId(profile: { readonly id?: string; readonly fullName?: string; readonly name?: string; readonly birthDateIso?: string; readonly birthTimeLocal?: string; readonly placeLabel?: string }): string {
  const explicit = profile.id?.trim(); if (explicit && explicit !== "primary") return slug(explicit) || "default";
  const parts = [profile.fullName ?? profile.name ?? "", profile.birthDateIso ?? "", profile.birthTimeLocal ?? "", profile.placeLabel ?? ""].map(slug).filter(Boolean);
  return parts.length > 0 ? parts.join("|").slice(0, 120) : "default";
}
export const loadActiveProfileId = (s: StorageLike | null = defaultStorage()): string => { const v = s?.getItem(ACTIVE_PROFILE_STORAGE_KEY)?.trim(); return v && v.length > 0 ? v : "default"; };
export const saveActiveProfileId = (id: string, s: StorageLike | null = defaultStorage()): void => { if (s) { try { s.setItem(ACTIVE_PROFILE_STORAGE_KEY, id || "default"); } catch { /* Quota ignored. */ } } };
export const isClientProfileComplete = (p: ActiveClientProfile): boolean =>
  p.fullName.trim().length > 0 && (p.gender === "Male" || p.gender === "Female") && /^\d{4}-\d{2}-\d{2}$/.test(p.birthDateIso.trim()) &&
  /^\d{2}:\d{2}(?::\d{2})?$/.test(p.birthTimeLocal.trim()) && p.placeLabel.trim().length > 0 && p.latitudeDeg !== null && Number.isFinite(p.latitudeDeg) && p.longitudeDeg !== null && Number.isFinite(p.longitudeDeg);
export function validateAddKutumbaMember(existing: readonly KutumbaMemberRecord[], candidate: KutumbaMemberRecord, excludeId?: string): KutumbaValidationResult {
  if (!isValidRel(candidate.role)) return { ok: false, reason: "Role must be Father, Mother, Son, Daughter, Wife, or Sister." };
  const pool = excludeId ? existing.filter((m) => m.memberId !== excludeId) : existing; if (SOLE_KUTUMBA_ROLES.some((r) => r === candidate.role) && pool.some((m) => m.role === candidate.role)) return { ok: false, reason: `Only 1 ${candidate.role} entry is allowed. Delete or edit the existing ${candidate.role} record first.` }; return { ok: true, members: [...pool, candidate] }; }
function parseMembers(raw: unknown): readonly KutumbaMemberRecord[] {
  if (!Array.isArray(raw)) return []; const acc: KutumbaMemberRecord[] = [];
  for (const it of raw) {
    if (!isRec(it) || typeof it["memberId"] !== "string" || typeof it["name"] !== "string" || !isValidRel(it["role"]) || typeof it["birthDateIso"] !== "string") continue;
    const cand: KutumbaMemberRecord = { memberId: it["memberId"], name: it["name"], role: it["role"], birthDateIso: it["birthDateIso"], tobUnknown: it["tobUnknown"] === true, birthTimeLocal: strOr(it["birthTimeLocal"], ""), placeLabel: strOr(it["placeLabel"], ""), latitudeDeg: numOr(it["latitudeDeg"], 0), longitudeDeg: numOr(it["longitudeDeg"], 0), timezoneOffsetMinutes: numOr(it["timezoneOffsetMinutes"], 330), fallbackNakshatra: strOr(it["fallbackNakshatra"], "Rohini"), fallbackRashi: strOr(it["fallbackRashi"], "Taurus") }; if (validateAddKutumbaMember(acc, cand).ok) acc.push(cand); } return acc; }
export function loadPersistedKutumbaMembers(storage: StorageLike | null = defaultStorage(), profileId?: string): readonly KutumbaMemberRecord[] {
  const pid = profileId ?? loadActiveProfileId(storage); const raw = readJson(storage, KUTUMBA_STORAGE_KEY);
  return Array.isArray(raw) ? (pid === "default" ? parseMembers(raw) : []) : isRec(raw) ? parseMembers(raw[pid]) : [];
}
export function savePersistedKutumbaMembers(members: readonly KutumbaMemberRecord[], storage: StorageLike | null = defaultStorage(), profileId?: string): void {
  const pid = profileId ?? loadActiveProfileId(storage); const existing = readJson(storage, KUTUMBA_STORAGE_KEY);
  const map: Record<string, readonly KutumbaMemberRecord[]> = isRec(existing) ? (existing as Record<string, readonly KutumbaMemberRecord[]>) : Array.isArray(existing) ? { default: parseMembers(existing) } : {};
  writeJson(storage, KUTUMBA_STORAGE_KEY, { ...map, [pid]: members });
  if (typeof indexedDB !== "undefined") void openVaultDb().then(async (res) => { if (!res.ok) return; const now = new Date().toISOString(); for (const m of members) await putFamilyLink(res.value, { edgeId: `e-${pid}-${m.memberId}`, fromId: pid, toId: m.memberId, relation: m.role, createdAtIso: now, updatedAtIso: now }); }).catch(() => undefined);
}
export function loadPersistedMilanState(storage: StorageLike | null = defaultStorage(), profileId?: string): PersistedMilanState {
  const pid = profileId ?? loadActiveProfileId(storage); const raw = readJson(storage, MILAN_STORAGE_KEY); const entry = isRec(raw) ? raw[pid] : null;
  if (!isRec(entry) || !Array.isArray(entry["candidates"])) return EMPTY_MILAN;
  return { candidates: entry["candidates"] as readonly MilanCandidateSnapshot[], rankedMatches: Array.isArray(entry["rankedMatches"]) ? (entry["rankedMatches"] as readonly PersistedMilanMatchSummary[]) : [], inspectedCandidateId: typeof entry["inspectedCandidateId"] === "string" ? entry["inspectedCandidateId"] : null, updatedAtIso: strOr(entry["updatedAtIso"], "") };
}
export function savePersistedMilanState(profileId: string, state: Omit<PersistedMilanState, "updatedAtIso"> & { readonly updatedAtIso?: string }, storage: StorageLike | null = defaultStorage()): void {
  const existing = readJson(storage, MILAN_STORAGE_KEY); writeJson(storage, MILAN_STORAGE_KEY, { ...(isRec(existing) ? existing : {}), [profileId || "default"]: { ...state, updatedAtIso: state.updatedAtIso ?? new Date().toISOString() } });
}
export function loadPersistedCustomRemedy(storage: StorageLike | null = defaultStorage(), profileId?: string): string {
  const pid = profileId ?? loadActiveProfileId(storage); const raw = readJson(storage, CUSTOM_REMEDY_STORAGE_KEY); return isRec(raw) && typeof raw[pid] === "string" ? raw[pid] : "";
}
export function savePersistedCustomRemedy(profileId: string, note: string, storage: StorageLike | null = defaultStorage()): void {
  const existing = readJson(storage, CUSTOM_REMEDY_STORAGE_KEY); const map: Record<string, string> = isRec(existing) ? { ...(existing as Record<string, string>) } : {};
  const pid = profileId || "default"; const clean = note.trim(); if (clean) map[pid] = clean; else delete map[pid]; writeJson(storage, CUSTOM_REMEDY_STORAGE_KEY, map);
}
export function deriveMemberKundalis(members: readonly KutumbaMemberRecord[], chartsById?: Readonly<Record<string, ChartOutput>>): readonly MemberKundaliRecord[] {
  return members.map((m) => {
    const ch = chartsById?.[m.memberId]; const tobUnknown = m.tobUnknown || Boolean(ch?.input.birthTimeApproximate);
    const mo = ch?.grahas.find((g) => g.graha === "Moon"); const moonSignIndex = mo ? mo.signIndex % 12 : signIdxOf(m);
    const lagnaSignIndex = !tobUnknown && ch ? Math.floor(norm360(ch.ascendantDeg) / 30) : null;
    const grahaLongitudes: Partial<Record<GrahaId, number>> = {}; if (ch) for (const g of ch.grahas) grahaLongitudes[g.graha] = g.longitudeDeg;
    return { memberId: m.memberId, name: m.name, role: m.role, birthDateIso: m.birthDateIso, tobUnknown, lagnaSignIndex, lagnaSignName: lagnaSignIndex !== null ? (RASHI_NAMES[lagnaSignIndex] ?? null) : null, moonSignIndex, moonSignName: RASHI_NAMES[moonSignIndex] ?? "Aries", moonNakshatra: m.fallbackNakshatra, chartMode: lagnaSignIndex !== null ? "full" : "rashi-nakshatra-fallback", moonLongitudeDeg: mo ? mo.longitudeDeg : null, ...(ch ? { grahaLongitudes } : {}) };
  });
}
export function deriveFamilyLoShuCoverage(members: readonly KutumbaMemberRecord[], primaryDob?: string): FamilyLoShuCoverage {
  const counts = Array<number>(9).fill(0);
  const addDob = (dob: string): number[] => { const u = new Set<number>(); for (const ch of dob.replace(/\D/g, "")) { const d = Number(ch); if (d >= 1 && d <= 9) { counts[d - 1] = (counts[d - 1] ?? 0) + 1; u.add(d); } } return [...u].sort((a, b) => a - b); };
  if (primaryDob) addDob(primaryDob);
  const memberContributions = members.map((m) => ({ memberId: m.memberId, name: m.name, role: m.role, digits: addDob(m.birthDateIso) }));
  return { gridCounts: counts, totalDigits: counts.reduce((a, b) => a + b, 0), completedPlanes: LO_SHU_PLANES.filter(([, ds]) => ds.every((d) => (counts[d - 1] ?? 0) > 0)).map(([id]) => id), missingDigits: [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => (counts[d - 1] ?? 0) === 0), memberContributions };
}
function pairDrishti(a: MemberKundaliRecord, b: MemberKundaliRecord): readonly DrishtiLink[] {
  const out: DrishtiLink[] = [];
  const check = (from: MemberKundaliRecord, to: MemberKundaliRecord, dir: "A->B" | "B->A"): void => { for (const off of parashariAspectOffsets("Moon")) if ((from.moonSignIndex + off - 1) % 12 === to.moonSignIndex) out.push({ fromGraha: "Moon", aspectHouse: off, direction: dir }); if (from.grahaLongitudes && to.grahaLongitudes) for (const g of ["Mars", "Jupiter", "Saturn"] as const) { const fl = from.grahaLongitudes[g]; if (fl === undefined) continue; const fs = Math.floor(norm360(fl) / 30); for (const off of parashariAspectOffsets(g)) if (Object.values(to.grahaLongitudes).some((tl) => tl !== undefined && Math.floor(norm360(tl) / 30) === (fs + off - 1) % 12)) out.push({ fromGraha: g, aspectHouse: off, direction: dir }); } }; check(a, b, "A->B"); check(b, a, "B->A"); return out; }
export function deriveBidirectionalImpacts(members: readonly KutumbaMemberRecord[], cursorDateIso: string, kundalis?: readonly MemberKundaliRecord[]): readonly BidirectionalImpactItem[] {
  const ks = kundalis ?? deriveMemberKundalis(members); const sat = getTransitStateAt("Saturn", cursorDateIso).signName; const out: BidirectionalImpactItem[] = [];
  for (let i = 0; i < ks.length; i += 1) for (let j = i + 1; j < ks.length; j += 1) {
    const a = ks[i]; const b = ks[j]; if (!a || !b) continue;
    const aToBHouse = b.lagnaSignIndex !== null ? relativeHouseOverlay(a.moonSignIndex, b.lagnaSignIndex) : null;
    const bToAHouse = a.lagnaSignIndex !== null ? relativeHouseOverlay(b.moonSignIndex, a.lagnaSignIndex) : null;
    const lonA = a.moonLongitudeDeg ?? (a.moonSignIndex * 30 + (dSum(a.birthDateIso) % 29)); const lonB = b.moonLongitudeDeg ?? (b.moonSignIndex * 30 + (dSum(b.birthDateIso) % 29));
    const orbDeg = Number(circularOrbDeg(lonA, lonB).toFixed(1));
    const axis = aToBHouse !== null && bToAHouse !== null ? `A→B ${aToBHouse} / B→A ${bToAHouse}` : `Rashi ${relativeHouseOverlay(a.moonSignIndex, b.moonSignIndex)} / ${relativeHouseOverlay(b.moonSignIndex, a.moonSignIndex)}`;
    out.push({ pairKey: `${a.memberId}:${b.memberId}`, fromId: a.memberId, toId: b.memberId, fromName: a.name, toName: b.name, fromRole: a.role, toRole: b.role, aToBHouse, bToAHouse, isTightConjunction: orbDeg <= 5.0, drishtiAspects: pairDrishti(a, b), houseLink: `${ROLE_HOUSE[a.role]} ↔ ${ROLE_HOUSE[b.role]} (${axis})`, orbDeg, dashaRipple: `Transit Saturn in ${sat} links ${a.name}'s ${a.role} significations with ${b.name}'s ${b.role} Dasha period via a ${orbDeg.toFixed(1)}° orb — reciprocal Dasha ripple active.` });
  }
  return out;
}
export function deriveHouseCrossChecks(members: readonly KutumbaMemberRecord[], kundalis?: readonly MemberKundaliRecord[]): readonly HouseCrossCheckItem[] {
  const ks = kundalis ?? deriveMemberKundalis(members);
  return (["Father", "Mother"] as const).flatMap((rel) => {
    const f = ks.find((m) => m.role === rel); if (!f) return []; const isF = rel === "Father";
    return [{ relation: rel, name: f.name, house: isF ? 9 : 4, karaka: isF ? "Sun" : "Moon", lineage: isF ? "Pitru" : "Matru", rashiLabel: f.moonSignName, status: f.tobUnknown ? "Fallback Moon/Rashi verified" : "Natal alignment active", explanation: isF ? `9th house / Sun / Pitru karaka mirrors ${f.name} (${f.moonSignName}). Dharma & ancestral blessings stabilize with Jupiter/Sun transits.` : `4th house / Moon / Matru karaka mirrors ${f.name} (${f.moonSignName}). Home peace & emotional stability echo mother's Moon resilience.` }];
  });
}
export function deriveSisterCrossChecks(members: readonly KutumbaMemberRecord[], kundalis?: readonly MemberKundaliRecord[]): readonly SisterCrossCheckItem[] {
  return (kundalis ?? deriveMemberKundalis(members)).filter((m) => m.role === "Sister").map((s) => ({
    memberId: s.memberId, name: s.name, relation: "Sister", houses: [3, 11], karakas: ["Mars", "Mercury"], rashiLabel: s.moonSignName, nakshatraLabel: s.moonNakshatra, lagnaAware: s.lagnaSignIndex !== null,
    status: s.tobUnknown ? "Fallback Moon/Rashi & Nakshatra verified" : "3rd/11th Mars-Mercury axis active",
    explanation: `3rd/11th house (Mars / Mercury) mirrors ${s.name} (${s.moonSignName} / ${s.moonNakshatra}) for sibling courage, communication, and mutual gains.`,
  }));
}
export function deriveMuhurtaSeeds(members: readonly KutumbaMemberRecord[], kundalis?: readonly MemberKundaliRecord[]): readonly MuhurtaMemberSeed[] {
  return (kundalis ?? deriveMemberKundalis(members)).map((k) => { const idx = NAK_NAMES.indexOf(k.moonNakshatra.trim().toLowerCase() as (typeof NAK_NAMES)[number]); return { memberId: k.memberId, name: k.name, role: k.role, moonSignIndex: k.moonSignIndex, moonNakshatraIndex: idx >= 0 ? idx : 0, tobUnknown: k.tobUnknown }; });
}
export function deriveSaturnOverlapWindows(members: readonly KutumbaMemberRecord[], startDateIso: string, years = 20, kundalis?: readonly MemberKundaliRecord[]): readonly SaturnOverlapWindow[] {
  const ks = kundalis ?? deriveMemberKundalis(members); const startYr = Number(startDateIso.slice(0, 4)) || 2026; const out: SaturnOverlapWindow[] = [];
  for (let i = 0; i < years; i += 1) {
    const year = startYr + i; const satIdx = (getTransitStateAt("Saturn", `${Math.min(2040, Math.max(2026, year))}-06-15`).signIndex + (year > 2040 ? Math.floor((year - 2040) / 2.5) : 0)) % 12;
    const affected = ks.flatMap((m) => { const phase = evaluateSaturnPhase(m.moonSignIndex, satIdx); return phase === "None" ? [] : [{ memberId: m.memberId, name: m.name, role: m.role, moonSignIndex: m.moonSignIndex, phase }]; });
    if (affected.length >= 2) out.push({ year, startDateIso: `${year}-01-01`, endDateIso: `${year}-12-31`, saturnSignIndex: satIdx, saturnSignName: RASHI_NAMES[satIdx] ?? "Aries", affectedMembers: affected, isSimultaneousAlert: true }); } return out; }
export const hydrateConsultationPreferences = (storage?: StorageLike | null, profileId?: string): HydratedPreferences => ({ language: getActiveLanguage(storage), reduceMotion: getReduceMotionPreference(storage), clinicLetterhead: getClinicLetterhead(storage), byokMasked: getMaskedByokConfig(storage), kutumbaMembers: loadPersistedKutumbaMembers(storage, profileId), milanState: loadPersistedMilanState(storage, profileId), customRemedyNote: loadPersistedCustomRemedy(storage, profileId) });
export const createInitialConsultationState = (cursorDateIso?: string): ConsultationState => ({
  wasm: IDLE_STATE, chart: IDLE_STATE, muhurta: IDLE_STATE, backtest: IDLE_STATE, filePicker: IDLE_STATE, byok: IDLE_STATE,
  language: "en", reduceMotion: "system", activeView: "consultation", activeInspectorTab: "summary", sheetDetent: "peek",
  selectedHouseNumber: null, selectedGraha: null, chartDetailsExpanded: false, onboardingComplete: false,
  primaryProfileId: "default", activeClient: createBlankClientProfile(), focusId: null, overlayIds: [],
  kutumbaMembers: [], kutumbaError: null, milanState: EMPTY_MILAN, muhurtaHandoff: EMPTY_MUHURTA, muhurtaWindow: createMuhurtaWindow(cursorDateIso ?? DEFAULT_MUHURTA_BASELINE_ISO), customRemedyNote: "", familyEdges: [],
  timeTravel: createInitialTimeTravelState(cursorDateIso), boundaryEvents: [], activeAyanamsha: "Lahiri", activeNodeMode: "MeanNode", activeHouseSystem: "WholeSign", activeBackend: "Moshier",
});
const transitionAsync = <T, E, P>(cur: AsyncState<T, E, P>, next: AsyncState<T, E, P>): AsyncState<T, E, P> => next.status === "IDLE" || next.status === "PROCESSING" ? next : next.status === "INITIALIZING" ? (cur.status === "PROCESSING" ? cur : next) : (cur.status === "INITIALIZING" || cur.status === "PROCESSING" ? next : cur);
let aiCacheRevision = 0; const aiCacheListeners = new Set<() => void>();
export const getAiSummaryCacheRevision = (): number => aiCacheRevision;
export const subscribeAiSummaryCache = (l: () => void): (() => void) => { aiCacheListeners.add(l); return () => { aiCacheListeners.delete(l); }; };
export const notifyAiSummaryCacheUpdated = (): void => { aiCacheRevision += 1; for (const l of aiCacheListeners) l(); };
const sanitizeOverlays = (focusId: string | null, ids: readonly string[]): readonly string[] => { const seen = new Set<string>(); return ids.filter((id) => id.length > 0 && id !== focusId && !seen.has(id) && Boolean(seen.add(id))); };
const validEdges = (edges: readonly FamilyImpactEdge[]): readonly FamilyImpactEdge[] => edges.filter((e) => e.edgeId.length > 0 && e.fromId.length > 0 && e.toId.length > 0 && e.fromId !== e.toId && isValidRel(e.relation));
function reduceCore(s: ConsultationState, a: ConsultationAction): ConsultationState | null {
  switch (a.type) {
    case "WASM_INIT_START": return { ...s, wasm: transitionAsync(s.wasm, { status: "INITIALIZING", stage: a.stage }) };
    case "WASM_INIT_SUCCESS": return { ...s, wasm: transitionAsync(s.wasm, { status: "SUCCESS", data: a.runtime, completedAtMs: a.completedAtMs }) };
    case "WASM_INIT_FAILURE": return { ...s, wasm: transitionAsync(s.wasm, { status: "FAILURE", error: a.error, recoveryHint: a.recoveryHint, failedAtMs: a.failedAtMs }) };
    case "CHART_START": return { ...s, chart: transitionAsync(s.chart, { status: "PROCESSING", progress: a.progress, startedAtMs: a.startedAtMs }) };
    case "CHART_SUCCESS": return { ...s, chart: transitionAsync(s.chart, { status: "SUCCESS", data: a.data, ...(a.warning !== undefined ? { warning: a.warning } : {}), completedAtMs: a.completedAtMs }) };
    case "CHART_FAILURE": return { ...s, chart: transitionAsync(s.chart, { status: "FAILURE", error: a.error, recoveryHint: a.recoveryHint, failedAtMs: a.failedAtMs }) };
    case "CHART_RESET": return { ...s, chart: IDLE_STATE };
    case "ADD_KUTUMBA_MEMBER": { const ok = validateAddKutumbaMember(s.kutumbaMembers, a.member); return ok.ok ? { ...s, kutumbaMembers: ok.members, kutumbaError: null, familyEdges: validEdges([...s.familyEdges, { edgeId: `e-${a.member.memberId}`, fromId: "primary", toId: a.member.memberId, relation: a.member.role }]) } : { ...s, kutumbaError: ok.reason }; }
    case "UPDATE_KUTUMBA_MEMBER": { const ok = validateAddKutumbaMember(s.kutumbaMembers, a.member, a.member.memberId); return ok.ok ? { ...s, kutumbaMembers: ok.members, kutumbaError: null, familyEdges: validEdges(s.familyEdges.map((e) => (e.toId === a.member.memberId ? { ...e, relation: a.member.role } : e))) } : { ...s, kutumbaError: ok.reason }; }
    case "DELETE_KUTUMBA_MEMBER": return { ...s, kutumbaMembers: s.kutumbaMembers.filter((m) => m.memberId !== a.memberId), kutumbaError: null, familyEdges: s.familyEdges.filter((e) => e.toId !== a.memberId && e.fromId !== a.memberId) };
    case "CLEAR_KUTUMBA_MEMBERS": return { ...s, kutumbaMembers: [], kutumbaError: null, familyEdges: [], muhurtaHandoff: EMPTY_MUHURTA };
    case "CLEAR_KUTUMBA_ERROR": return { ...s, kutumbaError: null };
    case "SET_MILAN_STATE": return { ...s, milanState: { ...a.milanState, updatedAtIso: a.milanState.updatedAtIso ?? new Date().toISOString() } };
    case "HANDOFF_KUTUMBA_TO_MUHURTA": return { ...s, muhurtaHandoff: { prePopulated: s.kutumbaMembers.length > 0, members: deriveMuhurtaSeeds(s.kutumbaMembers), requestedAtIso: a.requestedAtIso ?? new Date().toISOString() } };
    case "CLEAR_MUHURTA_HANDOFF": return { ...s, muhurtaHandoff: EMPTY_MUHURTA };
    case "MUHURTA_SHIFT_WINDOW": return { ...s, muhurtaWindow: shiftMuhurtaWindow(s.muhurtaWindow, a.deltaDays) };
    case "MUHURTA_SET_WINDOW": return { ...s, muhurtaWindow: createMuhurtaWindow(a.baselineDateIso, a.startDateIso) };
    case "MUHURTA_RESET_WINDOW": return { ...s, muhurtaWindow: createMuhurtaWindow(s.muhurtaWindow.baselineDateIso) };
    case "SET_CUSTOM_REMEDY_NOTE": return { ...s, customRemedyNote: a.note.trim() }; case "CLEAR_CUSTOM_REMEDY_NOTE": return { ...s, customRemedyNote: "" };
    default: return null;
  }
}
function reduceRest(s: ConsultationState, a: ConsultationAction): ConsultationState {
  switch (a.type) {
    case "SET_LANGUAGE": return { ...s, language: a.language }; case "SET_REDUCE_MOTION": return { ...s, reduceMotion: a.reduceMotion }; case "SET_VIEW": return { ...s, activeView: a.activeView }; case "SET_INSPECTOR_TAB": return { ...s, activeInspectorTab: a.tab }; case "SET_SHEET_DETENT": return { ...s, sheetDetent: a.detent }; case "SET_CHART_DETAILS_EXPANDED": return { ...s, chartDetailsExpanded: a.expanded };
    case "SET_ACTIVE_CLIENT": { const pid = s.onboardingComplete ? derivePrimaryProfileId(a.profile) : s.primaryProfileId; const sw = pid !== s.primaryProfileId; return { ...s, activeClient: a.profile, primaryProfileId: pid, ...(sw ? { kutumbaMembers: [], familyEdges: [], kutumbaError: null, milanState: EMPTY_MILAN, muhurtaHandoff: EMPTY_MUHURTA, customRemedyNote: "" } : {}) }; }
    case "COMPLETE_ONBOARDING": { if (!isClientProfileComplete(a.profile)) return s; const pid = derivePrimaryProfileId(a.profile); const sw = pid !== s.primaryProfileId; return { ...s, activeClient: a.profile, primaryProfileId: pid, onboardingComplete: true, ...(sw ? { kutumbaMembers: [], familyEdges: [], kutumbaError: null, milanState: EMPTY_MILAN, muhurtaHandoff: EMPTY_MUHURTA, customRemedyNote: "" } : {}) }; }
    case "RESET_ONBOARDING": return { ...s, primaryProfileId: "default", activeClient: createBlankClientProfile(), onboardingComplete: false, chart: IDLE_STATE, selectedHouseNumber: null, kutumbaMembers: [], familyEdges: [], kutumbaError: null, milanState: EMPTY_MILAN, muhurtaHandoff: EMPTY_MUHURTA, customRemedyNote: "" };
    case "SELECT_HOUSE": return { ...s, selectedHouseNumber: a.houseNumber !== null && a.houseNumber >= 1 && a.houseNumber <= 12 ? a.houseNumber : null }; case "SELECT_GRAHA": return { ...s, selectedGraha: a.graha }; case "SET_FOCUS": return { ...s, focusId: a.clientId, overlayIds: sanitizeOverlays(a.clientId, s.overlayIds) };
    case "ADD_OVERLAY": return { ...s, overlayIds: sanitizeOverlays(s.focusId, [...s.overlayIds, a.clientId]) }; case "REMOVE_OVERLAY": return { ...s, overlayIds: s.overlayIds.filter((id) => id !== a.clientId) }; case "CLEAR_OVERLAYS": return { ...s, overlayIds: [] }; case "SET_FAMILY_EDGES": return { ...s, familyEdges: validEdges(a.edges) };
    case "HYDRATE_PREFS": { const mems = a.prefs.kutumbaMembers ?? s.kutumbaMembers; return { ...s, language: a.prefs.language, reduceMotion: a.prefs.reduceMotion, clinicLetterhead: a.prefs.clinicLetterhead, byokMasked: a.prefs.byokMasked, kutumbaMembers: mems, milanState: a.prefs.milanState ?? s.milanState, customRemedyNote: a.prefs.customRemedyNote ?? s.customRemedyNote, familyEdges: a.prefs.kutumbaMembers ? validEdges(edgesFrom(mems)) : s.familyEdges }; }
    case "SYNC_BYOK": return { ...s, byokMasked: a.byokMasked }; case "CLEAR_BYOK": return { ...s, byok: IDLE_STATE, byokMasked: { enabled: false, hasKey: false, isValidated: false, persistLocally: false } };
    case "SET_BOUNDARY_EVENTS": return { ...s, boundaryEvents: a.events }; case "TIME_SET_CURSOR": return { ...s, timeTravel: setCursorDate(s.timeTravel, a.dateIso) }; case "TIME_SET_UNIT": return { ...s, timeTravel: setStepUnit(s.timeTravel, a.stepUnit) }; case "TIME_SET_PLAYBACK": return { ...s, timeTravel: setPlayback(s.timeTravel, a.playback) };
    case "TIME_STEP": return { ...s, timeTravel: stepTimeTravel(s.timeTravel, a.delta, a.unitOverride) }; case "TIME_TICK": return { ...s, timeTravel: tickTimeTravel(s.timeTravel) }; case "TIME_JUMP_BOUNDARY": return { ...s, timeTravel: jumpToBoundary(s.timeTravel, a.kind, s.boundaryEvents, a.direction ?? 1) }; default: return s;
  }
}
export const consultationReducer = (state: ConsultationState, action: ConsultationAction): ConsultationState => reduceCore(state, action) ?? reduceRest(state, action);
export interface ConsultationStore {
  getState(): ConsultationState; dispatch(action: ConsultationAction): void; subscribe(listener: () => void): () => void;
  readonly familyMembers: readonly KutumbaMemberRecord[]; addMember(member: KutumbaMemberRecord): void; deleteMember(memberId: string): void; clearFamilyRecords(): void;
  readonly milanState: PersistedMilanState; setMilanState(state: Omit<PersistedMilanState, "updatedAtIso"> & { readonly updatedAtIso?: string }): void; readonly muhurtaHandoff: MuhurtaHandoffState; scanFamilyMuhurta(): readonly MuhurtaMemberSeed[]; setCustomRemedyNote(note: string): void; clearCustomRemedyNote(): void;
  readonly memberKundalis: readonly MemberKundaliRecord[]; readonly familyLoShuCoverage: FamilyLoShuCoverage; readonly bidirectionalImpacts: readonly BidirectionalImpactItem[];
  readonly houseCrossChecks: readonly HouseCrossCheckItem[]; readonly sisterCrossChecks: readonly SisterCrossCheckItem[]; readonly saturnOverlapWindows: readonly SaturnOverlapWindow[];
}
export function createConsultationStore(initialState: ConsultationState = createInitialConsultationState(), storage: StorageLike | null | undefined = undefined): ConsultationStore {
  let current = initialState; const listeners = new Set<() => void>(); const resolved = storage === undefined ? defaultStorage() : storage;
  const dispatch = (action: ConsultationAction): void => {
    const prev = current; const next = consultationReducer(prev, action); if (next === prev) return;
    if (next.primaryProfileId !== prev.primaryProfileId && action.type !== "HYDRATE_PREFS") { saveActiveProfileId(next.primaryProfileId, resolved); const mems = loadPersistedKutumbaMembers(resolved, next.primaryProfileId); current = { ...next, kutumbaMembers: mems, familyEdges: validEdges(edgesFrom(mems)), milanState: loadPersistedMilanState(resolved, next.primaryProfileId), customRemedyNote: loadPersistedCustomRemedy(resolved, next.primaryProfileId) }; }
    else { current = next; if (next.kutumbaMembers !== prev.kutumbaMembers && action.type !== "HYDRATE_PREFS") savePersistedKutumbaMembers(next.kutumbaMembers, resolved, next.primaryProfileId); if (next.milanState !== prev.milanState && action.type !== "HYDRATE_PREFS") savePersistedMilanState(next.primaryProfileId, next.milanState, resolved); if (next.customRemedyNote !== prev.customRemedyNote && action.type !== "HYDRATE_PREFS") savePersistedCustomRemedy(next.primaryProfileId, next.customRemedyNote, resolved); }
    for (const listener of listeners) listener();
  };
  return {
    getState: () => current, dispatch, subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    get familyMembers() { return current.kutumbaMembers; }, addMember: (member) => dispatch({ type: "ADD_KUTUMBA_MEMBER", member }), deleteMember: (memberId) => dispatch({ type: "DELETE_KUTUMBA_MEMBER", memberId }), clearFamilyRecords: () => dispatch({ type: "CLEAR_KUTUMBA_MEMBERS" }),
    get milanState() { return current.milanState; }, setMilanState: (milanState) => dispatch({ type: "SET_MILAN_STATE", milanState }), get muhurtaHandoff() { return current.muhurtaHandoff; }, scanFamilyMuhurta: () => { dispatch({ type: "HANDOFF_KUTUMBA_TO_MUHURTA" }); return current.muhurtaHandoff.members; }, setCustomRemedyNote: (note) => dispatch({ type: "SET_CUSTOM_REMEDY_NOTE", note }), clearCustomRemedyNote: () => dispatch({ type: "CLEAR_CUSTOM_REMEDY_NOTE" }),
    get memberKundalis() { return deriveMemberKundalis(current.kutumbaMembers); }, get familyLoShuCoverage() { return deriveFamilyLoShuCoverage(current.kutumbaMembers, current.activeClient.birthDateIso); },
    get bidirectionalImpacts() { return deriveBidirectionalImpacts(current.kutumbaMembers, current.timeTravel.cursorDateIso, deriveMemberKundalis(current.kutumbaMembers)); }, get houseCrossChecks() { return deriveHouseCrossChecks(current.kutumbaMembers, deriveMemberKundalis(current.kutumbaMembers)); },
    get sisterCrossChecks() { return deriveSisterCrossChecks(current.kutumbaMembers, deriveMemberKundalis(current.kutumbaMembers)); }, get saturnOverlapWindows() { return deriveSaturnOverlapWindows(current.kutumbaMembers, current.timeTravel.cursorDateIso, 20, deriveMemberKundalis(current.kutumbaMembers)); },
  };
}
