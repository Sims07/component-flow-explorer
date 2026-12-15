import type { LineageDataset } from "../domain/lineage";

export interface LineageImportSnapshot {
  readonly dataset: LineageDataset;
  readonly label: string;
}

export interface LineageFileImporter {
  read(buffer: ArrayBuffer, name: string): Promise<LineageImportSnapshot & { matrix: readonly (readonly unknown[])[] }>;
}

export interface LastLineageImportStore {
  load(): Promise<LineageImportSnapshot | null>;
  save(label: string, matrix: readonly (readonly unknown[])[]): Promise<void>;
  clear(): Promise<void>;
}
