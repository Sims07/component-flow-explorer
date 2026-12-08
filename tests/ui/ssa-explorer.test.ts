// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import type { Flow } from "../../src/flow-exploration/domain/model";
import type { SsaDataset } from "../../src/flow-exploration/domain/ssa-import";
import type { GraphRenderer, Selection } from "../../src/flow-exploration/ports/graph-renderer";
import { mountSsaExplorer } from "../../src/flow-exploration/ui/ssa-explorer";

const flow = (id: string, name: string, source: string, target: string): Flow => ({
  id,
  name,
  source,
  target,
  exchange: "unknown",
});
const dataset: SsaDataset = {
  systems: [
    {
      id: "a",
      code: "001",
      name: "Portail synthétique",
      patrimoine: "P1",
      projectUrl: "https://example.test/project-a",
    },
    { id: "b", code: "002", name: "Référentiel synthétique", patrimoine: "P1", projectUrl: "javascript:alert(1)" },
    {
      id: "c",
      code: "003",
      name: "Back-office synthétique",
      patrimoine: "P2",
      projectUrl: "https://pass@app.example.test",
    },
    { id: "d", code: "004", name: "", patrimoine: "", projectUrl: "" },
  ],
  graph: {
    components: ["a", "b", "c", "d"].map((id) => ({ id, name: id, technicalName: id })),
    flows: [
      flow("1", "Échange fictif interne", "a", "b"),
      flow("2", "Échange fictif transverse", "b", "c"),
      flow("3", "Retour fictif", "c", "a"),
      flow("4", "Échange fictif indéterminé", "c", "d"),
    ],
  },
  states: new Map([
    ["1", "Actif"],
    ["2", "Prévu"],
    ["3", "Actif"],
    ["4", ""],
  ]),
  warnings: ["Avertissement synthétique"],
};
let visualSelect: (selection: Selection | null) => void;
const renderer: GraphRenderer = {
  kindIcon: () => "",
  update: vi.fn(),
  onSelect(callback) {
    visualSelect = callback;
  },
  onZoom: vi.fn(),
  highlight: vi.fn(),
  resize: vi.fn(),
  fit: vi.fn(),
  zoom: vi.fn(),
  png: vi.fn(async () => new Uint8Array()),
};
const lastScene = () => vi.mocked(renderer.update).mock.calls.at(-1)?.[0];
let container: HTMLElement;
let explorer: ReturnType<typeof mountSsaExplorer>;
function control(label: string) {
  const match = [...container.querySelectorAll("label")].find((item) => item.firstChild?.textContent === label);
  const select = match?.querySelector("select");
  if (!select) throw new Error("Missing control: " + label);
  return select;
}
function change(label: string, value: string) {
  const select = control(label);
  select.value = value;
  select.dispatchEvent(new Event("change"));
}
function click(label: string) {
  const button = [...container.querySelectorAll("button")].find((item) => item.textContent === label);
  if (!button) throw new Error("Missing button: " + label);
  button.click();
}
const inspector = () => container.querySelector("aside")!;
beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = "<section><div data-ssa-graph-frame></div></section>";
  container = document.body.firstElementChild as HTMLElement;
  explorer = mountSsaExplorer(container, renderer);
});

it("keeps an independent empty state and filters on exact states and any declared endpoint patrimoine", () => {
  expect(container.textContent).toContain("Importez les échanges");
  expect(renderer.update).not.toHaveBeenCalled();
  explorer.setDataset(dataset);
  expect(lastScene()?.edges).toHaveLength(4);
  expect(lastScene()?.edges.every((edge) => edge.exchange === "unknown")).toBe(true);
  expect(container.querySelector("details")?.textContent).toContain("Avertissement synthétique");
  change("État de l’échange", "v:Actif");
  change("Patrimoine", "v:P1");
  expect(lastScene()?.edges.map(({ id }) => id)).toEqual(["1", "3"]);
  change("État de l’échange", "v:");
  expect(container.textContent).toContain("Aucun échange ne correspond aux filtres");
  change("Patrimoine", "v:P2");
  expect(lastScene()?.edges.map(({ id }) => id)).toEqual(["4"]);
  explorer.setDataset(null);
  expect(container.textContent).toContain("Importez les échanges");
  expect(container.querySelector("details")?.hidden).toBe(true);
});

