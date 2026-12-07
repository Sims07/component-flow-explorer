import type { Dataset } from "../domain/opex";

export interface ImportResult {
  readonly dataset: Dataset;
  readonly label: string;
}

export interface FileImporter {
  read(name: string, bytes: ArrayBuffer): Promise<ImportResult>;
}
