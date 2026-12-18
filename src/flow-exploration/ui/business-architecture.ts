import {
  businessComponentLimit,
  businessDetail,
  businessOverview,
  indexBusinessLineage,
  type BusinessCluster,
  type BusinessLink,
  type BusinessMode,
  type BusinessPlacement,
} from "../domain/business-architecture";
import { defaultArchitecturePlacement } from "../domain/architecture-rules";
import type { ComponentOverride } from "../domain/component-kind";
import type { LineageDataset } from "../domain/lineage";
import type { Component, DependencyGraph, Flow } from "../domain/model";
import type { GraphScene, RenderEdge, Selection } from "../ports/graph-renderer";
import { action, element, field } from "../../shared/ui/design-system/controls";

const displayName = (node: Component) => node.name || node.technicalName;
const lookup = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const plural = (n: number) => n + (n === 1 ? " composant" : " composants");
const compare = (a: string, b: string) => a.localeCompare(b, "fr", { numeric: true });

function flowEdge(link: BusinessLink): RenderEdge {
  return {
    id: link.id,
    source: link.source,
    target: link.target,
    label: link.flows.length + " flux",
    category: "Flux techniques agrégés",
    color: "#426d8a",
    exchange: "mixed",
    count: link.flows.length,
    alwaysLabel: true,
  };
}

