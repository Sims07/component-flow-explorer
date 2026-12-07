import { dependencyMatrix } from "../domain/topology";
import type { DependencyGraph } from "../domain/model";
import type { Topology } from "../domain/topology";
import type { GraphScene } from "../ports/graph-renderer";
import { action, element, field, option, scoreCell, scoreLegend } from "../../shared/ui/design-system/controls";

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
  const ranked = [...topology.metrics].sort((a, b) => b.incoming + b.outgoing - a.incoming - a.outgoing);
  const cycles = element("section");
  cycles.append(
    element("h2", "Cycles · " + topology.cycles.length + " ensembles fortement connexes"),
    element("p", "Un cycle représente une dépendance structurelle, pas une propagation de panne démontrée."),
  );
  for (const members of topology.cycles) {
    const group = element("details");
    group.append(element("summary", members.length + " composant(s) · " + (labels.get(members[0]!) ?? "")));
    for (const id of members) group.append(action(labels.get(id) ?? id, () => focus(id)));
    cycles.append(group);
  }
  const metrics = element("table");
  metrics.append(
    element("caption", "Composants les plus connectés · " + Math.min(50, ranked.length) + "/" + ranked.length),
  );
  const head = element("thead");
  const headings = element("tr");
  for (const label of ["Composant", "Entrants", "Sortants", "Voisins distincts"]) headings.append(element("th", label));
  head.append(headings);
  metrics.append(head);
  const body = element("tbody");
  for (const item of ranked.slice(0, 50)) {
    const row = element("tr");
    const cell = element("td");
    cell.append(action(labels.get(item.id) ?? item.id, () => focus(item.id)));
    row.append(
      cell,
      element("td", String(item.incoming)),
      element("td", String(item.outgoing)),
      element("td", String(item.neighbors)),
    );
    body.append(row);
  }
  metrics.append(body);
  container.replaceChildren(metrics, cycles);
}
