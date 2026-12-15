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
  document.querySelector<HTMLButtonElement>(".studio-tools button:nth-child(2)")!.click();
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
