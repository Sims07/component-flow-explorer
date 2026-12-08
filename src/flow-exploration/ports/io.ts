import type { Dataset } from "../domain/flow-import";

export interface ImportResult {
  readonly dataset: Dataset;
  readonly label: string;
}

export interface FileImporter {
  read(name: string, bytes: ArrayBuffer): Promise<ImportResult>;
}

export interface LastImportStore {
  load(): Promise<ImportResult | null>;
  save(imported: ImportResult): Promise<void>;
  clear(): Promise<void>;
}
