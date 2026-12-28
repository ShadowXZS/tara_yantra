/**
 * Local-first storage schemas for `localStorage` preferences and the IndexedDB Client Vault.
 * Zero runtime drivers, React, DOM, or network imports.
 */

import type {
  Ayanamsha,
  ConsultationSnapshot,
  EphemerisBackend,
  FamilyImpactEdge,
  GrahaId,
  HouseSystem,
  Language,
  NodeMode,
  RemedyGuardrailClass,
} from "./contracts";

export type PiiClassification =
  | "NONE"
  | "PREFERENCE"
  | "PERSONAL_IDENTIFIER"
  | "SENSITIVE_BIRTH_DATA"
  | "SECRET_CREDENTIAL";

export interface RetentionPolicy {
  readonly classification: PiiClassification;
  readonly exportableInBackup: boolean;
  readonly erasableOnClientPurge: boolean;
  readonly note: string;
}

/* `localStorage` Keys & Value Schemas */

export const LOCAL_STORAGE_KEYS = {
  clinicLetterhead: "taraYantra.v1.clinicLetterhead",
  activeLang: "taraYantra.v1.activeLang",
  byokConfig: "taraYantra.v1.byokConfig",
  reduceMotion: "taraYantra.v1.reduceMotion",
  magicLinkDefaults: "taraYantra.v1.magicLinkDefaults",
} as const;

export type LocalStorageLogicalKey = keyof typeof LOCAL_STORAGE_KEYS;

export interface ClinicLetterhead {
  readonly clinicName: string;
  readonly practitionerName: string;
  readonly addressLine?: string;
  readonly phone?: string;
  readonly email?: string;
  /** Always references the single-source canonical `/logo.svg` asset. */
  readonly logoPath: "/logo.svg";
  readonly updatedAtIso: string;
}

/** Optional BYOK settings; secrets must never be logged or exported in backups. */
export interface ByokConfig {
  readonly enabled: boolean;
  readonly providerLabel?: string;
  readonly modelId?: string;
  readonly baseUrl?: string;
  readonly keyHint?: string;
  readonly apiKey?: string;
  readonly persistLocally: boolean;
}

export type ReduceMotionPreference = "system" | "reduce" | "no-preference";

export interface MagicLinkDefaults {
  readonly defaultAyanamsha: Ayanamsha;
  readonly defaultNodeMode: NodeMode;
  readonly defaultHouseSystem: HouseSystem;
  readonly defaultBackend: EphemerisBackend;
  readonly defaultLanguage: Language;
  readonly defaultTimezoneOffsetMinutes: number;
}

export interface LocalStorageSchemaMap {
  readonly clinicLetterhead: ClinicLetterhead;
  readonly activeLang: Language;
  readonly byokConfig: ByokConfig;
  readonly reduceMotion: ReduceMotionPreference;
  readonly magicLinkDefaults: MagicLinkDefaults;
}

export const LOCAL_STORAGE_RETENTION: Record<LocalStorageLogicalKey, RetentionPolicy> = {
  clinicLetterhead: {
    classification: "PERSONAL_IDENTIFIER", exportableInBackup: false, erasableOnClientPurge: true,
    note: "Practitioner print header only; never transmitted.",
  },
  activeLang: {
    classification: "PREFERENCE", exportableInBackup: false, erasableOnClientPurge: false,
    note: "UI locale preference (`en` | `kn` | `hi`).",
  },
  byokConfig: {
    classification: "SECRET_CREDENTIAL", exportableInBackup: false, erasableOnClientPurge: true,
    note: "Optional user-supplied API settings; excluded from exports and logs.",
  },
  reduceMotion: {
    classification: "PREFERENCE", exportableInBackup: false, erasableOnClientPurge: false,
    note: "Accessibility motion override.",
  },
  magicLinkDefaults: {
    classification: "PREFERENCE", exportableInBackup: false, erasableOnClientPurge: false,
    note: "Default calculation flags for prefilled consultation forms.",
  },
} as const;

/* IndexedDB Client Vault & Consultation Snapshot Schemas */

export const INDEXED_DB_NAME = "TaraYantraVault" as const;
export const INDEXED_DB_VERSION = 1 as const;

export const INDEXED_DB_STORES = {
  clients: "clients",
  familyLinks: "familyLinks",
  consultationSnapshots: "consultationSnapshots",
  remedyNotes: "remedyNotes",
} as const;

export type IndexedDbStoreName = (typeof INDEXED_DB_STORES)[keyof typeof INDEXED_DB_STORES];

