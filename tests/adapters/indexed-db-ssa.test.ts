import { describe, expect, it } from "vitest";
import {
  createIndexedDbLastSsaImport,
  LAST_SSA_IMPORT_DB,
} from "../../src/flow-exploration/adapters/indexed-db-last-ssa-import";
import { LAST_IMPORT_DB } from "../../src/flow-exploration/adapters/indexed-db-last-import";
import { normalizeSsaUrl } from "../../src/flow-exploration/adapters/ssa-file-importer";
import { importSsaMatrix, SSA_HEADERS } from "../../src/flow-exploration/domain/ssa-import";

const imported = {
  label: "exemple-fictif.csv",
  dataset: importSsaMatrix(
    [SSA_HEADERS, ["Flux", "Actif", "Système source", "0001", "", "", "Système cible", "0002", "", ""]],
    normalizeSsaUrl,
  ),
};

type Listener = () => void;

function localStorageDouble() {
  const values = new Map<string, unknown>([[LAST_IMPORT_DB, { technical: "inchangé" }]]);
  const opened = new Set<string>();
  const fault: { open?: "blocked" | "error"; abort?: boolean } = {};
  const request = (name: string) => {
    const transaction = () => {
      const current: { oncomplete?: Listener; onabort?: Listener; objectStore(): unknown } = {
        objectStore: () => ({
          get: () => operation(() => structuredClone(values.get(name))),
          put: (record: unknown) => operation(() => values.set(name, structuredClone(record))),
          delete: () => operation(() => values.delete(name)),
        }),
      };
      function operation(action: () => unknown) {
        const response: { result?: unknown } = {};
        queueMicrotask(() => {
          if (fault.abort) {
            current.onabort?.();
            return;
          }
          response.result = action();
          current.oncomplete?.();
        });
        return response;
      }
      return current;
    };
    const open: {
      result: unknown;
      onsuccess?: Listener;
      onupgradeneeded?: Listener;
      onerror?: Listener;
      onblocked?: Listener;
    } = {
      result: { transaction, createObjectStore: () => opened.add(name), close: () => undefined },
    };
    queueMicrotask(() => {
      if (fault.open === "blocked") return open.onblocked?.();
      if (fault.open === "error") return open.onerror?.();
      if (!opened.has(name)) open.onupgradeneeded?.();
      open.onsuccess?.();
    });
    return open;
  };
  return { values, fault, store: createIndexedDbLastSsaImport(() => ({ open: request }) as unknown as IDBFactory) };
}

describe("last SSA import persistence", () => {
  it("uses a separate database, writes one record, returns decoded data, replaces and clears only SSA", async () => {
    const { values, store } = localStorageDouble();
    expect(await store.load()).toBeNull();
    await store.save(imported);
    expect(await store.load()).toEqual(imported);
    expect(values.get(LAST_SSA_IMPORT_DB)).toMatchObject({ version: 1, label: imported.label });
    const updated = { ...imported, label: "remplacement.csv" };
    await store.save(updated);
    expect(await store.load()).toEqual(updated);
    await store.clear();
    expect(await store.load()).toBeNull();
    expect(values.get(LAST_IMPORT_DB)).toEqual({ technical: "inchangé" });
  });

  it("does not replace a prior snapshot when the write aborts or has invalid data", async () => {
    const { fault, store } = localStorageDouble();
    await store.save(imported);
    fault.abort = true;
    await expect(store.save({ ...imported, label: "remplacement.csv" })).rejects.toThrow(/interrompue/);
    fault.abort = false;
    await expect(store.save({ ...imported, label: "x".repeat(1024) })).rejects.toThrow(/invalide ou trop volumineux/);
    expect(await store.load()).toEqual(imported);
  });

  it("reports blocked, disabled and incompatible storage without silently removing it", async () => {
    const { values, fault, store } = localStorageDouble();
    fault.open = "blocked";
    await expect(store.load()).rejects.toThrow(/occupé/);
    fault.open = "error";
    await expect(store.load()).rejects.toThrow(/indisponible/);
    delete fault.open;
    values.set(LAST_SSA_IMPORT_DB, { version: 2, label: imported.label, dataset: null });
    await expect(store.load()).rejects.toThrow(/mémorisé invalide/);
    expect(values.has(LAST_SSA_IMPORT_DB)).toBe(true);
    await store.clear();
    expect(await store.load()).toBeNull();
  });
});
