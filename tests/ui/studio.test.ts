// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mountStudio } from "../../src/architecture-studio/ui/studio";
import { createLocalStudio } from "../../src/architecture-studio/adapters/local-studio";
import { createStudioBoard } from "../../src/architecture-studio/domain/studio";

const get = (label: string) =>
  [...document.querySelectorAll("button")].find(
    (button) => button.getAttribute("aria-label") === label || button.textContent === label,
  )!;
const fixture = {
  systems: [
    { id: "atlas", label: "Atlas", groups: [] },
    { id: "boreal", label: "Boréal", groups: [] },
  ],
  flows: [{ id: "consulte", label: "Consulter", source: "atlas", target: "boreal" }],
};
const mount = (store = createLocalStudio(() => localStorage, "/test")) => {
  const panel = document.createElement("main");
  document.body.replaceChildren(panel);
  const download = vi.fn();
  const sources = vi.fn();
  return { panel, download, sources, ...mountStudio(panel, store, download, sources) };
};
const submit = (value: string) => {
  document.querySelector<HTMLInputElement>("dialog input")!.value = value;
  document.querySelector("dialog form")!.dispatchEvent(new Event("submit", { cancelable: true }));
};

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
    },
  );
  Object.defineProperty(HTMLElement.prototype, "scrollTo", { value: vi.fn(), configurable: true });
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      value(this: HTMLDialogElement) {
        this.open = true;
      },
      configurable: true,
    },
    close: {
      value(this: HTMLDialogElement) {
        this.open = false;
      },
      configurable: true,
    },
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("finds library systems by all words of their label, regardless of spacing or accents", () => {
  const studio = mount();
  studio.setCatalog({
    systems: [
      { id: "atlas", label: "Référentiel des dossiers Atlas", groups: [] },
      { id: "boreal", label: "Référentiel Boréal", groups: [] },
      { id: "archives", label: "Archives Atlas", groups: [] },
    ],
    flows: [],
  });
  const search = document.querySelector<HTMLInputElement>('[type="search"]')!;
  search.value = "ATLAS   referentiel";
  search.dispatchEvent(new Event("input"));
  expect(get("Ajouter : Référentiel des dossiers Atlas")).toBeDefined();
  expect(studio.panel.querySelectorAll(".studio-library-item")).toHaveLength(1);
  search.value = "atlas boreal";
  search.dispatchEvent(new Event("input"));
  expect(studio.panel.textContent).toContain("Aucun SSA trouvé.");
});

