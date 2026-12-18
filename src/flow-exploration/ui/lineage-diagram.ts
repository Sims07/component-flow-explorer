import { action, commandGroup, element } from "../../shared/ui/design-system/controls";
import { diagramBadge, diagramChild } from "../../shared/ui/design-system/diagram-symbols";

export interface CompositionNode {
  readonly id: string;
  readonly label: string;
  readonly kind: "ssa" | "co" | "cl";
  readonly deprecated?: boolean;
  readonly children?: readonly CompositionNode[];
}

/** Automatic, read-only view of the same visual symbols as Composer. */
export function compositionDiagram(
  root: CompositionNode,
  initial: string,
  onSelect: (id: string) => void,
  initialZoom: number,
  onZoom: (zoom: number) => void,
) {
  const stage = element("section");
  stage.className = "lineage-stage";
  stage.setAttribute("aria-label", "Schéma de composition SSA");
  const toolbar = element("div");
  toolbar.className = "ds-toolbar studio-tools ds-command-band";
  const viewport = element("div");
  viewport.className = "lineage-canvas";
  viewport.tabIndex = 0;
  viewport.setAttribute("aria-label", "Canevas de composition");
  const surface = element("article");
  surface.className = "studio-card studio-ssa lineage-diagram";
  const buttons = new Map<string, HTMLButtonElement>();
  const zoomLabel = element("span");
  zoomLabel.setAttribute("aria-live", "polite");
  let zoom = initialZoom;
  function setZoom(value: number) {
    zoom = Math.max(0.7, Math.min(1.6, value));
    surface.style.zoom = String(zoom);
    zoomLabel.textContent = Math.round(zoom * 100) + " %";
    onZoom(zoom);
  }
  const minus = action("−", () => setZoom(zoom - 0.1));
  minus.setAttribute("aria-label", "Réduire le zoom");
  const plus = action("+", () => setZoom(zoom + 0.1));
  plus.setAttribute("aria-label", "Augmenter le zoom");
  toolbar.append(
    commandGroup(
      "Navigation de la composition",
      action("Ajuster", () => {
        setZoom(1);
        viewport.scrollLeft = viewport.scrollTop = 0;
      }),
      minus,
      zoomLabel,
      plus,
    ),
  );
  function select(id: string) {
    for (const [key, button] of buttons) button.setAttribute("aria-pressed", String(key === id));
    onSelect(id);
  }
  const header = element("div");
  header.className = "studio-card-heading";
  const handle = action("", () => select(root.id));
  handle.className = "studio-handle";
  handle.setAttribute("aria-label", "SSA · " + root.label);
  const title = element("span", root.label);
  title.className = "studio-node-name";
  const groups = root.children ?? [];
  const count = groups.reduce((sum, group) => sum + (group.children?.length ?? 0), 0);
  handle.append(diagramBadge("SSA"), title);
  buttons.set(root.id, handle);
  header.append(handle, element("small", groups.length + " CO · " + count + " CL"));
  surface.append(header);
  const grid = element("div");
  grid.className = "lineage-co-grid";
  for (const group of groups) {
    const card = element("section");
    card.className = "studio-child lineage-co-card";
    const cls = group.children ?? [];
    const co = diagramChild("co", group.label + " · " + cls.length + " CL", () => select(group.id));
    buttons.set(group.id, co);
    card.append(co);
    const children = element("div");
    children.className = "lineage-cl-grid";
    for (const cl of cls) {
      const button = diagramChild("cl", cl.label, () => select(cl.id));
      if (cl.deprecated) button.append(diagramBadge("Déprécié"));
      buttons.set(cl.id, button);
      children.append(button);
    }
    if (!cls.length) children.append(element("p", "Aucun CL renseigné."));
    card.append(children);
    grid.append(card);
  }
  surface.append(grid);
  viewport.append(surface);
  stage.append(toolbar, viewport);
  let drag: { x: number; y: number; left: number; top: number } | undefined;
  viewport.onpointerdown = (event) => {
    if (
      event.button !== 0 ||
      event.pointerType !== "mouse" ||
      (event.target instanceof Element && event.target.closest("button"))
    )
      return;
    drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    viewport.setPointerCapture(event.pointerId);
    viewport.dataset.panning = "true";
  };
  viewport.onpointermove = (event) => {
    if (!drag) return;
    viewport.scrollLeft = drag.left - (event.clientX - drag.x);
    viewport.scrollTop = drag.top - (event.clientY - drag.y);
  };
  const endDrag = () => {
    drag = undefined;
    delete viewport.dataset.panning;
  };
  viewport.onpointerup = viewport.onpointercancel = viewport.onlostpointercapture = endDrag;
  viewport.addEventListener(
    "wheel",
    (event) => {
      if (!event.shiftKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      setZoom(zoom * Math.exp(-event.deltaY * 0.003));
    },
    { passive: false },
  );
  setZoom(initialZoom);
  select(buttons.has(initial) ? initial : root.id);
  return stage;
}
