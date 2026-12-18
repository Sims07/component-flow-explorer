import { neighborhood, reachableNeighborhood } from "../domain/graph";
import type { Direction } from "../domain/graph";
import type { DependencyGraph, Flow } from "../domain/model";
import type { SsaDataset, SsaSystem } from "../domain/ssa-import";
import { aggregateSsaPatrimoines } from "../domain/ssa-patrimoine";
import type { SsaPatrimoineGroup } from "../domain/ssa-patrimoine";
import { analyzeTopology } from "../domain/topology";
import type { GraphRenderer, GraphScene, Selection } from "../ports/graph-renderer";
import { action, element, field, option, renderStats, type Stat } from "../../shared/ui/design-system/controls";
import { initialMatrix, renderMatrix, renderMetrics } from "./topology";
import type { MatrixState, TopologyPresentation } from "./topology";
import { legendEntries, macroColors, missingMacroColor, patrimoineLinkColors } from "./ssa-legend";

type Mode = "ssa" | "patrimoine";
type MacroLayout = Exclude<GraphScene["layout"], "architecture">;
const layouts: Readonly<Record<MacroLayout, string>> = {
  grid: "Grille",
  circle: "Cercle",
  breadthfirst: "Hiérarchique",
  cose: "Force dirigée",
};
type View = "map" | "impact" | "dsm" | "metrics" | "exchanges";
type Drilldown =
  { kind: "exchange"; flowId: string } | { kind: "flow-list"; label: string; flowIds: readonly string[] };
interface ViewPreferences {
  readonly view: View;
  readonly layout: MacroLayout | "";
  readonly showCounts: boolean;
  readonly state: string;
  readonly patrimoine: string;
  readonly focusTarget: string;
  readonly direction: string;
  readonly depth: string;
  readonly matrix: MatrixState;
  readonly selected: Selection | null;
  readonly drilldown: Drilldown | null;
  readonly exchangePage: number;
}
const defaultPreferences: ViewPreferences = {
  view: "map",
  layout: "",
  showCounts: false,
  state: "",
  patrimoine: "",
  focusTarget: "",
  direction: "incoming",
  depth: "2",
  matrix: { ...initialMatrix, grouped: false },
  selected: null,
  drilldown: null,
  exchangePage: 0,
};
const VIEWS: readonly [View, string][] = [
  ["map", "Cartographie"],
  ["impact", "Impact"],
  ["dsm", "Matrice DSM"],
  ["metrics", "Cycles et métriques"],
  ["exchanges", "Échanges"],
];
const EMPTY: DependencyGraph = { components: [], flows: [] };
const PAGE = 30;
const UNKNOWN = "Non renseigné";
const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
const projectionLabel = (mode: Mode): TopologyPresentation => ({
  idPrefix: "ssa-",
  item: mode === "ssa" ? "Sous-système applicatif" : "Patrimoine",
  items: mode === "ssa" ? "Sous-systèmes applicatifs" : "Patrimoines",
  exchanges: "échanges",
  macro: true,
  aggregate: mode === "patrimoine",
});

function paginatedList<T>(
  items: readonly T[],
  row: (item: T) => HTMLElement,
  label: string,
  initialPage = 0,
  pageChanged?: (page: number) => void,
) {
  const section = element("div");
  section.className = "ssa-rows";
  const list = element("div");
  list.className = "ds-action-stack";
  section.append(list);
  let page = Math.min(initialPage, Math.max(0, Math.ceil(items.length / PAGE) - 1));
  const step = (direction: number) => {
    page += direction;
    pageChanged?.(page);
    render();
  };
  const previous = action("Précédents", () => step(-1));
  const next = action("Suivants", () => step(1));
  const count = element("output");
  count.setAttribute("aria-label", label);
  const pagination = element("div");
  pagination.className = "ds-segment";
  pagination.setAttribute("role", "group");
  pagination.setAttribute("aria-label", "Pagination");
  pagination.append(previous, count, next);
  if (items.length > PAGE) section.append(pagination);
  function render() {
    list.replaceChildren(...items.slice(page * PAGE, (page + 1) * PAGE).map(row));
    previous.disabled = page === 0;
    next.disabled = (page + 1) * PAGE >= items.length;
    count.textContent = page * PAGE + 1 + "–" + Math.min((page + 1) * PAGE, items.length) + " / " + items.length;
  }
  render();
  return section;
}

