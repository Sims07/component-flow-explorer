import { headerKey } from "./flow-import";

export interface LineageRow {
  readonly ssaId: string;
  readonly ssaName: string;
  readonly patrimoine: string;
  readonly coName: string;
  readonly clId: string;
  readonly clName: string;
  readonly clState: string;
  readonly deprecated: boolean;
  readonly moduleId: string;
  readonly moduleName: string;
  readonly moduleState: string;
  readonly moduleNature: string;
  readonly deploymentLabel: string;
  readonly definition: string;
  readonly filiere: string;
  readonly manufacturer: string;
}

export interface LineageDataset {
  readonly rows: readonly LineageRow[];
  readonly skipped: number;
}

const fields = {
  moduleName: "Module de Diffusion",
  deploymentLabel: "Label(Date Mep)",
  moduleState: "Etat Module",
  moduleNature: "Nature du Module",
  clName: "Composant Logiciel",
  clState: "Etat CL",
  deprecated: "Deprecated",
  coName: "Nom court CO-- ou SSA--",
  ssaName: "Nom SSA--",
  definition: "Définition SSA--",
  patrimoine: "Nom Patrimoine",
  filiere: "Type de Filière",
  manufacturer: "Fabricant",
} as const;

type Field = keyof typeof fields;
type RawRow = Record<Field, string>;
type Columns = Partial<Record<Field, number>>;
const headers = new Map(Object.entries(fields).map(([field, header]) => [headerKey(header), field as Field]));

function findHeader(matrix: readonly (readonly unknown[])[]) {
  let found: { index: number; columns: Columns } | undefined;
  for (const [index, row] of matrix.slice(0, 30).entries()) {
    const columns: Columns = {};
    let duplicate = false;
    for (const [position, cell] of row.entries()) {
      if (typeof cell !== "string") continue;
      const field = headers.get(headerKey(cell));
      if (!field) continue;
      if (columns[field] !== undefined) duplicate = true;
      else columns[field] = position;
    }
    if (columns.ssaName === undefined || columns.clName === undefined) continue;
    if (duplicate) throw new Error("Plusieurs colonnes du référentiel portent le même nom.");
    if (found) throw new Error("Plusieurs lignes d’en-têtes du référentiel sont possibles.");
    found = { index, columns };
  }
  return found;
}

export function findLineageHeader(matrix: readonly (readonly unknown[])[]): number | null {
  return findHeader(matrix)?.index ?? null;
}

function readCell(cell: unknown): string {
  if (typeof cell === "string" || typeof cell === "boolean" || typeof cell === "number") return String(cell).trim();
  return cell instanceof Date && Number.isFinite(cell.getTime()) ? cell.toISOString() : "";
}

export function lineageNameKey(name: string): string {
  return name.trim().replace(/\s+/gu, " ").normalize("NFC").toLowerCase();
}

const ssaPrefix = /^\s*ssa\s*[-–—]{2}\s*/iu;
const coPrefix = /^\s*co\s*[-–—]{2}\s*/iu;

export function ssaNameKey(name: string): string {
  return lineageNameKey(name.replace(ssaPrefix, ""));
}

export function lineageCoKey(name: string): string {
  return ssaPrefix.test(name) ? "" : lineageNameKey(name.replace(coPrefix, ""));
}

function labelKey(parts: readonly string[]): string {
  return JSON.stringify(parts);
}

function deprecated(value: string): boolean {
  const flag = headerKey(value);
  return ["true", "1", "oui", "yes", "vrai", "o", "y", "x", "deprecated", "deprecie", "obsolete"].includes(flag);
}

/** Each retained row asserts a relationship. Imported IDs and codes are not read. */
export function importLineageMatrix(matrix: readonly (readonly unknown[])[]): LineageDataset {
  const header = findHeader(matrix);
  if (!header) throw new Error("En-têtes du référentiel introuvables : Nom SSA-- et Composant Logiciel sont requis.");
  const { index, columns } = header;
  const rows: LineageRow[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (let i = index + 1; i < matrix.length; i++) {
    const cells = matrix[i] ?? [];
    const row = {} as RawRow;
    for (const key of Object.keys(fields) as Field[]) row[key] = readCell(cells[columns[key] ?? -1]);
    if (!Object.values(row).some(Boolean)) continue;
    const ssa = ssaNameKey(row.ssaName);
    const cl = lineageNameKey(row.clName);
    if (!ssa || !cl) {
      skipped++;
      continue;
    }
    const module = lineageNameKey(row.moduleName);
    const parsed: LineageRow = {
      ...row,
      coName: lineageCoKey(row.coName) ? row.coName : "",
      ssaId: labelKey([ssa, lineageNameKey(row.patrimoine)]),
      clId: cl,
      moduleId: module ? labelKey([module, lineageNameKey(row.moduleNature)]) : "",
      deprecated: deprecated(row.deprecated),
    };
    const key = JSON.stringify(parsed);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(parsed);
  }
  if (!rows.length) throw new Error("Aucun lien SSA–CL exploitable dans le référentiel.");
  return { rows, skipped };
}

export function resolveLineageSsa(
  dataset: LineageDataset,
  query: { name: string; patrimoine?: string },
): { status: "matched"; id: string } | { status: "ambiguous" | "unmatched" } {
  const name = ssaNameKey(query.name);
  const patrimoine = lineageNameKey(query.patrimoine ?? "");
  const matches = new Set<string>();
  const scoped = new Set<string>();
  for (const row of dataset.rows) {
    if (!name || ssaNameKey(row.ssaName) !== name) continue;
    matches.add(row.ssaId);
    if (patrimoine && lineageNameKey(row.patrimoine) === patrimoine) scoped.add(row.ssaId);
  }
  const candidates = matches.size > 1 && scoped.size ? scoped : matches;
  if (candidates.size > 1) return { status: "ambiguous" };
  const id = [...candidates][0];
  return id ? { status: "matched", id } : { status: "unmatched" };
}

export function resolveLineageComponent(dataset: LineageDataset, name: string) {
  const clKey = lineageNameKey(name);
  const coKey = lineageCoKey(name);
  const ssaIds = new Set<string>();
  let clId: string | undefined;
  for (const row of dataset.rows) {
    if (clKey && row.clId === clKey) clId = row.clId;
    if (coKey && lineageCoKey(row.coName) === coKey) ssaIds.add(row.ssaId);
  }
  return { clId, coKey, ssaIds: [...ssaIds] };
}
