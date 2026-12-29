import { describe, expect, it, vi } from "vitest";
import type { ChartOutput, GrahaId } from "../../types/contracts";
import {
  INDEXED_DB_NAME,
  INDEXED_DB_SCHEMA_DEFS,
  INDEXED_DB_STORES,
  LOCAL_STORAGE_KEYS,
} from "../../types/storage";
import {
  buildMagicSetupUrl,
  clearByokConfig,
  getActiveLanguage,
  getClinicLetterhead,
  getMaskedByokConfig,
  getReduceMotionPreference,
  maskApiKey,
  parseAndHydrateMagicLink,
  purgeLocalPiiPrefs,
  resolveEmblemSrc,
  saveActiveLanguage,
  saveByokConfig,
  saveClinicLetterhead,
  saveReduceMotionPreference,
  type HistoryLike,
  type LocationLike,
  type StorageLike,
} from "../localPrefs";
import {
  addConsultationSnapshot,
  deleteClientCascade,
  exportVaultBackup,
  findDuplicateClients,
  importVaultBackup,
  isImmediateRelation,
  normalizeName,
  normalizePhone,
  openVaultDb,
  putFamilyLink,
  putRemedyNote,
  saveClientWithResolution,
  validateFamilyLink,
  validateVaultBackup,
  type VaultClientRecord,
} from "../vaultDb";
import {
  MAX_IMPORT_BYTES,
  detectFileSystemSupport,
  ensureHandlePermission,
  openTaraYantraJson,
  parseAndValidateJsonFile,
  sanitizeFileName,
  saveJsonWithPicker,
  saveTaraYantraJson,
  type FileSystemDirectoryHandleLike,
  type FileSystemFileHandleLike,
  type FileSystemWindowLike,
} from "../fileExplorer";

function createMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function makeClient(overrides: Partial<VaultClientRecord> = {}): VaultClientRecord {
  return {
    clientId: "c-1",
    displayName: "Ravi Kumar",
    birthDateIso: "1992-08-14",
    birthTimeLocal: "06:30",
    timezoneOffsetMinutes: 330,
    latitudeDeg: 12.9716,
    longitudeDeg: 77.5946,
    placeLabel: "Bengaluru",
    birthTimeApproximate: false,
    phone: "+91 98765 43210",
    createdAtIso: "2026-01-01T00:00:00.000Z",
    updatedAtIso: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeMinimalChart(chartId: string, clientId: string): ChartOutput {
  const graha: GrahaId = "Sun";
  return {
    chartId,
    input: {
      clientId,
      birthDateIso: "1992-08-14",
      birthTimeLocal: "06:30",
      timezoneOffsetMinutes: 330,
      latitudeDeg: 12.9716,
      longitudeDeg: 77.5946,
      placeLabel: "Bengaluru",
      birthTimeApproximate: false,
      ayanamsha: "Lahiri",
      nodeMode: "MeanNode",
      houseSystem: "WholeSign",
      backend: "Moshier",
      language: "en",
    },
    badge: {
      ayanamsha: "Lahiri",
      nodeMode: "MeanNode",
      houseSystem: "WholeSign",
      backend: "Moshier",
      ephemerisVersion: "swisseph-rs 0.4.1 (Moshier)",
      computedAtIso: "2026-01-01T00:00:00.000Z",
      birthTimeApproximate: false,
    },
    julianDayUt: 2448848.5,
    ayanamshaDeg: 23.75,
    ascendantDeg: 120.0,
    grahas: [
      {
        graha,
        longitudeDeg: 117.5,
        signIndex: 3,
        degreeInSign: 27.5,
        nakshatraIndex: 8,
        pada: 4,
        houseNumber: 12,
        speedDegPerDay: 0.96,
        isRetrograde: false,
        isCombust: false,
      },
    ],
    houses: [{ houseNumber: 1, longitudeDeg: 120.0, signIndex: 4 }],
    vargas: [{ varga: "D1", ascendantSignIndex: 4, grahaSigns: [{ graha, signIndex: 3 }] }],
    sandhiAlerts: [],
    nodeMotionFlags: [],
    remedyGuardrails: [],
  };
}

/** Minimal outer-boundary IndexedDB fake for Node Vitest tests (zero prod deps). */
function createFakeIdb(): {
  factory: IDBFactory;
  createdIndexes: Map<string, string[]>;
} {
  const stores = new Map<string, { keyPath: string; rows: Map<string, unknown> }>();
  const createdIndexes = new Map<string, string[]>();

  const makeReq = <T>(getValue: () => T, run?: () => void): IDBRequest<T> => {
    const req: {
      result?: T;
      error: DOMException | null;
      onsuccess: ((ev: Event) => void) | null;
      onerror: ((ev: Event) => void) | null;
    } = { error: null, onsuccess: null, onerror: null };
    queueMicrotask(() => {
      try {
        run?.();
        req.result = getValue();
        req.onsuccess?.(new Event("success"));
      } catch (err) {
        req.error = err instanceof Error ? new DOMException(err.message, "ConstraintError") : new DOMException("IDB error");
        req.onerror?.(new Event("error"));
      }
    });
    return req as unknown as IDBRequest<T>;
  };

  const makeStoreHandle = (storeName: string, onDone: () => void) => {
    const store = stores.get(storeName);
    if (!store) throw new Error(`Missing store ${storeName}`);
    const getKey = (row: unknown): string => {
      const rec = row as Record<string, unknown>;
      return String(rec[store.keyPath]);
    };
    const matchKey = (row: unknown, keyPath: string | readonly string[], query: IDBValidKey): boolean => {
      const rec = row as Record<string, unknown>;
      if (Array.isArray(keyPath)) {
        const vals = keyPath.map((k) => String(rec[k]));
        return Array.isArray(query) && vals.length === query.length && vals.every((v, i) => v === String(query[i]));
      }
      return String(rec[keyPath as string]) === String(query);
    };
    const spec = INDEXED_DB_SCHEMA_DEFS[storeName as keyof typeof INDEXED_DB_SCHEMA_DEFS];
    return {
      get: (key: IDBValidKey) => makeReq(() => store.rows.get(String(key))),
      getAll: () => makeReq(() => Array.from(store.rows.values())),
      put: (value: unknown) =>
        makeReq(
          () => getKey(value),
          () => {
            store.rows.set(getKey(value), structuredClone(value));
            onDone();
          },
        ),
      add: (value: unknown) =>
        makeReq(
          () => getKey(value),
          () => {
            const k = getKey(value);
            if (store.rows.has(k)) throw new Error("Duplicate key");
            store.rows.set(k, structuredClone(value));
            onDone();
          },
        ),
      delete: (key: IDBValidKey) =>
        makeReq(
          () => undefined,
          () => {
            store.rows.delete(String(key));
            onDone();
          },
        ),
      index: (idxName: string) => {
        const idxSpec = spec.indexes.find((i) => i.name === idxName);
        if (!idxSpec) throw new Error(`Missing index ${idxName}`);
        return {
          getAll: (query: IDBValidKey) =>
            makeReq(() => Array.from(store.rows.values()).filter((r) => matchKey(r, idxSpec.keyPath, query))),
        };
      },
    };
  };

  const dbObj = {
    name: INDEXED_DB_NAME,
    version: 1,
    objectStoreNames: { contains: (name: string) => stores.has(name) },
    createObjectStore: (name: string, opts?: IDBObjectStoreParameters) => {
      const keyPath = typeof opts?.keyPath === "string" ? opts.keyPath : "id";
      stores.set(name, { keyPath, rows: new Map() });
      createdIndexes.set(name, []);
      return {
        createIndex: (idxName: string) => {
          createdIndexes.get(name)?.push(idxName);
          return {} as IDBIndex;
        },
      } as unknown as IDBObjectStore;
    },
    transaction: () => {
      let pending = false;
      const tx: {
        error: DOMException | null;
        oncomplete: (() => void) | null;
        onerror: (() => void) | null;
        onabort: (() => void) | null;
        objectStore: (name: string) => IDBObjectStore;
      } = {
        error: null,
        oncomplete: null,
        onerror: null,
        onabort: null,
        objectStore: (name: string) =>
          makeStoreHandle(name, () => {
            if (!pending) {
              pending = true;
              queueMicrotask(() => tx.oncomplete?.());
            }
          }) as unknown as IDBObjectStore,
      };
      return tx as unknown as IDBTransaction;
    },
    close: () => undefined,
  } as unknown as IDBDatabase;

  const factory = {
    open: () => {
      const req: {
        result: IDBDatabase;
        error: DOMException | null;
        onupgradeneeded: (() => void) | null;
        onsuccess: (() => void) | null;
        onerror: (() => void) | null;
      } = { result: dbObj, error: null, onupgradeneeded: null, onsuccess: null, onerror: null };
      queueMicrotask(() => {
        if (stores.size === 0) req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  return { factory, createdIndexes };
}

describe("localPrefs", () => {
  it("defaults clinic letterhead to logo.svg and validates custom emblem safely", () => {
    const storage = createMemoryStorage();
    const initial = getClinicLetterhead(storage);
    expect(initial.logoPath).toBe("/logo.svg");
    expect(initial.emblem).toBe("om");

    const saved = saveClinicLetterhead(
      {
        clinicName: "Sri Guru Jyotish",
        titleQualifications: "PhD, Jyotish Visharad",
        phoneWhatsapp: "+91 98765 00000",
        addressCity: "Bengaluru",
        emblem: "custom",
        customEmblemDataUrl: "javascript:alert(1)",
      },
      storage,
    );
    expect(saved.customEmblemDataUrl).toBeUndefined();
    expect(resolveEmblemSrc(saved)).toBe("/logo.svg");

    const validDataUrl = "data:image/png;base64,iVBORw0KGgo=";
    const withLogo = saveClinicLetterhead({ ...saved, customEmblemDataUrl: validDataUrl }, storage);
    expect(resolveEmblemSrc(withLogo)).toBe(validDataUrl);
  });

  it("reads legacy ClinicLetterhead keys cleanly", () => {
    const storage = createMemoryStorage();
    storage.setItem(
      LOCAL_STORAGE_KEYS.clinicLetterhead,
      JSON.stringify({
        clinicName: "Legacy Clinic",
        practitionerName: "Pt. Sharma",
        phone: "9900112233",
        addressLine: "Mysuru",
        logoPath: "/logo.svg",
        updatedAtIso: "2026-01-01T00:00:00.000Z",
      }),
    );
    const parsed = getClinicLetterhead(storage);
    expect(parsed.clinicName).toBe("Legacy Clinic");
    expect(parsed.titleQualifications).toBe("Pt. Sharma");
    expect(parsed.phoneWhatsapp).toBe("9900112233");
    expect(parsed.addressCity).toBe("Mysuru");
  });

  it("validates language and reduced-motion preferences", () => {
    const storage = createMemoryStorage();
    expect(getActiveLanguage(storage)).toBe("en");
    expect(saveActiveLanguage("kn", storage)).toBe(true);
    expect(getActiveLanguage(storage)).toBe("kn");
    storage.setItem(LOCAL_STORAGE_KEYS.activeLang, JSON.stringify("fr"));
    expect(getActiveLanguage(storage)).toBe("en");

    expect(saveReduceMotionPreference("reduce", storage)).toBe(true);
    expect(getReduceMotionPreference(storage)).toBe("reduce");
  });

  it("masks BYOK keys, supports opt-in non-persistence, and clears cleanly", () => {
    expect(maskApiKey("sk-1234567890abcd")).toBe("••••abcd");
    expect(maskApiKey("98761234")).toBe("••••1234");
    expect(maskApiKey("1234")).toBe("••••");
    expect(maskApiKey("   ")).toBe("");

    const storage = createMemoryStorage();
    saveByokConfig(
      {
        enabled: true,
        providerLabel: "OpenAI",
        modelId: "gpt-4o-mini",
        baseUrl: "http://insecure.example.com",
        apiKey: "sk-live-secret-1234",
        persistLocally: true,
      },
      storage,
    );
    const masked = getMaskedByokConfig(storage);
    expect(masked.keyHint).toBe("••••1234");
    expect(masked.hasKey).toBe(true);
    expect(masked.baseUrl).toBeUndefined();
    expect("apiKey" in masked).toBe(false);

    saveByokConfig(
      {
        enabled: true,
        apiKey: "sk-ephemeral-9999",
        persistLocally: false,
      },
      storage,
    );
    const rawStored = storage.getItem(LOCAL_STORAGE_KEYS.byokConfig) ?? "";
    expect(rawStored).not.toContain("sk-ephemeral-9999");
    expect(getMaskedByokConfig(storage).keyHint).toBe("••••9999");

    clearByokConfig(storage);
    expect(getMaskedByokConfig(storage).enabled).toBe(false);
    expect(getMaskedByokConfig(storage).hasKey).toBe(false);
  });

  it("hydrates magic setup links and strips query params via history.replaceState", () => {
    const storage = createMemoryStorage();
    const url = buildMagicSetupUrl("https://tarayantra.local/app", {
      clinic: "Om Jyotish",
      title: "Acharya",
      phone: "+91 98765 43210",
      city: "Udupi",
      lang: "kn",
    });
    expect(url).toContain("clinic=Om+Jyotish");
    expect(url).toContain("lang=kn");

    const parsedUrl = new URL(url);
    parsedUrl.searchParams.set("view", "kundli");
    parsedUrl.hash = "#top";
    const loc: LocationLike = {
      href: parsedUrl.href,
      pathname: parsedUrl.pathname,
      search: parsedUrl.search,
      hash: parsedUrl.hash,
    };
    const replaceState = vi.fn();
    const history: HistoryLike = { replaceState };

    const result = parseAndHydrateMagicLink(loc, history, storage);
    expect(result.hydrated).toBe(true);
    expect(result.updatedLetterhead).toBe(true);
    expect(result.updatedLang).toBe(true);
    expect(getClinicLetterhead(storage).clinicName).toBe("Om Jyotish");
    expect(getClinicLetterhead(storage).addressCity).toBe("Udupi");
    expect(getActiveLanguage(storage)).toBe("kn");
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(replaceState).toHaveBeenCalledWith(null, "", "/app?view=kundli#top");
  });

  it("purges only PII localStorage keys and tolerates storage errors", () => {
    const storage = createMemoryStorage();
    saveClinicLetterhead(
      { clinicName: "A", titleQualifications: "B", phoneWhatsapp: "1", addressCity: "C", emblem: "om" },
      storage,
    );
    saveByokConfig({ enabled: true, apiKey: "sk-test-1234", persistLocally: true }, storage);
    saveActiveLanguage("hi", storage);
    saveReduceMotionPreference("reduce", storage);
    purgeLocalPiiPrefs(storage);
    expect(storage.getItem(LOCAL_STORAGE_KEYS.clinicLetterhead)).toBeNull();
    expect(storage.getItem(LOCAL_STORAGE_KEYS.byokConfig)).toBeNull();
    expect(getActiveLanguage(storage)).toBe("hi");
    expect(getReduceMotionPreference(storage)).toBe("reduce");

    const broken: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(getActiveLanguage(broken)).toBe("en");
    expect(saveActiveLanguage("kn", broken)).toBe(false);
  });
});

describe("vaultDb", () => {
  it("normalizes name/phone and detects duplicates on Name+DOB or phone", () => {
    expect(normalizeName("  Ravi   Kumar ")).toBe("ravi kumar");
    expect(normalizePhone("+91 (98765)-43210")).toBe("919876543210");
    expect(normalizePhone("123")).toBe("");

    const existing = [
      makeClient({ clientId: "c-1", displayName: "Ravi Kumar", birthDateIso: "1992-08-14", phone: "+91 98765 43210" }),
      makeClient({ clientId: "c-2", displayName: "Sita Devi", birthDateIso: "1995-03-02", phone: "+91 90000 11111" }),
    ];

    const byNameDob = findDuplicateClients(
      makeClient({ clientId: "c-new", displayName: "  ravi   kumar ", birthDateIso: "1992-08-14", phone: "8888888888" }),
      existing,
    );
    expect(byNameDob).toHaveLength(1);
    expect(byNameDob[0]?.reason).toBe("name_and_dob");

    const byPhone = findDuplicateClients(
      makeClient({ clientId: "c-new", displayName: "Different Name", birthDateIso: "2000-01-01", phone: "919000011111" }),
      existing,
    );
    expect(byPhone).toHaveLength(1);
    expect(byPhone[0]?.client.clientId).toBe("c-2");
    expect(byPhone[0]?.reason).toBe("phone");

    const both = findDuplicateClients(
      makeClient({ clientId: "c-new", displayName: "Ravi Kumar", birthDateIso: "1992-08-14", phone: "+91-9876543210" }),
      existing,
    );
    expect(both[0]?.reason).toBe("both");

    expect(findDuplicateClients(existing[0]!, existing)).toHaveLength(0);
  });

  it("strictly enforces the 8-value ImmediateRelation cap and rejects self-links", () => {
    for (const rel of ["Father", "Mother", "Son", "Daughter", "Wife", "Husband", "Sister", "Brother"]) {
      expect(isImmediateRelation(rel)).toBe(true);
    }
    for (const bad of ["Uncle", "Friend", "", null]) {
      expect(isImmediateRelation(bad)).toBe(false);
    }

    const badRel = validateFamilyLink({
      edgeId: "e-1",
      fromId: "c-1",
      toId: "c-2",
      relation: "Uncle",
      createdAtIso: "2026-01-01T00:00:00.000Z",
      updatedAtIso: "2026-01-01T00:00:00.000Z",
    });
    expect(badRel.ok).toBe(false);

    const selfLink = validateFamilyLink({
      edgeId: "e-2",
      fromId: "c-1",
      toId: "c-1",
      relation: "Father",
      createdAtIso: "2026-01-01T00:00:00.000Z",
      updatedAtIso: "2026-01-01T00:00:00.000Z",
    });
    expect(selfLink.ok).toBe(false);
  });

  it("supports IndexedDB vault open, duplicate resolution, immutable snapshots, backup, and cascade delete", async () => {
    const { factory, createdIndexes } = createFakeIdb();
    const opened = await openVaultDb(factory);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    const db = opened.value;

    expect(createdIndexes.get(INDEXED_DB_STORES.clients)).toEqual(["byDisplayName", "byBirthDateIso", "byUpdatedAtIso"]);
    expect(createdIndexes.get(INDEXED_DB_STORES.familyLinks)).toContain("byFromToRelation");

    const first = await saveClientWithResolution(db, makeClient({ clientId: "c-1" }), { mode: "check" });
    expect(first.ok && first.value.status === "saved").toBe(true);

    const dup = await saveClientWithResolution(db, makeClient({ clientId: "c-2", displayName: "ravi kumar" }), {
      mode: "check",
    });
    expect(dup.ok && dup.value.status === "duplicates_found").toBe(true);

    const merged = await saveClientWithResolution(
      db,
      makeClient({ clientId: "c-2", placeLabel: "Mysuru", updatedAtIso: "2026-02-01T00:00:00.000Z" }),
      { mode: "update_existing", targetClientId: "c-1" },
    );
    expect(merged.ok && merged.value.status === "saved" && merged.value.client.placeLabel === "Mysuru").toBe(true);

    const asNew = await saveClientWithResolution(db, makeClient({ clientId: "c-3", displayName: "Sita", birthDateIso: "1994-05-05", phone: "+91 80000 00000" }), {
      mode: "save_as_new",
    });
    expect(asNew.ok && asNew.value.status === "saved").toBe(true);

    const linkRes = await putFamilyLink(db, {
      edgeId: "e-1",
      fromId: "c-1",
      toId: "c-3",
      relation: "Wife",
      createdAtIso: "2026-01-01T00:00:00.000Z",
      updatedAtIso: "2026-01-01T00:00:00.000Z",
    });
    expect(linkRes.ok).toBe(true);

    const chart = makeMinimalChart("ch-1", "c-1");
    const snap = {
      snapshotId: "s-1",
      clientId: "c-1",
      chartId: "ch-1",
      createdAtIso: "2026-01-01T00:00:00.000Z",
      language: "en" as const,
      badge: chart.badge,
      chart,
      familyEdges: [],
      schemaVersion: 1 as const,
    };
    expect((await addConsultationSnapshot(db, snap)).ok).toBe(true);
    expect((await addConsultationSnapshot(db, snap)).ok).toBe(false);

    const noteRes = await putRemedyNote(db, {
      noteId: "n-1",
      clientId: "c-1",
      snapshotId: "s-1",
      graha: "Jupiter",
      guardrailClass: "FunctionalBenefic",
      noteText: "Thursday charity",
      createdAtIso: "2026-01-01T00:00:00.000Z",
      updatedAtIso: "2026-01-01T00:00:00.000Z",
    });
    expect(noteRes.ok).toBe(true);
    expect(
      (
        await putRemedyNote(db, {
          noteId: "n-bad",
          clientId: "c-1",
          graha: "Pluto" as GrahaId,
          guardrailClass: "FunctionalBenefic",
          noteText: "Invalid",
          createdAtIso: "2026-01-01T00:00:00.000Z",
          updatedAtIso: "2026-01-01T00:00:00.000Z",
        })
      ).ok,
    ).toBe(false);

    const exported = await exportVaultBackup(db);
    expect(exported.ok).toBe(true);
    if (!exported.ok) return;
    expect(validateVaultBackup(exported.value).ok).toBe(true);
    expect(JSON.stringify(exported.value)).not.toContain("byokConfig");

    const del = await deleteClientCascade(db, "c-1");
    expect(del.ok).toBe(true);

    const fresh = createFakeIdb();
    const reopened = await openVaultDb(fresh.factory);
    expect(reopened.ok).toBe(true);
    if (!reopened.ok) return;
    const restored = await importVaultBackup(reopened.value, exported.value);
    expect(restored.ok).toBe(true);
  });
});

describe("fileExplorer", () => {
  it("sanitizes filenames safely and blocks traversal or reserved device names", () => {
    expect(sanitizeFileName("Ravi Kumar", "1992-08-14")).toBe("ravi-kumar_1992-08-14.tarayantra.json");
    expect(sanitizeFileName("../../etc/passwd")).toBe("etc-passwd.tarayantra.json");
    expect(sanitizeFileName("CON", "2000-01-01")).toBe("client-con_2000-01-01.tarayantra.json");
    expect(sanitizeFileName("   ", "bad-date")).toBe("client.tarayantra.json");
  });

  it("validates backup and single-file JSON payloads and rejects malformed/oversized inputs", () => {
    const validSingle = JSON.stringify({
      schema: "tara-yantra-file",
      schemaVersion: 1,
      exportedAtIso: "2026-01-01T00:00:00.000Z",
      client: makeClient(),
    });
    const parsedOk = parseAndValidateJsonFile(validSingle, validSingle.length);
    expect(parsedOk.ok).toBe(true);

    expect(parseAndValidateJsonFile("{bad json", 9).ok).toBe(false);
    expect(parseAndValidateJsonFile(validSingle, MAX_IMPORT_BYTES + 1).ok).toBe(false);
    expect(parseAndValidateJsonFile(JSON.stringify({ schema: "unknown" }), 20).ok).toBe(false);
    expect(
      parseAndValidateJsonFile('{"__proto__":{"polluted":true},"schema":"tara-yantra-file"}', 64).ok,
    ).toBe(false);
  });

  it("detects File System Access support and verifies/requests handle permissions", async () => {
    expect(detectFileSystemSupport({}).supportsFileSystemAccess).toBe(false);
    const fullWin: FileSystemWindowLike = {
      showDirectoryPicker: vi.fn(),
      showOpenFilePicker: vi.fn(),
      showSaveFilePicker: vi.fn(),
    };
    expect(detectFileSystemSupport(fullWin).supportsFileSystemAccess).toBe(true);

    const grantedHandle = {
      kind: "directory" as const,
      name: "Vault",
      queryPermission: vi.fn(async () => "granted" as const),
      requestPermission: vi.fn(async () => "granted" as const),
    };
    expect((await ensureHandlePermission(grantedHandle, "readwrite")).ok).toBe(true);
    expect(grantedHandle.requestPermission).not.toHaveBeenCalled();

    const deniedHandle = {
      kind: "directory" as const,
      name: "Vault",
      queryPermission: vi.fn(async () => "prompt" as const),
      requestPermission: vi.fn(async () => "denied" as const),
    };
    const denied = await ensureHandlePermission(deniedHandle, "readwrite");
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.error.code).toBe("PermissionDenied");
  });

  it("closes writable streams even when write throws", async () => {
    const close = vi.fn(async () => undefined);
    const write = vi.fn(async () => {
      throw new Error("disk full");
    });
    const fileHandle: FileSystemFileHandleLike = {
      kind: "file",
      name: "test.tarayantra.json",
      getFile: async () => new File(["{}"], "test.tarayantra.json"),
      createWritable: async () => ({ write, close }),
    };
    const dirHandle: FileSystemDirectoryHandleLike = {
      kind: "directory",
      name: "Vault",
      queryPermission: async () => "granted",
      requestPermission: async () => "granted",
      getFileHandle: async () => fileHandle,
    };
    const res = await saveJsonWithPicker(
      { schema: "tara-yantra-file", schemaVersion: 1, exportedAtIso: "2026-01-01T00:00:00.000Z", client: makeClient() },
      "Ravi Kumar",
      undefined,
      dirHandle,
    );
    expect(res.ok).toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("falls back to Blob download and file input when File System Access APIs are absent", async () => {
    const click = vi.fn();
    const remove = vi.fn();
    const anchor = { href: "", download: "", click, remove };
    const revokeObjectURL = vi.fn();
    const createObjectURL = vi.fn(() => "blob:mock-url");
    const doc = {
      createElement: vi.fn(() => anchor),
      body: { appendChild: vi.fn() },
    };

    const payload = {
      schema: "tara-yantra-file" as const,
      schemaVersion: 1 as const,
      exportedAtIso: "2026-01-01T00:00:00.000Z",
      client: makeClient(),
    };
    const saveRes = await saveTaraYantraJson(payload, "Ravi Kumar", "1992-08-14", {
      win: {},
      doc,
      urlApi: { createObjectURL, revokeObjectURL },
    });
    expect(saveRes.ok).toBe(true);
    if (saveRes.ok) expect(saveRes.value.fileName).toBe("ravi-kumar_1992-08-14.tarayantra.json");
    expect(click).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");

    const fileContent = JSON.stringify(payload);
    let changeHandler: (() => void) | null = null;
    const input = {
      type: "",
      accept: "",
      files: [{ name: "ravi.json", size: fileContent.length, text: async () => fileContent }],
      addEventListener: (ev: string, fn: () => void) => {
        if (ev === "change") changeHandler = fn;
      },
      remove: vi.fn(),
      click: () => {
        changeHandler?.();
      },
    };
    const openDoc = {
      createElement: vi.fn(() => input),
      body: { appendChild: vi.fn() },
    };
    const openRes = await openTaraYantraJson({}, openDoc);
    expect(openRes.ok).toBe(true);
    expect(input.accept).toContain(".json");
    expect(input.remove).toHaveBeenCalledTimes(1);
  });
});