function safeProjectLink(value: string) {
  try {
    const url = new URL(value);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) return null;
    const link = element("a", "Ouvrir le site projet");
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    return link;
  } catch {
    return null;
  }
}

export function mountSsaExplorer(
  container: HTMLElement,
  renderer: GraphRenderer,
  onModeChange?: (mode: Mode) => void,
  overview?: HTMLElement,
  renderLineageLink?: (system: SsaSystem) => HTMLElement | null,
): {
  setDataset(dataset: SsaDataset | null): void;
  setMode(mode: Mode): void;
  analyzeSelection(): boolean;
  route(): unknown;
  capture(): () => void;
  open(id: string, flow: boolean): void;
  resize(): void;
  refreshInspector(): void;
} {
  const count = element("div");
  count.id = "ssa-summary";
  count.className = "ds-stats";
  count.setAttribute("role", "status");
  count.tabIndex = 0;
  const toolbar = element("div");
  toolbar.className = "ds-toolbar ssa-controls";
  const state = element("select");
  const patrimoine = element("select");
  const filterHint = element(
    "p",
    "Le filtre Patrimoine conserve les échanges dont au moins une extrémité est concernée.",
  );
  filterHint.className = "ssa-hint";
  toolbar.append(field("État de l’échange", state), field("Patrimoine", patrimoine));
  const tabs = element("nav");
  tabs.className = "ds-views";
  tabs.setAttribute("aria-label", "Vues de l’exploration SSA");
  const graphFrame = container.querySelector<HTMLElement>("[data-ssa-graph-frame]") ?? element("div");
  const graphLegend = element("p");
  graphLegend.className = "ssa-hint";
  const graphControls = element("div");
  graphControls.className = "ds-toolbar ssa-controls";
  const layout = element("select");
  for (const [value, label] of Object.entries(layouts)) layout.append(option(value, label));
  const graphCounts = element("input");
  graphCounts.type = "checkbox";
  const graphCountsField = element("label");
  graphCountsField.className = "ds-check";
  graphCountsField.append(graphCounts, "Totaux sur les flèches");
  const zoomValue = element("span");
  zoomValue.setAttribute("aria-label", "Niveau de zoom");
  let zoomLevel = 1;
  renderer.onZoom((level) => {
    zoomLevel = level;
    zoomValue.textContent = Math.round(level * 100) + " %";
  });
  const graphUpdate = element("p");
  graphUpdate.setAttribute("role", "status");
  graphUpdate.className = "ssa-hint";
  graphUpdate.hidden = true;
  const colorLegend = element("details");
  colorLegend.open = !(container.ownerDocument.defaultView?.matchMedia?.("(max-width: 820px)").matches ?? false);
  colorLegend.className = "ds-panel ssa-color-legend";
  colorLegend.append(element("summary", "Légende des couleurs"));
  const legendBody = element("div");
  colorLegend.append(legendBody);
  const zoomTools = element("div");
  zoomTools.className = "ds-toolbar ds-zoom";
  zoomTools.setAttribute("role", "group");
  zoomTools.setAttribute("aria-label", "Navigation du graphe");
  function zoomAction(label: string, text: string, perform: () => void) {
    const button = action(text, perform);
    button.title = label;
    button.setAttribute("aria-label", label);
    return button;
  }
  zoomTools.append(
    action("Cadrer", () => renderer.fit()),
    zoomAction("Réduire", "−", () => renderer.zoom(1 / 1.35)),
    zoomValue,
    zoomAction("Agrandir", "+", () => renderer.zoom(1.35)),
    zoomAction("Lire à 100 %", "100 %", () => renderer.zoom(1 / zoomLevel)),
  );
  graphControls.append(field("Disposition", layout), zoomTools, graphCountsField);
  const target = element("select");
  const direction = element("select");
  direction.append(
    option("incoming", "Appelants en amont"),
    option("outgoing", "Appelés en aval"),
    option("both", "Amont et aval"),
  );
  const depth = element("select");
  for (const distance of [1, 2, 3, 5, 10]) {
    depth.append(option(String(distance), String(distance)));
  }
  depth.append(option("all", "Tous les niveaux"));
  depth.value = "2";
  const impactControls = element("div");
  impactControls.className = "ds-toolbar ssa-controls";
  const targetField = field("Sous-système de référence", target);
  impactControls.append(targetField, field("Sens de l’impact", direction), field("Profondeur", depth));
  const help = element("p", "Impact structurel sur les échanges visibles ; ne démontre pas une propagation de panne.");
  help.className = "ssa-hint";
  const panel = element("div");
  panel.className = "ssa-view";
  const inspector = element("aside");
  inspector.className = "ds-panel";
  inspector.setAttribute("aria-label", "Inspecteur SSA");
  const empty = element("p");
  const visuals = element("section");
  visuals.className = "ssa-visuals";
  visuals.append(graphControls, graphUpdate, graphFrame, graphLegend, panel, empty);
  const grid = element("div");
  grid.className = "ssa-workspace";
  grid.append(visuals, colorLegend, inspector);
  container.classList.add("ssa-explorer");
  if (overview) overview.replaceChildren(count);
  container.replaceChildren(...(overview ? [] : [count]), tabs, toolbar, filterHint, impactControls, help, grid);

  let dataset: SsaDataset | null = null;
  let systems = new Map<string, SsaSystem>();
  let originalFlows = new Map<string, Flow>();
  let groups = new Map<string, SsaPatrimoineGroup>();
  let visibleNodes = new Set<string>();
  let visibleLinks = new Map<string, { flows: readonly Flow[]; label: string }>();
  let mode: Mode = "ssa";
  let view: View = defaultPreferences.view;
  let layoutChoice: MacroLayout | "" = "";
  let nodeColors = macroColors([]);
  let stateColors = macroColors([]);
  let matrix = defaultPreferences.matrix;
  let selected: Selection | null = null;
  let drilldown: Drilldown | null = null;
  let focusTarget = "";
  let exchangePage = 0;
  const preferences = new Map<Mode, ViewPreferences>();
  const currentPreferences = (): ViewPreferences => ({
    view,
    layout: layoutChoice,
    showCounts: graphCounts.checked,
    state: state.value,
    patrimoine: patrimoine.value,
    focusTarget,
    direction: direction.value,
    depth: depth.value,
    matrix,
    selected,
    drilldown,
    exchangePage,
  });
  function applyPreferences(value: ViewPreferences) {
    view = value.view;
    layoutChoice = value.layout;
    graphCounts.checked = value.showCounts;
    state.value = value.state;
    patrimoine.value = value.patrimoine;
    focusTarget = value.focusTarget;
    direction.value = value.direction;
    depth.value = value.depth;
    matrix = value.matrix;
    selected = value.selected;
    drilldown = value.drilldown;
    exchangePage = value.exchangePage;
  }
  const buttons = new Map<View, HTMLButtonElement>();
  for (const [viewName, label] of VIEWS) {
    const button = action(label, () => {
      view = viewName;
      selected = null;
      drilldown = null;
      render();
    });
    button.dataset.macroView = viewName;
    buttons.set(viewName, button);
    tabs.append(button);
  }

  const nameOf = (id: string) => {
    const system = systems.get(id);
    return system?.name && system.code && system.name !== system.code
      ? system.name + " (" + system.code + ")"
      : system?.name || system?.code || groups.get(id)?.name || id;
  };
  function flowButton(flow: Flow) {
    const button = action(flow.name || "Échange", () => inspectOriginal(flow));
    button.className = "ds-quiet";
    return button;
  }
  function detailsList(entries: readonly [string, string][]) {
    const list = element("dl");
    for (const [key, value] of entries) list.append(element("dt", key), element("dd", value || "—"));
    return list;
  }
  function resetInspector(hint = "Sélectionnez un nœud, un échange ou une cellule de la matrice.") {
    inspector.replaceChildren(element("h3", "Inspecteur SSA"), element("p", hint));
  }
  function systemDetails(system: SsaSystem) {
    const panel = element("section");
    const link = safeProjectLink(system.projectUrl);
    panel.append(
      detailsList([
        ["Code SSA", system.code],
        ["Patrimoine", system.patrimoine || UNKNOWN],
      ]),
    );
    if (link) panel.append(link);
    const lineage = renderLineageLink?.(system);
    if (lineage) panel.append(lineage);
    return panel;
  }
  function inspectOriginal(flow: Flow) {
    const original = originalFlows.get(flow.id) ?? flow;
    drilldown = { kind: "exchange", flowId: original.id };
    const source = systems.get(original.source);
    const targetSystem = systems.get(original.target);
    if (mode === "ssa" && visibleLinks.has(original.id) && !graphFrame.hidden) {
      selected = { kind: "flow", id: original.id };
      renderer.highlight(selected);
    }
    const items: HTMLElement[] = [
      element("h3", original.name || "Échange"),
      detailsList([
        ["Émetteur", nameOf(original.source)],
        ["Récepteur", nameOf(original.target)],
        ["État", dataset?.states.get(original.id) || UNKNOWN],
      ]),
    ];
    if (mode === "ssa")
      for (const system of [source, targetSystem])
        if (system)
          items.push(
            action("Inspecter " + nameOf(system.id), () => {
              selected = { kind: "node", id: system.id };
              drilldown = null;
              renderer.highlight(selected);
              inspectNode(system.id);
            }),
          );
    if (source) items.push(element("h4", "Projet de l’émetteur"), systemDetails(source));
    if (targetSystem) items.push(element("h4", "Projet du récepteur"), systemDetails(targetSystem));
    inspector.replaceChildren(...items);
  }
  function showFlowSet(label: string, flows: readonly Flow[]) {
    drilldown = { kind: "flow-list", label, flowIds: flows.map((flow) => flow.id) };
    inspector.replaceChildren(
      element("h3", label),
      element("p", flows.length + " échange(s)"),
      paginatedList(flows, flowButton, "Page des échanges inspectés"),
    );
  }
  function focusOn(id: string) {
    if (!Array.from(target.options).some((entry) => entry.value === id)) return;
    focusTarget = id;
    view = "impact";
    drilldown = null;
    selected = { kind: "node", id };
    render();
    buttons.get("impact")?.focus({ preventScroll: true });
  }
  function switchMode(next: Mode) {
    if (mode === next) return;
    preferences.set(mode, currentPreferences());
    mode = next;
    applyPreferences(preferences.get(mode) ?? defaultPreferences);
    render();
  }
  function focusOnMember(id: string) {
    switchMode("ssa");
    onModeChange?.("ssa");
    if (Array.from(target.options).some((entry) => entry.value === id)) {
      focusOn(id);
      return;
    }
    inspectNode(id);
    inspector.append(
      element("p", "Les filtres SSA actuels masquent ce sous-système."),
      action("Effacer les filtres SSA et afficher ce sous-système", () => {
        state.value = patrimoine.value = "";
        render();
        focusOn(id);
      }),
    );
  }
  function inspectNode(id: string) {
    const system = systems.get(id);
    if (system) {
      inspector.replaceChildren(
        element("h3", nameOf(id)),
        systemDetails(system),
        action("Explorer l’impact", () => focusOn(id)),
      );
      return;
    }
    const group = groups.get(id);
    if (!group) return;
    const members = element("details");
    members.append(element("summary", group.memberIds.length + " sous-système(s) applicatif(s)"));
    const memberSystems = group.memberIds.flatMap((id) => {
      const system = systems.get(id);
      return system ? [system] : [];
    });
    members.append(
      paginatedList(
        memberSystems,
        (member) => {
          const entry = element("div");
          entry.append(
            element("h4", nameOf(member.id)),
            systemDetails(member),
            action(member.code ? "Voir le SSA " + member.code : "Voir " + member.name, () => focusOnMember(member.id)),
          );
          return entry;
        },
        "Page des sous-systèmes",
      ),
    );
    inspector.replaceChildren(
      element("h3", group.name),
      members,
      action("Explorer l’impact", () => focusOn(id)),
    );
    if (group.internalFlows.length)
      inspector.append(
        action(group.internalFlows.length + " échange(s) interne(s)", () =>
          showFlowSet(group.name + " · Interne", group.internalFlows),
        ),
      );
  }
  function inspect(selection: Selection | null) {
    if (!selection) {
      resetInspector();
      return;
    }
    if (selection.kind === "node") {
      inspectNode(selection.id);
      return;
    }
    const link = visibleLinks.get(selection.id);
    if (!link?.flows.length) return;
    if (mode === "ssa") inspectOriginal(link.flows[0]!);
    else showFlowSet(link.label, link.flows);
  }
  function refill(select: HTMLSelectElement, values: readonly string[], label: string) {
    const previous = select.value;
    select.replaceChildren(option("", label));
    for (const value of [...new Set(values)].sort(collator.compare))
      select.append(option("v:" + value, value === UNKNOWN ? value + " (déclaré)" : value || UNKNOWN));
    if (Array.from(select.options).some((item) => item.value === previous)) select.value = previous;
  }
  function filteredGraph() {
    if (!dataset) return EMPTY;
    if (!state.value && !patrimoine.value) return dataset.graph;
    const flows = dataset.graph.flows.filter(
      (flow) =>
        (!state.value || "v:" + (dataset?.states.get(flow.id) ?? "") === state.value) &&
        (!patrimoine.value ||
          "v:" + (systems.get(flow.source)?.patrimoine ?? "") === patrimoine.value ||
          "v:" + (systems.get(flow.target)?.patrimoine ?? "") === patrimoine.value),
    );
    const connected = new Set(flows.flatMap((flow) => [flow.source, flow.target]));
    return { components: dataset.graph.components.filter((node) => connected.has(node.id)), flows };
  }
  function flowRows(flows: readonly Flow[]) {
    return paginatedList(
      flows,
      (flow) => {
        const original = originalFlows.get(flow.id) ?? flow;
        const row = element("div");
        row.className = "ssa-exchange-row";
        row.append(
          flowButton(original),
          element("span", nameOf(original.source) + " → " + nameOf(original.target)),
          element("span", dataset?.states.get(original.id) || UNKNOWN),
        );
        return row;
      },
      "Page des échanges",
      exchangePage,
      (page) => {
        exchangePage = page;
      },
    );
  }
  function render() {
    const filtered = filteredGraph();
    const aggregation =
      mode === "patrimoine" ? aggregateSsaPatrimoines({ graph: filtered, systems: [...systems.values()] }) : null;
    groups = new Map(aggregation?.groups.map((group) => [group.id, group]));
    const projection = aggregation?.graph ?? {
      ...filtered,
      components: filtered.components.map((node) => ({ ...node, name: nameOf(node.id) })),
    };
    const targetOptions = [...projection.components].sort((a, b) => collator.compare(a.name, b.name));
    target.replaceChildren(option("", "Choisir…"), ...targetOptions.map((node) => option(node.id, node.name)));
    if (!targetOptions.some((node) => node.id === focusTarget)) focusTarget = "";
    target.value = focusTarget;
    const targetLabel = mode === "ssa" ? "Sous-système de référence" : "Patrimoine de référence";
    if (targetField.firstChild) targetField.firstChild.textContent = targetLabel;
    container.setAttribute("aria-label", mode === "ssa" ? "Sous-systèmes applicatifs" : "Vue par patrimoine");
    for (const [name, button] of buttons) button.setAttribute("aria-pressed", String(view === name));
    const graphView = view === "map" || view === "impact";
    const ready = Boolean(dataset);
    let shown = projection;
    if (view === "impact") {
      const flowDirection = direction.value as Direction;
      shown = !focusTarget
        ? EMPTY
        : depth.value === "all"
          ? reachableNeighborhood(projection, focusTarget, flowDirection)
          : neighborhood(projection, focusTarget, Number(depth.value), flowDirection);
    }
    const showGraph = ready && graphView && shown.components.length > 0;
    graphFrame.hidden = !showGraph;
    graphControls.hidden = !showGraph;
    colorLegend.hidden = !showGraph;
    grid.classList.toggle("ssa-with-color-legend", showGraph);
    graphCountsField.hidden = mode !== "patrimoine";
    const effectiveLayout =
      layoutChoice || (view === "impact" ? "breadthfirst" : mode === "patrimoine" ? "circle" : "grid");
    layout.value = effectiveLayout;
    graphLegend.hidden = !showGraph;
    graphLegend.textContent =
      mode === "ssa"
        ? "Flèche : émetteur vers récepteur. Cliquez sur un nœud ou consultez la liste Échanges."
        : "Une liaison agrège les échanges dans un sens. Les liaisons à un patrimoine non renseigné restent indéterminées.";
    impactControls.hidden = !ready || view !== "impact";
    help.hidden = !ready || view !== "impact";
    toolbar.hidden = !ready;
    filterHint.hidden = !ready || !patrimoine.value;
    tabs.hidden = !ready;
    inspector.hidden = !ready;
    empty.hidden = ready && shown.components.length > 0;
    empty.textContent = !ready
      ? "Importez les échanges de sous-systèmes applicatifs (SSA)."
      : view === "impact" && !target.value
        ? "Choisissez un point de départ pour explorer ses dépendances."
        : "Aucun échange ne correspond aux filtres.";
    const indicators: Stat[] = [
      [shown.components.length, mode === "ssa" ? "SSA" : shown.components.length === 1 ? "patrimoine" : "patrimoines"],
      [shown.flows.length, shown.flows.length === 1 ? "échange" : "échanges"],
    ];
    if (aggregation && view !== "impact")
      indicators.push(
        [aggregation.internalFlowCount, aggregation.internalFlowCount === 1 ? "interne" : "internes"],
        [aggregation.transverseFlowCount, aggregation.transverseFlowCount === 1 ? "transverse" : "transverses"],
        [aggregation.unclassifiedFlowCount, aggregation.unclassifiedFlowCount === 1 ? "indéterminé" : "indéterminés"],
      );
    count.hidden = !ready;
    count.setAttribute(
      "aria-label",
      mode === "ssa" ? "Indicateurs SSA visibles" : "Indicateurs des patrimoines visibles",
    );
    renderStats(count, ready ? indicators : []);
    panel.replaceChildren();
    visibleNodes = new Set(shown.components.map((node) => node.id));
    const edgeState = (flow: Flow) => dataset?.states.get(flow.id) || "";
    const groupedLinks = aggregation?.links
      .filter((link) => visibleNodes.has(link.source) && visibleNodes.has(link.target))
      .map((link) => ({ ...link, id: "patrimoine:" + JSON.stringify([link.source, link.target]) }));
    visibleLinks = new Map(
      groupedLinks?.map((link) => [
        link.id,
        {
          flows: link.flows,
          label: link.unclassified
            ? "Échanges au patrimoine indéterminé"
            : link.internal
              ? "Échanges internes · " + nameOf(link.source)
              : "Échanges entre patrimoines",
        },
      ]) ?? shown.flows.map((flow) => [flow.id, { flows: [flow], label: flow.name }]),
    );
    if (selected && !(selected.kind === "node" ? visibleNodes : visibleLinks).has(selected.id)) selected = null;
    const presentation = projectionLabel(mode);
    if (showGraph) {
      const nodeCategory = (id: string) => {
        const group = groups.get(id);
        if (group) return group.missing ? "" : (systems.get(group.memberIds[0] ?? "")?.patrimoine ?? "");
        return systems.get(id)?.patrimoine ?? "";
      };
      const edges: GraphScene["edges"] = groupedLinks
        ? groupedLinks.map((link) => ({
            id: link.id,
            source: link.source,
            target: link.target,
            label: link.flows.length + " échange(s)",
            exchange: "unknown",
            category: link.unclassified ? "Indéterminé" : link.internal ? "Interne" : "Transverse",
            count: link.flows.length,
          }))
        : shown.flows.map((flow) => ({
            id: flow.id,
            source: flow.source,
            target: flow.target,
            label: flow.name,
            exchange: "unknown",
            category: edgeState(flow),
          }));
      const edgeColors = aggregation ? patrimoineLinkColors : stateColors;
      legendBody.replaceChildren(
        legendEntries("Nœuds : patrimoine", nodeColors, new Set(shown.components.map(({ id }) => nodeCategory(id)))),
        ...(edges.length
          ? [
              legendEntries(
                aggregation ? "Flèches : type de liaison" : "Flèches : état de l’échange",
                edgeColors,
                new Set(edges.map((edge) => edge.category)),
                true,
              ),
            ]
          : []),
      );
      renderer.update({
        nodes: shown.components.map((node) => ({
          id: node.id,
          label: node.name,
          type: nodeCategory(node.id),
          color: nodeColors.get(nodeCategory(node.id))?.color ?? missingMacroColor,
        })),
        edges: edges.map((edge) => ({ ...edge, color: edgeColors.get(edge.category)?.color ?? missingMacroColor })),
        layout: effectiveLayout,
        labels: Boolean(aggregation) && graphCounts.checked,
      });
      renderer.highlight(selected);
    } else if (ready && view === "dsm") {
      renderMatrix(
        panel,
        shown,
        analyzeTopology(shown),
        matrix,
        (next) => {
          matrix = next;
          const focused = container.ownerDocument.activeElement?.id;
          render();
          if (focused) container.ownerDocument.getElementById(focused)?.focus({ preventScroll: true });
        },
        showFlowSet,
        presentation,
      );
    } else if (ready && view === "metrics") {
      renderMetrics(panel, shown, analyzeTopology(shown), focusOn, presentation);
    } else if (ready && view === "exchanges" && shown.flows.length) {
      panel.append(flowRows(shown.flows));
    }
    const visibleFlows = new Map(shown.flows.map((flow) => [flow.id, flow]));
    if (drilldown?.kind === "exchange") {
      const flow = visibleFlows.get(drilldown.flowId);
      if (flow) {
        inspectOriginal(flow);
        return;
      }
    } else if (drilldown?.kind === "flow-list") {
      const flows = drilldown.flowIds.flatMap((id) => {
        const flow = visibleFlows.get(id);
        return flow ? [flow] : [];
      });
      if (flows.length) {
        showFlowSet(drilldown.label, flows);
        return;
      }
    }
    drilldown = null;
    inspect(selected);
  }

  renderer.onSelect((selection) => {
    selected = selection;
    drilldown = null;
    renderer.highlight(selection);
    inspect(selection);
    container.dispatchEvent(new Event("explorationchange", { bubbles: true }));
  });
  state.onchange = patrimoine.onchange = () => {
    matrix = defaultPreferences.matrix;
    exchangePage = 0;
    render();
  };
  target.onchange = () => {
    focusTarget = target.value;
    selected = focusTarget ? { kind: "node", id: focusTarget } : null;
    drilldown = null;
    render();
  };
  direction.onchange = depth.onchange = graphCounts.onchange = render;
  layout.onchange = () => {
    const chosen = layout.value;
    if (!Object.hasOwn(layouts, chosen)) return;
    layoutChoice = chosen as MacroLayout;
    if (chosen !== "cose") {
      render();
      return;
    }
    const browser = container.ownerDocument.defaultView;
    if (!browser) return;
    graphUpdate.textContent = "Calcul de la disposition…";
    graphUpdate.hidden = false;
    browser.requestAnimationFrame(() =>
      browser.requestAnimationFrame(() => {
        try {
          if (layoutChoice === chosen && !graphFrame.hidden) render();
        } finally {
          graphUpdate.hidden = true;
        }
      }),
    );
  };
  render();
  return {
    setDataset(next) {
      dataset = next;
      systems = new Map(next?.systems.map((system) => [system.id, system]));
      nodeColors = macroColors([...systems.values()].map(({ patrimoine }) => patrimoine));
      stateColors = macroColors(next?.states.values() ?? []);
      originalFlows = new Map(next?.graph.flows.map((flow) => [flow.id, flow]));
      preferences.clear();
      refill(state, [...(next?.states.values() ?? [])], "Tous les états");
      refill(
        patrimoine,
        [...systems.values()].map((system) => system.patrimoine),
        "Tous les patrimoines",
      );
      applyPreferences(defaultPreferences);
      render();
    },
    analyzeSelection() {
      if (selected?.kind !== "node" || !visibleNodes.has(selected.id)) return false;
      focusOn(selected.id);
      return true;
    },
    route: () => [view, selected, drilldown, focusTarget],
    capture() {
      const saved = currentPreferences(),
        viewport = renderer.captureViewport?.();
      return () => {
        applyPreferences(saved);
        render();
        viewport?.();
      };
    },
    open(id, flow) {
      applyPreferences(defaultPreferences);
      view = "map";
      render();
      if (flow) {
        const original = originalFlows.get(id);
        if (original) inspectOriginal(original);
      } else {
        selected = { kind: "node", id };
        renderer.highlight(selected);
        inspectNode(id);
      }
    },
    setMode: switchMode,
    refreshInspector() {
      if (selected?.kind === "node") inspectNode(selected.id);
    },
    resize() {
      if (!graphFrame.hidden) {
        renderer.resize();
        renderer.fit();
      }
    },
  };
}
