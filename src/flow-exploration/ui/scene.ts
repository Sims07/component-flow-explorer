import { classifyComponent, kindLabels } from "../domain/component-kind";
import type { ComponentOverride } from "../domain/component-kind";
import { COLUMN, getValue } from "../domain/flow-import";
import { securityCategory } from "../application/query";
import type { Projection } from "../application/query";
import type { GraphScene } from "../ports/graph-renderer";

export type ColorMode = "exchange" | "protocol" | "middleware" | "security" | "state";

export function resolveLayout(value: string, nodes: number, edges: number): GraphScene["layout"] {
  if (value === "cose" || value === "breadthfirst" || value === "circle" || value === "grid") return value;
  return nodes <= 120 && edges <= 600 ? "cose" : "grid";
}

export function createScene(
  projection: Projection,
  types: ReadonlyMap<string, ComponentOverride>,
  color: ColorMode,
  layout: string,
  labels: boolean,
): GraphScene {
  const rows = new Map(projection.rows.map((row) => [row.id, row]));
  const nodes = projection.graph.components.map((component) => {
    const override = types.get(component.id);
    const kind = classifyComponent(component, override);
    return {
      id: component.id,
      label: component.name || component.technicalName,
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
