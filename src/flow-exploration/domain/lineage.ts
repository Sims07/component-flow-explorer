import { headerKey } from "./flow-import";

export interface LineageRow {
  readonly ssaId: string;
  readonly ssaName: string;
  readonly ssaCode: string;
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
  moduleId: "Id Hopex MD",
  clId: "Id Hopex CL",
  ssaId: "Id HOPEX SSA",
  ssaCode: "Code SSA",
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

function matchKey(name: string): string {
  return name.trim().replace(/\s+/gu, " ").normalize("NFC").toLowerCase();
}

function ssaNameKey(name: string): string {
  return matchKey(name.replace(/^\s*ssa\s*[-–—]{2}\s*/iu, ""));
}

function sourceId(source: string): string {
  return "id:" + source;
}

function fallbackId(scope: readonly string[]): string {
  return "label:" + JSON.stringify(scope);
}

function collectId(index: Map<string, Set<string>>, key: string, value: string): void {
  if (!key || !value) return;
  const ids = index.get(key) ?? new Set<string>();
  ids.add(value);
  index.set(key, ids);
}

function uniqueId(index: Map<string, Set<string>>, key: string): string {
  const values = index.get(key);
  return values?.size === 1 ? ([...values][0] ?? "") : "";
}

function ssaScope(row: RawRow): string[] {
  return [ssaNameKey(row.ssaName), matchKey(row.patrimoine)];
}

function coScope(ssaId: string, coName: string, label: string): string[] {
  return [ssaId, matchKey(coName), matchKey(label)];
}

function moduleKey(row: RawRow): string {
  return JSON.stringify([matchKey(row.moduleName), matchKey(row.moduleNature)]);
}

function deprecated(value: string): boolean {
  const flag = headerKey(value);
  return ["true", "1", "oui", "yes", "vrai", "o", "y", "x", "deprecated", "deprecie", "obsolete"].includes(flag);
}

/**
 * Each retained row is an asserted combination, not a flattened tree. A CL with
 * an explicit HOPEX identifier can appear under multiple CO/SSA without merging edges.
 */
export function importLineageMatrix(matrix: readonly (readonly unknown[])[]): LineageDataset {
  const header = findHeader(matrix);
  if (!header) throw new Error("En-têtes du référentiel introuvables : Nom SSA-- et Composant Logiciel sont requis.");
  const { index, columns } = header;
  const rawRows: RawRow[] = [];
  let skipped = 0;
  for (let i = index + 1; i < matrix.length; i++) {
    const cells = matrix[i] ?? [];
    const row = {} as RawRow;
    for (const key of Object.keys(fields) as Field[]) row[key] = readCell(cells[columns[key] ?? -1]);
    if (!Object.values(row).some(Boolean)) continue;
    if (!ssaNameKey(row.ssaName) || !row.clName) {
      skipped++;
      continue;
    }
    row.coName = /^co\s*[-–—]{2}\s*\S/iu.test(row.coName) ? row.coName : "";
    rawRows.push(row);
  }
  if (!rawRows.length) throw new Error("Aucun lien SSA–CL exploitable dans le référentiel.");

  const ssaByName = new Map<string, Set<string>>();
  const ssaByCode = new Map<string, Set<string>>();
  const codeByName = new Map<string, Set<string>>();
  const moduleByName = new Map<string, Set<string>>();
  for (const row of rawRows) {
    collectId(ssaByName, JSON.stringify(ssaScope(row)), row.ssaId);
    collectId(ssaByCode, row.ssaCode, row.ssaId);
    collectId(codeByName, JSON.stringify(ssaScope(row)), row.ssaCode);
    if (row.moduleName) collectId(moduleByName, moduleKey(row), row.moduleId);
  }
  const ssaIdFor = (row: RawRow) => {
    if (row.ssaId) return sourceId(row.ssaId);
    const scope = ssaScope(row);
    const key = JSON.stringify(scope);
    const nameCode = uniqueId(codeByName, key);
    const code = row.ssaCode || nameCode;
    const ids = [
      uniqueId(ssaByCode, code),
      !row.ssaCode || !codeByName.has(key) || row.ssaCode === nameCode ? uniqueId(ssaByName, key) : "",
    ];
    const candidates = new Set(ids.filter(Boolean));
    const id = candidates.size === 1 ? ids.find(Boolean) : undefined;
    return id ? sourceId(id) : fallbackId([...scope, code]);
  };
  const clByScope = new Map<string, Set<string>>();
  for (const row of rawRows)
    collectId(clByScope, JSON.stringify(coScope(ssaIdFor(row), row.coName, row.clName)), row.clId);

  const rows: LineageRow[] = [];
  const seen = new Set<string>();
  for (const row of rawRows) {
    const ssaId = ssaIdFor(row);
    const clScope = coScope(ssaId, row.coName, row.clName);
    const clSourceId = row.clId || uniqueId(clByScope, JSON.stringify(clScope));
    const moduleSourceId = row.moduleId || (row.moduleName ? uniqueId(moduleByName, moduleKey(row)) : "");
    const parsed: LineageRow = {
      ...row,
      ssaId,
      clId: clSourceId ? sourceId(clSourceId) : fallbackId(clScope),
      moduleId: moduleSourceId ? sourceId(moduleSourceId) : row.moduleName ? "label:" + moduleKey(row) : "",
      deprecated: deprecated(row.deprecated),
    };
    const key = JSON.stringify(parsed);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(parsed);
  }
  return { rows, skipped };
}

export function resolveLineageSsa(
  dataset: LineageDataset,
  query: { name: string; code?: string; patrimoine?: string },
): { status: "matched"; id: string } | { status: "ambiguous" | "unmatched" } {
  const queryCode = query.code?.trim();
  const codeIds = new Set<string>();
  const contradictoryIds = new Set<string>();
  const nameIds = new Set<string>();
  const name = ssaNameKey(query.name);
  const patrimoine = matchKey(query.patrimoine ?? "");
  for (const row of dataset.rows) {
    if (queryCode && row.ssaCode === queryCode) codeIds.add(row.ssaId);
    if (queryCode && row.ssaCode && row.ssaCode !== queryCode) contradictoryIds.add(row.ssaId);
    if (name && ssaNameKey(row.ssaName) === name && (!patrimoine || matchKey(row.patrimoine) === patrimoine))
      nameIds.add(row.ssaId);
  }
  const candidates = codeIds.size ? codeIds : nameIds;
  if (candidates.size > 1) return { status: "ambiguous" };
  const id = [...candidates][0];
  if (!id) return { status: "unmatched" };
  if (contradictoryIds.has(id) || (codeIds.size && nameIds.size && !nameIds.has(id))) return { status: "ambiguous" };
  return { status: "matched", id };
}