it("chooses source suggestions, enriches a saved SSA with CO/CL, draws a manual flow and exports the selected scene", () => {
  const studio = mount();
  get("Ouvrir Sources").click();
  expect(studio.sources).toHaveBeenCalledOnce();
  studio.setCatalog(fixture);
  const search = document.querySelector<HTMLInputElement>('[type="search"]')!;
  search.value = "zeta";
  search.dispatchEvent(new Event("input"));
  expect(studio.panel.textContent).toContain("Aucun SSA trouvé.");
  search.value = "boreal";
  search.dispatchEvent(new Event("input"));
  get("Ajouter : Boréal").click();
  search.value = "";
  search.dispatchEvent(new Event("input"));
  get("Ajouter : Atlas").click();
  expect(get("Déplier : Atlas").disabled).toBe(true);
  studio.setCatalog({
    ...fixture,
    systems: [
      { id: "atlas", label: "Atlas", groups: [{ label: "CO--Test", components: ["CL Fictif"] }] },
      fixture.systems[1]!,
    ],
  });
  get("Déplier : Atlas").click();
  expect(studio.panel.textContent).toContain("CL Fictif");
  const check = document.querySelector<HTMLInputElement>(".studio-flow input")!;
  check.checked = true;
  check.dispatchEvent(new Event("change"));
  expect(document.querySelectorAll(".studio-edge.imported")).toHaveLength(1);
  get("Tracer un flux").click();
  get("Sélectionner : Atlas").click();
  get("Sélectionner : Boréal").click();
  submit("Flux prévu");
  expect(document.querySelectorAll(".studio-edge.manual")).toHaveLength(1);
  const stroke = (selector: string) =>
    studio.panel.querySelector<SVGElement | HTMLElement>(selector)?.style.getPropertyValue("--studio-flow-stroke");
  expect(stroke(".studio-edge.imported")).toBe("#416fa1");
  expect(stroke("#studio-arrow-imported-unknown path")).toBe("#416fa1");
  expect(stroke(".studio-wire-label.imported")).toBe("#416fa1");
  expect(stroke(".studio-edge.manual")).toBe("#006b54");
  expect(stroke("#studio-arrow-manual-unknown path")).toBe("#006b54");
  expect(stroke(".studio-wire-label.manual")).toBe("#006b54");
  get("+ Composant libre").click();
  submit("API cible");
  get("+ Note").click();
  submit("Texte de rappel");
  get("Exporter en draw.io").click();
  expect(studio.download.mock.calls[0]?.[1]).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ kind: "cl", label: "CL Fictif" }),
      expect.objectContaining({ kind: "note", label: "Texte de rappel" }),
    ]),
  );
  expect(studio.download.mock.calls[0]?.[2]).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ kind: "imported", strokeColor: "#416fa1" }),
      expect.objectContaining({ kind: "manual", strokeColor: "#006b54" }),
    ]),
  );
  get("Retirer le flux Flux prévu").click();
  expect(document.querySelectorAll(".studio-edge.manual")).toHaveLength(0);
  get("Renommer").click();
  submit("Consultation");
  expect(document.querySelector<HTMLSelectElement>(".studio-top select")?.selectedOptions[0]?.textContent).toBe(
    "Consultation",
  );
  const stored = createLocalStudio(() => localStorage, "/test").load();
  expect(stored?.documents[0]?.board.edges).toHaveLength(1);
  expect(stored?.documents[0]?.board.nodes).toHaveLength(4);
  const restored = mount();
  expect(restored.panel.textContent).toContain("CL Fictif");
  expect(document.querySelectorAll(".studio-edge.imported")).toHaveLength(1);
});

it("supports creating and switching diagrams, keyboard movement, removing and undoing without mutating sources", () => {
  const studio = mount();
  studio.setCatalog(fixture);
  get("Ajouter : Atlas").click();
  get("Ajouter : Boréal").click();
  const a = get("Sélectionner : Atlas");
  a.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", shiftKey: true, cancelable: true }));
  expect(document.querySelector<HTMLElement>(".studio-ssa")?.style.left).toBe("78px");
  get("Retirer du schéma").click();
  expect(studio.panel.querySelectorAll(".studio-ssa")).toHaveLength(1);
  get("Annuler").click();
  expect(studio.panel.querySelectorAll(".studio-ssa")).toHaveLength(2);
  get("Ajuster").click();
  get("Aligner").click();
  get("+").click();
  get("−").click();
  get("Tracer un flux").click();
  studio.panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  expect(get("Tracer un flux").getAttribute("aria-pressed")).toBe("false");
  get("Nouveau").click();
  submit("Second schéma");
  expect(studio.panel.querySelectorAll(".studio-ssa")).toHaveLength(0);
  const picker = document.querySelector<HTMLSelectElement>(".studio-top select")!;
  picker.selectedIndex = 0;
  picker.dispatchEvent(new Event("change"));
  expect(studio.panel.querySelectorAll(".studio-ssa")).toHaveLength(2);
  expect(fixture.systems[0]?.groups).toEqual([]);
});

it("reports write errors and does not overwrite unreadable storage", () => {
  const writeError = vi.fn(() => {
    throw Error("Stockage plein");
  });
  const a = mount({ load: () => null, save: writeError });
  a.setCatalog(fixture);
  get("Ajouter : Atlas").click();
  expect(a.panel.textContent).toContain("Non enregistré");
  const neverWrite = vi.fn();
  const b = mount({
    load: () => {
      throw Error("Corrupt");
    },
    save: neverWrite,
  });
  b.setCatalog(fixture);
  get("Ajouter : Atlas").click();
  expect(b.panel.textContent).toContain("Schémas mémorisés illisibles");
  expect(neverWrite).not.toHaveBeenCalled();
});

