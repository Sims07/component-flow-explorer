import {
  assignArchitectureRules,
  customArchitectureGrid,
  defaultArchitectureGrid,
  defaultArchitecturePlacement,
} from "../domain/architecture-rules";
import type { ArchitectureProfileStore } from "../ports/architecture-profile";
import { mountArchitectureSettings } from "./architecture-settings";
import { internalArchitectureTier, classifyComponent, componentKinds, kindLabels } from "../domain/component-kind";
import type { ComponentKind, ComponentOverride } from "../domain/component-kind";
import { syntheticDataset } from "../application/example";
import {
  csvExport,
  filterComponentKinds,
  filterComponentName,
  optionsFor,
  project,
  rankVolumes,
} from "../application/query";
import { incidentCounts } from "../domain/incidence";
import { summarize } from "../application/summary";
import { COLUMN, HEADERS, getValue } from "../domain/flow-import";
import type { Dataset, ImportedRow } from "../domain/flow-import";
import type { Direction } from "../domain/graph";
import type { Flow } from "../domain/model";
import type { GraphRenderer, Selection } from "../ports/graph-renderer";
import type { FileImporter, ImportResult, LastImportStore } from "../ports/io";
import { action, element, field, option, renderStats, status } from "../../shared/ui/design-system/controls";
import { componentMapLabels, createScene, resolveLayout } from "./scene";
import { analyzeTopology, groupGraph } from "../domain/topology";
import type { Topology } from "../domain/topology";
import { aggregateScene, initialMatrix, renderMatrix, renderMetrics } from "./topology";
import type { MatrixState } from "./topology";
import type { ColorMode } from "./scene";
import type { LineageDataset } from "../domain/lineage";
import { mountArchitectureToolbar } from "./architecture-toolbar";
import { mountBusinessArchitecture } from "./business-architecture";

const FILTERS = [
  COLUMN.exchange,
  COLUMN.protocol,
  COLUMN.middleware,
  COLUMN.state,
  COLUMN.contract,
  COLUMN.transaction,
  COLUMN.encryption,
  COLUMN.access,
  COLUMN.signature,
  COLUMN.security,
  COLUMN.format,
  COLUMN.cf,
];
const FLOW_LEGEND = "Trait continu : synchrone · tirets : asynchrone · état inconnu en gris.";
const LAYER_LEGEND =
  "Par couches : acteurs → fronts → BFF → AM Gateway → API/services, EIP et batchs → topics et bases.";
const COMPONENT_LEGEND =
  "Acteur : silhouette UML · Acteur externe : losange · Topic : cylindre horizontal · BDD : cylindre vertical · EIP : hexagone · DESIR (ESB) : symbole de routage · BFF : étiquette à pointe · Batch : rectangle à coins coupés · AM Gateway : pentagone. " +
  LAYER_LEGEND;
const ARCHITECTURE_TYPES = [
  ["actor", "Acteurs"],
  ["external-actor", "Acteurs externes"],
  ["front", "Fronts"],
  ["bff", "BFF"],
  ["am-gateway", "AM Gateway"],
  ["service", "API / services"],
  ["eip", "EIP"],
  ["esb", "DESIR (ESB)"],
  ["batch", "Batchs"],
  ["topic", "Topics"],
  ["database", "Bases de données"],
  ["generic", "Non classés"],
] as const satisfies readonly (readonly [ComponentKind, string])[];
const VOLUME = [COLUMN.daily, COLUMN.unit, COLUMN.files, COLUMN.records, COLUMN.message];
type View =
  "global" | "architecture" | "impact" | "middleware" | "security" | "volume" | "table" | "groups" | "dsm" | "metrics";

