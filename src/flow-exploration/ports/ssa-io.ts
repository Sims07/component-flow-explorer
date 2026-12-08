import type { SsaDataset } from "../domain/ssa-import";

export interface SsaImportResult {
  readonly label: string;
  readonly dataset: SsaDataset;
}

export interface SsaFileImporter {
  read(name: string, bytes: ArrayBuffer): Promise<SsaImportResult>;
}

export interface LastSsaImportStore {
  load(): Promise<SsaImportResult | null>;
  save(imported: SsaImportResult): Promise<void>;
  clear(): Promise<void>;
}
