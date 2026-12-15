import { classifyComponent } from "../domain/component-kind";
import type { ComponentKind, ComponentOverride } from "../domain/component-kind";
import { neighborhood } from "../domain/graph";
import { COLUMN, getValue, numericValue } from "../domain/flow-import";
import type { Direction } from "../domain/graph";
import type { Dataset, ImportedRow } from "../domain/flow-import";
import type { DependencyGraph, Component } from "../domain/model";

export interface Query {
  readonly search: string;
  readonly filters: ReadonlyMap<number, string>;
  readonly focus: string;
  readonly depth: number;
  readonly direction: Direction;
}

export interface Projection {
  readonly graph: DependencyGraph;
  readonly rows: readonly ImportedRow[];
}

export function project(dataset: Dataset, query: Query): Projection {
  const needle = query.search.trim().toLocaleLowerCase("fr");
  const rows = dataset.rows.filter(
    (row) =>
      (!needle || row.values.some((value) => value.toLocaleLowerCase("fr").includes(needle))) &&
      [...query.filters].every(([column, value]) => getValue(row, column).trim() === value),
  );
  const ids = new Set(rows.map((row) => row.id));
  const flows = dataset.graph.flows.filter((flow) => ids.has(flow.id));
  const endpoints = new Set(flows.flatMap((flow) => [flow.source, flow.target]));
  if (query.focus && dataset.graph.components.some((component) => component.id === query.focus))
    endpoints.add(query.focus);
  let graph = { components: dataset.graph.components.filter((component) => endpoints.has(component.id)), flows };
  if (query.focus && endpoints.has(query.focus)) {
    const local = neighborhood(graph, query.focus, query.depth, query.direction);
    graph = { components: [...local.components], flows: [...local.flows] };
  }
  const visible = new Set(graph.flows.map((flow) => flow.id));
  return { graph, rows: rows.filter((row) => visible.has(row.id)) };
}

const normalizedName = (value: string): string =>
  value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");

function filterComponents(projection: Projection, matches: (component: Component) => boolean): Projection {
  const components = projection.graph.components.filter(matches);
  const ids = new Set(components.map((component) => component.id));
  const flows = projection.graph.flows.filter((flow) => ids.has(flow.source) && ids.has(flow.target));
  const visible = new Set(flows.map((flow) => flow.id));
  return { graph: { components, flows }, rows: projection.rows.filter((row) => visible.has(row.id)) };
}

/** Match component names only; leave an isolated match visible and never invent a link. */
export function filterComponentName(projection: Projection, name: string, hideArchived = false): Projection {
  const needle = normalizedName(name);
  if (!needle && !hideArchived) return projection;
  return filterComponents(projection, ({ name: readableName, technicalName }) => {
    const names = [readableName, technicalName];
    // Keep the accent for this marker so an active component named « Archives » is not hidden.
    if (hideArchived && names.some((value) => value.normalize("NFC").toLocaleLowerCase("fr").includes("archivé")))
      return false;
    return !needle || names.some((value) => normalizedName(value).includes(needle));
  });
}

/** Hide a kind and its incident links, never bridge a hidden component. */
export function filterComponentKinds(
  projection: Projection,
  hidden: ReadonlySet<ComponentKind>,
  overrides: ReadonlyMap<string, ComponentOverride>,
): Projection {
  if (!hidden.size) return projection;
  return filterComponents(
    projection,
    (component) => !hidden.has(classifyComponent(component, overrides.get(component.id))),
  );
}

export function optionsFor(dataset: Dataset, column: number): readonly string[] {
  return [...new Set(dataset.rows.map((row) => getValue(row, column).trim()))].sort((a, b) => a.localeCompare(b, "fr"));
}

export function rankVolumes(rows: readonly ImportedRow[], column: number) {
  return rows
    .flatMap((row) => {
      const value = numericValue(getValue(row, column));
      return value === null ? [] : [{ row, value }];
    })
    .sort((a, b) => b.value - a.value);
}

export function securityCategory(row: ImportedRow): string {
  const value = getValue(row, COLUMN.encryption).trim().toLowerCase();
  if (["o", "oui", "yes", "true", "1"].includes(value)) return "Chiffré déclaré";
  if (["n", "non", "no", "false", "0", "aucun"].includes(value)) return "Non chiffré déclaré";
  return value ? "À qualifier" : "Non renseigné";
}

export function csvExport(rows: readonly (readonly string[])[]): string {
  return (
    "\ufeff" +
    rows
      .map((row) =>
        row
          .map((value) => {
            const safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(";"),
      )
      .join("\r\n")
  );
}