it("reads only valid, uniquely identified, versioned workspace documents", () => {
  const store = createLocalStudio(() => localStorage, "/");
  const storageKey = "component-flow-explorer:/:studio:v1";
  expect(store.load()).toBeNull();
  const initial = { id: "doc", board: createStudioBoard() };
  store.save({ activeId: "doc", documents: [initial] });
  expect(store.load()?.documents).toEqual([initial]);
  for (const data of [
    { version: 2, activeId: "doc", documents: [initial] },
    { version: 1, activeId: "doc", documents: [initial, initial] },
    { version: 1, activeId: "missing", documents: [initial] },
    { version: 1, activeId: "doc", documents: [{ ...initial, board: { bad: true } }] },
  ]) {
    localStorage.setItem(storageKey, JSON.stringify(data));
    expect(() => store.load()).toThrow();
  }
});

it("adds directed connections and intermediates, moves a selection and supports undo/redo", () => {
  const studio = mount();
  studio.setCatalog({
    systems: [
      ...fixture.systems,
      { id: "relay", label: "Relais", groups: [] },
      { id: "other", label: "Externe", groups: [] },
    ],
    flows: [
      { id: "ar", label: "Vers relais", source: "atlas", target: "relay", state: "Futur" },
      { id: "rb", label: "Vers cible", source: "relay", target: "boreal" },
      { id: "ra", label: "Retour", source: "relay", target: "atlas" },
    ],
  });
  get("Ajouter : Atlas").click();
  get("Ajouter : Boréal").click();
  get("Sélectionner : Atlas").click();
  get("Sélectionner : Boréal").dispatchEvent(new MouseEvent("click", { ctrlKey: true, bubbles: true }));
  expect(studio.panel.querySelectorAll(".studio-selected")).toHaveLength(2);
  get("Compléter le chemin Atlas → Boréal").click();
  expect(studio.panel.querySelectorAll(".studio-card")).toHaveLength(3);
  expect(studio.panel.querySelectorAll(".studio-edge")).toHaveLength(2);
  expect(studio.panel.querySelector(".studio-edge.future")).not.toBeNull();
  const before = [...studio.panel.querySelectorAll<HTMLElement>(".studio-card")].map((c) => parseFloat(c.style.left));
  get("Sélectionner : Atlas").dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
  );
  const after = [...studio.panel.querySelectorAll<HTMLElement>(".studio-card")].map((c) => parseFloat(c.style.left));
  expect(after).toEqual([before[0]! + 10, before[1]! + 10, before[2]]);
  get("Rétablir").click();
  get("Annuler").click();
  expect([...studio.panel.querySelectorAll<HTMLElement>(".studio-card")].map((c) => parseFloat(c.style.left))).toEqual(
    before,
  );
  get("Rétablir").click();
  expect([...studio.panel.querySelectorAll<HTMLElement>(".studio-card")].map((c) => parseFloat(c.style.left))).toEqual(
    after,
  );
  get("Sélectionner : Atlas").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  expect(get("Ajouter les émetteurs (0 hors schéma)")).toBeTruthy();
  get("Ajouter les émetteurs (0 hors schéma)").click();
  expect(studio.panel.querySelectorAll(".studio-edge")).toHaveLength(3);
  get("Disposition architecture").click();
  expect(studio.panel.querySelectorAll(".studio-card")).toHaveLength(3);
  get("Plein écran").click();
  expect(studio.panel.querySelector(".studio-focus")).not.toBeNull();
  get("Masquer / afficher la bibliothèque").click();
  expect(studio.panel.querySelector<HTMLElement>(".studio-library")!.hidden).toBe(true);
  get("Masquer / afficher l’inspecteur").click();
  expect(studio.panel.querySelector<HTMLElement>(".studio-inspector")!.hidden).toBe(true);
  get("Quitter le plein écran").click();
  get("Magnétisme").click();
  expect(get("Magnétisme").getAttribute("aria-pressed")).toBe("false");
});