it("opens only HTTP(S) project links and traces incoming or outgoing dependencies from a chosen SSA", () => {
  explorer.setDataset(dataset);
  visualSelect({ kind: "node", id: "a" });
  const safe = inspector().querySelector("a");
  expect(safe?.href).toBe("https://example.test/project-a");
  expect(safe?.rel).toBe("noopener noreferrer");
  expect(safe?.target).toBe("_blank");
  for (const id of ["b", "c"]) {
    visualSelect({ kind: "node", id });
    expect(inspector().querySelector("a")).toBeNull();
  }
  click("Impact");
  expect(container.textContent).toContain("Choisissez un point de départ");
  change("Sous-système de référence", "c");
  change("Profondeur", "1");
  expect(lastScene()?.nodes.map(({ id }) => id)).toEqual(["b", "c"]);
  change("Sens de l’impact", "outgoing");
  expect(lastScene()?.nodes.map(({ id }) => id)).toEqual(["a", "c", "d"]);
  expect(container.textContent).toContain("ne démontre pas une propagation de panne");
});

it("reuses the DSM and metrics without technical-only fields and opens original exchanges", () => {
  explorer.setDataset(dataset);
  click("Matrice DSM");
  expect(container.querySelector("caption")?.textContent).toContain("lignes = émetteurs");
  expect(container.querySelector("#ssa-dsm-order")).not.toBeNull();
  expect(container.querySelector("#ssa-dsm-measure")).toBeNull();
  container
    .querySelector<HTMLButtonElement>('.ds-score-action[aria-label*="Portail synthétique (001) → Référentiel"]')
    ?.click();
  click("Échange fictif interne");
  expect(inspector().textContent).toContain("Actif");
  expect(inspector().textContent).toContain("Portail synthétique (001)");
  click("Cycles et métriques");
  expect(container.querySelector("caption")?.textContent).toContain("Sous-systèmes applicatifs");
  click("Portail synthétique (001)");
  expect(control("Sous-système de référence").value).toBe("a");
  click("Échanges");
  expect(container.textContent).toContain("Échange fictif transverse");
});

it("renders one directed patrimoine link per pair while the DSM retains each underlying exchange", () => {
  explorer.setDataset(dataset);
  explorer.setMode("patrimoine");
  expect([...container.querySelectorAll("#ssa-summary > div")].map((item) => item.textContent)).toEqual([
    "3 patrimoines",
    "4 échanges",
    "1 interne",
    "2 transverses",
    "1 indéterminé",
  ]);
  const scene = lastScene();
  expect(scene?.nodes).toHaveLength(3);
  const internal = scene?.edges.find((edge) => edge.source === edge.target);
  expect(internal).toMatchObject({ count: 1, category: "Interne" });
  visualSelect({ kind: "flow", id: internal!.id });
  expect(inspector().textContent).toContain("Échanges internes · P1");
  expect(scene?.edges.find((edge) => edge.target === "patrimoine:missing")?.category).toBe("Indéterminé");
  const cross = scene?.edges.find((edge) => edge.category === "Transverse");
  expect(cross).toBeDefined();
  visualSelect({ kind: "flow", id: cross!.id });
  expect(inspector().textContent).toContain("Échanges entre patrimoines");
  const original = inspector().querySelector("button");
  original?.click();
  expect(inspector().textContent).toContain("Code SSA");
  click("Matrice DSM");
  expect(container.querySelector("caption")?.textContent).toContain("4 échanges");
  expect(container.textContent).toContain("ne prouve pas une réciprocité entre les mêmes SSA");
});

