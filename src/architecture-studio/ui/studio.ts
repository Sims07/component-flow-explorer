import {
  componentStates,
  isComponentState,
  taggedComponentState,
  type ComponentState,
} from "../domain/component-state";
import { componentStatePalette } from "../../shared/ui/design-system/component-state-palette";
import { diagramBadge as badge, diagramChild, umlComponent } from "../../shared/ui/design-system/diagram-symbols";
import { flowStates, lifecycle, neighboringFlows, shortestStudioPath, type FlowState } from "../domain/exploration";
import { moveSegment, pathPoints } from "./route-edit";
import { absolute, ends, project } from "./anchors";
import {
  action,
  commandGroup,
  commandIcon,
  element,
  field,
  option,
  status,
} from "../../shared/ui/design-system/controls";
import {
  addSsa,
  addStudioItem,
  createStudioBoard,
  isPlannedFlowState,
  plannedFlowStates,
  moveStudioNode,
  moveStudioEdge,
  MAX_STUDIO_OFFSET,
  putStudioEdge,
  removeStudioEdge,
  removeStudioNode,
  renameStudioBoard,
  replaceStudioGroups,
  setStudioComponentState,
  suggestStudioEdges,
  toggleStudioSsa,
  type StudioBoard,
  type StudioFlow,
  type StudioEdge,
  type StudioCoordinate,
  type StudioNode,
} from "../domain/studio";
import type { DiagramShape, StudioDocument, StudioExport, StudioWorkspaceStore } from "../ports/studio-workspace";
import { routeFor, studioRoutes, studioShapes } from "./studio-layout";

export interface StudioSystem {
  readonly lineageId?: string;
  readonly componentState?: (co: string, cl: string) => ComponentState | undefined;
  readonly describe?: (co?: string, cl?: string) => string[];
  readonly id: string;
  readonly label: string;
  readonly groups: readonly { label: string; components: readonly string[] }[];
}

export interface StudioCatalog {
  readonly systems: readonly StudioSystem[];
  readonly flows: readonly StudioFlow[];
}

const svgNS = "http://www.w3.org/2000/svg";
const DRAG_SSA = "application/x-cfe-studio-ssa";
const unique = () => crypto.randomUUID();

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}) {
  const shape = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attrs)) shape.setAttribute(k, v);
  return shape;
}

const componentStateLabels: Record<ComponentState, string> = {
  existing: "Existant",
  retiring: "À supprimer / Archivé",
  modified: "Modifié",
};

function flowColor(state: FlowState, kind: StudioEdge["kind"]): string {
  const visualState = state === "unknown" ? (kind === "manual" ? "future" : "existing") : state;
  return componentStatePalette[visualState].border;
}

function shapeStateKey(shape: DiagramShape): string {
  return JSON.stringify(
    shape.kind === "cl" ? ["cl", shape.coLabel, shape.label] : shape.kind === "co" ? ["co", shape.label] : ["root"],
  );
}

function tintComponent(element: HTMLElement, state: ComponentState) {
  const { border, background } = componentStatePalette[state];
  element.dataset.componentState = state;
  element.style.setProperty("--studio-state-border", border);
  element.style.setProperty("--studio-state-fill", background);
}

function section(title: string, cls: string) {
  const aside = element("aside");
  aside.className = "ds-panel " + cls;
  aside.setAttribute("aria-label", title);
  aside.append(element("h2", title));
  return aside;
}

