import { internalArchitectureLabels, internalArchitectureTier, type ComponentKind } from "./component-kind";
import type { Endpoint } from "./model";

export const architectureRows = internalArchitectureLabels;
export const architectureColumns = {
  internal: "Cœur du SI",
  batch: "Batchs",
  boundary: "Frontière",
  external: "Hors SI",
} as const;
export type ArchitectureColumn = keyof typeof architectureColumns | `custom-${number}`;
export type ArchitectureAxis<Id> = { readonly id: Id; readonly label: string };
export type ArchitectureGrid = {
  readonly rows: readonly ArchitectureAxis<number>[];
  readonly columns: readonly ArchitectureAxis<ArchitectureColumn>[];
};
export type ArchitectureProfile = ArchitectureGrid & { readonly rules: readonly ArchitectureRule[] };

export const architectureAxisLimit = 12;
export const architectureAxisLabelLimit = 40;
export const defaultArchitectureGrid: ArchitectureGrid = {
  rows: architectureRows.map((label, id) => ({ id, label })),
  columns: [
    { id: "internal", label: architectureColumns.internal },
    { id: "batch", label: architectureColumns.batch },
    { id: "boundary", label: architectureColumns.boundary },
    { id: "external", label: architectureColumns.external },
  ],
};

export function customArchitectureGrid(grid: ArchitectureGrid): boolean {
  const differs = <Id>(axes: readonly ArchitectureAxis<Id>[], defaults: readonly ArchitectureAxis<Id>[]) =>
    axes.length !== defaults.length ||
    axes.some((axis, index) => axis.id !== defaults[index]?.id || axis.label !== defaults[index]?.label);
  return differs(grid.rows, defaultArchitectureGrid.rows) || differs(grid.columns, defaultArchitectureGrid.columns);
}

export function isArchitectureColumn(value: unknown): value is ArchitectureColumn {
  return (
    value === "internal" ||
    value === "batch" ||
    value === "boundary" ||
    value === "external" ||
    (typeof value === "string" && /^custom-[1-9]\d{0,3}$/.test(value))
  );
}

function isRowId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 9999;
}

function readAxes<Id>(
  raw: unknown,
  defaults: readonly ArchitectureAxis<Id>[],
  isId: (id: unknown) => id is Id,
): readonly ArchitectureAxis<Id>[] {
  if (!Array.isArray(raw) || raw.length < defaults.length || raw.length > defaults.length + architectureAxisLimit)
    throw new Error("Axes de grille invalides.");
  const ids = new Set<Id>();
  const names = new Set<string>();
  const axes = raw.map((entry: unknown) => {
    if (!entry || typeof entry !== "object" || !("id" in entry) || !("label" in entry))
      throw new Error("Axe de grille invalide.");
    const { id, label } = entry;
    if (
      !isId(id) ||
      typeof label !== "string" ||
      !normalize(label) ||
      label.length > architectureAxisLabelLimit ||
      ids.has(id) ||
      names.has(normalize(label))
    )
      throw new Error("Axe de grille invalide.");
    ids.add(id);
    names.add(normalize(label));
    return { id, label: label.trim() };
  });
  if (defaults.some(({ id }) => !ids.has(id))) throw new Error("Axe standard manquant.");
  return axes;
}

export function decodeArchitectureProfile(input: unknown): ArchitectureProfile {
  if (!input || typeof input !== "object" || !("rows" in input) || !("columns" in input) || !("rules" in input))
    throw new Error("Profil d’architecture invalide.");
  const rows = readAxes(input.rows, defaultArchitectureGrid.rows, isRowId);
  const columns = readAxes(input.columns, defaultArchitectureGrid.columns, isArchitectureColumn);
  return { rows, columns, rules: decodeArchitectureRules(input.rules, { rows, columns }) };
}

export function architectureAxisNameConflict(axes: readonly ArchitectureAxis<unknown>[], label: string): boolean {
  const name = normalize(label);
  return !name || axes.some((axis) => normalize(axis.label) === name);
}

export type ArchitecturePlacement = { readonly row: number; readonly column: ArchitectureColumn };
export type ArchitectureRule = ArchitecturePlacement & { readonly text: string };

export const architectureRuleLimit = 50;
export const architectureRuleTextLimit = 120;

export function decodeArchitectureRules(
  input: unknown,
  grid: ArchitectureGrid = defaultArchitectureGrid,
): readonly ArchitectureRule[] {
  if (!Array.isArray(input) || input.length > architectureRuleLimit) throw new Error("Liste de règles invalide.");
  return input.map((rule: unknown) => {
    if (!rule || typeof rule !== "object" || !("text" in rule) || !("row" in rule) || !("column" in rule))
      throw new Error("Règle de placement invalide.");
    const { text, row, column } = rule;
    if (
      typeof text !== "string" ||
      !normalize(text) ||
      text.length > architectureRuleTextLimit ||
      !isRowId(row) ||
      !grid.rows.some((axis) => axis.id === row) ||
      !isArchitectureColumn(column) ||
      !grid.columns.some((axis) => axis.id === column)
    )
      throw new Error("Règle de placement invalide.");
    return { text: text.trim(), row, column };
  });
}

function normalize(text: string): string {
  return text.trim().normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
}

export function assignArchitectureRules<T extends Endpoint>(
  components: readonly T[],
  rules: readonly ArchitectureRule[],
): ReadonlyMap<T, number> {
  const assignments = new Map<T, number>();
  const patterns = rules.map((rule) => normalize(rule.text));
  if (!patterns.some(Boolean)) return assignments;
  for (const component of components) {
    const name = normalize(component.name);
    const technicalName = normalize(component.technicalName);
    const index = patterns.findIndex((text) => text && (name.includes(text) || technicalName.includes(text)));
    if (index >= 0) assignments.set(component, index);
  }
  return assignments;
}

export function defaultArchitecturePlacement(kind: ComponentKind = "generic"): ArchitecturePlacement {
  if (kind === "batch") return { row: 4, column: "batch" };
  if (kind === "esb") return { row: 4, column: "boundary" };
  if (kind === "external-actor") return { row: 4, column: "external" };
  return { row: internalArchitectureTier(kind) ?? 4, column: "internal" };
}
