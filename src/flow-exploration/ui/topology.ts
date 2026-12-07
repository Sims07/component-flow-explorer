import { dependencyMatrix } from "../domain/topology";
import type { DependencyGraph } from "../domain/model";
import type { ComponentMetric, Topology } from "../domain/topology";
import type { GraphScene } from "../ports/graph-renderer";
import {
  action,
  element,
  field,
  option,
  scoreCell,
  scoreLegend,
  sortableTable,
} from "../../shared/ui/design-system/controls";

export function aggregateScene(topology: Topology, layout: GraphScene["layout"], labels: boolean): GraphScene {
  return {
    nodes: topology.groups.map((group) => ({
      id: group.id,
      label: group.label + " (" + group.members.length + ")",
      type: "Groupe topologique",
    })),
    edges: topology.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: String(edge.flows.length) + " flux",
      exchange: "mixed",
      category: "Flux agrégés",
      count: edge.flows.length,
    })),
    layout,
    labels,
  };
}

export interface MatrixState {
  readonly grouped: boolean;
  readonly row: number;
  readonly column: number;
}

const PAGE = 20;

function paging(label: string, page: number, count: number, change: (page: number) => void) {
  const select = element("select");
  select.setAttribute("aria-label", label);
  for (let start = 0; start < Math.max(count, 1); start += PAGE) {
    select.append(option(String(start), count ? String(start + 1) + "–" + Math.min(start + PAGE, count) : "0"));
  }
  select.value = String(page);
  select.onchange = () => change(Number(select.value));
  return field(label, select);
}

export function renderMatrix(
  container: HTMLElement,
  graph: DependencyGraph,
  topology: Topology,
  state: MatrixState,
  change: (next: MatrixState) => void,
): void {
  const nodes = state.grouped
    ? topology.groups.map((group) => ({ id: group.id, label: group.label + " (" + group.members.length + ")" }))
    : graph.components.map((node) => ({ id: node.id, label: node.name || node.technicalName }));
  const counts = dependencyMatrix(
    state.grouped
      ? topology.edges.map((edge) => ({ ...edge, count: edge.flows.length }))
      : graph.flows.map((flow) => ({ ...flow, count: 1 })),
  );
  const row = Math.min(state.row, Math.max(0, Math.floor((nodes.length - 1) / PAGE) * PAGE));
  const column = Math.min(state.column, Math.max(0, Math.floor((nodes.length - 1) / PAGE) * PAGE));
  const mode = element("select");
  mode.append(option("groups", "Groupes"), option("components", "Composants"));
  mode.value = state.grouped ? "groups" : "components";
  mode.onchange = () => change({ grouped: mode.value === "groups", row: 0, column: 0 });
  const toolbar = element("div");
  toolbar.className = "ds-toolbar";
  toolbar.append(
    field("Niveau DSM", mode),
    paging("Appelants", row, nodes.length, (next) => change({ ...state, row: next, column })),
    paging("Appelés", column, nodes.length, (next) => change({ ...state, row, column: next })),
  );
  const table = element("table");
  table.className = "ds-scorecard";
  const caption = element("caption", "DSM : lignes = appelants ; colonnes = appelés ; nombre de flux.");
  table.append(caption);
  const head = element("thead");
  const headings = element("tr");
  headings.append(element("th", "Appelant → appelé"));
  const columns = nodes.slice(column, column + PAGE);
  for (const node of columns) {
    const th = element("th", node.label);
    th.scope = "col";
    headings.append(th);
  }
  head.append(headings);
  table.append(head);
  const body = element("tbody");
  for (const node of nodes.slice(row, row + PAGE)) {
    const tr = element("tr");
    const th = element("th", node.label);
    th.scope = "row";
    tr.append(th);
    for (const target of columns) {
      tr.append(scoreCell(counts.get(node.id)?.get(target.id) ?? 0));
    }
    body.append(tr);
  }
  table.append(body);
  container.replaceChildren(toolbar, scoreLegend(), table);
}

export function renderMetrics(
  container: HTMLElement,
  graph: DependencyGraph,
  topology: Topology,
  focus: (id: string) => void,
): void {
  const labels = new Map(graph.components.map((node) => [node.id, node.name || node.technicalName]));
  const label = (id: string) => labels.get(id) ?? id;
  const total = {
    label: "Total des flux",
    value: (item: ComponentMetric) => item.incoming + item.outgoing,
    descending: true,
  };
  const metrics = sortableTable(
    "Composants · " + Math.min(50, topology.metrics.length) + "/" + topology.metrics.length,
    topology.metrics,
    [
      { label: "Composant", value: (item) => label(item.id) },
      { label: "Entrants", value: (item) => item.incoming, descending: true },
      { label: "Sortants", value: (item) => item.outgoing, descending: true },
      { label: "Voisins distincts", value: (item) => item.neighbors, descending: true },
      total,
    ],
    total,
    (item) => {
      const row = element("tr");
      const cell = element("td");
      cell.append(action(label(item.id), () => focus(item.id)));
      row.append(
        cell,
        element("td", String(item.incoming)),
        element("td", String(item.outgoing)),
        element("td", String(item.neighbors)),
        element("td", String(total.value(item))),
      );
      return row;
    },
    50,
  );
  const cycles = element("section");
  cycles.append(
    element("h2", "Cycles · " + topology.cycles.length + " ensembles fortement connexes"),
    element("p", "Un cycle représente une dépendance structurelle, pas une propagation de panne démontrée."),
  );
  const cycleRows = topology.cycles.map((members) => {
    const sorted = [...members].sort((a, b) => label(a).localeCompare(label(b), "fr", { numeric: true }));
    return { members: sorted, name: label(sorted[0]!) };
  });
  const size = { label: "Taille", value: (item: (typeof cycleRows)[number]) => item.members.length, descending: true };
  cycles.append(
    sortableTable(
      "Cycles détectés",
      cycleRows,
      [{ label: "Composants", value: (item) => item.name }, size],
      size,
      (item) => {
        const row = element("tr");
        const cell = element("td");
        const group = element("details");
        group.append(element("summary", item.name));
        for (const id of item.members) group.append(action(label(id), () => focus(id)));
        cell.append(group);
        row.append(cell, element("td", item.members.length + " composant(s)"));
        return row;
      },
    ),
  );
  container.replaceChildren(metrics, cycles);
}