it("remembers tab, filters, matrix selection and impact preferences independently across resolutions", () => {
  explorer.setDataset(dataset);
  change("État de l’échange", "v:Actif");
  click("Matrice DSM");
  change("Ordre des axes", "name");
  container
    .querySelector<HTMLButtonElement>('.ds-score-action[aria-label*="Portail synthétique (001) → Référentiel"]')
    ?.click();
  click("Échange fictif interne");

  explorer.setMode("patrimoine");
  expect(control("État de l’échange").value).toBe("");
  change("Patrimoine", "v:P2");
  click("Impact");
  change("Patrimoine de référence", "patrimoine:declared:P2");
  change("Sens de l’impact", "outgoing");
  change("Profondeur", "1");

  explorer.setMode("ssa");
  expect(control("État de l’échange").value).toBe("v:Actif");
  expect(control("Patrimoine").value).toBe("");
  expect(control("Ordre des axes").value).toBe("name");
  expect(inspector().querySelector("h3")?.textContent).toBe("Échange fictif interne");

  explorer.setMode("patrimoine");
  expect(control("Patrimoine").value).toBe("v:P2");
  expect(control("Patrimoine de référence").value).toBe("patrimoine:declared:P2");
  expect(control("Sens de l’impact").value).toBe("outgoing");
  expect(control("Profondeur").value).toBe("1");
});

it("drills from a patrimoine member to the real SSA without silently changing independent filters", () => {
  const changeResolution = vi.fn();
  explorer = mountSsaExplorer(container, renderer, changeResolution);
  explorer.setDataset(dataset);
  change("Patrimoine", "v:P2"); // hides no P2 endpoints, but excludes all interactions involving only P1
  change("État de l’échange", "v:Prévu"); // hides SSA 001
  explorer.setMode("patrimoine");
  visualSelect({ kind: "node", id: "patrimoine:declared:P1" });
  click("Voir le SSA 001");
  expect(changeResolution).toHaveBeenCalledWith("ssa");
  expect(control("Patrimoine").value).toBe("v:P2");
  expect(inspector().textContent).toContain("Les filtres SSA actuels masquent ce sous-système");
  click("Effacer les filtres SSA et afficher ce sous-système");
  expect(control("Sous-système de référence").value).toBe("a");
  change("Profondeur", "all");
  expect(control("Profondeur").selectedOptions[0]?.textContent).toBe("Tous les niveaux");
  expect(renderer.highlight).toHaveBeenLastCalledWith({ kind: "node", id: "a" });
});

it("explains the actual node and link colors and retains the chosen layout independently", () => {
  explorer.setDataset(dataset);
  const scene = lastScene();
  const legend = () => container.querySelector(".ssa-color-legend");
  expect(legend()?.textContent).toContain("Nœuds : patrimoine");
  expect(legend()?.textContent).toContain("Flèches : état de l’échange");
  const swatch = [...container.querySelectorAll<HTMLElement>(".ssa-legend-group li")].find(
    (item) => item.textContent === "P1",
  )?.firstElementChild;
  const expected = document.createElement("span");
  expected.style.backgroundColor = scene?.nodes.find((node) => node.type === "P1")?.color ?? "";
  expect(expected.style.backgroundColor).not.toBe("");
  expect((swatch as HTMLElement | undefined)?.style.backgroundColor).toBe(expected.style.backgroundColor);
  expect(control("Disposition").value).toBe("grid");
  change("Disposition", "breadthfirst");
  expect(lastScene()?.layout).toBe("breadthfirst");
  explorer.setMode("patrimoine");
  expect(lastScene()?.layout).toBe("circle");
  expect(lastScene()?.labels).toBe(false);
  expect(legend()?.textContent).toContain("Flèches : type de liaison");
  expect(legend()?.textContent).toContain("Interne au patrimoine");
  const counts = container.querySelector<HTMLInputElement>("input[type=checkbox]");
  counts?.click();
  expect(lastScene()?.labels).toBe(true);
  explorer.setMode("ssa");
  expect(control("Disposition").value).toBe("breadthfirst");
});