it("groups only like-directed flows, edits segment points and exports separate links", () => {
  const studio = mount();
  studio.setCatalog({
    ...fixture,
    flows: [
      ...fixture.flows,
      { ...fixture.flows[0]!, id: "second", label: "Second" },
      { id: "retour", label: "Retour", source: "boreal", target: "atlas" },
    ],
  });
  get("Ajouter : Atlas").click();
  get("Ajouter : Boréal").click();
  for (let i = 0; i < 3; i++) studio.panel.querySelector<HTMLInputElement>(".studio-flow input:not(:checked)")!.click();
  expect(studio.panel.querySelectorAll(".studio-edge")).toHaveLength(3);
  get("Regrouper les flux").click();
  expect(studio.panel.querySelectorAll(".studio-edge")).toHaveLength(2);
  get("Exporter en draw.io").click();
  expect(studio.download.mock.calls.at(-1)![2]).toHaveLength(3);
  get("Déplacer le flux : Consulter").click();
  expect(studio.panel.querySelectorAll(".studio-edge")).toHaveLength(3);
  const edge = studio.panel.querySelector(".studio-edge-selected")!;
  const route = edge.getAttribute("d");
  const state = studio.panel.querySelector<HTMLSelectElement>('select[aria-label="État dans ce schéma"]')!;
  state.value = "À supprimer";
  state.dispatchEvent(new Event("change"));
  expect(studio.panel.querySelector(".studio-edge-selected.retiring")).not.toBeNull();
  const resetState = studio.panel.querySelector<HTMLSelectElement>('select[aria-label="État dans ce schéma"]')!;
  resetState.value = "";
  resetState.dispatchEvent(new Event("change"));
  expect(studio.panel.querySelector(".studio-edge-selected.retiring")).toBeNull();
  get("Libellé seul").click();
  get("Déplacer le flux : Consulter").dispatchEvent(
    new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }),
  );
  expect(studio.panel.querySelector(".studio-edge-selected")!.getAttribute("d")).toBe(route);
  get("Ajouter un point").click();
  expect(studio.panel.querySelectorAll(".studio-waypoint").length).toBeGreaterThan(0);
  const waypoint = studio.panel.querySelector<HTMLButtonElement>(".studio-waypoint")!;
  waypoint.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  const next = studio.panel.querySelector<HTMLButtonElement>(".studio-waypoint")!;
  next.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
  get("Rétablir le tracé automatique").click();
  expect(studio.panel.querySelectorAll(".studio-waypoint")).toHaveLength(0);
  get("Déplacer le flux : Consulter").dispatchEvent(
    new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }),
  );
  expect(studio.panel.querySelectorAll(".studio-edge")).toHaveLength(2);
  studio.panel.dispatchEvent(
    new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, cancelable: true }),
  );
  expect(studio.panel.querySelectorAll(".studio-edge")).toHaveLength(3);
  studio.panel.dispatchEvent(
    new KeyboardEvent("keydown", { key: "y", ctrlKey: true, bubbles: true, cancelable: true }),
  );
  expect(studio.panel.querySelectorAll(".studio-edge")).toHaveLength(2);
});

