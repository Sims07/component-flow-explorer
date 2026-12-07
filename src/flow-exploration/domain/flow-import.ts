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
    const get = (column: number) => values[column] ?? "";
    const caller = { name: get(COLUMN.caller), technicalName: get(COLUMN.callerTech) };
    const callee = { name: get(COLUMN.callee), technicalName: get(COLUMN.calleeTech) };
    if (!(caller.name.trim() || caller.technicalName.trim()) || !(callee.name.trim() || callee.technicalName.trim())) {
      skipped++;
      continue;
    }
    inputs.push({ id: row.id, name: get(COLUMN.name), caller, callee, exchange: get(COLUMN.exchange) });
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