export function mountBusinessArchitecture(
  root: HTMLElement,
  redraw: () => void,
  select: (selection: Selection) => void,
  openFlow: (flow: Flow) => void,
  composition: (id: string) => void,
  slots?: { search: HTMLElement; context: HTMLElement },
) {
  let mode: BusinessMode | "" = "";
  let scope: { id: string; label: string } | null = null;
  let detail: { id: string; label: string } | null = null;
  let focus = "";
  let userPicked = false;
  let index: ReturnType<typeof indexBusinessLineage> | null = null;
  let graph: DependencyGraph = { components: [], flows: [] };
  let placements = new Map<string, BusinessPlacement>();
  let clusters: readonly BusinessCluster[] = [];
  let links: readonly BusinessLink[] = [];
  let snapshot: ReturnType<typeof businessDetail> | null = null;
  let page = 0;
  let inspectorPage = 0;
  let inspectorKey = "";
  let searchExpanded = !slots;

  const header = element("div");
  header.className = "ds-toolbar ds-segment business-modes";
  header.setAttribute("role", "group");
  header.setAttribute("aria-label", "Regroupement de l’architecture");
  header.append(element("span", "Regrouper par"));
  const modes = new Map<BusinessMode | "", HTMLButtonElement>();
  for (const [key, label] of [
    ["", "Aucun"],
    ["patrimoine", "Patrimoine"],
    ["ssa", "SSA"],
  ] as const) {
    const button = action(label, () => {
      userPicked = true;
      reset(key);
      redraw();
    });
    modes.set(key, button);
    header.append(button);
  }

  const context = element("div");
  context.className = "business-context";
  const crumb = element("nav");
  crumb.className = "ds-toolbar business-crumb";
  crumb.setAttribute("aria-label", "Navigation par patrimoine et SSA");
  const heading = element("h3");
  heading.id = "business-architecture-heading";
  heading.tabIndex = -1;
  const summary = element("p");
  summary.setAttribute("role", "status");
  const search = element("input");
  search.type = "search";
  search.placeholder = "Rechercher un composant…";
  const searchField = field("", search);
  const searchLabel = element("span", "Rechercher un composant");
  searchField.prepend(searchLabel);
  searchField.title = "Localiser un composant dans son groupe";
  const matches = element("div");
  matches.className = "business-matches ds-panel ds-action-stack";
  matches.hidden = true;
  slots?.search.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !matches.hidden) {
      event.preventDefault();
      event.stopPropagation();
      search.focus();
      searchExpanded = false;
      matches.hidden = true;
    }
  });
  slots?.search.addEventListener("focusout", (event) => {
    if (!(event.relatedTarget instanceof Node) || !slots.search.contains(event.relatedTarget)) {
      searchExpanded = false;
      matches.hidden = true;
    }
  });
  search.onfocus = () => {
    searchExpanded = true;
    renderMatches();
  };
  search.oninput = () => {
    searchExpanded = true;
    page = 0;
    renderMatches();
  };
  context.append(crumb, heading, summary);
  root.append(header);
  if (slots) {
    slots.context.append(context);
    slots.search.append(searchField, matches);
  } else {
    context.append(searchField, matches);
    root.append(context);
  }

  function reset(next: BusinessMode | "" = "") {
    mode = next;
    scope = detail = null;
    focus = "";
    search.value = "";
  }

  function navigate(run: () => void) {
    run();
    search.value = "";
    redraw();
    heading.focus({ preventScroll: true });
  }

  function toGroup(cluster: BusinessCluster) {
    navigate(() => {
      if (cluster.kind === "patrimoine") {
        mode = "ssa";
        scope = cluster;
        detail = null;
      } else {
        detail = cluster;
        if (cluster.kind === "ssa") scope = cluster.systems[0]?.patrimoine ?? scope;
      }
      focus = "";
    });
  }

  function toComponent(node: Component) {
    const placement = placements.get(node.id);
    if (!placement) return;
    navigate(() => {
      mode = "ssa";
      if ("system" in placement) {
        scope = placement.system.patrimoine;
        detail = placement.system;
      } else {
        scope = null;
        detail = placement.bucket;
      }
      focus = node.id;
    });
    select({ kind: "node", id: node.id });
  }

  function appendPage<T>(
    target: HTMLElement,
    list: readonly T[],
    offset: number,
    label: string,
    make: (entry: T) => HTMLButtonElement,
    change: (page: number) => void,
  ) {
    const size = 16;
    const start = Math.min(offset, Math.max(0, Math.ceil(list.length / size) - 1)) * size;
    const actions = element("div");
    actions.className = "ds-action-stack";
    actions.append(...list.slice(start, start + size).map(make));
    target.append(actions);
    if (list.length <= size) return;
    const pager = element("div");
    pager.className = "ds-toolbar";
    pager.setAttribute("aria-label", label);
    const previous = action("Précédents", () => change(start / size - 1));
    previous.disabled = start === 0;
    const next = action("Suivants", () => change(start / size + 1));
    next.disabled = start + size >= list.length;
    pager.append(
      previous,
      element("span", start + 1 + "–" + Math.min(start + size, list.length) + " sur " + list.length),
      next,
    );
    target.append(pager);
  }

  function renderMatches() {
    const q = lookup(search.value);
    matches.replaceChildren();
    matches.hidden = !(q && searchExpanded);
    if (matches.hidden) return;
    const list = graph.components
      .filter((node) => [node.name, node.technicalName].some((name) => lookup(name).includes(q)))
      .sort((a, b) => compare(displayName(a), displayName(b)));
    if (!list.length) {
      matches.append(element("p", "Aucun composant ne correspond."));
      return;
    }
    appendPage(
      matches,
      list,
      page,
      "Résultats de recherche",
      (node) => {
        const match = placements.get(node.id);
        const label = match && "system" in match ? match.system.label : match?.bucket.label;
        return action(displayName(node) + (label ? " · " + label : ""), () => toComponent(node));
      },
      (value) => {
        page = value;
        renderMatches();
        matches.querySelector("button")?.focus({ preventScroll: true });
      },
    );
  }

  function headerState() {
    for (const [key, button] of modes) button.setAttribute("aria-pressed", String(key === mode));
    context.hidden = !mode;
    if (slots) {
      slots.context.hidden = !mode;
      slots.search.hidden = !(mode && index);
    }
    searchField.hidden = !index;
    if (!mode) {
      matches.hidden = true;
      return;
    }
    crumb.replaceChildren();
    if (scope || mode === "ssa") crumb.append(action("Patrimoines", () => navigate(() => reset("patrimoine"))));
    if (detail) {
      crumb.append(
        action(scope?.label ?? "Tous les SSA", () =>
          navigate(() => {
            detail = null;
            focus = "";
          }),
        ),
      );
    }
    if (detail && focus && (snapshot?.total ?? 0) <= businessComponentLimit)
      crumb.append(
        action("Tout ce groupe", () =>
          navigate(() => {
            focus = "";
          }),
        ),
      );
    heading.textContent =
      detail?.label ?? (scope ? "Les SSA de " + scope.label : mode === "ssa" ? "Les SSA" : "Les patrimoines");
    summary.textContent = !index
      ? "Importe le référentiel SSA / CO / CL dans Sources pour rapprocher les noms. Les échanges techniques restent inchangés."
      : snapshot
        ? snapshot.graph.components.length +
          " sur " +
          plural(snapshot.total) +
          " affichés" +
          (focus ? " · Focus sur le composant et ses voisins directs" : "")
        : plural(graph.components.length) + " dans le périmètre filtré · " + clusters.length + " groupes visibles";
    renderMatches();
  }

  return {
    route: () => [mode, scope?.id, detail?.id, focus],
    capture() {
      const saved = { mode, scope, detail, focus, userPicked, page, inspectorPage, inspectorKey, query: search.value };
      return () => {
        ({ mode, scope, detail, focus, userPicked, page, inspectorPage, inspectorKey } = saved);
        search.value = saved.query;
      };
    },
    active: () => Boolean(mode),
    canLocate: () => Boolean(mode && index),
    resetDataset: () => reset(mode),
    setLineage(lineage: LineageDataset) {
      index = indexBusinessLineage(lineage);
      reset(userPicked ? mode : "patrimoine");
    },
    update(next: DependencyGraph, types: ReadonlyMap<string, ComponentOverride>) {
      graph = next;
      clusters = [];
      links = [];
      snapshot = null;
      if (mode && index) {
        const assign = index;
        placements = new Map(graph.components.map((node) => [node.id, assign(node, types.get(node.id))]));
        if (detail) {
          const members = graph.components.filter(({ id }) => {
            const placement = placements.get(id);
            return placement && ("system" in placement ? placement.system : placement.bucket).id === detail?.id;
          });
          if (focus && !members.some(({ id }) => id === focus)) focus = "";
          if (members.length > businessComponentLimit && !focus)
            focus = [...members].sort((a, b) => compare(displayName(a), displayName(b)))[0]?.id ?? "";
          snapshot = businessDetail(graph, placements, detail.id, focus);
          links = snapshot.links;
        } else {
          const result = businessOverview(graph, placements, mode, scope?.id);
          clusters = [...result.clusters].sort(
            (a, b) => Number(a.kind === "neutral") - Number(b.kind === "neutral") || compare(a.label, b.label),
          );
          links = result.links;
        }
      } else placements.clear();
      headerState();
    },
    detailGraph: () => snapshot?.graph,
    scene(create: (subgraph: DependencyGraph) => GraphScene): GraphScene {
      if (snapshot) {
        const result = create(snapshot.graph);
        return {
          ...result,
          nodes: [
            ...result.nodes,
            ...snapshot.outside.map((node) => ({
              id: node.id,
              label: node.label,
              type: "Groupe replié",
              kind: "generic" as const,
              aggregate: true,
              architecturePlacement: { ...defaultArchitecturePlacement("service"), column: "external" as const },
            })),
          ],
          edges: [...result.edges, ...links.map(flowEdge)],
        };
      }
      return {
        nodes: clusters.map((cluster) => ({
          id: cluster.id,
          label: cluster.label + "\n" + plural(cluster.members.length),
          type: cluster.kind,
          aggregate: true,
        })),
        edges: links.map(flowEdge),
        layout: "grid",
        labels: true,
      };
    },
    inspect(target: HTMLElement, selection: Selection | null): boolean {
      if (!mode) return false;
      const cluster = selection?.kind === "node" ? clusters.find(({ id }) => id === selection.id) : undefined;
      const edge = selection?.kind === "flow" ? links.find(({ id }) => id === selection.id) : undefined;
      const outside = selection?.kind === "node" ? snapshot?.outside.find(({ id }) => id === selection.id) : undefined;
      if (
        selection &&
        !cluster &&
        !edge &&
        !outside &&
        (selection.kind === "node"
          ? snapshot?.graph.components.some(({ id }) => id === selection.id)
          : graph.flows.some(({ id }) => id === selection.id))
      )
        return false;
      const key = selection?.id ?? detail?.id ?? scope?.id ?? mode;
      if (key !== inspectorKey) {
        inspectorKey = key;
        inspectorPage = 0;
      }
      target.replaceChildren(element("h2", "Inspecteur"));
      const list = <T>(entries: readonly T[], label: string, make: (entry: T) => HTMLButtonElement) =>
        appendPage(target, entries, inspectorPage, label, make, (value) => {
          inspectorPage = value;
          this.inspect(target, selection);
          target.querySelector<HTMLButtonElement>(".ds-action-stack button")?.focus({ preventScroll: true });
        });
      const expandable = <T>(label: string, entries: readonly T[], make: (entry: T) => HTMLButtonElement) => {
        if (!entries.length) return;
        const section = element("details");
        section.append(element("summary", label));
        const body = element("div");
        section.append(body);
        const renderPage = (page: number) => {
          body.replaceChildren();
          appendPage(body, entries, page, label, make, (next) => {
            renderPage(next);
            body.querySelector("button")?.focus({ preventScroll: true });
          });
        };
        section.ontoggle = () => {
          if (section.open && !body.childElementCount) renderPage(0);
        };
        target.append(section);
      };
      const flows = (entries: readonly Flow[]) =>
        list(entries, "Flux techniques", (flow) => action(flow.name || "Flux sans nom", () => openFlow(flow)));
      if (edge || outside) {
        const source =
          clusters.find(({ id }) => id === edge?.source)?.label ??
          snapshot?.outside.find(({ id }) => id === edge?.source)?.label ??
          graph.components.find(({ id }) => id === edge?.source)?.name;
        const destination =
          clusters.find(({ id }) => id === edge?.target)?.label ??
          snapshot?.outside.find(({ id }) => id === edge?.target)?.label ??
          graph.components.find(({ id }) => id === edge?.target)?.name;
        const items =
          edge?.flows ??
          links
            .filter(({ source, target }) => source === outside?.id || target === outside?.id)
            .flatMap(({ flows }) => flows);
        target.append(element("h3", outside?.label ?? items.length + " flux techniques"));
        if (source && destination) target.append(element("p", source + " → " + destination));
        flows(items);
      } else if (cluster) {
        target.append(
          element("h3", cluster.label),
          element("p", plural(cluster.members.length) + " · " + cluster.internal.length + " flux internes"),
        );
        const open = action(cluster.kind === "patrimoine" ? "Explorer les SSA" : "Voir les composants", () =>
          toGroup(cluster),
        );
        open.className = "ds-primary";
        target.append(open);
        const system = cluster.kind === "ssa" ? cluster.systems[0] : undefined;
        if (system) target.append(action("Voir la composition du SSA", () => composition(system.lineageId)));
        expandable("Visualiser les flux internes", cluster.internal, (flow) =>
          action(flow.name || "Flux sans nom", () => openFlow(flow)),
        );
      } else if (snapshot) {
        target.append(element("h3", detail?.label ?? "Composants du groupe"));
        list(snapshot.graph.components, "Composants affichés", (node) =>
          action(displayName(node), () => select({ kind: "node", id: node.id })),
        );
      } else if (clusters.length) {
        target.append(
          element("h3", "Groupes visibles"),
          element("p", "Sélectionne un groupe pour l’explorer ou un lien pour lire les flux d’origine."),
        );
        list(clusters, "Groupes visibles", (group) =>
          action(group.label + " · " + plural(group.members.length), () => select({ kind: "node", id: group.id })),
        );
        expandable("Échanges entre groupes", links, (link) => {
          const from = clusters.find(({ id }) => id === link.source)?.label;
          const to = clusters.find(({ id }) => id === link.target)?.label;
          return action(from + " → " + to + " · " + link.flows.length + " flux", () =>
            select({ kind: "flow", id: link.id }),
          );
        });
      } else {
        target.append(element("p", index ? "Aucun groupe visible avec ces filtres." : "Référentiel non chargé."));
      }
      return true;
    },
    componentActions(node: Component, target: HTMLElement) {
      const placement = placements.get(node.id);
      if (!mode || !detail || !placement) return;
      if ("system" in placement) {
        target.append(
          element("p", placement.system.patrimoine.label + " › " + placement.system.label),
          action("Voir la composition du SSA", () => composition(placement.system.lineageId)),
        );
      }
      if (focus !== node.id) target.append(action("Isoler ce composant", () => toComponent(node)));
      const incident = links.filter(({ source, target }) => source === node.id || target === node.id);
      if (incident.length) {
        const folded = element("details");
        folded.append(element("summary", "Flux vers ou depuis les groupes repliés"));
        const items = element("div");
        items.className = "ds-action-stack";
        items.append(
          ...incident.map((link) => {
            const outgoing = link.source === node.id;
            const other = outgoing ? link.target : link.source;
            const label = snapshot?.outside.find(({ id }) => id === other)?.label ?? "Groupe replié";
            return action((outgoing ? "→ " : "← ") + label + " · " + link.flows.length + " flux", () =>
              select({ kind: "flow", id: link.id }),
            );
          }),
        );
        folded.append(items);
        target.append(folded);
      }
    },
  };
}
