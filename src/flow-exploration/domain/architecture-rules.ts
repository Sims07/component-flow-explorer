import { internalArchitectureLabels, internalArchitectureTier, type ComponentKind } from "./component-kind";
import type { Endpoint } from "./model";

export const architectureRows = internalArchitectureLabels;
export const architectureColumns = {
  internal: "Cœur du SI",
  batch: "Batchs",
  boundary: "Frontière",
  external: "Hors SI",
} as const;
export type ArchitectureColumn = keyof typeof architectureColumns;
export type ArchitecturePlacement = { readonly row: number; readonly column: ArchitectureColumn };
export type ArchitectureRule = ArchitecturePlacement & { readonly text: string };

export const architectureRuleLimit = 50;
export const architectureRuleTextLimit = 120;

export function decodeArchitectureRules(input: unknown): readonly ArchitectureRule[] {
  if (!Array.isArray(input) || input.length > architectureRuleLimit) throw new Error("Liste de règles invalide.");
  return input.map((rule: unknown) => {
    if (!rule || typeof rule !== "object" || !("text" in rule) || !("row" in rule) || !("column" in rule))
      throw new Error("Règle de placement invalide.");
    const { text, row, column } = rule;
    if (
      typeof text !== "string" ||
      !normalize(text) ||
      text.length > architectureRuleTextLimit ||
      typeof row !== "number" ||
      !Number.isInteger(row) ||
      row < 0 ||
      row >= architectureRows.length ||
      (column !== "internal" && column !== "batch" && column !== "boundary" && column !== "external")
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
