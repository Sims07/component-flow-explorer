import { assignArchitectureRules, type ArchitectureRule } from "../domain/architecture-rules";
import { classifyComponent, kindLabels } from "../domain/component-kind";
import type { ComponentOverride } from "../domain/component-kind";
import { COLUMN, getValue } from "../domain/flow-import";
import { securityCategory } from "../application/query";
import type { Projection } from "../application/query";
import type { GraphScene } from "../ports/graph-renderer";
import type { Component } from "../domain/model";

export type ColorMode = "exchange" | "protocol" | "middleware" | "security" | "state";

export function resolveLayout(value: string, nodes: number, edges: number): GraphScene["layout"] {
  if (value === "cose" || value === "breadthfirst" || value === "circle" || value === "grid") return value;
  return nodes <= 120 && edges <= 600 ? "cose" : "grid";
}

const EXPORT_PREFIX = /^([\p{L}\p{N}][\p{L}\p{N}_]*(?:-[\p{L}\p{N}_]+)*--)[ \t]*([^\s-].*)$/u;

export function componentMapLabels(components: readonly Component[]): ReadonlyMap<string, string> {
  const fullLabels = new Set<string>();
  const prefixCounts = new Map<string, number>();
  const candidates: { id: string; prefix: string; short: string }[] = [];
  for (const component of components) {
    const label = component.name || component.technicalName;
    fullLabels.add(label);
    const match = EXPORT_PREFIX.exec(label);
    if (!match) continue;
    const [, prefix = "", short = ""] = match;
    prefixCounts.set(prefix, (prefixCounts.get(prefix) ?? 0) + 1);
    candidates.push({ id: component.id, prefix, short });
  }
  const eligible = candidates.filter(({ prefix }) => (prefixCounts.get(prefix) ?? 0) >= 3);
  const shortCounts = new Map<string, number>();
  for (const { short } of eligible) shortCounts.set(short, (shortCounts.get(short) ?? 0) + 1);
  return new Map(
    eligible
      // Keep original labels when shortening would make previously distinct names look identical.
      .filter(({ short }) => !fullLabels.has(short) && shortCounts.get(short) === 1)
      .map(({ id, short }) => [id, short]),
  );
}

export function createScene(
  projection: Projection,
  types: ReadonlyMap<string, ComponentOverride>,
  color: ColorMode,
  layout: string,
  labels: boolean,
  displayNames?: ReadonlyMap<string, string>,
  rules: readonly ArchitectureRule[] = [],
): GraphScene {
  const rows = new Map(projection.rows.map((row) => [row.id, row]));
  const placements = assignArchitectureRules(projection.graph.components, rules);
  const nodes = projection.graph.components.map((component) => {
    const override = types.get(component.id);
    const kind = classifyComponent(component, override);
    const rule = rules[placements.get(component) ?? -1];
    return {
      ...(rule ? { architecturePlacement: { row: rule.row, column: rule.column } } : {}),
      id: component.id,
      label: displayNames?.get(component.id) ?? (component.name || component.technicalName),
      type: override ?? (kind === "generic" ? "Non renseigné" : kindLabels[kind]),
      kind,
    };
  });
  const selectedLayout =
    layout === "architecture" || (layout === "auto" && nodes.some((node) => node.kind !== "generic"))
      ? "architecture"
      : resolveLayout(layout, nodes.length, projection.graph.flows.length);
  return {
    nodes,
    edges: projection.graph.flows.map((flow) => {
      const row = rows.get(flow.id);
      let category: string = flow.exchange;
      if (row && color === "security") category = securityCategory(row);
      else if (row && color !== "exchange") category = getValue(row, COLUMN[color]) || "Non renseigné";
      return {
        id: flow.id,
        source: flow.source,
        target: flow.target,
        label: flow.name,
        exchange: flow.exchange,
        category,
      };
    }),
    layout: selectedLayout,
    labels,
  };
}
