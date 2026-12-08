import { buildGraph } from "./graph";
import type { DependencyGraph, FlowInput } from "./model";

export const HEADERS = [
  "Nom",
  "Etat",
  "Type de contrat",
  "Appelant",
  "Nom technique Appelant",
  "Appelé",
  "Nom technique Appelé",
  "Protocole et nature",
  "Complément Protocole",
  "Middleware",
  "Type d'échange (A/S)",
  "Transactionnel (O/N)",
  "Contrôle d'accès",
  "Chiffrement données",
  "Signature",
  "Fréquence et Volumétrie",
  "Format",
  "Commentaire",
  "Niveau de Sécurité",
  "Volume Unitaire max des Fichiers en Mo",
  "Volume max des fichiers transférés sur 24h en Mo",
  "Nombre de fichiers Traités quotidiennement",
  "Nombre d enregistrement traités",
  "Taille Unitaire des messages en Ko",
  "CF Référencé",
] as const;

export const COLUMN = {
  name: 0,
  state: 1,
  contract: 2,
  caller: 3,
  callerTech: 4,
  callee: 5,
  calleeTech: 6,
  protocol: 7,
  complement: 8,
  middleware: 9,
  exchange: 10,
  transaction: 11,
  access: 12,
  encryption: 13,
  signature: 14,
  frequency: 15,
  format: 16,
  comment: 17,
  security: 18,
  unit: 19,
  daily: 20,
  files: 21,
  records: 22,
  message: 23,
  cf: 24,
} as const;

export interface ImportedRow {
  readonly id: string;
  readonly values: readonly string[];
}

export interface Dataset {
  readonly graph: DependencyGraph;
  readonly rows: readonly ImportedRow[];
  readonly matched: number;
  readonly skipped: number;
  readonly missing: readonly string[];
}

export function headerKey(value: string): string {
  return value
    .replaceAll("Ã©", "é")
    .replaceAll("Ã¨", "è")
    .replaceAll("Ãª", "ê")
    .replaceAll("Ã´", "ô")
    .replaceAll("Ã‰", "É")
    .replaceAll("Ã ", "à")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const keys = HEADERS.map(headerKey);

export function findHeader(matrix: readonly (readonly string[])[]) {
  let index = -1;
  let matched = 0;
  let columns: number[] = [];
  for (const [i, row] of matrix.slice(0, 30).entries()) {
    const normalized = row.map(headerKey);
    const candidate = keys.map((key) => normalized.indexOf(key));
    const score = candidate.filter((column) => column >= 0).length;
    if (score > matched) {
      index = i;
      matched = score;
      columns = candidate;
    }
  }
  return { index, matched, columns };
}

function flowInput(row: ImportedRow): FlowInput | null {
  const get = (column: number) => getValue(row, column);
  const caller = { name: get(COLUMN.caller), technicalName: get(COLUMN.callerTech) };
  const callee = { name: get(COLUMN.callee), technicalName: get(COLUMN.calleeTech) };
  if (!(caller.name.trim() || caller.technicalName.trim()) || !(callee.name.trim() || callee.technicalName.trim()))
    return null;
  return { id: row.id, name: get(COLUMN.name), caller, callee, exchange: get(COLUMN.exchange) };
}

export function importMatrix(matrix: readonly (readonly string[])[]): Dataset {
  const { index, matched, columns } = findHeader(matrix);
  if (index < 0 || matched < 2) throw new Error("En-têtes de flux introuvables.");
  const header = matrix[index] ?? [];
  const recognized = header.map(headerKey).filter((key) => keys.includes(key));
  if (new Set(recognized).size !== recognized.length) throw new Error("Colonnes de flux dupliquées.");
  const present = (column: number) => (columns[column] ?? -1) >= 0;
  if (
    (!present(COLUMN.caller) && !present(COLUMN.callerTech)) ||
    (!present(COLUMN.callee) && !present(COLUMN.calleeTech))
  ) {
    throw new Error("Colonnes appelant ou appelé manquantes.");
  }
  const rows: ImportedRow[] = [];
  const inputs: FlowInput[] = [];
  let skipped = 0;
  for (const [i, line] of matrix.slice(index + 1).entries()) {
    if (!line.some((value) => value.trim())) continue;
    const values = columns.map((column) => line[column] ?? "");
    const row = { id: "flow-" + (i + index + 2), values };
    const input = flowInput(row);
    if (!input) {
      skipped++;
      continue;
    }
    inputs.push(input);
    rows.push(row);
  }
  if (!rows.length) throw new Error("Aucun flux exploitable.");
  return {
    graph: buildGraph(inputs),
    rows,
    matched,
    skipped,
    missing: HEADERS.filter((_, column) => !present(column)),
  };
}

const MAX_SNAPSHOT_ROWS = 1_000_000;
const MAX_SNAPSHOT_CHARACTERS = 100_000_000;

export function fitsFlowSnapshot(rows: readonly ImportedRow[]): boolean {
  if (rows.length > MAX_SNAPSHOT_ROWS) return false;
  let characters = 0;
  for (const row of rows)
    for (const value of row.values) {
      characters += value.length;
      if (characters > MAX_SNAPSHOT_CHARACTERS) return false;
    }
  return true;
}

/** Rebuild the graph without duplicating it or the original source file on disk. */
export function restoreFlowDataset(snapshot: unknown): Dataset | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const { rows, matched, skipped, missing } = snapshot as Partial<
    Record<"rows" | "matched" | "skipped" | "missing", unknown>
  >;
  const missingSet = new Set(HEADERS);
  if (
    !Array.isArray(missing) ||
    !missing.every((name) => missingSet.delete(name)) ||
    typeof matched !== "number" ||
    matched !== missingSet.size ||
    matched < 2 ||
    typeof skipped !== "number" ||
    !Number.isSafeInteger(skipped) ||
    skipped < 0 ||
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > MAX_SNAPSHOT_ROWS
  )
    return null;
  let characters = 0;
  const ids = new Set<string>();
  const normalized: ImportedRow[] = [];
  const inputs: FlowInput[] = [];
  for (const candidate of rows) {
    if (
      !candidate ||
      typeof candidate !== "object" ||
      typeof candidate.id !== "string" ||
      !/^flow-[1-9]\d{0,7}$/.test(candidate.id) ||
      ids.has(candidate.id) ||
      !Array.isArray(candidate.values) ||
      candidate.values.length !== HEADERS.length
    )
      return null;
    const values: string[] = [];
    for (const value of candidate.values) {
      if (typeof value !== "string") return null;
      characters += value.length;
      if (characters > MAX_SNAPSHOT_CHARACTERS) return null;
      values.push(value);
    }
    const row = { id: candidate.id, values };
    const input = flowInput(row);
    if (!input) return null;
    ids.add(row.id);
    inputs.push(input);
    normalized.push(row);
  }
  return { graph: buildGraph(inputs), rows: normalized, matched, skipped, missing };
}

export function getValue(row: ImportedRow, column: number): string {
  return row.values[column] ?? "";
}

export function numericValue(value: string): number | null {
  const normalized = value
    .trim()
    .replace(/[\s\u00a0\u202f]/g, "")
    .replace(",", ".");
  if (!normalized || !/^\d+(\.\d+)?$/.test(normalized)) return null;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}