export function mountStudio(
  root: HTMLElement,
  store: StudioWorkspaceStore,
  exportDiagram: StudioExport,
  openSources: () => void,
  placement: (name: string) => { row: number; column: number } = () => ({ row: 0, column: 0 }),
) {
  const first = { id: unique(), board: createStudioBoard("Nouveau schéma") };
  let documents: readonly StudioDocument[] = [first];
  let activeId: string = first.id;
  let storageReadable = true;
  try {
    const saved = store.load();
    if (saved) ({ documents, activeId } = saved);
  } catch {
    storageReadable = false;
  }
  let catalog: StudioCatalog = { systems: [], flows: [] };
  let zoom = 1;
  let marginX = 0;
  let marginY = 0;
  let selected = "";
  let selectedWire = "";
  const selection = new Set<string>();
  let redoHistory: StudioBoard[] = [];
  let grouped = false;
  let labelOnly = false;
  let snapping = true;
  let connecting: string | null = null;
  let history: StudioBoard[] = [];
  let moving: { id: string; clientX: number; clientY: number; x: number; y: number; active: boolean } | null = null;
  const board = () => documents.find((doc) => doc.id === activeId)!.board;

  const top = element("div");
  top.className = "studio-top ds-toolbar ds-command-band";
  const title = element("span", "Schémas ›");
  title.className = "studio-breadcrumb";
  title.setAttribute("aria-hidden", "true");
  const docsPicker = element("select");
  docsPicker.setAttribute("aria-label", "Schémas enregistrés");
  const savedNotice = element("span");
  savedNotice.className = "studio-saved";
  savedNotice.setAttribute("aria-live", "polite");
  savedNotice.textContent = storageReadable
    ? "Sur cet appareil"
    : "Schémas mémorisés illisibles. Les nouvelles modifications ne seront pas enregistrées.";
  function importedComponentState(node: StudioNode, shape: DiagramShape): ComponentState {
    const source =
      shape.kind === "cl" && node.kind === "ssa" && shape.coLabel
        ? catalog.systems.find((item) => item.id === node.sourceId)?.componentState?.(shape.coLabel, shape.label)
        : undefined;
    return source ?? taggedComponentState(shape.label) ?? "existing";
  }

  function currentComponentState(node: StudioNode, shape: DiagramShape): ComponentState {
    return node.componentStates?.[shapeStateKey(shape)] ?? importedComponentState(node, shape);
  }

  function componentStateEditor(node: StudioNode, shape: DiagramShape) {
    const state = element("select");
    const label = "État du composant dans ce schéma";
    state.setAttribute("aria-label", label);
    const original = importedComponentState(node, shape);
    state.append(option("", "Origine (" + componentStateLabels[original] + ")"));
    for (const value of componentStates) state.append(option(value, componentStateLabels[value]));
    const key = shapeStateKey(shape);
    state.value = node.componentStates?.[key] ?? "";
    state.onchange = () => {
      edit(setStudioComponentState(board(), node.id, key, isComponentState(state.value) ? state.value : undefined));
      selectionPanel.querySelector<HTMLSelectElement>("select")?.focus({ preventScroll: true });
    };
    return field(label, state);
  }

  const exportButton = action("Exporter en draw.io", () => {
    const current = board();
    const shapes = current.nodes.flatMap((node) =>
      studioShapes(node).map((shape) =>
        shape.kind === "note" ? shape : { ...shape, paint: componentStatePalette[currentComponentState(node, shape)] },
      ),
    );
    exportDiagram(
      current.title,
      shapes,
      studioRoutes(shapes, current.edges).map(({ edge, route }) => {
        const strokeColor = flowColor(lifecycle(edge.plannedState ?? edge.state), edge.kind);
        return { ...edge, ...(route.points ? { points: route.points } : {}), strokeColor };
      }),
    );
  });
  exportButton.classList.add("ds-primary");
  const newButton = action("Nouveau", () => {
    if (documents.length >= 40) return status(savedNotice, "Limite de 40 schémas atteinte.", true);
    ask("Nouveau schéma", "Nom du schéma", "", (name) => {
      const doc = { id: unique(), board: createStudioBoard(name) };
      documents = [...documents, doc];
      openDocument(doc.id);
      save();
    });
  });
  const titleEdit = action("Renommer", () =>
    ask("Renommer le schéma", "Nom du schéma", board().title, (name) => edit(renameStudioBoard(board(), name))),
  );
  top.append(
    title,
    docsPicker,
    commandGroup("Gestion des schémas", commandIcon(newButton, "add"), commandIcon(titleEdit, "edit")),
    savedNotice,
    commandIcon(exportButton, "export"),
  );

  const layout = element("div");
  layout.className = "studio-layout";
  const library = section("Bibliothèque", "studio-library");
  const search = element("input");
  search.type = "search";
  search.placeholder = "Rechercher un SSA…";
  search.setAttribute("aria-label", "Rechercher un SSA");
  const list = element("div");
  list.className = "studio-library-list";
  const libraryActions = element("div");
  libraryActions.className = "studio-library-actions";
  libraryActions.append(
    element("h3", "Ajouter au schéma"),
    action("+ Composant libre", () => addFree("component")),
    action("+ Note", () => addFree("note")),
  );
  library.append(element("p", "Glisse un SSA vers le schéma, ou clique pour l’ajouter."), search, list, libraryActions);

  const stage = element("section");
  stage.className = "studio-stage";
  stage.setAttribute("aria-label", "Plan de travail");
  const toolbar = element("div");
  toolbar.className = "ds-toolbar studio-tools ds-command-band";
  const connect = action("Tracer un flux", () => {
    if (connecting !== null) connecting = null;
    else connecting = "";
    renderTools();
  });
  const undo = action("Annuler", undoEdit);
  const redo = action("Rétablir", redoEdit);
  function undoEdit() {
    const previous = history.pop();
    if (!previous) return;
    redoHistory.push(board());
    apply(previous);
  }
  function redoEdit() {
    const next = redoHistory.pop();
    if (!next) return;
    history.push(board());
    apply(next);
  }
  const snapToggle = action("Magnétisme", () => {
    snapping = !snapping;
    renderTools();
  });
  const groupToggle = action("Regrouper les flux", () => {
    grouped = !grouped;
    selectedWire = "";
    renderScene();
    renderInspector();
    renderTools();
  });
  const focusMode = action("Plein écran", () => {
    const active = layout.classList.toggle("studio-focus");
    focusMode.setAttribute("aria-pressed", String(active));
    focusMode.textContent = active ? "Quitter le plein écran" : "Plein écran";
    resizeWorld();
  });
  const zoomLabel = element("span");
  zoomLabel.setAttribute("aria-live", "polite");
  const toggleLibrary = action("Bibliothèque", () => {
    const hidden = layout.classList.toggle("studio-hide-library");
    library.hidden = hidden;
    toggleLibrary.setAttribute("aria-pressed", String(!hidden));
    resizeWorld();
  });
  toggleLibrary.setAttribute("aria-label", "Masquer / afficher la bibliothèque");
  toggleLibrary.setAttribute("aria-pressed", "true");
  const toggleInspector = action("Inspecteur", () => {
    const hidden = layout.classList.toggle("studio-hide-inspector");
    inspector.hidden = hidden;
    toggleInspector.setAttribute("aria-pressed", String(!hidden));
    resizeWorld();
  });
  toggleInspector.setAttribute("aria-label", "Masquer / afficher l’inspecteur");
  toggleInspector.setAttribute("aria-pressed", "true");
  connect.classList.add("ds-primary");
  toolbar.append(
    commandIcon(connect, "flow"),
    commandGroup("Historique du schéma", commandIcon(undo, "undo", true), commandIcon(redo, "redo", true)),
    commandGroup(
      "Organisation du schéma",
      commandIcon(action("Aligner", align), "align", true),
      commandIcon(snapToggle, "magnet"),
      commandIcon(action("Disposition architecture", arrangeArchitecture), "layout", true),
      commandIcon(groupToggle, "group"),
    ),
    commandGroup(
      "Panneaux du schéma",
      commandIcon(toggleLibrary, "library"),
      commandIcon(toggleInspector, "inspector"),
      focusMode,
    ),
    commandGroup(
      "Navigation du schéma",
      commandIcon(action("Ajuster", adjust), "fit", true),
      action("−", () => setZoom(zoom - 0.1)),
      zoomLabel,
      action("+", () => setZoom(zoom + 0.1)),
    ),
  );
  const canvas = element("div");
  canvas.className = "studio-scroll";
  canvas.tabIndex = 0;
  canvas.setAttribute(
    "aria-description",
    "Glisse le fond pour déplacer la vue. Maj+glisser pour sélectionner plusieurs blocs. La molette zoome. Ajuster recentre le schéma.",
  );
  canvas.setAttribute("aria-label", "Zone de dépôt des SSA");
  const spacer = element("div");
  spacer.className = "studio-spacer";
  const world = element("div");
  world.className = "studio-world";
  const wires = svg("svg", { class: "studio-wires", "aria-hidden": "true" });
  const defs = svg("defs");
  for (const kind of ["imported", "manual"] as const) {
    for (const state of flowStates) {
      const marker = svg("marker", {
        id: "studio-arrow-" + kind + "-" + state,
        markerWidth: "9",
        markerHeight: "9",
        refX: "8",
        refY: "4.5",
        orient: "auto",
        markerUnits: "userSpaceOnUse",
      });
      const tip = svg("path", { d: "M1 1L8 4.5L1 8", class: "studio-arrow " + kind });
      tip.style.setProperty("--studio-flow-stroke", flowColor(state, kind));
      marker.append(tip);
      defs.append(marker);
    }
  }
  const lines = svg("g");
  wires.append(defs, lines);
  const cards = element("div");
  const guides = element("div");
  guides.className = "studio-guides";
  const marquee = element("div");
  marquee.className = "studio-marquee";
  marquee.hidden = true;
  const labels = element("div");
  labels.className = "studio-wire-labels";
  const blank = element("p", "Glisse ici ton premier SSA depuis la bibliothèque.");
  blank.className = "studio-blank";
  world.append(wires, cards, guides, labels, marquee, blank);
  spacer.append(world);
  canvas.append(spacer);
  const legend = element("div");
  legend.className = "studio-legend";
  const importedLegend = element("span", "Existant / importé sans état reconnu");
  const manualLegend = element("span", "Nouveau / futur (dont manuel sans état)");
  importedLegend.className = "imported";
  manualLegend.className = "manual";
  importedLegend.style.setProperty("--studio-flow-stroke", flowColor("existing", "imported"));
  manualLegend.style.setProperty("--studio-flow-stroke", flowColor("future", "manual"));
  const modifiedLegend = element("span", "Modifié");
  modifiedLegend.style.setProperty("--studio-flow-stroke", flowColor("modified", "imported"));
  const retiringLegend = element("span", "À supprimer / Archivé");
  retiringLegend.style.setProperty("--studio-flow-stroke", flowColor("retiring", "imported"));
  legend.append(importedLegend, manualLegend, modifiedLegend, retiringLegend);
  const hint = element("p");
  hint.className = "studio-hint";
  hint.setAttribute("role", "status");
  stage.append(toolbar, canvas, legend, hint);

  const inspector = section("Échanges", "studio-inspector");
  const flowCount = element("p");
  flowCount.className = "studio-flow-count";
  const routeTip = element(
    "small",
    "Sélectionne un flux, puis glisse les poignées sur les bords des blocs. Glisse le libellé pour décaler le tracé. Clique dans le vide ou appuie sur Échap pour désélectionner.",
  );
  const flowList = element("div");
  flowList.className = "studio-flow-list";
  const selectionPanel = element("div");
  selectionPanel.setAttribute("aria-live", "polite");
  selectionPanel.className = "studio-selection";
  const grainNote = element(
    "small",
    "Un échange importé entre SSA reste attaché à leurs cadres, même si on déplie leurs composants.",
  );
  const routePanel = element("div");
  routePanel.className = "studio-route-panel";
  inspector.append(
    element("p", "Entre les SSA sur le schéma"),
    flowCount,
    routeTip,
    flowList,
    routePanel,
    grainNote,
    selectionPanel,
  );
  layout.append(library, stage, inspector);
  const footer = element("p");
  footer.className = "studio-footer";

  const dialog = element("dialog");
  dialog.className = "ds-panel studio-dialog";
  const form = element("form");
  const dialogTitle = element("h2");
  dialogTitle.id = "studio-dialog-title";
  dialog.setAttribute("aria-labelledby", dialogTitle.id);
  const editLabel = element("input");
  editLabel.required = true;
  editLabel.maxLength = 180;
  const editLabelContainer = field("Nom", editLabel);
  const editLegend = element("span", "Nom");
  editLabelContainer.replaceChildren(editLegend, editLabel);
  const accept = element("button", "Valider");
  accept.className = "ds-primary";
  accept.type = "submit";
  const cancel = action("Annuler", () => dialog.close());
  const formActions = element("div");
  formActions.className = "ds-toolbar";
  formActions.append(cancel, accept);
  form.append(dialogTitle, editLabelContainer, formActions);
  dialog.append(form);
  root.append(top, layout, footer, dialog);

  let onAnswer: ((value: string) => void) | null = null;
  form.onsubmit = (event) => {
    event.preventDefault();
    const label = editLabel.value.trim();
    if (!label || !onAnswer) return;
    const complete = onAnswer;
    dialog.close();
    complete(label);
  };
  function ask(titleText: string, label: string, value: string, done: (value: string) => void) {
    dialogTitle.textContent = titleText;
    editLegend.textContent = label;
    editLabel.value = value;
    onAnswer = done;
    dialog.showModal();
    editLabel.select();
  }

  function save() {
    if (!storageReadable) return;
    try {
      store.save({ activeId, documents });
      status(savedNotice, "Enregistré sur cet appareil");
    } catch {
      status(savedNotice, "Non enregistré sur cet appareil", true);
    }
  }

  function apply(next: StudioBoard) {
    documents = documents.map((doc) => (doc.id === activeId ? { ...doc, board: next } : doc));
    save();
    render();
  }

  function edit(next: StudioBoard) {
    if (next === board()) return;
    history = [...history.slice(-39), board()];
    redoHistory = [];
    apply(next);
  }

  function openDocument(id: string) {
    activeId = id;
    selectedWire = "";
    selected = "";
    connecting = null;
    history = [];
    redoHistory = [];
    selection.clear();
    zoom = 1;
    marginX = marginY = 0;
    render();
    canvas.scrollTo(0, 0);
  }

  function point(clientX: number, clientY: number) {
    const area = world.getBoundingClientRect();
    return {
      x: Math.max(12, Math.round((clientX - area.left) / zoom)),
      y: Math.max(12, Math.round((clientY - area.top) / zoom)),
    };
  }

  function nextPosition(current = board()) {
    const shapes = current.nodes.map((node) => studioShapes(node)[0]!);
    const available = canvas.clientWidth / zoom;
    const columns = available > 710 ? [38, Math.min(550, available - 247)] : [38];
    for (let row = 0; row < 100; row++) {
      for (const x of columns) {
        const y = 110 + row * 145;
        if (
          !shapes.some(
            (item) =>
              x < item.x + item.width + 24 && x + 250 > item.x && y < item.y + item.height + 24 && y + 100 > item.y,
          )
        )
          return { x, y };
      }
    }
    return { x: 38, y: 120 };
  }

  function addSystem(system: StudioSystem, location = nextPosition()) {
    if (board().nodes.some((node) => node.kind === "ssa" && node.sourceId === system.id)) return;
    const id = unique();
    const next = addSsa(board(), {
      id,
      label: system.label,
      sourceId: system.id,
      ...location,
      groups: system.groups.map((group) => ({ ...group, components: [...group.components] })),
    });
    if (next === board()) return status(savedNotice, "Ce SSA est trop volumineux pour être ajouté au schéma.", true);
    selection.clear();
    selected = id;
    edit(next);
  }

  function addFree(kind: "component" | "note") {
    ask(
      kind === "note" ? "Ajouter une note" : "Ajouter un composant",
      kind === "note" ? "Texte de la note" : "Nom du composant",
      "",
      (label) => {
        const id = unique();
        selection.clear();
        selected = id;
        edit(addStudioItem(board(), { id, label, kind, ...nextPosition() }));
      },
    );
  }

  function renderLibrary() {
    list.replaceChildren();
    const term = search.value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const shown = catalog.systems.filter((entry) =>
      entry.label.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().includes(term),
    );
    if (!catalog.systems.length) {
      list.append(
        element("p", "Importe tes échanges SSA ou ton référentiel pour remplir la bibliothèque."),
        action("Ouvrir Sources", openSources),
      );
      return;
    }
    if (!shown.length) list.append(element("p", "Aucun SSA trouvé."));
    const present = new Set(board().nodes.flatMap((node) => (node.kind === "ssa" ? [node.sourceId] : [])));
    for (const system of shown.slice(0, 250)) {
      const button = action("", () => {
        addSystem(system);
        focusCard(selected);
      });
      button.className = "studio-library-item";
      const inBoard = present.has(system.id);
      button.disabled = inBoard;
      button.draggable = !inBoard;
      const grip = element("span", "⠿");
      grip.setAttribute("aria-hidden", "true");
      const content = element("span");
      const counts = `${system.groups.length} CO · ${system.groups.reduce((n, group) => n + group.components.length, 0)} CL`;
      content.append(element("strong", system.label), element("small", inBoard ? "Sur le schéma" : counts));
      button.setAttribute("aria-label", (inBoard ? "Déjà sur le schéma : " : "Ajouter : ") + system.label);
      button.append(grip, content);
      button.ondragstart = (evt) => {
        evt.dataTransfer?.setData(DRAG_SSA, system.id);
        if (evt.dataTransfer) evt.dataTransfer.effectAllowed = "copy";
      };
      list.append(button);
    }
    if (shown.length > 250) list.append(element("p", "Affichage limité aux 250 premiers SSA. Affine ta recherche."));
  }

  function focusCard(id: string) {
    findCard(id)?.querySelector("button")?.focus({ preventScroll: true });
  }
  function findCard(id: string) {
    return [...cards.children].find(
      (item): item is HTMLElement => item instanceof HTMLElement && item.dataset.nodeId === id,
    );
  }

  function removeFromDiagram(node: StudioNode) {
    selected = "";
    selection.clear();
    connecting = null;
    edit(removeStudioNode(board(), node.id));
    undo.focus({ preventScroll: true });
  }

  function chooseNode(node: StudioNode, additive = false) {
    if (additive && connecting === null) {
      if (selected && board().nodes.some((n) => n.id === selected)) selection.add(selected);
      if (selection.has(node.id)) selection.delete(node.id);
      else selection.add(node.id);
      selected = [...selection].at(-1) ?? "";
    } else {
      selection.clear();
      selected = node.id;
    }
    if (selectedWire) {
      selectedWire = "";
      renderWires(board().nodes);
    }
    if (connecting !== null && node.kind !== "note") {
      if (!connecting) connecting = node.id;
      else if (connecting !== node.id) {
        const source = connecting;
        connecting = null;
        ask("Tracer un flux", "Libellé du flux", "", (label) => {
          edit(putStudioEdge(board(), { id: unique(), source, target: node.id, label, kind: "manual" }));
        });
      }
    }
    highlight();
    renderInspector();
    renderTools();
  }

  const arrows: Readonly<Record<string, readonly [number, number]>> = {
    ArrowLeft: [-1, 0],
    ArrowUp: [0, -1],
    ArrowRight: [1, 0],
    ArrowDown: [0, 1],
  };

  function translated(node: StudioNode, dx: number, dy: number, magnet: boolean) {
    const current = board();
    const movingNodes = current.nodes.filter(
      (n) => n.id === node.id || (selection.has(node.id) && selection.has(n.id)),
    );
    const ids = new Set(movingNodes.map((n) => n.id));
    let deltaX = Math.round(dx),
      deltaY = Math.round(dy);
    guides.replaceChildren();
    if (magnet && snapping) {
      const shape = studioShapes(node)[0]!;
      const others = current.nodes.filter((n) => !ids.has(n.id)).map((n) => studioShapes(n)[0]!);
      const snap = (axis: "x" | "y", size: "width" | "height", delta: number) => {
        const positions = [shape[axis], shape[axis] + shape[size] / 2, shape[axis] + shape[size]];
        let best = 8 / zoom,
          shift = 0,
          guide: number | undefined;
        for (const other of others)
          for (const p of positions)
            for (const q of [other[axis], other[axis] + other[size] / 2, other[axis] + other[size]]) {
              const correction = q - p - delta;
              if (Math.abs(correction) < best) {
                best = Math.abs(correction);
                shift = correction;
                guide = q;
              }
            }
        if (guide !== undefined) {
          const line = element("div");
          line.className = "studio-guide " + axis;
          if (axis === "x") line.style.left = guide + "px";
          else line.style.top = guide + "px";
          guides.append(line);
        }
        return delta + shift;
      };
      deltaX = snap("x", "width", deltaX);
      deltaY = snap("y", "height", deltaY);
    }
    deltaX = Math.max(deltaX, 12 - Math.min(...movingNodes.map((n) => n.x)));
    deltaY = Math.max(deltaY, 12 - Math.min(...movingNodes.map((n) => n.y)));
    let next = current;
    for (const n of movingNodes) next = moveStudioNode(next, n.id, n.x + deltaX, n.y + deltaY);
    return next;
  }

  function arrangeArchitecture() {
    const current = board();
    const cells = new Map<string, { row: number; column: number; nodes: StudioNode[] }>();
    for (const node of current.nodes) {
      const { row, column } = placement(node.label);
      const key = JSON.stringify([row, column]);
      const cell = cells.get(key) ?? { row, column, nodes: [] };
      cell.nodes.push(node);
      cells.set(key, cell);
    }
    const rows = [...new Set([...cells.values()].map((c) => c.row))].sort((a, b) => a - b);
    const columns = [...new Set([...cells.values()].map((c) => c.column))].sort((a, b) => a - b);
    const widths = new Map(
      columns.map((column) => [
        column,
        Math.max(
          230,
          ...[...cells.values()]
            .filter((c) => c.column === column)
            .flatMap((c) => c.nodes.map((n) => studioShapes(n)[0]!.width)),
        ),
      ]),
    );
    let y = 40,
      next = current;
    for (const row of rows) {
      let x = 40,
        maxHeight = 0;
      for (const column of columns) {
        const nodes = cells.get(JSON.stringify([row, column]))?.nodes ?? [];
        let top = y;
        for (const n of nodes) {
          next = moveStudioNode(next, n.id, x, top);
          top += studioShapes(n)[0]!.height + 65;
        }
        maxHeight = Math.max(maxHeight, top - y);
        x += (widths.get(column) ?? 230) + 100;
      }
      y += maxHeight + 65;
    }
    edit(next);
    adjust();
  }

  function includeFlows(flows: readonly StudioFlow[]) {
    let next = board();
    const ids = new Set(flows.flatMap((f) => [f.source, f.target]));
    for (const system of catalog.systems) {
      if (!ids.has(system.id) || next.nodes.some((n) => n.kind === "ssa" && n.sourceId === system.id)) continue;
      next = addSsa(next, {
        id: unique(),
        sourceId: system.id,
        label: system.label,
        groups: system.groups,
        ...nextPosition(next),
      });
    }
    const flowIds = new Set(flows.map((f) => f.id));
    for (const edge of suggestStudioEdges(next, catalog.flows)) {
      if (flowIds.has(edge.id.slice("imported:".length)) && !next.edges.some((e) => e.id === edge.id))
        next = putStudioEdge(next, edge);
    }
    edit(next);
  }

  function card(node: StudioNode, geometry: readonly DiagramShape[]) {
    const parent = geometry[0]!;
    const container = element("article");
    container.className = "studio-card studio-" + node.kind;
    container.dataset.nodeId = node.id;
    if (node.kind !== "note") tintComponent(container, currentComponentState(node, parent));
    container.style.left = parent.x + "px";
    container.style.top = parent.y + "px";
    container.style.width = parent.width + "px";
    container.style.height = parent.height + "px";

    const heading = element("div");
    heading.className = "studio-card-heading";
    const handle = action("", () => {});
    handle.onclick = (event) => chooseNode(node, event.ctrlKey || event.metaKey);
    handle.className = "studio-handle";
    handle.setAttribute("aria-label", "Sélectionner : " + node.label);
    handle.title = "Glisser pour déplacer. Ctrl+clic pour sélectionner plusieurs blocs.";
    if (node.kind !== "note")
      handle.title += " État : " + componentStateLabels[currentComponentState(node, parent)] + ".";
    if (node.kind === "ssa")
      handle.oncontextmenu = (event) => {
        event.preventDefault();
        chooseNode(node);
        if (inspector.hidden) toggleInspector.click();
        selectionPanel.querySelector<HTMLButtonElement>(".studio-neighbors")?.focus({ preventScroll: false });
      };
    const name = element("span", node.label);
    name.className = "studio-node-name";
    if (node.kind === "ssa") handle.append(badge("SSA"));
    if (node.kind === "component") handle.append(umlComponent());
    const words = element("span");
    words.className = "studio-node-words";
    if (node.kind === "note") words.append(badge("NOTE"));
    words.append(name);
    if (node.kind === "ssa")
      words.append(
        element("small", `${node.groups.length} CO · ${node.groups.reduce((n, g) => n + g.components.length, 0)} CL`),
      );
    handle.append(words);
    handle.onpointerdown = (event) => {
      if (event.button !== 0 || connecting !== null || event.ctrlKey || event.metaKey) return;
      handle.setPointerCapture(event.pointerId);
      moving = { id: node.id, clientX: event.clientX, clientY: event.clientY, x: node.x, y: node.y, active: false };
    };
    handle.onpointermove = (event) => {
      if (moving?.id !== node.id) return;
      const dx = (event.clientX - moving.clientX) / zoom;
      const dy = (event.clientY - moving.clientY) / zoom;
      if (!moving.active && Math.hypot(dx, dy) < 4) return;
      moving.active = true;
      const next = translated(node, dx, dy, true);
      for (const item of next.nodes) {
        const el = findCard(item.id);
        if (el) {
          el.style.left = item.x + "px";
          el.style.top = item.y + "px";
        }
      }
      renderWires(next.nodes);
    };
    handle.onpointercancel = () => {
      moving = null;
      guides.replaceChildren();
      renderScene();
    };
    handle.onpointerup = (event) => {
      const start = moving;
      moving = null;
      if (!start?.active || start.id !== node.id) return;
      const next = translated(
        node,
        (event.clientX - start.clientX) / zoom,
        (event.clientY - start.clientY) / zoom,
        true,
      );
      if (!selection.has(node.id)) selection.clear();
      selected = node.id;
      selectedWire = "";
      handle.onclick = null;
      guides.replaceChildren();
      if (next === board()) renderScene();
      else edit(next);
      focusCard(node.id);
    };
    handle.onkeydown = (event) => {
      const direction = Object.hasOwn(arrows, event.key) ? arrows[event.key] : undefined;
      if (!direction) return;
      event.preventDefault();
      const distance = event.shiftKey ? 40 : 10;
      const next = translated(node, direction[0] * distance, direction[1] * distance, false);
      if (!selection.has(node.id)) selection.clear();
      selected = node.id;
      edit(next);
      focusCard(node.id);
    };
    heading.append(handle);
    if (node.kind === "ssa") {
      const toggle = action(node.collapsed ? "›" : "⌄", () => {
        edit(toggleStudioSsa(board(), node.id));
        findCard(node.id)?.querySelector<HTMLButtonElement>(".studio-fold")?.focus({ preventScroll: true });
      });
      toggle.className = "studio-fold";
      toggle.setAttribute("aria-expanded", String(!node.collapsed));
      toggle.setAttribute("aria-label", (node.collapsed ? "Déplier : " : "Replier : ") + node.label);
      toggle.disabled = !node.groups.length;
      heading.append(toggle);
    }
    const remove = action("×", () => removeFromDiagram(node));
    remove.className = "studio-card-action";
    remove.setAttribute("aria-label", "Retirer du schéma : " + node.label);
    remove.title = "Retirer du schéma (annulable)";
    heading.append(remove);
    container.append(heading);
    if (node.kind === "ssa" && !node.collapsed && !node.groups.length) {
      const empty = element("small", "Aucune composition disponible.");
      empty.className = "studio-no-composition";
      container.append(empty);
    }
    for (const shape of geometry.slice(1)) {
      const block = diagramChild(shape.kind === "co" ? "co" : "cl", shape.label, () => {
        selectedWire = "";
        selection.clear();
        selected = shape.id;
        renderWires(board().nodes);
        highlight();
        renderInspector();
      });
      block.dataset.shapeId = shape.id;
      const state = currentComponentState(node, shape);
      tintComponent(block, state);
      block.title += " · " + componentStateLabels[state];
      block.style.left = shape.x - parent.x + "px";
      block.style.top = shape.y - parent.y + "px";
      block.style.width = shape.width + "px";
      block.style.height = shape.height + "px";
      container.append(block);
    }
    return container;
  }

  function setWireOffset(id: string, value: number) {
    selectedWire = id;
    edit(moveStudioEdge(board(), id, boundedOffset(value)));
  }

  function boundedOffset(value: number) {
    return Math.max(-MAX_STUDIO_OFFSET, Math.min(MAX_STUDIO_OFFSET, Math.round(value)));
  }

  function selectWire(id: string) {
    selectedWire = id;
    selection.clear();
    selected = "";
    highlight();
    renderWires(board().nodes);
    renderInspector();
    findWire(id)?.focus({ preventScroll: true });
  }

  function deselectWire() {
    if (!selectedWire) return;
    selectedWire = "";
    renderWires(board().nodes);
    renderInspector();
  }

  function findWire(id: string) {
    return [...labels.querySelectorAll("button")].find((button) => button.dataset.wireId === id);
  }

  function renderWires(nodes: readonly StudioNode[]) {
    lines.replaceChildren();
    labels.replaceChildren();
    const shapes = nodes.map((node) => studioShapes(node)[0]!);
    const all = board().edges;
    const groups = new Map<string, StudioEdge[]>();
    for (const edge of all) {
      const key = JSON.stringify([edge.source, edge.target, edge.kind, edge.plannedState ?? edge.state ?? ""]);
      const batch = groups.get(key) ?? [];
      batch.push(edge);
      groups.set(key, batch);
    }
    const visible = grouped ? [...groups.values()].map((batch) => batch[0]!) : all;
    for (const { edge, route, source, target, lane } of studioRoutes(shapes, visible)) {
      const batch = groups.get(
        JSON.stringify([edge.source, edge.target, edge.kind, edge.plannedState ?? edge.state ?? ""]),
      ) ?? [edge];
      const isGroup = grouped && batch.length > 1;
      const routeOf = (next: StudioEdge) => routeFor(source, target, lane, next, shapes);
      const select = () => {
        if (isGroup) {
          grouped = false;
          renderTools();
        }
        selectWire(edge.id);
      };
      const currentOffset = edge.offsetX ?? 0;
      const isSelected = edge.id === selectedWire;
      const label = action(isGroup ? batch.length + " échanges" : edge.label || "Flux sans libellé", select);
      label.dataset.wireId = edge.id;
      const state = lifecycle(edge.plannedState ?? edge.state);
      const color = flowColor(state, edge.kind);
      label.className = "studio-wire-label " + edge.kind + " " + state;
      label.style.setProperty("--studio-flow-stroke", color);
      const originalState = edge.plannedState ?? edge.state;
      label.setAttribute(
        "aria-description",
        "État : " + (originalState || (edge.kind === "manual" ? "Nouveau (flux manuel)" : "Non renseigné")),
      );
      label.setAttribute("aria-label", "Déplacer le flux : " + (edge.label || "sans libellé"));
      label.setAttribute("aria-pressed", String(isSelected));
      label.title = isGroup
        ? batch.map((e) => e.label).join("\n")
        : ((edge.plannedState ?? edge.state) ? (edge.plannedState ?? edge.state) + " · " : "") +
          "Glisser vers la gauche ou la droite. Alt pour déplacer le libellé seul.";
      const connector = svg("path", {
        class: "studio-edge " + edge.kind + " " + state + (isSelected ? " studio-edge-selected" : ""),
        "marker-end": `url(#studio-arrow-${edge.kind}-${state})`,
      });
      connector.style.setProperty("--studio-flow-stroke", color);
      const paint = (value: typeof route) => {
        connector.setAttribute("d", value.path);
        label.style.left = value.labelX + "px";
        label.style.top = value.labelY + "px";
      };
      paint(route);
      label.onkeydown = (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
        if (isGroup) {
          event.preventDefault();
          select();
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const step = event.shiftKey ? 40 : 10;
        if (event.altKey || labelOnly) {
          const x = event.key === "Home" ? 0 : (edge.labelOffset?.x ?? 0) + (event.key === "ArrowLeft" ? -step : step);
          selectedWire = edge.id;
          edit(putStudioEdge(board(), { ...edge, labelOffset: { x, y: edge.labelOffset?.y ?? 0 } }));
          findWire(edge.id)?.focus({ preventScroll: true });
          return;
        }
        setWireOffset(edge.id, event.key === "Home" ? 0 : currentOffset + (event.key === "ArrowLeft" ? -step : step));
        findWire(edge.id)?.focus({ preventScroll: true });
      };
      label.onpointerdown = (event) => {
        if (!event.isPrimary || event.button !== 0) return;
        const id = event.pointerId;
        if (isGroup) return;
        const initialX = event.clientX;
        const initialY = event.clientY;
        const alone = labelOnly || event.altKey || !!edge.waypoints?.length;
        let delta = 0;
        let dy = 0;
        let offset = { x: edge.labelOffset?.x ?? 0, y: edge.labelOffset?.y ?? 0 };
        label.setPointerCapture(id);
        label.onpointermove = (next) => {
          if (next.pointerId !== id) return;
          delta = (next.clientX - initialX) / zoom;
          dy = alone ? (next.clientY - initialY) / zoom : 0;
          if (Math.hypot(delta, dy) * zoom < 4) return;
          offset = { x: (edge.labelOffset?.x ?? 0) + delta, y: (edge.labelOffset?.y ?? 0) + dy };
          paint(
            routeOf(
              alone ? { ...edge, labelOffset: offset } : { ...edge, offsetX: boundedOffset(currentOffset + delta) },
            ),
          );
        };
        const finish = (next: PointerEvent) => {
          if (next.pointerId !== id) return;
          label.onpointermove = label.onpointerup = label.onpointercancel = null;
          if (next.type === "pointercancel" || Math.hypot(delta, dy) * zoom < 4) {
            paint(route);
            return;
          }
          label.onclick = null;
          selected = "";
          if (alone) {
            selectedWire = edge.id;
            edit(putStudioEdge(board(), { ...edge, labelOffset: offset }));
            findWire(edge.id)?.focus({ preventScroll: true });
            return;
          }
          const value = boundedOffset(currentOffset + delta);
          setWireOffset(edge.id, value);
          if (value === currentOffset) selectWire(edge.id);
          else findWire(edge.id)?.focus({ preventScroll: true });
        };
        label.onpointerup = label.onpointercancel = finish;
      };
      connector.onclick = () => {
        if (!isSelected) select();
      };
      connector.ondblclick = (event) => {
        if (!isSelected) return;
        event.preventDefault();
        const p = point(event.clientX, event.clientY);
        const points = route.points ?? pathPoints(route.path);
        let index = 0,
          dist = Infinity;
        for (let i = 0; i < points.length - 1; i++) {
          const a = points[i]!,
            b = points[i + 1]!;
          const d = Math.hypot(
            p.x - Math.max(Math.min(a.x, b.x), Math.min(Math.max(a.x, b.x), p.x)),
            p.y - Math.max(Math.min(a.y, b.y), Math.min(Math.max(a.y, b.y), p.y)),
          );
          if (d < dist) {
            index = i;
            dist = d;
          }
        }
        pointsWithBend(points, index, p);
      };
      function pointsWithBend(points: readonly StudioCoordinate[], index: number, p: StudioCoordinate) {
        const next = [...points.slice(0, index + 1), p, ...points.slice(index + 1)];
        saveWaypoints(next);
      }
      function anchorAt(box: DiagramShape, p: StudioCoordinate) {
        const normalize = (v: number) => Math.max(0, Math.min(1, v));
        return { x: normalize((p.x - box.x) / box.width), y: normalize((p.y - box.y) / box.height) };
      }
      function saveWaypoints(points: readonly StudioCoordinate[]) {
        const first = points[0],
          last = points.at(-1);
        if (!first || !last || points.length > 102) return;
        edit(
          putStudioEdge(board(), {
            ...edge,
            start: anchorAt(source, first),
            end: anchorAt(target, last),
            waypoints: points.slice(1, -1),
          }),
        );
      }
      if (isSelected) {
        const routePoints = route.points ?? pathPoints(route.path);
        const first = routePoints[0],
          last = routePoints.at(-1);
        const anchors =
          first && last
            ? { start: anchorAt(source, first), end: anchorAt(target, last) }
            : ends(source, target, lane, edge);
        for (const key of ["start", "end"] as const) {
          const box = key === "start" ? source : target;
          const grip = element("button");
          grip.type = "button";
          grip.className = "studio-anchor " + key;
          grip.title =
            (key === "start" ? "Départ" : "Arrivée") + " · " + box.label + " (glisser ou utiliser les flèches)";
          grip.setAttribute("aria-label", grip.title);
          const place = (point: typeof anchors.start) => {
            const p = absolute(box, point);
            grip.style.left = p.x + "px";
            grip.style.top = p.y + "px";
          };
          place(anchors[key]);
          const commit = (point: typeof anchors.start) => {
            edit(putStudioEdge(board(), { ...edge, [key]: point }));
            labels.querySelector<HTMLButtonElement>(".studio-anchor." + key)?.focus({ preventScroll: true });
          };
          grip.onkeydown = (e) => {
            const direction = Object.hasOwn(arrows, e.key) ? arrows[e.key] : undefined;
            if (!direction) return;
            e.preventDefault();
            const p = anchors[key];
            const step = e.shiftKey ? 0.2 : 0.05;
            const move = (v: number, d: number) => (d === 0 ? v : Math.max(0.05, Math.min(0.95, v + d * step)));
            const horizontal = p.y === 0 || p.y === 1;
            if (horizontal && direction[0] && (p.x + direction[0] * step <= 0 || p.x + direction[0] * step >= 1))
              commit({ x: direction[0] < 0 ? 0 : 1, y: p.y === 0 ? 0.05 : 0.95 });
            else if (!horizontal && direction[1] && (p.y + direction[1] * step <= 0 || p.y + direction[1] * step >= 1))
              commit({ x: p.x === 0 ? 0.05 : 0.95, y: direction[1] < 0 ? 0 : 1 });
            else if (horizontal && direction[0]) commit({ x: move(p.x, direction[0]), y: p.y });
            else if (!horizontal && direction[1]) commit({ x: p.x, y: move(p.y, direction[1]) });
            else commit(horizontal ? { x: p.x, y: direction[1] < 0 ? 0 : 1 } : { x: direction[0] < 0 ? 0 : 1, y: p.y });
          };
          grip.onpointerdown = (e) => {
            if (e.button !== 0) return;
            grip.setPointerCapture(e.pointerId);
            let point = anchors[key];
            grip.onpointermove = (next) => {
              if (next.pointerId !== e.pointerId) return;
              const rect = world.getBoundingClientRect();
              point = project(box, { x: (next.clientX - rect.left) / zoom, y: (next.clientY - rect.top) / zoom });
              place(point);
              paint(routeOf({ ...edge, [key]: point }));
            };
            grip.onpointerup = grip.onpointercancel = (next) => {
              if (next.pointerId !== e.pointerId) return;
              grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
              if (next.type === "pointercancel" || point === anchors[key]) {
                place(anchors[key]);
                paint(route);
              } else commit(point);
            };
          };
          labels.append(grip);
        }
        const points = route.points ?? pathPoints(route.path);
        for (let i = 0; i < points.length - 1; i++) {
          const a = points[i]!,
            b = points[i + 1]!;
          if (Math.hypot(b.x - a.x, b.y - a.y) < 22) continue;
          const horizontal = a.y === b.y;
          const fraction = Math.hypot(b.x - a.x, b.y - a.y) < 70 ? 0.5 : 0.32;
          const p = { x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction };
          const grip = action("", () => {});
          grip.className = "studio-segment " + (horizontal ? "horizontal" : "vertical");
          grip.setAttribute("aria-label", "Déplacer le segment " + (i + 1));
          grip.style.left = p.x + "px";
          grip.style.top = p.y + "px";
          grip.onpointerdown = (event) => {
            if (event.button !== 0) return;
            grip.setPointerCapture(event.pointerId);
            let changed: StudioCoordinate[] | undefined;
            grip.onpointermove = (next) => {
              if (next.pointerId !== event.pointerId) return;
              const delta = (horizontal ? next.clientY - event.clientY : next.clientX - event.clientX) / zoom;
              if (Math.abs(delta) < 4 && !changed) return;
              const position = horizontal
                ? { x: p.x, y: Math.max(3, p.y + delta) }
                : { x: Math.max(3, p.x + delta), y: p.y };
              changed = moveSegment(points, i, position);
              grip.style.left = position.x + "px";
              grip.style.top = position.y + "px";
              paint(
                routeOf({
                  ...edge,
                  start: anchorAt(source, points[0]!),
                  end: anchorAt(target, points.at(-1)!),
                  waypoints: changed.slice(1, -1),
                }),
              );
            };
            grip.onpointerup = grip.onpointercancel = (next) => {
              if (next.pointerId !== event.pointerId) return;
              grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
              if (next.type === "pointerup" && changed) saveWaypoints(changed);
              else {
                paint(route);
                grip.style.left = p.x + "px";
                grip.style.top = p.y + "px";
              }
            };
          };
          grip.onkeydown = (event) => {
            const d = arrows[event.key];
            if (!d) return;
            event.preventDefault();
            saveWaypoints(moveSegment(points, i, { x: Math.max(3, p.x + d[0] * 10), y: Math.max(3, p.y + d[1] * 10) }));
            findWire(edge.id)?.focus({ preventScroll: true });
          };
          labels.append(grip);
        }
        for (const [i, p] of (edge.waypoints ?? []).entries()) {
          const grip = action("", () => {});
          grip.className = "studio-waypoint";
          grip.setAttribute("aria-label", "Point de passage " + (i + 1));
          grip.style.left = p.x + "px";
          grip.style.top = p.y + "px";
          const replace = (position: StudioCoordinate) => ({
            ...edge,
            waypoints: (edge.waypoints ?? []).map((w, j) => (i === j ? position : w)),
          });
          grip.onpointerdown = (event) => {
            if (event.button !== 0) return;
            grip.setPointerCapture(event.pointerId);
            let position = p;
            grip.onpointermove = (next) => {
              if (next.pointerId !== event.pointerId) return;
              position = point(next.clientX, next.clientY);
              grip.style.left = position.x + "px";
              grip.style.top = position.y + "px";
              paint(routeOf(replace(position)));
            };
            grip.onpointerup = grip.onpointercancel = (next) => {
              if (next.pointerId !== event.pointerId) return;
              grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
              if (next.type === "pointerup" && position !== p) edit(putStudioEdge(board(), replace(position)));
              else {
                paint(route);
                grip.style.left = p.x + "px";
                grip.style.top = p.y + "px";
              }
            };
          };
          grip.onkeydown = (event) => {
            const d = arrows[event.key];
            if (event.key === "Delete" || event.key === "Backspace") {
              event.stopPropagation();
              event.preventDefault();
              edit(putStudioEdge(board(), { ...edge, waypoints: edge.waypoints?.filter((_, j) => j !== i) ?? [] }));
            } else if (d) {
              event.preventDefault();
              edit(
                putStudioEdge(board(), replace({ x: Math.max(3, p.x + d[0] * 10), y: Math.max(3, p.y + d[1] * 10) })),
              );
            } else return;
            findWire(edge.id)?.focus({ preventScroll: true });
          };
          labels.append(grip);
        }
      }
      lines.append(connector);
      labels.append(label);
    }
  }

  function resizeWorld() {
    const shapes = board().nodes.map((node) => studioShapes(node)[0]!);
    const routes = studioRoutes(shapes, board().edges);
    const routeX = routes.flatMap(({ route }) => [route.labelX + 95, ...(route.points ?? []).map((p) => p.x + 95)]);
    const width = Math.max(
      850,
      canvas.clientWidth / zoom,
      ...routeX,
      ...shapes.map((item) => item.x + item.width + 180),
    );
    const height = Math.max(
      526,
      canvas.clientHeight / zoom,
      ...routes.flatMap(({ route }) => [route.labelY + 80, ...(route.points ?? []).map((p) => p.y + 80)]),
      ...shapes.map((item) => item.y + item.height + 140),
    );
    world.style.width = width + "px";
    world.style.height = height + "px";
    world.style.transform = "scale(" + zoom + ")";
    spacer.style.backgroundPosition = marginX + "px " + marginY + "px";
    spacer.style.backgroundSize = 22 * zoom + "px " + 22 * zoom + "px";
    world.style.left = marginX + "px";
    world.style.top = marginY + "px";
    spacer.style.width = Math.ceil(width * zoom + 2 * marginX) + "px";
    spacer.style.height = Math.ceil(height * zoom + 2 * marginY) + "px";
  }

  function highlight() {
    for (const item of cards.children)
      if (item instanceof HTMLElement) {
        item.classList.toggle(
          "studio-selected",
          item.dataset.nodeId === selected || (!!item.dataset.nodeId && selection.has(item.dataset.nodeId)),
        );
        item
          .querySelector(".studio-handle")
          ?.setAttribute("aria-pressed", String(item.classList.contains("studio-selected")));
        for (const child of item.querySelectorAll<HTMLElement>(".studio-child"))
          child.setAttribute("aria-pressed", String(child.dataset.shapeId === selected));
      }
  }

  function renderScene() {
    const nodes = board().nodes;
    cards.replaceChildren(...nodes.map((node) => card(node, studioShapes(node))));
    highlight();
    blank.hidden = nodes.length > 0;
    resizeWorld();
    renderWires(nodes);
  }

  function setZoom(value: number) {
    zoom = Math.max(0.35, Math.min(1.6, value));
    resizeWorld();
    renderTools();
  }

  canvas.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const rect = world.getBoundingClientRect();
      const x = (event.clientX - rect.left) / zoom,
        y = (event.clientY - rect.top) / zoom;
      const bounds = canvas.getBoundingClientRect();
      marginX = Math.max(marginX, Math.ceil(canvas.clientWidth / 2));
      marginY = Math.max(marginY, Math.ceil(canvas.clientHeight / 2));
      setZoom(zoom * Math.exp(-Math.max(-120, Math.min(120, event.deltaY)) * 0.003));
      canvas.scrollTo(
        marginX + x * zoom - (event.clientX - bounds.left),
        marginY + y * zoom - (event.clientY - bounds.top),
      );
    },
    { passive: false },
  );

  function adjust() {
    marginX = marginY = 0;
    const shapes = board().nodes.map((node) => studioShapes(node)[0]!);
    const routes = studioRoutes(shapes, board().edges);
    const routeX = routes.flatMap(({ route }) => [route.labelX + 95, ...(route.points ?? []).map((p) => p.x + 95)]);
    const w = Math.max(1, ...routeX, ...shapes.map((shape) => shape.x + shape.width + 30));
    const h = Math.max(
      1,
      ...routes.flatMap(({ route }) => [route.labelY + 30, ...(route.points ?? []).map((p) => p.y + 30)]),
      ...shapes.map((shape) => shape.y + shape.height + 30),
    );
    setZoom(Math.min(1, canvas.clientWidth / w, canvas.clientHeight / h));
    canvas.scrollTo(0, 0);
  }

  function align() {
    const current = board();
    const y = Math.min(...current.nodes.map((node) => node.y), 100);
    let x = 35;
    let next = current;
    for (const node of [...current.nodes].sort((a, b) => a.x - b.x)) {
      next = moveStudioNode(next, node.id, x, y);
      x += studioShapes(node)[0]!.width + 105;
    }
    edit(next);
    adjust();
  }

  function renderInspector() {
    const current = board();
    const suggestions = suggestStudioEdges(current, catalog.flows);
    const imported = new Map(current.edges.filter((edge) => edge.kind === "imported").map((edge) => [edge.id, edge]));
    const available = new Map(suggestions.map((edge) => [edge.id, edge]));
    for (const [id, edge] of imported) available.set(id, edge);
    flowCount.textContent = `${imported.size} affiché${imported.size > 1 ? "s" : ""} sur ${available.size}`;
    flowList.replaceChildren();
    routeTip.hidden = !current.edges.length;
    if (!available.size)
      flowList.append(element("p", "Les échanges disponibles apparaissent lorsque leurs SSA sont sur le schéma."));
    for (const edge of available.values()) {
      const check = element("input");
      check.type = "checkbox";
      check.checked = imported.has(edge.id);
      const label = element("label");
      label.className = "studio-flow";
      const text = element("span");
      const from = current.nodes.find((node) => node.id === edge.source);
      const to = current.nodes.find((node) => node.id === edge.target);
      text.append(element("strong", edge.label), element("small", (from?.label ?? "?") + " → " + (to?.label ?? "?")));
      if (edge.plannedState ?? edge.state) text.append(element("small", edge.plannedState ?? edge.state));
      check.onchange = () => {
        edit(check.checked ? putStudioEdge(board(), edge) : removeStudioEdge(board(), edge.id));
        [...flowList.querySelectorAll("input")]
          .find((input) => input.dataset.edgeId === edge.id)
          ?.focus({ preventScroll: true });
      };
      check.dataset.edgeId = edge.id;
      label.append(check, text);
      flowList.append(label);
    }
    const manual = current.edges.filter((edge) => edge.kind === "manual");
    if (manual.length) {
      flowList.append(element("h3", "Flux dessinés à la main"));
      for (const edge of manual) {
        const row = element("div");
        row.className = "studio-manual";
        const remove = action("Retirer", () => edit(removeStudioEdge(board(), edge.id)));
        remove.setAttribute("aria-label", "Retirer le flux " + edge.label);
        row.append(element("span", edge.label), remove);
        flowList.append(row);
      }
    }
    const wire = current.edges.find((item) => item.id === selectedWire);
    routePanel.replaceChildren();
    routePanel.hidden = !wire;
    if (wire) {
      const currentOffset = wire.offsetX ?? 0;
      const nudge = (value: number, position: number) => {
        setWireOffset(wire.id, value);
        routePanel.querySelectorAll("button")[position]?.focus({ preventScroll: true });
      };
      const left = action("←", () => nudge(currentOffset - 10, 0));
      left.setAttribute("aria-label", "Décaler le flux vers la gauche");
      const right = action("→", () => nudge(currentOffset + 10, 1));
      right.setAttribute("aria-label", "Décaler le flux vers la droite");
      const reset = action("Automatique", () => {
        const { id, source, target, kind, label, state, plannedState } = wire;
        edit(
          putStudioEdge(board(), {
            id,
            source,
            target,
            kind,
            label,
            ...(state ? { state } : {}),
            ...(plannedState ? { plannedState } : {}),
          }),
        );
        findWire(id)?.focus({ preventScroll: true });
      });
      reset.setAttribute("aria-label", "Rétablir le tracé automatique");
      reset.disabled = !currentOffset && !wire.start && !wire.end && !wire.waypoints?.length && !wire.labelOffset;
      const controls = element("div");
      controls.className = "ds-toolbar";
      const labelMode = action("Libellé seul", () => {
        labelOnly = !labelOnly;
        labelMode.setAttribute("aria-pressed", String(labelOnly));
      });
      labelMode.setAttribute("aria-pressed", String(labelOnly));
      const addPoint = action("Ajouter un point", () => {
        const shapes = board().nodes.map((n) => studioShapes(n)[0]!);
        const result = studioRoutes(shapes, board().edges).find((item) => item.edge.id === wire.id);
        if (!result) return;
        const points = result.route.points ?? pathPoints(result.route.path);
        const index = Math.max(0, Math.floor((points.length - 1) / 2));
        const a = points[index],
          b = points[index + 1];
        if (!a || !b || points.length >= 102) return;
        const midpoint = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const first = points[0]!,
          last = points.at(-1)!;
        const relative = (shape: DiagramShape, p: StudioCoordinate) => ({
          x: Math.max(0, Math.min(1, (p.x - shape.x) / shape.width)),
          y: Math.max(0, Math.min(1, (p.y - shape.y) / shape.height)),
        });
        edit(
          putStudioEdge(board(), {
            ...wire,
            start: relative(result.source, first),
            end: relative(result.target, last),
            waypoints: [...points.slice(1, index + 1), midpoint, ...points.slice(index + 1, -1)],
          }),
        );
      });
      controls.append(left, right, reset, labelMode, addPoint);
      if (wire.state) routePanel.append(element("small", "État · " + wire.state));
      const state = element("select");
      state.setAttribute("aria-label", "État dans ce schéma");
      for (const value of ["", ...plannedFlowStates]) state.append(option(value, value || "État d’origine"));
      state.value = wire.plannedState ?? "";
      state.onchange = () => {
        const { plannedState: previous, ...base } = wire;
        const value = state.value;
        if (isPlannedFlowState(value)) edit(putStudioEdge(board(), { ...base, plannedState: value }));
        else if (previous) edit(putStudioEdge(board(), base));
      };
      routePanel.append(field("État dans ce schéma", state));

      routePanel.append(
        element("small", "Glisse les segments ou double-clique le tracé sélectionné pour ajouter un point."),
      );
      routePanel.append(element("strong", wire.label || "Flux sans libellé"), controls);
    }
    selectionPanel.replaceChildren();
    const active = current.nodes.find((node) => node.id === selected);
    selectionPanel.hidden = !active;
    for (const node of current.nodes) {
      if (node.kind !== "ssa") continue;
      const shapes = studioShapes(node);
      const shape = shapes.find((s) => s.id === selected);
      if (!shape) continue;
      const co =
        shape.kind === "cl" ? shapes.find((s) => s.id === shape.parentId) : shape.kind === "co" ? shape : undefined;
      const cl = shape.kind === "cl" ? shape.label : undefined;
      const system = catalog.systems.find((s) => s.id === node.sourceId);
      selectionPanel.hidden = false;
      selectionPanel.append(
        element("strong", shape.kind.toUpperCase() + " · " + shape.label),
        componentStateEditor(node, shape),
      );
      if (co) selectionPanel.append(element("small", cl ? node.label + " › " + co.label : node.label));
      const details = system?.describe?.(co?.label, cl) ?? [];
      if (!co && !details.length) details.push("Définition SSA indisponible.");
      if (!cl) {
        const children = co
          ? shapes.filter((s) => s.parentId === co.id).map((s) => s.label)
          : node.groups.map((g) => g.label);
        if (children.length) details.push((co ? "CL" : "CO") + " · " + children.join(", "));
      }
      for (const line of details) selectionPanel.append(element("span", line));
      break;
    }
    if (active) {
      const remove = action("Retirer du schéma", () => removeFromDiagram(active));
      if (active.kind !== "ssa") selectionPanel.append(element("strong", active.label));
      if (active.kind === "component") selectionPanel.append(componentStateEditor(active, studioShapes(active)[0]!));
      selectionPanel.append(remove);
      if (active.kind === "ssa") {
        const present = new Set(current.nodes.flatMap((n) => (n.kind === "ssa" ? [n.sourceId] : [])));
        for (const direction of ["out", "in"] as const) {
          const flows = neighboringFlows(catalog.flows, active.sourceId, direction);
          const missing = new Set(
            flows.map((f) => (direction === "out" ? f.target : f.source)).filter((id) => !present.has(id)),
          );
          const button = action(
            (direction === "out" ? "Ajouter les destinataires" : "Ajouter les émetteurs") +
              " (" +
              missing.size +
              " hors schéma)",
            () => includeFlows(flows),
          );
          button.classList.add("studio-neighbors");
          button.disabled = !flows.length;
          selectionPanel.append(button);
          if (missing.size) {
            const names = catalog.systems.filter((s) => missing.has(s.id)).map((s) => s.label);
            selectionPanel.append(element("small", names.join(", ")));
          }
        }
      }
    }
    const selectedSystems = [...selection].flatMap((id) =>
      current.nodes.filter((n) => n.id === id && n.kind === "ssa"),
    );
    if (selection.size > 1) {
      selectionPanel.hidden = false;
      selectionPanel.prepend(
        element("strong", selection.size + " blocs sélectionnés"),
        action("Retirer la sélection du schéma", () => {
          let next = board();
          for (const id of selection) next = removeStudioNode(next, id);
          selection.clear();
          selected = "";
          edit(next);
        }),
      );
      if (selectedSystems.length === 2 && selection.size === 2) {
        const a = selectedSystems[0],
          b = selectedSystems[1];
        if (a?.kind === "ssa" && b?.kind === "ssa") {
          const path = shortestStudioPath(catalog.flows, a.sourceId, b.sourceId);
          const reverse = shortestStudioPath(catalog.flows, b.sourceId, a.sourceId);
          for (const [from, to, flows] of [
            [a, b, path],
            [b, a, reverse],
          ] as const) {
            const button = action("Compléter le chemin " + from.label + " → " + to.label, () => includeFlows(flows));
            button.disabled = !flows.length;
            selectionPanel.append(button);
            if (!flows.length) selectionPanel.append(element("small", "Aucun chemin orienté dans ce sens."));
          }
        }
      }
    }
  }

  function renderTools() {
    const current = board();
    const canConnect = current.nodes.filter((node) => node.kind !== "note").length > 1;
    connect.disabled = !canConnect;
    connect.setAttribute("aria-pressed", String(connecting !== null));
    undo.disabled = !history.length;
    redo.disabled = !redoHistory.length;
    snapToggle.setAttribute("aria-pressed", String(snapping));
    groupToggle.setAttribute("aria-pressed", String(grouped));
    zoomLabel.textContent = Math.round(zoom * 100) + " %";
    hint.textContent =
      connecting === null ? "" : connecting ? "Sélectionne la destination." : "Sélectionne le point de départ.";
    hint.hidden = connecting === null;
  }
  function render() {
    docsPicker.replaceChildren(...documents.map((doc) => option(doc.id, doc.board.title)));
    docsPicker.value = activeId;
    exportButton.disabled = !board().nodes.length;
    renderLibrary();
    renderScene();
    renderInspector();
    renderTools();
    const n = board().nodes.filter((node) => node.kind === "ssa").length;
    const e = board().edges.length;
    footer.textContent = `${n} SSA sur le schéma · ${e} flux affiché${e === 1 ? "" : "s"}`;
  }

  docsPicker.onchange = () => {
    if (documents.some((doc) => doc.id === docsPicker.value)) {
      openDocument(docsPicker.value);
      save();
    }
  };
  search.oninput = renderLibrary;
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary || !(event.target instanceof Element)) return;
    if (event.target.closest("button, .studio-edge")) return;
    if (event.pointerType !== "mouse" || event.target.closest(".studio-card") || event.target === canvas) {
      deselectWire();
      return;
    }
    canvas.focus({ preventScroll: true });
    if (event.shiftKey) {
      const origin = point(event.clientX, event.clientY);
      canvas.setPointerCapture(event.pointerId);
      const update = (next: PointerEvent) => {
        if (next.pointerId !== event.pointerId) return;
        const p = point(next.clientX, next.clientY);
        const x = Math.min(p.x, origin.x),
          y = Math.min(p.y, origin.y);
        marquee.hidden = false;
        marquee.style.left = x + "px";
        marquee.style.top = y + "px";
        marquee.style.width = Math.abs(p.x - origin.x) + "px";
        marquee.style.height = Math.abs(p.y - origin.y) + "px";
      };
      const finish = (next: PointerEvent) => {
        if (next.pointerId !== event.pointerId) return;
        canvas.removeEventListener("pointermove", update);
        canvas.removeEventListener("pointerup", finish);
        canvas.removeEventListener("pointercancel", finish);
        marquee.hidden = true;
        if (next.type !== "pointerup") return;
        const p = point(next.clientX, next.clientY);
        selection.clear();
        for (const node of board().nodes) {
          const box = studioShapes(node)[0]!;
          if (
            box.x >= Math.min(p.x, origin.x) &&
            box.y >= Math.min(p.y, origin.y) &&
            box.x + box.width <= Math.max(p.x, origin.x) &&
            box.y + box.height <= Math.max(p.y, origin.y)
          )
            selection.add(node.id);
        }
        selected = [...selection].at(-1) ?? "";
        selectedWire = "";
        renderScene();
        renderInspector();
      };
      canvas.addEventListener("pointermove", update);
      canvas.addEventListener("pointerup", finish);
      canvas.addEventListener("pointercancel", finish);
      return;
    }
    const left = canvas.scrollLeft - marginX;
    const top = canvas.scrollTop - marginY;
    let dragging = false;
    canvas.setPointerCapture(event.pointerId);
    const move = (next: PointerEvent) => {
      if (next.pointerId !== event.pointerId) return;
      const dx = next.clientX - event.clientX;
      const dy = next.clientY - event.clientY;
      if (!dragging) {
        if (Math.hypot(dx, dy) < 4) return;
        dragging = true;
        canvas.dataset.panning = "true";
        // Keep room to pan in both directions even when the drawing initially fits.
        marginX = Math.ceil(canvas.clientWidth / 2);
        marginY = Math.ceil(canvas.clientHeight / 2);
        resizeWorld();
      }
      canvas.scrollTo(left + marginX - dx, top + marginY - dy);
    };
    const finish = (next: PointerEvent) => {
      if (next.pointerId !== event.pointerId) return;
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", finish);
      canvas.removeEventListener("pointercancel", finish);
      canvas.removeEventListener("lostpointercapture", finish);
      delete canvas.dataset.panning;
      if (!dragging && next.type === "pointerup") {
        selection.clear();
        selected = "";
        deselectWire();
        highlight();
        renderInspector();
      }
    };
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", finish);
    canvas.addEventListener("pointercancel", finish);
    canvas.addEventListener("lostpointercapture", finish);
  });
  canvas.ondragover = (event) => {
    if (event.dataTransfer?.types.includes(DRAG_SSA)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      canvas.dataset.drag = "true";
    }
  };
  canvas.ondragleave = (event) => {
    if (!(event.relatedTarget instanceof Node) || !canvas.contains(event.relatedTarget)) delete canvas.dataset.drag;
  };
  canvas.ondrop = (event) => {
    event.preventDefault();
    delete canvas.dataset.drag;
    const system = catalog.systems.find((entry) => entry.id === event.dataTransfer?.getData(DRAG_SSA));
    if (system) addSystem(system, point(event.clientX, event.clientY));
  };
  root.addEventListener("keydown", (event) => {
    const target = event.target;
    if (target instanceof Element && target.closest("input,textarea,select,dialog")) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redoEdit();
      else undoEdit();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
      event.preventDefault();
      redoEdit();
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      if (selectedWire) {
        event.preventDefault();
        const id = selectedWire;
        selectedWire = "";
        edit(removeStudioEdge(board(), id));
      } else if (selection.size || board().nodes.some((n) => n.id === selected)) {
        event.preventDefault();
        let next = board();
        for (const id of selection.size ? selection : [selected]) next = removeStudioNode(next, id);
        selected = "";
        selection.clear();
        edit(next);
      }
      return;
    }
    if (event.key !== "Escape") return;
    if (layout.classList.contains("studio-focus")) focusMode.click();
    selection.clear();
    selected = "";
    highlight();
    renderInspector();
    if (connecting !== null) {
      connecting = null;
      renderTools();
    }
    if (selectedWire) {
      const id = selectedWire;
      deselectWire();
      findWire(id)?.focus({ preventScroll: true });
    }
  });
  new ResizeObserver(resizeWorld).observe(canvas);
  render();

  return {
    setCatalog(next: StudioCatalog) {
      catalog = next;
      // Preserve captured compositions; fill a previously empty SSA when its reference arrives.
      const current = board();
      const systems = new Map(next.systems.map((system) => [system.id, system]));
      let enriched = current;
      for (const node of current.nodes) {
        if (node.kind !== "ssa" || node.groups.length) continue;
        const groups = systems.get(node.sourceId)?.groups;
        if (groups?.length) enriched = replaceStudioGroups(enriched, node.id, groups);
      }
      const byId = new Map(suggestStudioEdges(enriched, next.flows).map((edge) => [edge.id, edge]));
      for (const edge of enriched.edges) {
        const state = byId.get(edge.id)?.state;
        if (!edge.state && state) enriched = putStudioEdge(enriched, { ...edge, state });
      }
      if (enriched !== current) {
        apply(enriched);
        return;
      }
      renderLibrary();
      renderInspector();
    },
    addReference(lineageId: string) {
      const matches = catalog.systems.filter((system) => system.lineageId === lineageId);
      if (matches.length !== 1) {
        status(savedNotice, "Sélectionne le SSA dans la bibliothèque : correspondance non unique.", true);
        return false;
      }
      const system = matches[0]!;
      const existing = board().nodes.find((node) => node.kind === "ssa" && node.sourceId === system.id);
      if (existing) chooseNode(existing);
      else addSystem(system);
      adjust();
      return true;
    },
    resize: resizeWorld,
  };
}
