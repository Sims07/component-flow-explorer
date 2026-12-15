import { importLineageMatrix } from "../domain/lineage";

export const LAST_LINEAGE_IMPORT_DB = "sims07.component-flow-explorer.last-lineage-import";
const STORE = "imports";
const LAST = "last";

function boundedMatrix(value: unknown): value is readonly (readonly unknown[])[] {
  if (!Array.isArray(value) || !value.length || value.length > 100_000) return false;
  let size = 0;
  for (const row of value) {
    if (!Array.isArray(row) || row.length > 256) return false;
    size += row.length * 8;
    for (const cell of row) {
      if (typeof cell === "string") size += cell.length * 2;
      else if (
        cell !== null &&
        cell !== undefined &&
        typeof cell !== "boolean" &&
        !(typeof cell === "number" && Number.isFinite(cell)) &&
        !(cell instanceof Date && Number.isFinite(cell.getTime()))
      )
        return false;
      if (size > 40_000_000) return false;
    }
  }
  return true;
}

export function createIndexedDbLastLineageImport(factory: () => IDBFactory) {
  function open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = factory().open(LAST_LINEAGE_IMPORT_DB, 1);
      let blocked = false;
      request.onblocked = () => {
        blocked = true;
        reject(new Error("Stockage local occupé."));
      };
      request.onupgradeneeded = () => {
        if (blocked) request.transaction?.abort();
        else request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => database.close();
        if (blocked) database.close();
        else resolve(database);
      };
      request.onerror = () => reject(new Error("Stockage local indisponible."));
    });
  }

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
      if (
        !record ||
        typeof record !== "object" ||
        !("version" in record) ||
        record.version !== 1 ||
        !("label" in record) ||
        typeof record.label !== "string" ||
        record.label.length >= 1024 ||
        !("matrix" in record) ||
        !boundedMatrix(record.matrix)
      )
        throw new Error("Référentiel mémorisé invalide.");
      return { label: record.label, dataset: importLineageMatrix(record.matrix) };
    },
    async save(label: string, matrix: readonly (readonly unknown[])[]) {
      if (label.length >= 1024 || !boundedMatrix(matrix))
        throw new Error("Référentiel trop volumineux ou invalide pour être mémorisé.");
      await transact("readwrite", (data) => data.put({ version: 1, label, matrix }, LAST));
    },
    async clear() {
      await transact("readwrite", (data) => data.delete(LAST));
    },
  };
}