it("moves segment and waypoint handles with the pointer and keeps a separate label offset", () => {
  const studio = mount();
  studio.setCatalog(fixture);
  get("Ajouter : Atlas").click();
  get("Ajouter : Boréal").click();
  studio.panel.querySelector<HTMLInputElement>(".studio-flow input")!.click();
  get("Déplacer le flux : Consulter").click();
  const pointer = (target: Element, type: string, x: number, y: number, altKey = false, shiftKey = false) => {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      button: 0,
      altKey,
      shiftKey,
    });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      pointerType: { value: "mouse" },
      isPrimary: { value: true },
    });
    target.dispatchEvent(event);
  };
  Object.defineProperty(HTMLElement.prototype, "setPointerCapture", { value: vi.fn(), configurable: true });
  const segment = studio.panel.querySelector<HTMLButtonElement>(".studio-segment")!;
  expect(segment).toBeTruthy();
  const path = () => studio.panel.querySelector(".studio-edge")!.getAttribute("d");
  const before = path();
  pointer(segment, "pointerdown", 30, 30);
  pointer(segment, "pointermove", 110, 90);
  expect(path()).not.toBe(before);
  pointer(segment, "pointerup", 110, 90);
  const after = path();
  const handle = studio.panel.querySelector<HTMLButtonElement>(".studio-waypoint")!;
  expect(handle).toBeTruthy();
  pointer(handle, "pointerdown", 100, 100);
  pointer(handle, "pointermove", 130, 140);
  pointer(handle, "pointercancel", 130, 140);
  expect(path()).toBe(after);
  const point = studio.panel.querySelector<HTMLButtonElement>(".studio-waypoint")!;
  pointer(point, "pointerdown", 100, 100);
  pointer(point, "pointermove", 150, 160);
  pointer(point, "pointerup", 150, 160);
  const final = path();
  const label = get("Déplacer le flux : Consulter");
  pointer(label, "pointerdown", 40, 40, true);
  pointer(label, "pointermove", 55, 65, true);
  pointer(label, "pointerup", 55, 65, true);
  expect(path()).toBe(final);
  const canvas = studio.panel.querySelector<HTMLElement>(".studio-scroll")!;
  const world = studio.panel.querySelector<HTMLElement>(".studio-world")!;
  Object.defineProperty(canvas, "clientWidth", { value: 600 });
  Object.defineProperty(canvas, "clientHeight", { value: 500 });
  pointer(world, "pointerdown", 20, 20);
  pointer(canvas, "pointermove", 80, 80);
  expect(canvas.dataset.panning).toBe("true");
  pointer(canvas, "pointerup", 80, 80);
  expect(canvas.dataset.panning).toBeUndefined();
  canvas.dispatchEvent(
    new WheelEvent("wheel", { deltaY: 100, bubbles: true, cancelable: true, clientX: 200, clientY: 100 }),
  );
  expect(studio.panel.querySelector(".studio-tools")?.textContent).toContain("74 %");
  get("Ajuster").click();
  // Explicit rubber-band selection (whole blocks).
  pointer(world, "pointerdown", 1, 1, false, true);
  pointer(canvas, "pointermove", 1200, 1200);
  pointer(canvas, "pointerup", 1200, 1200);
  expect(studio.panel.querySelectorAll(".studio-selected")).toHaveLength(2);
  studio.panel.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true, cancelable: true }));
  expect(studio.panel.querySelectorAll(".studio-card")).toHaveLength(0);
});

it("adds an exact reference once and refuses ambiguous reference mappings", () => {
  const studio = mount();
  studio.setCatalog({
    ...fixture,
    systems: [
      { ...fixture.systems[0]!, lineageId: "ref-atlas" },
      { ...fixture.systems[1]!, lineageId: "ref-boreal" },
    ],
  });
  expect(studio.addReference("ref-atlas")).toBe(true);
  expect(studio.addReference("ref-atlas")).toBe(true);
  expect(studio.panel.querySelectorAll(".studio-ssa")).toHaveLength(1);
  studio.setCatalog({
    ...fixture,
    systems: fixture.systems.map((system) => ({ ...system, lineageId: "ambiguous" })),
  });
  expect(studio.addReference("ambiguous")).toBe(false);
  expect(studio.panel.querySelectorAll(".studio-ssa")).toHaveLength(1);
  expect(studio.panel.textContent).toContain("correspondance non unique");
});

it("groups Composer commands without changing their accessible labels or toggle state", () => {
  const studio = mount();
  const toolbar = studio.panel.querySelector(".studio-tools")!;
  expect(toolbar.querySelectorAll(".ds-segment")).toHaveLength(4);
  const history = toolbar.querySelector('[aria-label="Historique du schéma"]')!;
  expect(history.getAttribute("role")).toBe("group");
  expect(history.querySelector("button")?.textContent).toBe("Annuler");
  expect(history.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  expect(get("Annuler").disabled).toBe(true);
  expect(get("Magnétisme").getAttribute("aria-pressed")).toBe("true");
  get("Magnétisme").click();
  expect(get("Magnétisme").getAttribute("aria-pressed")).toBe("false");
  get("Magnétisme").click();
  expect(get("Magnétisme").getAttribute("aria-pressed")).toBe("true");
});