function save(name: string, data: Blob): void {
  const url = URL.createObjectURL(data);
  const link = element("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mountExplorer(
  doc: Document,
  importer: FileImporter,
  renderer: GraphRenderer,
  lastImport?: LastImportStore,
  onSource?: (label: string | null) => void,
  architectureProfile?: ArchitectureProfileStore,
  componentLineage?: (name: string) => HTMLElement | null,
  openBusinessComposition: (id: string) => void = () => {},
) {
  const get = <T extends HTMLElement>(id: string) => {
    const node = doc.getElementById(id);
    if (!node) throw new Error("Missing control: " + id);
    return node as T;
  };
  const search = get<HTMLInputElement>("search");
  const architectureSearch = get<HTMLInputElement>("architecture-search");
  const hideArchived = get<HTMLInputElement>("architecture-hide-archived");
  const focus = get<HTMLSelectElement>("focus");
  const direction = get<HTMLSelectElement>("direction");
  const depth = get<HTMLSelectElement>("depth");
  const layout = get<HTMLSelectElement>("layout");
  const edgeRouting = get<HTMLSelectElement>("edge-routing");
  let alternateRouting = "direct";
  function applyRouting() {
    const value = edgeRouting.value;
    renderer.setEdgeRouting(value === "orthogonal" || value === "curved" ? value : "direct");
  }
  const color = get<HTMLSelectElement>("color");
  const labels = get<HTMLInputElement>("labels");
  const focusMode = get<HTMLInputElement>("graph-focus");
  const file = get<HTMLInputElement>("file");
  const cancel = get<HTMLButtonElement>("cancel");
  const progress = get<HTMLProgressElement>("import-progress");
  const inspector = get("inspector");
  const workspace = get("workspace");
  const searchPanel = get("search-panel");
  const fullscreen = get<HTMLButtonElement>("fullscreen");
  const filterBox = get("filters");
  const table = get("table");
  const info = get("status");
  const storageInfo = get("last-import-status");
  const missingColumns = get<HTMLDetailsElement>("missing-columns");
  const missingColumnList = get("missing-columns-list");
  const clearImport = get<HTMLButtonElement>("clear-last-import");
  const graphElement = get("graph");
  const graphHint = get("graph-hint");
  const outgoingAnnouncement = get("outgoing-announcement");
  const defaultGraphHint = graphHint.textContent;
  const graphFrame = get("graph-frame");
  const layoutFeedback = get("graph-layout-feedback");
  const layoutStatus = get("graph-layout-status");
  const layoutProgress = get("graph-layout-progress");
  const exportPng = get<HTMLButtonElement>("png");
  let layoutTicket = 0;
  let layoutPending = false;
  let dataset = syntheticDataset();
  let mapLabels = componentMapLabels(dataset.graph.components);
  const architectureProfileState = mountArchitectureSettings(
    get<HTMLButtonElement>("architecture-settings"),
    get<HTMLDialogElement>("architecture-settings-dialog"),
    () => dataset.graph.components,
    () => {
      if (view === "architecture") void renderWithLayoutFeedback(renderView);
    },
    architectureProfile,
  );
  let view: View = "global";
  let selection: Selection | null = null;
  let openedSources = new Set<string>();
  let outgoingFeedback: { id: string; message: string } | undefined;
  let serial = 0;
  let storageQueue = Promise.resolve();
  let pendingStorageJobs = 0;
  let storageRevision = 0;
  let metric: number = COLUMN.daily;
  let topology: Topology | null = null;
  let groupId = "";
  let matrix: MatrixState = initialMatrix;
  let matrixPair: { label: string; flows: readonly Flow[]; page: number } | null = null;
  const filters = new Map<number, string>();
  const types = new Map<string, ComponentOverride>();
  const hiddenKinds = new Set<ComponentKind>();
  let standardFiltersVisible = true;
  let architectureFiltersVisible = false;
  const kindCountLabels = new Map<ComponentKind, HTMLElement>();
  let projection = project(dataset, { search: "", filters, focus: "", depth: 1, direction: "both" });

  const architectureToolbar = mountArchitectureToolbar(doc, {
    edit: () => {
      architectureFiltersVisible = true;
      setPanel(searchPanel, "toggle-filters", true);
      search.focus();
    },
    clear: () => {
      search.value = "";
      render();
    },
  });
  const businessRoot = get("business-architecture");
  const business = mountBusinessArchitecture(
    businessRoot,
    () => {
      selection = null;
      openedSources.clear();
      outgoingFeedback = undefined;
      render();
      showSelection(null);
      if (inspector.hidden) setPanel(inspector, "toggle-inspector", true);
    },
    showSelection,
    (flow) => showSelection({ kind: "flow", id: flow.id }),
    openBusinessComposition,
    { search: get("architecture-business-search"), context: get("architecture-business-context") },
  );

  function setPanel(panel: HTMLElement, toggle: string, visible: boolean) {
    panel.hidden = !visible;
    get(toggle).setAttribute("aria-expanded", String(visible));
    if (!graphElement.hidden) renderer.resize();
  }

  function showMatrixPair() {
    if (!matrixPair) return;
    selection = null;
    const pair = matrixPair;
    if (inspector.hidden) setPanel(inspector, "toggle-inspector", true);
    inspector.replaceChildren(
      element("h2", "Inspecteur"),
      element("h3", pair.label),
      element("p", pair.flows.length + " flux dans cette cellule DSM"),
    );
    const size = 50;
    const list = element("div");
    list.className = "ds-action-stack";
    for (const flow of pair.flows.slice(pair.page, pair.page + size)) {
      list.append(action(flow.name || flow.id, () => showSelection({ kind: "flow", id: flow.id })));
    }
    const previous = action("Précédents", () => {
      pair.page = Math.max(0, pair.page - size);
      showMatrixPair();
    });
    const next = action("Suivants", () => {
      pair.page += size;
      showMatrixPair();
    });
    previous.disabled = pair.page === 0;
    next.disabled = pair.page + size >= pair.flows.length;
    const navigation = element("div");
    navigation.className = "ds-segment";
    navigation.setAttribute("role", "group");
    navigation.setAttribute("aria-label", "Pagination des flux");
    navigation.append(
      previous,
      element("span", pair.page + 1 + "–" + Math.min(pair.page + size, pair.flows.length)),
      next,
    );
    inspector.append(list);
    if (pair.flows.length > size) inspector.append(navigation);
  }

  function branchGraph() {
    if (!focusMode.checked) return;
    if (view === "architecture" && business.active()) return business.detailGraph();
    if (["global", "architecture", "middleware", "security"].includes(view)) return projection.graph;
  }

  function expandOutgoing(id: string): boolean {
    const graph = branchGraph();
    if (!graph?.components.some((component) => component.id === id)) return false;
    const direct = graph.flows.filter((flow) => flow.source === id).length;
    const masked = dataset.graph.flows.filter((flow) => flow.source === id).length - direct;
    if (direct) openedSources.add(id);
    const message = direct
      ? (direct === 1 ? "1 flux sortant déplié." : direct + " flux sortants dépliés.") +
        (masked ? " D’autres flux sont masqués par les filtres ou le périmètre." : "")
      : masked
        ? "Flux sortants masqués par les filtres ou le périmètre."
        : "Aucun flux sortant pour ce composant.";
    outgoingFeedback = { id, message };
    showSelection({ kind: "node", id });
    outgoingAnnouncement.textContent = message;
    workspace.dispatchEvent(new Event("explorationchange", { bubbles: true }));
    return true;
  }

  function highlightFocus(next: Selection | null) {
    const graph = openedSources.size ? branchGraph() : undefined;
    const openedFlowIds = graph?.flows.filter((flow) => openedSources.has(flow.source)).map((flow) => flow.id) ?? [];
    renderer.highlight(
      focusMode.checked ? next : null,
      view === "global" || (view === "architecture" && !business.active()),
      focusMode.checked,
      openedFlowIds,
    );
  }

  function isAnalysis() {
    return ["impact", "security", "middleware", "metrics", "dsm", "volume"].includes(view);
  }

  function showRanking() {
    const counts = incidentCounts(projection.graph.flows);
    const top = projection.graph.components
      .map((node) => ({ node, count: counts.get(node.id) ?? 0 }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    const maximum = top[0]?.count;
    if (!maximum) return;
    const ranking = element("section");
    ranking.className = "ds-ranking";
    ranking.append(
      element("strong", "Composants les plus connectés"),
      element("small", "Flux visibles · boucles comptées une fois"),
    );
    for (const { node, count } of top) {
      const button = action(mapLabels.get(node.id) ?? (node.name || node.technicalName), () =>
        showSelection({ kind: "node", id: node.id }),
      );
      const bar = element("meter");
      bar.max = maximum;
      bar.value = count;
      bar.setAttribute("aria-hidden", "true");
      button.append(element("strong", count + " flux"), bar);
      ranking.append(button);
    }
    inspector.append(ranking);
  }

  function showSelection(next: Selection | null, reveal = true) {
    if (!next) openedSources.clear();
    if (next?.kind !== "node" || next.id !== outgoingFeedback?.id) {
      outgoingFeedback = undefined;
      outgoingAnnouncement.textContent = "";
    }
    selection = next;
    highlightFocus(next);
    if (view === "architecture" && business.inspect(inspector, next)) {
      if (next && reveal && inspector.hidden) setPanel(inspector, "toggle-inspector", true);
      return;
    }
    inspector.replaceChildren(element("h2", "Inspecteur"));
    if (!next) {
      if (isAnalysis()) showRanking();
      inspector.append(
        element("p", "Sélectionner un composant ou un flux ; les flux sont aussi accessibles dans le tableau."),
      );
      return;
    }
    if (reveal && inspector.hidden) setPanel(inspector, "toggle-inspector", true);
    const detail = element("dl");
    const add = (name: string, value: string) => detail.append(element("dt", name), element("dd", value || "—"));
    const group = topology?.groups.find((item) => item.id === next.id);
    if (group && next.kind === "node") {
      inspector.append(
        element("h3", group.label),
        element("p", group.members.length + " composants · groupe topologique indicatif"),
      );
      inspector.append(
        action("Ouvrir le groupe", () => {
          groupId = group.id;
          selection = null;
          render();
          showSelection(null);
        }),
      );
      for (const id of group.members) {
        const node = dataset.graph.components.find((item) => item.id === id);
        inspector.append(action(node?.name || node?.technicalName || id, () => focusOn(id)));
      }
      return;
    }
    const aggregate = topology?.edges.find((item) => item.id === next.id);
    if (aggregate && next.kind === "flow") {
      inspector.append(element("h3", aggregate.flows.length + " flux agrégés"));
      for (const flow of aggregate.flows.slice(0, 100)) {
        inspector.append(action(flow.name || flow.id, () => showSelection({ kind: "flow", id: flow.id })));
      }
      if (aggregate.flows.length > 100)
        inspector.append(
          element("p", "100 premiers flux ; utiliser les filtres ou le tableau détaillé pour les autres."),
        );
      return;
    }
    if (next.kind === "flow") {
      const row = dataset.rows.find((row) => row.id === next.id);
      if (!row) return;
      if (matrixPair) inspector.append(action("Retour aux flux de la cellule", showMatrixPair));
      if (view === "architecture" && business.active())
        inspector.append(action("Retour au regroupement", () => showSelection(null)));
      inspector.append(element("h3", getValue(row, COLUMN.name) || "Flux sans nom"));
      HEADERS.forEach((header, i) => add(header, getValue(row, i)));
      const flow = dataset.graph.flows.find((item) => item.id === next.id);
      if (flow)
        for (const id of new Set([flow.source, flow.target])) {
          const node = dataset.graph.components.find((item) => item.id === id);
          if (node)
            inspector.append(
              action("Inspecter " + (node.name || node.technicalName), () => showSelection({ kind: "node", id })),
            );
        }
      inspector.append(detail);
      return;
    }
    const node = dataset.graph.components.find((node) => node.id === next.id);
    if (!node) return;
    const identity = element("div");
    identity.className = "ds-identity";
    const icon = element("img");
    icon.alt = "";
    icon.src = renderer.kindIcon(classifyComponent(node, types.get(node.id)), true);
    const words = element("div");
    const title = element("h3", node.name || node.technicalName);
    title.title = node.name;
    words.append(title, element("small", types.get(node.id) ?? kindLabels[classifyComponent(node)]));
    identity.append(icon, words);
    inspector.append(identity);
    inspector.scrollTop = 0;
    if (isAnalysis())
      inspector.append(
        action("Revoir le classement", () => {
          showSelection(null);
          inspector.querySelector<HTMLButtonElement>(".ds-ranking button")?.focus();
        }),
      );
    add("Identifiant technique", node.technicalName);
    const graph = (view === "architecture" ? business.detailGraph() : undefined) ?? projection.graph;
    const ins = graph.flows.filter((flow) => flow.target === node.id);
    const outs = graph.flows.filter((flow) => flow.source === node.id);
    const detailed = view === "architecture" && business.active();
    const counters = element("div");
    counters.className = "ds-stats ds-directions";
    renderStats(counters, [
      [ins.length, detailed ? "Flux entrants non agrégés" : "Flux entrants visibles"],
      [outs.length, detailed ? "Flux sortants non agrégés" : "Flux sortants visibles"],
    ]);
    inspector.append(counters);
    add("Type de composant", types.get(node.id) ?? kindLabels[classifyComponent(node)]);
    if (classifyComponent(node, types.get(node.id)) === "eip") {
      const topics = new Set(
        graph.components
          .filter((component) => classifyComponent(component, types.get(component.id)) === "topic")
          .map((component) => component.id),
      );
      add("Flux consommés depuis un topic", String(ins.filter((flow) => topics.has(flow.source)).length));
      add("Flux produits vers un topic", String(outs.filter((flow) => topics.has(flow.target)).length));
    }
    detail.className = "ds-node-details";
    if (view === "architecture") business.componentActions(node, inspector);
    const lineage = view === "architecture" && business.active() ? null : componentLineage?.(node.name);
    if (lineage) inspector.append(lineage);
    const classification = element("select");
    const detected = classifyComponent(node);
    classification.append(option("", "Automatique · " + kindLabels[detected]));
    for (const type of Object.keys(componentKinds)) classification.append(option(type, type));
    classification.value = types.get(node.id) ?? "";
    classification.onchange = () => {
      const value = classification.value;
      if (value && Object.hasOwn(componentKinds, value)) types.set(node.id, value as ComponentOverride);
      else types.delete(node.id);
      render();
      inspector.querySelector("select")?.focus({ preventScroll: true });
    };
    const explore = action("Explorer les dépendances", () => focusOn(node.id));
    explore.className = "ds-primary ds-explore";
    inspector.append(explore);
    if (branchGraph()?.components.some((component) => component.id === node.id)) {
      const expand = action("Voir les flux suivants", () => {
        expandOutgoing(node.id);
        get("expand-outgoing").focus({ preventScroll: true });
      });
      expand.id = "expand-outgoing";
      const actions = element("div");
      actions.className = "ds-toolbar";
      actions.append(expand);
      if (openedSources.size) {
        const clear = action("Effacer le chemin", () => {
          openedSources.clear();
          outgoingFeedback = undefined;
          outgoingAnnouncement.textContent = "";
          showSelection(next);
          get("expand-outgoing").focus({ preventScroll: true });
        });
        clear.className = "ds-quiet";
        actions.append(clear);
      }
      inspector.append(actions);
      if (outgoingFeedback?.id === node.id) inspector.append(element("p", outgoingFeedback.message));
    }
    const peers = new Map(
      graph.components.map((other) => [other.id, mapLabels.get(other.id) ?? (other.name || other.technicalName)]),
    );
    for (const [name, flows] of [
      ["Entrants", ins],
      ["Sortants", outs],
    ] as const) {
      if (!flows.length) continue;
      const group = element("section");
      group.className = "ds-relations";
      group.append(element("h4", name + " · " + flows.length));
      const incoming = name === "Entrants";
      for (const flow of flows) {
        const button = action("", () => showSelection({ kind: "flow", id: flow.id }));
        const arrow = element("span", incoming ? "←" : "→");
        arrow.setAttribute("aria-hidden", "true");
        const peer = element("span", peers.get(incoming ? flow.source : flow.target) ?? "—");
        const caption = element("small", flow.name || flow.id);
        button.dataset.exchange = flow.exchange;
        button.title = peer.textContent + " · " + caption.textContent;
        button.append(arrow, peer, caption);
        group.append(button);
      }
      inspector.append(group);
    }
    inspector.append(detail, field("Type de composant (session)", classification));
  }

  function buildFilters() {
    filterBox.replaceChildren();
    for (const column of FILTERS) {
      const select = element("select");
      select.append(option("*", "Tous"));
      for (const value of optionsFor(dataset, column)) select.append(option("v:" + value, value || "(Non renseigné)"));
      select.onchange = () => {
        if (select.value === "*") filters.delete(column);
        else filters.set(column, select.value.slice(2));
        render();
      };
      filterBox.append(field(HEADERS[column], select));
    }
    focus.replaceChildren(option("", "Choisir un composant"));
    for (const node of [...dataset.graph.components].sort((a, b) =>
      (a.name || a.technicalName).localeCompare(b.name || b.technicalName, "fr"),
    )) {
      focus.append(option(node.id, node.name || node.technicalName));
    }
  }

  function flowButton(row: ImportedRow) {
    return action(getValue(row, COLUMN.name) || row.id, () => showSelection({ kind: "flow", id: row.id }));
  }

  function focusOn(id: string) {
    selection = null;
    focus.value = id;
    switchView("impact");
    showSelection({ kind: "node", id });
  }

  function renderTable() {
    table.replaceChildren();
    if (view === "volume") {
      const select = element("select");
      for (const column of VOLUME) select.append(option(String(column), HEADERS[column]));
      select.value = String(metric);
      select.onchange = () => {
        metric = Number(select.value);
        renderTable();
      };
      table.append(field("Métrique de volumétrie", select));
      const ranked = rankVolumes(projection.rows, metric);
      table.append(
        element(
          "p",
          ranked.length + "/" + projection.rows.length + " flux renseignés. Les maxima ne sont pas un trafic réel.",
        ),
      );
      const list = element("ol");
      for (const item of ranked.slice(0, 100)) {
        const li = element("li");
        li.append(flowButton(item.row), doc.createTextNode(" — " + item.value.toLocaleString("fr")));
        list.append(li);
      }
      table.append(list);
      return;
    }
    const result = element("table");
    const head = element("thead");
    const columns = [
      COLUMN.name,
      COLUMN.caller,
      COLUMN.callee,
      COLUMN.exchange,
      COLUMN.protocol,
      COLUMN.middleware,
      COLUMN.state,
      COLUMN.security,
    ];
    const title = element("tr");
    for (const column of columns) title.append(element("th", HEADERS[column]));
    head.append(title);
    result.append(head);
    const body = element("tbody");
    for (const row of projection.rows) {
      const tr = element("tr");
      for (const column of columns) {
        const td = element("td", column === COLUMN.name ? "" : getValue(row, column));
        if (column === COLUMN.name) td.append(flowButton(row));
        tr.append(td);
      }
      body.append(tr);
    }
    result.append(body);
    table.append(result);
  }

  function refreshGraph() {
    if (view === "architecture" && business.active()) {
      const { rules, rows, columns } = architectureProfileState();
      renderer.update(
        business.scene((graph) => ({
          ...createScene(
            { ...projection, graph },
            types,
            color.value as ColorMode,
            "architecture",
            labels.checked,
            mapLabels,
            rules,
          ),
          architectureZones: true,
          architectureGrid: {
            rows,
            columns: columns.map((col) =>
              col.id === "external" && col.label === defaultArchitectureGrid.columns[3]?.label
                ? { ...col, label: "Autres groupes et SI externes" }
                : col,
            ),
          },
        })),
      );
    } else if (view === "groups" && topology) {
      const active = topology.groups.find((group) => group.id === groupId);
      renderer.update(
        active
          ? createScene(
              { ...projection, graph: groupGraph(projection.graph, active) },
              types,
              color.value as ColorMode,
              layout.value,
              labels.checked,
            )
          : aggregateScene(
              topology,
              resolveLayout(
                layout.value === "architecture" ? "auto" : layout.value,
                topology.groups.length,
                topology.edges.length,
              ),
              labels.checked,
            ),
      );
    } else {
      const scene = createScene(
        projection,
        types,
        color.value as ColorMode,
        view === "architecture" ? "architecture" : layout.value,
        labels.checked,
        view === "middleware" || view === "security" ? undefined : mapLabels,
        view === "architecture" ? architectureProfileState().rules : undefined,
      );
      const { rows, columns } = architectureProfileState();
      const horizontal =
        layout.value === "columns"
          ? "always"
          : layout.value === "auto" && scene.nodes.length <= 100 && scene.edges.length <= 600
            ? "auto"
            : false;
      renderer.update(
        view === "architecture"
          ? { ...scene, architectureZones: true, architectureGrid: { rows, columns } }
          : { ...scene, cards: true, columns: horizontal, layout: horizontal ? "architecture" : scene.layout },
      );
    }
  }

  function showLayoutFeedback(message: string, pending: boolean, error = false) {
    layoutPending = pending;
    layoutFeedback.hidden = !message;
    layoutProgress.hidden = !pending;
    status(layoutStatus, message, error);
    graphFrame.setAttribute("aria-busy", String(pending));
    exportPng.disabled = pending;
  }

  async function renderWithLayoutFeedback(rebuild: () => void) {
    const ticket = ++layoutTicket;
    showLayoutFeedback("Calcul de la disposition…", true);
    await afterPaint();
    if (ticket !== layoutTicket) return;
    try {
      rebuild();
      await afterPaint();
      if (ticket === layoutTicket) showLayoutFeedback("Disposition appliquée.", false);
    } catch {
      if (ticket === layoutTicket)
        showLayoutFeedback("Disposition impossible. Changez de vue ou de filtre pour réessayer.", false, true);
    }
  }

  function render() {
    // A view/filter/import change owns the rendering from here; discard a queued layout.
    if (layoutPending) layoutTicket++;
    if (!layoutFeedback.hidden) showLayoutFeedback("", false);
    renderView();
  }

  function renderView() {
    outgoingFeedback = undefined;
    outgoingAnnouncement.textContent = "";
    if (matrixPair) {
      matrixPair = null;
      showSelection(null, false);
    }
    projection = project(dataset, {
      search: search.value,
      filters,
      focus: view === "impact" ? focus.value : "",
      depth: Number(depth.value),
      direction: direction.value as Direction,
    });
    const architecture = view === "architecture";
    if (architecture) {
      const counts = new Map<ComponentKind, number>();
      for (const component of dataset.graph.components) {
        const kind = classifyComponent(component, types.get(component.id));
        counts.set(kind, (counts.get(kind) ?? 0) + 1);
      }
      for (const [kind, label] of ARCHITECTURE_TYPES) {
        const counter = kindCountLabels.get(kind);
        if (counter) counter.textContent = label + " (" + (counts.get(kind) ?? 0) + ")";
      }
      projection = filterComponentName(
        filterComponentKinds(projection, hiddenKinds, types),
        architectureSearch.value,
        hideArchived.checked,
      );
      if (
        selection &&
        (selection.kind === "node"
          ? !projection.graph.components.some((component) => component.id === selection?.id)
          : !projection.graph.flows.some((flow) => flow.id === selection?.id))
      )
        showSelection(null, false);
    }
    architectureToolbar.show(architecture);
    if (architecture) {
      business.update(projection.graph, types);
      architectureToolbar.showLocator(business.canLocate());
      architectureToolbar.showSharedSearch(search.value);
    }
    get("architecture-filters").hidden = !architecture;
    get("layout-field").hidden = architecture;
    const columnOption = layout.querySelector<HTMLOptionElement>('option[value="columns"]');
    if (columnOption) columnOption.hidden = view === "groups";
    get("architecture-empty").hidden = !architecture || projection.graph.components.length > 0;
    get("summary").classList.toggle("ds-kpis", isAnalysis());
    get("summary").classList.toggle("ds-inline", view === "global");
    const summary = summarize(projection.graph);
    const distribution = get("exchange-distribution");
    if (architecture) {
      const profile = architectureProfileState();
      const placements = assignArchitectureRules(projection.graph.components, profile.rules);
      const customized = customArchitectureGrid(profile);
      const layers = new Set(
        projection.graph.components
          .map((node) => {
            const kind = classifyComponent(node, types.get(node.id));
            if (!placements.size && !customized) return internalArchitectureTier(kind);
            return profile.rules[placements.get(node) ?? -1]?.row ?? defaultArchitecturePlacement(kind).row;
          })
          .filter((tier) => tier !== undefined),
      );
      if (customized && summary.components) {
        for (const { id } of profile.rows) if (id >= defaultArchitectureGrid.rows.length) layers.add(id);
      }
      renderStats(get("summary"), [
        [summary.components, summary.components === 1 ? "composant" : "composants"],
        [summary.flows, "flux"],
        [layers.size, layers.size === 1 ? "couche" : "couches"],
      ]);
    } else {
      renderStats(get("summary"), [
        [summary.components, "composants"],
        [summary.flows, "flux"],
        [summary.synchronous, "synchrones", "sync"],
        [summary.asynchronous, "asynchrones", "async"],
        [summary.unknown, "non renseignés/autres", "other"],
      ]);
    }
    distribution.hidden = architecture;
    const counts = [summary.synchronous, summary.asynchronous, summary.unknown];
    const percent = (count: number) => (summary.flows ? Math.round((count / summary.flows) * 100) : 0);
    for (const [index, segment] of Array.from(distribution.querySelectorAll("span")).entries()) {
      segment.style.flexGrow = String(counts[index] ?? 0);
    }
    const description = counts.map(percent);
    const distributionLabel = `Synchrones : ${description[0]} % · Asynchrones : ${description[1]} % · Autres : ${description[2]} %`;
    distribution.setAttribute("aria-label", distributionLabel);
    distribution.title = distributionLabel;
    const advanced = view === "groups" || view === "dsm" || view === "metrics";
    topology = advanced ? analyzeTopology(projection.graph) : null;
    const tabular = view === "volume" || view === "table" || view === "dsm" || view === "metrics";
    table.hidden = !tabular;
    graphElement.hidden = tabular;
    graphFrame.hidden = tabular;
    get("graph-tools").hidden = tabular;
    get("legend").hidden = tabular;
    graphHint.hidden = tabular;
    graphHint.textContent = architecture
      ? defaultGraphHint + " · Mode focus : remonter les appelants jusqu’aux racines visibles."
      : defaultGraphHint;
    if (branchGraph()) graphHint.textContent = "Molette : zoom · Double-clic en mode focus : voir les flux suivants.";
    get("focus-controls").hidden = view !== "impact";
    const groupControls = get("group-controls");
    groupControls.hidden = view !== "groups";
    const overview = view === "groups" && !topology?.groups.some((group) => group.id === groupId);
    const grouped = architecture && business.active();
    get("minimap").hidden = grouped && !business.detailGraph();
    if (grouped)
      graphHint.textContent = business.detailGraph()
        ? "La carte se limite aux composants affichés. Les groupes voisins restent repliés."
        : "Sélectionne un groupe pour l’explorer ou une flèche pour voir les flux qui la composent.";

    color.disabled = overview || (grouped && !business.detailGraph());
    if (view === "groups" && topology) {
      const select = element("select");
      select.append(option("", "Tous les groupes"));
      for (const group of topology.groups)
        select.append(option(group.id, group.label + " (" + group.members.length + ")"));
      const active = topology.groups.find((group) => group.id === groupId);
      groupId = active?.id ?? "";
      select.value = groupId;
      select.onchange = () => {
        groupId = select.value;
        selection = null;
        render();
        showSelection(null);
      };
      groupControls.replaceChildren(
        field("Niveau de cartographie", select),
        element(
          "p",
          topology.groups.length +
            " groupes · " +
            topology.edges.length +
            " liaisons agrégées. Groupes indicatifs, non métier.",
        ),
      );
      get("legend").textContent = active
        ? "Flux internes du groupe ; revenir aux groupes pour les échanges externes. " + COMPONENT_LEGEND
        : "Épaisseur des liaisons : nombre de flux agrégés, boucles internes comprises. Ouvrez un groupe ou la cartographie pour voir les formes des composants.";
      refreshGraph();
    } else if (view === "dsm" && topology) {
      renderMatrix(
        table,
        projection.graph,
        topology,
        matrix,
        (next) => {
          matrix = next;
          const active = doc.activeElement?.id;
          render();
          if (active) doc.getElementById(active)?.focus({ preventScroll: true });
        },
        (label, flows) => {
          matrixPair = { label, flows, page: 0 };
          showMatrixPair();
        },
      );
    } else if (view === "metrics" && topology) {
      renderMetrics(table, projection.graph, topology, focusOn);
    } else if (tabular) renderTable();
    else {
      get("legend").textContent = grouped
        ? "Les traits chiffrés regroupent les flux techniques réels. Sélectionne une flèche pour voir les échanges d’origine."
        : FLOW_LEGEND +
          " " +
          (architecture
            ? "SI interne à gauche · DESIR (ESB) à la frontière · SI externes à droite. Les flèches suivent les flux du fichier."
            : view === "global"
              ? "Cartes : type et nombre de flux visibles. Formes dans Architecture et Groupes · " + COMPONENT_LEGEND
              : COMPONENT_LEGEND);
      refreshGraph();
    }
    if (selection || grouped || (isAnalysis() && !matrixPair)) showSelection(selection, false);
    else renderer.highlight(null, false, focusMode.checked);
  }

  function switchView(next: View, restoring = false) {
    if (!restoring) openedSources.clear();
    outgoingFeedback = undefined;
    const keep =
      !restoring &&
      next !== "groups" &&
      view !== "groups" &&
      selection &&
      (selection.kind === "node" ? dataset.graph.components : dataset.graph.flows).some(
        (item) => item.id === selection?.id,
      )
        ? selection
        : null;
    if (!restoring && (next === "architecture") !== (view === "architecture")) {
      const current = edgeRouting.value;
      edgeRouting.value = alternateRouting;
      alternateRouting = current;
    }
    applyRouting();
    view = next;
    workspace.dataset.explorerView = next;
    workspace.classList.toggle("map-workbench", ["global", "impact", "security", "middleware"].includes(next));
    setPanel(
      searchPanel,
      "toggle-filters",
      next === "architecture" ? architectureFiltersVisible : standardFiltersVisible,
    );
    matrixPair = null;
    if (next === "impact" && keep?.kind === "node" && !restoring) focus.value = keep.id;
    showSelection(keep, false);
    for (const button of doc.querySelectorAll<HTMLButtonElement>("[data-view]")) {
      button.setAttribute("aria-pressed", String(button.dataset.view === next));
      if (button.dataset.view === next)
        get("view-title").textContent = next === "architecture" ? "Carte des flux" : button.textContent;
    }
    if (!restoring) color.value = next === "middleware" ? "middleware" : next === "security" ? "security" : "exchange";
    if (!restoring && next === "architecture") void renderWithLayoutFeedback(renderView);
    else {
      render();
      if (!restoring && workspace.classList.contains("map-workbench")) renderer.fit();
    }
  }

  function replace(next: Dataset, label: string) {
    dataset = next;
    business.resetDataset();
    mapLabels = componentMapLabels(next.graph.components);
    groupId = "";
    matrix = initialMatrix;
    matrixPair = null;
    filters.clear();
    types.clear();
    search.value = "";
    architectureSearch.value = "";
    hideArchived.checked = false;
    selection = null;
    buildFilters();
    status(info, label + " · " + next.matched + "/25 colonnes reconnues · " + next.skipped + " lignes ignorées");
    missingColumns.open = false;
    missingColumns.hidden = next.missing.length === 0;
    missingColumnList.textContent = next.missing.join(", ");
    if (next.graph.components.length > 100) switchView("groups");
    else render();
    showSelection(null);
  }

  function reportStorage(message: string, error = false) {
    storageInfo.hidden = false;
    status(storageInfo, message, error);
  }

  function queueStorage(operation: (isLatest: () => boolean) => Promise<void>, failure: string) {
    pendingStorageJobs++;
    const revision = ++storageRevision;
    const isLatest = () => revision === storageRevision;
    clearImport.disabled = true;
    storageQueue = storageQueue.then(async () => {
      try {
        await operation(isLatest);
      } catch {
        if (isLatest()) reportStorage(failure, true);
      } finally {
        pendingStorageJobs--;
        clearImport.disabled = pendingStorageJobs > 0;
      }
    });
  }

  function rememberImport(result: ImportResult) {
    if (!lastImport) return;
    reportStorage("Mémorisation locale du dernier import…");
    queueStorage(async (isLatest) => {
      await lastImport.save(result);
      clearImport.hidden = false;
      if (isLatest()) storageInfo.hidden = true;
    }, "Import utilisable, mais non mémorisé. Le dernier import mémorisé n’a pas été remplacé.");
  }

  async function restoreImport(store: LastImportStore) {
    const ticket = serial;
    const revision = storageRevision;
    file.disabled = true;
    reportStorage("Recherche du dernier import sur cet appareil…");
    try {
      const restored = await store.load();
      if (revision !== storageRevision) return;
      if (restored) {
        clearImport.hidden = false;
        if (ticket === serial) {
          replace(restored.dataset, restored.label);
          onSource?.(restored.label);
        }
        storageInfo.hidden = true;
      } else storageInfo.hidden = true;
    } catch {
      if (revision !== storageRevision) return;
      clearImport.hidden = false;
      reportStorage(
        "Le dernier import n’a pas pu être restauré. Tu peux importer un fichier ou effacer la copie locale.",
        true,
      );
    } finally {
      if (ticket === serial) file.disabled = false;
    }
  }

  function busy(value: boolean) {
    file.disabled = value;
    cancel.disabled = !value;
    cancel.hidden = !value;
    progress.hidden = !value;
    get("workspace").setAttribute("aria-busy", String(value));
  }

  // Allow the browser to paint the loading state before synchronous parsing or rendering.
  function afterPaint(): Promise<void> {
    return new Promise((resolve) => {
      const fallback = setTimeout(resolve, 100);
      doc.defaultView?.requestAnimationFrame(() => {
        doc.defaultView?.requestAnimationFrame(() => {
          clearTimeout(fallback);
          resolve();
        });
      });
    });
  }

  async function importFile(selected: File) {
    const ticket = ++serial;
    busy(true);
    status(info, "Lecture du fichier…");
    try {
      if (selected.size > 80_000_000) throw new Error("Fichier supérieur à 80 Mo.");
      await afterPaint();
      if (ticket !== serial) return;
      const bytes = await selected.arrayBuffer();
      if (ticket !== serial) return;
      status(info, "Analyse et validation des flux…");
      await afterPaint();
      if (ticket !== serial) return;
      const result = await importer.read(selected.name, bytes);
      if (ticket !== serial) return;
      status(info, "Construction de la cartographie…");
      await afterPaint();
      if (ticket === serial) {
        replace(result.dataset, result.label);
        onSource?.(result.label);
        rememberImport(result);
      }
    } catch (error) {
      if (ticket === serial)
        status(
          info,
          "Import impossible : " +
            (error instanceof Error ? error.message : "format invalide") +
            " · Jeu précédent conservé.",
          true,
        );
    } finally {
      if (ticket === serial) {
        busy(false);
        file.value = "";
      }
    }
  }

  for (const [kind, label] of ARCHITECTURE_TYPES) {
    const input = element("input");
    input.type = "checkbox";
    input.checked = true;
    input.onchange = () => {
      if (input.checked) hiddenKinds.delete(kind);
      else hiddenKinds.add(kind);
      void renderWithLayoutFeedback(renderView);
    };
    const field = element("label");
    field.className = "ds-check";
    const symbol = element("img");
    symbol.className = "architecture-kind-icon";
    symbol.src = renderer.kindIcon(kind);
    symbol.alt = "";
    const countLabel = element("span", label);
    kindCountLabels.set(kind, countLabel);
    field.append(input, symbol, countLabel);
    get("architecture-types").append(field);
  }
  renderer.onSelect((next) => {
    showSelection(next);
    workspace.dispatchEvent(new Event("explorationchange", { bubbles: true }));
  });
  renderer.onActivateNode?.(expandOutgoing);
  focusMode.onchange = () => {
    if (!focusMode.checked) openedSources.clear();
    outgoingFeedback = undefined;
    outgoingAnnouncement.textContent = "";
    render();
  };
  renderer.onZoom((level) => {
    get("zoom-level").textContent = Math.round(level * 100) + " %";
  });
  for (const button of doc.querySelectorAll<HTMLButtonElement>("[data-view]"))
    button.onclick = () => switchView(button.dataset.view as View);
  for (const control of [focus, direction, depth, color, labels]) control.onchange = render;
  edgeRouting.onchange = applyRouting;
  applyRouting();
  layout.onchange = () => {
    if (graphFrame.hidden) return;
    void renderWithLayoutFeedback(() => {
      refreshGraph();
      highlightFocus(selection);
    });
  };
  search.oninput = render;
  architectureSearch.oninput = render;
  hideArchived.onchange = render;
  file.onchange = () => {
    const selected = file.files?.[0];
    if (selected && !file.disabled) void importFile(selected);
  };
  cancel.onclick = () => {
    serial++;
    busy(false);
    file.value = "";
    status(info, "Import annulé · Jeu précédent conservé.");
  };
  clearImport.onclick = () => {
    if (!lastImport || clearImport.disabled) return;
    queueStorage(async () => {
      await lastImport.clear();
      clearImport.hidden = true;
      reportStorage("Import mémorisé effacé. La vue actuelle ne change pas.");
    }, "Impossible d’effacer l’import mémorisé. Ferme les autres fenêtres de Component Flow Explorer et réessaie.");
  };
  get("demo").onclick = () => {
    serial++;
    busy(false);
    file.value = "";
    replace(syntheticDataset(), "Données fictives");
    onSource?.(null);
  };
  get("reset").onclick = () => {
    openedSources.clear();
    filters.clear();
    search.value = "";
    architectureSearch.value = "";
    hideArchived.checked = false;
    buildFilters();
    render();
  };
  get("toggle-inspector").onclick = () => setPanel(inspector, "toggle-inspector", Boolean(inspector.hidden));
  get("toggle-filters").onclick = () => {
    const visible = Boolean(searchPanel.hidden);
    if (view === "architecture") architectureFiltersVisible = visible;
    else standardFiltersVisible = visible;
    setPanel(searchPanel, "toggle-filters", visible);
  };
  for (const [id, key] of [
    ["filter-width", "filterWidth"],
    ["inspector-width", "inspectorWidth"],
  ] as const) {
    const control = get<HTMLSelectElement>(id);
    control.onchange = () => {
      workspace.dataset[key] = control.value;
      if (!graphElement.hidden) renderer.fit();
    };
  }
  fullscreen.hidden = !doc.fullscreenEnabled;
  fullscreen.onclick = async () => {
    try {
      if (doc.fullscreenElement === workspace) await doc.exitFullscreen();
      else await workspace.requestFullscreen();
    } catch {
      status(info, "Plein écran indisponible.", true);
    }
  };
  doc.addEventListener("fullscreenchange", () => {
    const active = doc.fullscreenElement === workspace;
    fullscreen.setAttribute("aria-pressed", String(active));
    fullscreen.textContent = active ? "Quitter le plein écran" : "Plein écran";
    if (!graphElement.hidden) renderer.fit();
  });
  get("fit").onclick = () => renderer.fit();
  get("zoom-in").onclick = () => renderer.zoom(1.25);
  get("zoom-out").onclick = () => renderer.zoom(0.8);
  get("csv").onclick = () =>
    save(
      "flux-filtres.csv",
      new Blob([csvExport([HEADERS, ...projection.rows.map((row) => row.values)])], { type: "text/csv;charset=utf-8" }),
    );
  exportPng.onclick = async () => {
    try {
      const bytes = await renderer.png();
      save("cartographie.png", new Blob([new Uint8Array(bytes).buffer], { type: "image/png" }));
    } catch {
      status(info, "Export PNG impossible.", true);
    }
  };
  workspace.dataset.explorerView = view;
  workspace.classList.add("map-workbench");
  replace(dataset, "Données fictives");
  onSource?.(null);
  if (lastImport) void restoreImport(lastImport);
  return {
    syncViewport: () => renderer.resize(),
    clearSelection() {
      matrixPair = null;
      showSelection(null);
    },
    dataset: () => dataset,
    route: () => [
      view,
      selection,
      groupId,
      matrixPair?.label,
      view === "architecture" ? business.route() : null,
      [...openedSources],
    ],
    capture() {
      const saved = {
        view,
        selection,
        metric,
        groupId,
        matrix,
        matrixPair: matrixPair ? { ...matrixPair } : null,
        standardFiltersVisible,
        architectureFiltersVisible,
        alternateRouting,
        hidden: inspector.hidden,
      };
      const values = [
        search,
        architectureSearch,
        focus,
        direction,
        depth,
        layout,
        edgeRouting,
        color,
        ...filterBox.querySelectorAll("select"),
      ].map((control) => [control, control.value] as const);
      const checks = [
        labels,
        hideArchived,
        focusMode,
        ...get("architecture-types").querySelectorAll<HTMLInputElement>("input[type=checkbox]"),
      ].map((control) => [control, control.checked] as const);
      const previousSources = new Set(openedSources);
      const previousFilters = new Map(filters),
        kinds = new Set(hiddenKinds),
        restoreBusiness = business.capture(),
        viewport = renderer.captureViewport?.();
      return () => {
        ({ metric, groupId, matrix, standardFiltersVisible, architectureFiltersVisible, alternateRouting } = saved);
        for (const [control, value] of values) control.value = value;
        for (const [control, value] of checks) control.checked = value;
        filters.clear();
        previousFilters.forEach((value, key) => filters.set(key, value));
        hiddenKinds.clear();
        kinds.forEach((kind) => hiddenKinds.add(kind));
        restoreBusiness();
        switchView(saved.view, true);
        openedSources = new Set(previousSources);

        matrixPair = saved.matrixPair;
        if (matrixPair && !saved.selection) showMatrixPair();
        else showSelection(saved.selection, false);
        setPanel(inspector, "toggle-inspector", !saved.hidden);
        viewport?.();
      };
    },
    open(kind: "node" | "flow" | "middleware", id: string) {
      selection = null;
      search.value = "";
      filters.clear();
      if (kind === "middleware") filters.set(COLUMN.middleware, id);
      filterBox.querySelectorAll("select").forEach((control, i) => {
        control.value = kind === "middleware" && FILTERS[i] === COLUMN.middleware ? "v:" + id : "*";
      });
      if (kind === "node") focusOn(id);
      else if (kind === "flow") {
        switchView("table");
        showSelection({ kind, id });
      } else switchView("middleware");
    },
    refreshInspector: () => showSelection(selection, false),
    setBusinessLineage(lineage: LineageDataset) {
      business.setLineage(lineage);
      if (view === "architecture") {
        selection = null;
        render();
      }
    },
  };
}
