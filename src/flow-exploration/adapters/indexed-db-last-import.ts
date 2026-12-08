import { fitsFlowSnapshot, restoreFlowDataset } from "../domain/flow-import";
import type { LastImportStore } from "../ports/io";

export const LAST_IMPORT_DB = "sims07.component-flow-explorer.last-import";
const STORE = "imports";
const LAST = "last";

export function createIndexedDbLastImport(factory: () => IDBFactory): LastImportStore {
  const open = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory().open(LAST_IMPORT_DB, 1);
      let blocked = false;
      request.onblocked = () => {
        blocked = true;
        reject(new Error("Stockage local occupé."));
      };
      request.onupgradeneeded = () => {
        if (blocked) {
          request.transaction?.abort();
          return;
        }
        request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        if (blocked) database.close();
        else resolve(database);
      };
      request.onerror = () => reject(new Error("Stockage local indisponible."));
    });

  async function transact(mode: IDBTransactionMode, request: (data: IDBObjectStore) => IDBRequest): Promise<unknown> {
    const database = await open();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction(STORE, mode);
        const operation = request(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(operation.result);
        transaction.onabort = () => reject(new Error("Écriture ou lecture locale interrompue."));
      });
    } finally {
      database.close();
    }
  }

  return {
    async load() {
      const record = await transact("readonly", (data) => data.get(LAST));
      if (record === undefined) return null;
      if (!record || typeof record !== "object") throw new Error("Import mémorisé invalide.");
      const { version, label, dataset: snapshot } = record as Partial<Record<"version" | "label" | "dataset", unknown>>;
      const dataset =
        version === 1 && typeof label === "string" && label.length < 1024 ? restoreFlowDataset(snapshot) : null;
      if (!dataset || typeof label !== "string") throw new Error("Import mémorisé invalide.");
      return { label, dataset };
    },
    async save({ label, dataset: { rows, matched, skipped, missing } }) {
      if (label.length >= 1024 || !fitsFlowSnapshot(rows))
        throw new Error("Import trop volumineux pour être mémorisé.");
      await transact("readwrite", (data) =>
        data.put({ version: 1, label, dataset: { rows, matched, skipped, missing } }, LAST),
      );
    },
    async clear() {
      await transact("readwrite", (data) => data.delete(LAST));
    },
  };
}