export interface ClientRecord {
  readonly clientId: string;
  readonly displayName: string;
  readonly birthDateIso: string;
  readonly birthTimeLocal: string;
  readonly timezoneOffsetMinutes: number;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly placeLabel: string;
  readonly birthTimeApproximate: boolean;
  readonly notes?: string;
  readonly createdAtIso: string;
  readonly updatedAtIso: string;
}

/** Invariant: `fromId !== toId`; `relation` is strictly 5-value `ImmediateRelation`. */
export interface FamilyLinkRecord extends FamilyImpactEdge {
  readonly createdAtIso: string;
  readonly updatedAtIso: string;
}

export interface ConsultationSnapshotRecord extends ConsultationSnapshot {
  readonly schemaVersion: typeof INDEXED_DB_VERSION;
}

export interface RemedyNoteRecord {
  readonly noteId: string;
  readonly clientId: string;
  readonly snapshotId?: string;
  readonly graha: GrahaId;
  readonly guardrailClass: RemedyGuardrailClass;
  readonly noteText: string;
  readonly createdAtIso: string;
  readonly updatedAtIso: string;
}

export interface IndexedDbRecordMap {
  readonly clients: ClientRecord;
  readonly familyLinks: FamilyLinkRecord;
  readonly consultationSnapshots: ConsultationSnapshotRecord;
  readonly remedyNotes: RemedyNoteRecord;
}

export interface IndexedDbIndexSpec {
  readonly name: string;
  readonly keyPath: string | readonly string[];
  readonly unique: boolean;
}

export interface IndexedDbStoreSpec {
  readonly keyPath: string;
  readonly autoIncrement: false;
  readonly indexes: readonly IndexedDbIndexSpec[];
  readonly retention: RetentionPolicy;
}

/** Declarative index and constraint manifest (no unindexed full scans on lookups). */
export const INDEXED_DB_SCHEMA_DEFS: Record<IndexedDbStoreName, IndexedDbStoreSpec> = {
  clients: {
    keyPath: "clientId",
    autoIncrement: false,
    indexes: [
      { name: "byDisplayName", keyPath: "displayName", unique: false },
      { name: "byBirthDateIso", keyPath: "birthDateIso", unique: false },
      { name: "byUpdatedAtIso", keyPath: "updatedAtIso", unique: false },
    ],
    retention: {
      classification: "SENSITIVE_BIRTH_DATA", exportableInBackup: true, erasableOnClientPurge: true,
      note: "Cascade-delete linked familyLinks, snapshots, and remedyNotes on purge.",
    },
  },
  familyLinks: {
    keyPath: "edgeId",
    autoIncrement: false,
    indexes: [
      { name: "byFromId", keyPath: "fromId", unique: false },
      { name: "byToId", keyPath: "toId", unique: false },
      { name: "byRelation", keyPath: "relation", unique: false },
      { name: "byFromToRelation", keyPath: ["fromId", "toId", "relation"], unique: true },
    ],
    retention: {
      classification: "PERSONAL_IDENTIFIER", exportableInBackup: true, erasableOnClientPurge: true,
      note: "Enforce `fromId !== toId` before write.",
    },
  },
  consultationSnapshots: {
    keyPath: "snapshotId",
    autoIncrement: false,
    indexes: [
      { name: "byClientId", keyPath: "clientId", unique: false },
      { name: "byChartId", keyPath: "chartId", unique: false },
      { name: "byCreatedAtIso", keyPath: "createdAtIso", unique: false },
    ],
    retention: {
      classification: "SENSITIVE_BIRTH_DATA", exportableInBackup: true, erasableOnClientPurge: true,
      note: "Immutable snapshot for audit reproducibility.",
    },
  },
  remedyNotes: {
    keyPath: "noteId",
    autoIncrement: false,
    indexes: [
      { name: "byClientId", keyPath: "clientId", unique: false },
      { name: "bySnapshotId", keyPath: "snapshotId", unique: false },
      { name: "byGraha", keyPath: "graha", unique: false },
      { name: "byGuardrailClass", keyPath: "guardrailClass", unique: false },
      { name: "byUpdatedAtIso", keyPath: "updatedAtIso", unique: false },
    ],
    retention: {
      classification: "SENSITIVE_BIRTH_DATA", exportableInBackup: true, erasableOnClientPurge: true,
      note: "Scoped to clientId; optionally linked to snapshotId.",
    },
  },
} as const;
