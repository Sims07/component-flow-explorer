import { matrixPatterns, type MatrixPair } from "../domain/matrix-patterns";
import { renderMatrixPatterns } from "./matrix-patterns";
import { matrixData } from "../domain/matrix";
import type { MatrixMeasure, MatrixOrder } from "../domain/matrix";
import type { DependencyGraph, Flow } from "../domain/model";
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
  readonly order: MatrixOrder;
  readonly measure: MatrixMeasure;
  readonly anchor: string;
  readonly evidence?: MatrixPair | undefined;
}

export const initialMatrix: MatrixState = {
  grouped: true,
  row: 0,
  column: 0,
  order: "topology",
  measure: "all",
  anchor: "",
};

const PAGE = 20;

export interface TopologyPresentation {
  readonly idPrefix: string;
  readonly item: string;
  readonly items: string;
  readonly exchanges: string;
  readonly macro: boolean;
  readonly aggregate?: boolean;
}

const technicalPresentation: TopologyPresentation = {
  idPrefix: "",
  item: "Composant",
  items: "Composants",
  exchanges: "flux",
  macro: false,
};

function paging(label: string, page: number, count: number, change: (page: number) => void, prefix: string) {
  const select = element("select");
  select.id = prefix + "dsm-page-" + label;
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
  inspect: (label: string, flows: readonly Flow[]) => void,
  presentation = technicalPresentation,
): void {
  const { idPrefix, exchanges, macro } = presentation;
  const { nodes, rows, incoming, outgoing, total, cycleOf } = matrixData(
    graph,
    topology,
    state.grouped,
    state.measure,
    state.order,
  );
  const last = Math.max(0, Math.floor((nodes.length - 1) / PAGE) * PAGE);
  const row = Math.min(state.row, last);
  const column = Math.min(state.column, last);
  const reset = (next: Partial<MatrixState>) =>
    change({ ...state, row: 0, column: 0, anchor: "", evidence: undefined, ...next });
  const mode = element("select");
  mode.id = idPrefix + "dsm-level";
  mode.append(option("groups", "Groupes"), option("components", "Composants"));
  mode.value = state.grouped ? "groups" : "components";
  mode.onchange = () => reset({ grouped: mode.value === "groups" });
  const order = element("select");
  order.id = idPrefix + "dsm-order";
  order.append(
    option("topology", "Topologique"),
    option("name", "Alphabétique"),
    option("volume", macro ? "Nombre d’échanges" : "Total des flux"),
  );
  order.value = state.order;
  order.onchange = () => reset({ order: order.value as MatrixOrder });
  const measure = element("select");
  measure.id = idPrefix + "dsm-measure";
  measure.append(
    option("all", "Tous les flux"),
    option("synchronous", "Synchrones"),
    option("asynchronous", "Asynchrones"),
    option("unknown", "Autres / inconnus"),
  );
  measure.value = state.measure;
  measure.onchange = () => reset({ measure: measure.value as MatrixMeasure });
  const jump = element("select");
  jump.id = idPrefix + "dsm-jump";
  jump.setAttribute("aria-label", "Aller à");
  jump.append(option("", "Choisir…"));
  for (const node of nodes) jump.append(option(node.id, node.label));
  jump.value = nodes.some((node) => node.id === state.anchor) ? state.anchor : "";
  jump.disabled = nodes.length === 0;
  jump.onchange = () => {
    const index = nodes.findIndex((node) => node.id === jump.value);
    const page = index < 0 ? 0 : Math.floor(index / PAGE) * PAGE;
    change({ ...state, row: page, column: page, anchor: jump.value, evidence: undefined });
  };
  const toolbar = element("div");
  toolbar.className = "ds-toolbar ds-matrix-toolbar";
  toolbar.append(
    ...(macro ? [] : [field("Niveau DSM", mode)]),
    field("Ordre des axes", order),
    ...(macro ? [] : [field("Type de flux", measure)]),
    field("Aller à", jump),
    paging(
      macro ? "Émetteurs" : "Appelants",
      row,
      nodes.length,
      (next) => change({ ...state, row: next, column, anchor: "", evidence: undefined }),
      idPrefix,
    ),
    paging(
      macro ? "Récepteurs" : "Appelés",
      column,
      nodes.length,
      (next) => change({ ...state, row, column: next, anchor: "", evidence: undefined }),
      idPrefix,
    ),
  );
  const diagonal = action("Aligner les axes", () =>
    change({ ...state, row, column: row, anchor: "", evidence: undefined }),
  );
  diagonal.id = idPrefix + "dsm-align";
  diagonal.disabled = row === column;
  toolbar.append(diagonal);
  const help = element(
    "p",
    "Cliquer sur un nombre non nul pour consulter les " +
      exchanges +
      ". Totaux sur tous les axes, pas seulement la page.",
  );
  const legend = scoreLegend();
  legend.append(
    element(
      "span",
      presentation.aggregate
        ? "↔ Réciprocité entre patrimoines ; ne prouve pas une réciprocité entre les mêmes SSA."
        : state.grouped
          ? "↔ Échanges réciproques entre groupes (pas une preuve de cycle)."
          : "↔ Réciprocité directe · ⟳ Cycle structurel (" +
            (macro ? "échanges visibles" : "tous types de flux filtrés globalement") +
            ").",
    ),
  );
  const aggregate = state.grouped || Boolean(presentation.aggregate);
  const axis = nodes.map(({ id }) => id);
  const labels = new Map(nodes.map(({ id, label }) => [id, label]));
  const patterns = renderMatrixPatterns(
    matrixPatterns(axis, rows, aggregate),
    state.grouped,
    aggregate,
    (id) => labels.get(id) ?? id,
    (evidence) => {
      const pageOf = (id: string) => Math.floor(axis.indexOf(id) / PAGE) * PAGE;
      change({ ...state, row: pageOf(evidence.source), column: pageOf(evidence.target), anchor: "", evidence });
      container.querySelector<HTMLButtonElement>("[data-dsm-evidence]")?.focus();
    },
  );
  const table = element("table");
  table.className = "ds-scorecard";
  table.append(
    element(
      "caption",
      (macro
        ? "DSM : lignes = émetteurs ; colonnes = récepteurs ; nombre d’échanges. "
        : "DSM : lignes = appelants ; colonnes = appelés ; nombre de flux. ") +
        nodes.length +
        " éléments · " +
        total +
        " " +
        exchanges +
        ".",
    ),
  );
  const head = element("thead");
  const headings = element("tr");
  headings.append(element("th", macro ? "Émetteur → récepteur" : "Appelant → appelé"));
  const columns = nodes.slice(column, column + PAGE);
  const header = (node: (typeof nodes)[number], scope: "row" | "col") => {
    const th = element("th", node.label);
    th.scope = scope;
    if (node.id === state.anchor) th.classList.add("ds-matrix-anchor");
    return th;
  };
  for (const node of columns) headings.append(header(node, "col"));
  const totalHeading = element("th", "Σ Sortants");
  totalHeading.scope = "col";
  headings.append(totalHeading);
  head.append(headings);
  table.append(head);
  const totalCell = (value: number) => {
    const cell = element("td", String(value));
    cell.className = "ds-matrix-total";
    return cell;
  };
  const body = element("tbody");
  for (const node of nodes.slice(row, row + PAGE)) {
    const tr = element("tr");
    tr.append(header(node, "row"));
    for (const target of columns) {
      const flows = rows.get(node.id)?.get(target.id) ?? [];
      const reciprocal = node.id !== target.id && (rows.get(target.id)?.get(node.id)?.length ?? 0) > 0;
      const cyclic = cycleOf.has(node.id) && cycleOf.get(node.id) === cycleOf.get(target.id);
      const mark = flows.length ? (reciprocal ? "↔" : cyclic ? "⟳" : "") : "";
      const label = node.label + " → " + target.label;
      const cell = scoreCell(flows.length);
      if (flows.length) {
        const button = action(String(flows.length), () => inspect(label, flows));
        button.className = "ds-score-action";
        const detail = mark === "↔" ? " · Échange réciproque" : mark === "⟳" ? " · Cycle structurel" : "";
        button.setAttribute("aria-label", label + " : " + flows.length + " " + exchanges + detail);
        button.title = button.getAttribute("aria-label") ?? "";
        cell.replaceChildren(button);
        if (state.evidence?.source === node.id && state.evidence.target === target.id) {
          button.dataset.dsmEvidence = "true";
          button.setAttribute("aria-current", "true");
        }
        if (mark) cell.dataset.mark = mark;
      }
      if (node.id === target.id) cell.classList.add("ds-matrix-diagonal");
      tr.append(cell);
    }
    tr.append(totalCell(outgoing.get(node.id) ?? 0));
    body.append(tr);
  }
  table.append(body);
  const foot = element("tfoot");
  const totals = element("tr");
  const incomingHeading = element("th", "Σ Entrants");
  incomingHeading.scope = "row";
  totals.append(incomingHeading);
  for (const node of columns) totals.append(totalCell(incoming.get(node.id) ?? 0));
  totals.append(totalCell(total));
  foot.append(totals);
  table.append(foot);
  const empty = element(
    "p",
    macro ? "Aucun élément ne correspond aux filtres." : "Aucun composant ne correspond aux filtres.",
  );
  empty.hidden = nodes.length > 0;
  container.replaceChildren(toolbar, ...(nodes.length ? [patterns] : []), help, legend, empty, table);
  table.hidden = nodes.length === 0;
}

export function renderMetrics(
  container: HTMLElement,
  graph: DependencyGraph,
  topology: Topology,
  focus: (id: string) => void,
  presentation = technicalPresentation,
): void {
  const labels = new Map(graph.components.map((node) => [node.id, node.name || node.technicalName]));
  const label = (id: string) => labels.get(id) ?? id;
  const total = {
    label: presentation.macro ? "Nombre d’échanges" : "Total des flux",
    value: (item: ComponentMetric) => item.incoming + item.outgoing,
    descending: true,
  };
  const metrics = sortableTable(
    presentation.items + " · " + Math.min(50, topology.metrics.length) + "/" + topology.metrics.length,
    topology.metrics,
    [
      { label: presentation.item, value: (item) => label(item.id) },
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
      [{ label: presentation.items, value: (item) => item.name }, size],
      size,
      (item) => {
        const row = element("tr");
        const cell = element("td");
        const group = element("details");
        group.append(element("summary", item.name));
        for (const id of item.members) group.append(action(label(id), () => focus(id)));
        cell.append(group);
        row.append(cell, element("td", item.members.length + " " + presentation.item.toLocaleLowerCase("fr") + "(s)"));
        return row;
      },
    ),
  );
  container.replaceChildren(metrics, cycles);
}
