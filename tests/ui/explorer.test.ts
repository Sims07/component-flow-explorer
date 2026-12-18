// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { syntheticDataset } from "../../src/flow-exploration/application/example";
import { importMatrix } from "../../src/flow-exploration/domain/flow-import";
import type { GraphRenderer, Selection } from "../../src/flow-exploration/ports/graph-renderer";
import type { FileImporter } from "../../src/flow-exploration/ports/io";
import { mountExplorer } from "../../src/flow-exploration/ui/explorer";
import { scoreCell, scoreLegend, sortableTable } from "../../src/shared/ui/design-system/controls";

let selection: (value: Selection | null) => void;
let activate: (id: string) => boolean;
const renderer: GraphRenderer = {
  setEdgeRouting: vi.fn(),
  kindIcon: (kind) => "data:image/svg+xml," + kind,
  update: vi.fn(),
  onSelect: (callback) => {
    selection = callback;
  },
  onActivateNode: (callback) => {
    activate = callback;
  },
  onZoom: (callback) => callback(0.5),
  highlight: vi.fn(),
  resize: vi.fn(),
  fit: vi.fn(),
  zoom: vi.fn(),
  png: vi.fn(async () => new Uint8Array([1, 2, 3])),
};
const importer: FileImporter = { read: vi.fn(async () => ({ dataset: syntheticDataset(), label: "Fichier fictif" })) };
const node = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const view = (name: string) => document.querySelector<HTMLButtonElement>('[data-view="' + name + '"]')!.click();
const click = (id: string) => node<HTMLButtonElement>(id).click();
const change = (control: HTMLSelectElement, value: string) => {
  control.value = value;
  control.dispatchEvent(new Event("change"));
};
const chooseFile = (name: string) => {
  const file = new File(["fictif"], name);
  Object.defineProperty(file, "arrayBuffer", { value: async () => new ArrayBuffer(6) });
  Object.defineProperty(node("file"), "files", { configurable: true, value: [file] });
  node("file").dispatchEvent(new Event("change"));
};

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = new DOMParser().parseFromString(
    readFileSync("index.html", "utf8"),
    "text/html",
  ).body.innerHTML;
  mountExplorer(document, importer, renderer);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("navigates, filters, inspects, classifies and focuses with native controls", () => {
  expect(node("summary").textContent).toContain("5 flux");
  const filters = node("filters").querySelectorAll<HTMLSelectElement>("select");
  change(filters[0]!, "v:A");
  expect(node("summary").textContent).toContain("3 flux");
  change(filters[0]!, "*");
  view("middleware");
  view("security");
  view("table");
  expect(node("table").hidden).toBe(false);
  node("table").querySelector<HTMLButtonElement>("button")!.click();
  expect(node("inspector").textContent).toContain("CF Référencé");
  view("volume");
  change(node("table").querySelector<HTMLSelectElement>("select")!, "19");
  expect(node("table").textContent).toContain("0/5");
  view("global");
  selection({ kind: "node", id: "technical:DEMO_Dossiers" });
  expect(node("inspector").textContent).toContain("Flux entrants");
  change(node("inspector").querySelector<HTMLSelectElement>("select")!, "Application");
  const explore = [...node("inspector").querySelectorAll("button")].find(
    (button) => button.textContent === "Explorer les dépendances",
  )!;
  explore.click();
  expect(node("focus-controls").hidden).toBe(false);
  change(node<HTMLSelectElement>("direction"), "outgoing");
  change(node<HTMLSelectElement>("depth"), "2");
  selection(null);
  selection({ kind: "node", id: "missing" });
  selection({ kind: "flow", id: "missing" });
  selection(null);
  click("toggle-inspector");
  expect(node("inspector").hidden).toBe(true);
  click("toggle-inspector");
  click("fit");
  click("zoom-in");
  click("zoom-out");
  expect(renderer.zoom).toHaveBeenCalledWith(1.25);
  click("reset");
  expect(node("summary").textContent).toContain("5 flux");
});

it("retains the validated dataset on failure and ignores a cancelled response", async () => {
  expect(node("import-progress").hidden).toBe(true);
  chooseFile("ok.csv");
  expect(node("import-progress").hidden).toBe(false);
  expect(node("workspace").getAttribute("aria-busy")).toBe("true");
  expect(node<HTMLInputElement>("file").disabled).toBe(true);
  expect(node("status").textContent).toContain("Lecture du fichier");
  await vi.waitFor(() => expect(node("status").textContent).toContain("Fichier fictif"));
  expect(node<HTMLButtonElement>("cancel").disabled).toBe(true);
  expect(node("import-progress").hidden).toBe(true);
  expect(node("workspace").getAttribute("aria-busy")).toBe("false");
  vi.mocked(importer.read).mockRejectedValueOnce(new Error("format"));
  chooseFile("invalid.csv");
  await vi.waitFor(() => expect(node("status").getAttribute("role")).toBe("alert"));
  expect(node("import-progress").hidden).toBe(true);
  expect(node<HTMLInputElement>("file").disabled).toBe(false);
  expect(node("summary").textContent).toContain("5 flux");
  let resolve!: (value: Awaited<ReturnType<FileImporter["read"]>>) => void;
  vi.mocked(importer.read).mockImplementationOnce(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  chooseFile("slow.csv");
  await vi.waitFor(() => expect(importer.read).toHaveBeenCalledTimes(3));
  expect(node("import-progress").hidden).toBe(false);
  expect(node("status").textContent).toContain("Analyse et validation");
  click("cancel");
  expect(node("import-progress").hidden).toBe(true);
  resolve({ dataset: syntheticDataset(), label: "Résultat tardif" });
  await Promise.resolve();
  expect(node("status").textContent).toContain("annulé");
  expect(node("status").textContent).not.toContain("tardif");
  click("demo");
  expect(node("status").textContent).toContain("Données fictives");
});

it("cancels before parsing and prevents duplicate imports", async () => {
  chooseFile("slow.csv");
  chooseFile("duplicate.csv");
  click("cancel");
  await vi.waitFor(() => expect(node("status").textContent).toContain("annulé"));
  expect(importer.read).not.toHaveBeenCalled();
  expect(node("import-progress").hidden).toBe(true);
});

it("exports CSV and PNG and surfaces a PNG error", async () => {
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:fictif"), revokeObjectURL: vi.fn() }));
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  click("csv");
  click("png");
  await vi.waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledTimes(2));
  vi.mocked(renderer.png).mockRejectedValueOnce(new Error("png"));
  click("png");
  await vi.waitFor(() => expect(node("status").textContent).toContain("Export PNG impossible"));
});

it("explores aggregated groups, DSM and cycles through native controls", async () => {
  view("groups");
  expect(node<HTMLSelectElement>("layout").disabled).toBe(false);
  const scene = vi.mocked(renderer.update).mock.calls.at(-1)![0];
  expect(scene.nodes).toHaveLength(1);
  expect(scene.edges[0]?.label).toBe("5 flux");
  expect(scene.edges[0]?.count).toBe(5);
  change(node<HTMLSelectElement>("layout"), "grid");
  await vi.waitFor(() => expect(vi.mocked(renderer.update).mock.calls.at(-1)![0].layout).toBe("grid"));
  await vi.waitFor(() => expect(node("graph-layout-progress").hidden).toBe(true));
  selection({ kind: "node", id: scene.nodes[0]!.id });
  expect(node("inspector").textContent).toContain("groupe topologique");
  node("inspector").querySelector("button")!.click();
  expect(vi.mocked(renderer.update).mock.calls.at(-1)![0].nodes).toHaveLength(5);
  expect(node<HTMLSelectElement>("layout").disabled).toBe(false);
  const group = node("group-controls").querySelector("select")!;
  change(group, "");
  selection({ kind: "flow", id: scene.edges[0]!.id });
  expect(node("inspector").textContent).toContain("5 flux agrégés");
  node("inspector").querySelector("button")!.click();
  expect(node("inspector").textContent).toContain("CF Référencé");
  view("dsm");
  expect(node("table").textContent).toContain("lignes = appelants");
  expect(node("table").querySelector('td[data-score="5"]')?.textContent).toBe("5");
  expect(node("table").querySelector(".ds-score-legend")?.textContent).toContain("pas criticité");
  change(node("table").querySelector("select")!, "components");
  expect(node("table").querySelector('td[data-score="0"]')?.textContent).toBe("0");
  expect(node("table").querySelector('td[data-score="1"]')?.textContent).toBe("1");
  expect(node("table").querySelectorAll("tbody tr")).toHaveLength(5);
  view("metrics");
  expect(node("table").textContent).toContain("1 ensembles fortement connexes");
  node("table").querySelector<HTMLButtonElement>("tbody button")!.click();
  expect(node("focus-controls").hidden).toBe(false);
});

it("sorts metrics numerically and alphabetically, independently of cycle sorting", () => {
  view("metrics");
  const [metrics, cycles] = node("table").querySelectorAll("table");
  const metricHeaders = metrics!.querySelectorAll("th");
  const names = () => [...metrics!.querySelectorAll("tbody button")].map((button) => button.textContent);
  expect(names()[0]).toBe("Dossiers - Composant");
  expect(metricHeaders[4]!.getAttribute("aria-sort")).toBe("descending");
  metricHeaders[2]!.querySelector("button")!.click();
  expect(names()[0]).toBe("Dossiers - Composant");
  expect(metricHeaders[2]!.getAttribute("aria-sort")).toBe("descending");
  metricHeaders[2]!.querySelector("button")!.click();
  expect(metricHeaders[2]!.getAttribute("aria-sort")).toBe("ascending");
  expect(names()[0]).toBe("Référentiel - Composant");
  metricHeaders[0]!.querySelector("button")!.click();
  expect(names()).toEqual([
    "Dossiers - Composant",
    "Notifications - Composant",
    "Portail - Front",
    "Référentiel - Composant",
    "Stockage - Composant",
  ]);
  metricHeaders[0]!.querySelector("button")!.click();
  expect(names()[0]).toBe("Stockage - Composant");
  const cycleHeaders = cycles!.querySelectorAll("th");
  expect(cycleHeaders[1]!.getAttribute("aria-sort")).toBe("descending");
  cycleHeaders[0]!.querySelector("button")!.click();
  expect(cycleHeaders[0]!.getAttribute("aria-sort")).toBe("ascending");
  expect(metricHeaders[0]!.getAttribute("aria-sort")).toBe("descending");
  expect(cycles!.querySelector("summary")!.textContent).toBe("Dossiers - Composant");
});

it("ranks the full input before limiting rows, using numeric rather than text order", () => {
  const values = Array.from({ length: 60 }, (_, i) => i);
  const number = { label: "Nombre", value: (item: number) => item, descending: true };
  const table = sortableTable(
    "Exemple",
    values,
    [number],
    number,
    (item) => {
      const row = document.createElement("tr");
      row.insertCell().textContent = String(item);
      return row;
    },
    50,
  );
  const rows = () => [...table.querySelectorAll("tbody tr")].map((row) => row.textContent);
  expect(rows()).toHaveLength(50);
  expect(rows()[0]).toBe("59");
  expect(rows()[49]).toBe("10");
  table.querySelector("button")!.click();
  expect(rows()[0]).toBe("0");
  expect(rows()[49]).toBe("49");
  expect(values[0]).toBe(0);
});

it("uses fixed scorecard bands and preserves exact counts", () => {
  const values = [0, 1, 2, 4, 5, 9, 10, 125];
  const cells = values.map(scoreCell);
  expect(cells.map((cell) => cell.dataset.score)).toEqual(["0", "1", "2", "2", "5", "5", "10", "10"]);
  expect(cells.map((cell) => cell.textContent)).toEqual(values.map(String));
  expect([...scoreLegend().querySelectorAll(".ds-score")].map((cell) => cell.textContent)).toEqual([
    "0",
    "1",
    "2–4",
    "5–9",
    "10+",
  ]);
});

it("collapses panels independently, retains filters and reopens inspection on selection", () => {
  expect(node("zoom-level").textContent).toBe("50 %");
  const search = node<HTMLInputElement>("search");
  search.value = "Dossiers - Composant";
  search.dispatchEvent(new Event("input"));
  click("toggle-filters");
  expect(node("search-panel").hidden).toBe(true);
  expect(node("toggle-filters").getAttribute("aria-expanded")).toBe("false");
  click("toggle-inspector");
  expect(node("inspector").hidden).toBe(true);
  selection({ kind: "node", id: "technical:DEMO_Dossiers" });
  expect(node("inspector").hidden).toBe(false);
  expect(node("toggle-inspector").getAttribute("aria-expanded")).toBe("true");
  click("toggle-filters");
  expect(search.value).toBe("Dossiers - Composant");
  change(node<HTMLSelectElement>("filter-width"), "wide");
  change(node<HTMLSelectElement>("inspector-width"), "wide");
  expect(node("workspace").dataset.filterWidth).toBe("wide");
  expect(node("workspace").dataset.inspectorWidth).toBe("wide");
  search.value = "inexistant";
  search.dispatchEvent(new Event("input"));
  expect(node("exchange-distribution").getAttribute("aria-label")).toContain("Synchrones : 0 %");
});

it("toggles visual focus without changing filters or losing the selected component", () => {
  const target = { kind: "node", id: "technical:DEMO_Dossiers" } as const;
  selection(target);
  expect(renderer.highlight).toHaveBeenLastCalledWith(target, true, true, []);
  click("graph-focus");
  expect(renderer.highlight).toHaveBeenLastCalledWith(null, true, false, []);
  expect(node("inspector").textContent).toContain("Flux entrants");
  click("graph-focus");
  expect(renderer.highlight).toHaveBeenLastCalledWith(target, true, true, []);
  expect(node("summary").textContent).toContain("5 flux");
});

it("jumps to a DSM component, aligns pages, and inspects filtered flow details", () => {
  view("dsm");
  change(node<HTMLSelectElement>("dsm-level"), "components");
  change(node<HTMLSelectElement>("dsm-order"), "name");
  change(node<HTMLSelectElement>("dsm-jump"), "technical:DEMO_Dossiers");
  expect(node("table").querySelectorAll(".ds-matrix-anchor")).toHaveLength(2);
  expect(node("table").querySelector("tfoot td:last-child")?.textContent).toBe("5");
  const button = node("table").querySelector<HTMLButtonElement>(
    'button[aria-label="Portail - Front → Dossiers - Composant : 1 flux · Cycle structurel"]',
  )!;
  button.click();
  expect(node("inspector").textContent).toContain("1 flux dans cette cellule DSM");
  node("inspector").querySelector("button")!.click();
  expect(node("inspector").textContent).toContain("CF Référencé");
  node("inspector").querySelector("button")!.click();
  expect(node("inspector").textContent).toContain("Consultation");
  change(node<HTMLSelectElement>("dsm-measure"), "synchronous");
  expect(node("table").querySelector("tfoot td:last-child")?.textContent).toBe("2");
  expect(node("inspector").textContent).not.toContain("Consultation");
  change(node<HTMLSelectElement>("dsm-measure"), "unknown");
  expect(node("table").querySelectorAll(".ds-score-action")).toHaveLength(0);
});

it("shows layout feedback before rendering and applies only the latest choice", async () => {
  const update = vi.mocked(renderer.update);
  const control = node<HTMLSelectElement>("layout");
  const target = { kind: "node", id: "technical:DEMO_Dossiers" } as const;
  selection(target);
  update.mockClear();
  change(control, "grid");
  change(control, "architecture");
  expect(update).not.toHaveBeenCalled();
  expect(node("graph-layout-status").textContent).toBe("Calcul de la disposition…");
  expect(node("graph-layout-progress").hidden).toBe(false);
  expect(node("graph-frame").getAttribute("aria-busy")).toBe("true");
  expect(node<HTMLButtonElement>("png").disabled).toBe(true);
  await vi.waitFor(() => expect(node("graph-layout-progress").hidden).toBe(true));
  expect(update).toHaveBeenCalledTimes(1);
  expect(update.mock.calls[0]![0].layout).toBe("architecture");
  expect(renderer.highlight).toHaveBeenLastCalledWith(target, true, true, []);
  expect(node("inspector").textContent).toContain("Flux entrants");
  expect(node("graph-layout-status").textContent).toBe("Disposition appliquée.");
  expect(node("graph-frame").getAttribute("aria-busy")).toBe("false");
  expect(node<HTMLButtonElement>("png").disabled).toBe(false);
});

it("clears failed and superseded layout attempts without losing the dataset", async () => {
  const update = vi.mocked(renderer.update);
  update.mockImplementationOnce(() => {
    throw new Error("Échec du moteur fictif");
  });
  const control = node<HTMLSelectElement>("layout");
  change(control, "architecture");
  await vi.waitFor(() => expect(node("graph-layout-status").getAttribute("role")).toBe("alert"));
  expect(node("graph-layout-status").textContent).toContain("Disposition impossible");
  expect(node("graph-layout-progress").hidden).toBe(true);
  expect(node("summary").textContent).toContain("5 flux");
  const calls = update.mock.calls.length;
  change(control, "grid");
  view("table");
  expect(node("graph-layout-feedback").hidden).toBe(true);
  expect(node("graph-frame").getAttribute("aria-busy")).toBe("false");
  await new Promise((resolve) => setTimeout(resolve, 120));
  expect(update).toHaveBeenCalledTimes(calls);
  view("global");
  expect(update.mock.calls.at(-1)![0].layout).toBe("grid");
});

it("does not let a delayed restored dataset replace an explicit demo or a newer import", async () => {
  let resumeLoad!: (value: { label: string; dataset: ReturnType<typeof syntheticDataset> }) => void;
  const snapshot = new Promise<{ label: string; dataset: ReturnType<typeof syntheticDataset> }>((resolve) => {
    resumeLoad = resolve;
  });
  const save = vi.fn(async () => undefined);
  mountExplorer(document, importer, renderer, { load: () => snapshot, save, clear: async () => undefined });
  expect(node<HTMLInputElement>("file").disabled).toBe(true);
  click("demo");
  expect(node<HTMLInputElement>("file").disabled).toBe(false);
  chooseFile("ok.csv");
  await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  resumeLoad({ label: "Ancien import", dataset: syntheticDataset() });
  await Promise.resolve();
  expect(node("status").textContent).toContain("Fichier fictif");
  expect(node("status").textContent).not.toContain("Ancien import");
});

it("keeps the previous saved dataset removable when a replacement exceeds browser quota", async () => {
  const result = { label: "Ancien import", dataset: syntheticDataset() };
  const clear = vi.fn(async () => undefined);
  mountExplorer(document, importer, renderer, {
    load: async () => result,
    save: async () => {
      throw new Error("Quota fictif");
    },
    clear,
  });
  await vi.waitFor(() => expect(node("status").textContent).toContain("Ancien import"));
  chooseFile("ok.csv");
  await vi.waitFor(() => expect(node("last-import-status").textContent).toContain("non mémorisé"));
  expect(node("status").textContent).toContain("Fichier fictif");
  expect(node("clear-last-import").hidden).toBe(false);
  click("clear-last-import");
  await vi.waitFor(() => expect(clear).toHaveBeenCalledTimes(1));
  await vi.waitFor(() => expect(node("last-import-status").textContent).toContain("Import mémorisé effacé"));
  expect(node("status").textContent).toContain("Fichier fictif");
});

it("shortens imported map labels without losing their original identity when filtered or inspected", async () => {
  const fullName = "DEMO_SI--API Comptes";
  const dataset = importMatrix([
    ["Nom", "Appelant", "Nom technique Appelant", "Appelé", "Nom technique Appelé"],
    ["Consultation", "DEMO_SI--Portail Front", "front-demo", fullName, "api-demo"],
    ["Lecture", fullName, "api-demo", "DEMO_SI--BDD Archives", "db-demo"],
  ]);
  vi.mocked(importer.read).mockResolvedValueOnce({ dataset, label: "Noms de carte fictifs" });
  chooseFile("libelles-fictifs.csv");
  const scene = () => vi.mocked(renderer.update).mock.calls.at(-1)?.[0];
  const api = () => scene()?.nodes.find(({ id }) => id === "technical:api-demo");
  await vi.waitFor(() => expect(api()).toMatchObject({ label: "API Comptes", kind: "service" }));

  view("architecture");
  await vi.waitFor(() => expect(scene()?.layout).toBe("architecture"));
  expect(api()?.label).toBe("API Comptes");
  const search = node<HTMLInputElement>("search");
  search.value = fullName;
  search.dispatchEvent(new Event("input"));
  expect(api()?.label).toBe("API Comptes");
  search.value = "DEMO_SI--BDD Archives";
  search.dispatchEvent(new Event("input"));
  expect(scene()?.nodes).toHaveLength(2);
  expect(api()?.label).toBe("API Comptes");
  selection({ kind: "node", id: "technical:api-demo" });
  expect(node("inspector").querySelector("h3")?.textContent).toBe(fullName);
  expect(node("inspector").textContent).toContain("api-demo");
  expect(dataset.rows[0]?.values).toContain(fullName);

  view("middleware");
  expect(api()?.label).toBe(fullName);
  view("global");
  expect(api()?.label).toBe("API Comptes");
  click("demo");
  expect(api()).toBeUndefined();
});

it("pins one visible outgoing hop at a time without bypassing filters", () => {
  const filters = node("filters").querySelectorAll<HTMLSelectElement>("select");
  change(filters[0]!, "v:S");
  const source = "technical:DEMO_Dossiers";
  expect(activate(source)).toBe(true);
  expect(node("outgoing-announcement").textContent).toContain("1 flux sortant déplié");
  expect(node("outgoing-announcement").textContent).toContain("masqués");
  expect(renderer.highlight).toHaveBeenLastCalledWith({ kind: "node", id: source }, true, true, [
    syntheticDataset().graph.flows[2]!.id,
  ]);
  selection({ kind: "node", id: "technical:DEMO_Référentiel" });
  expect(activate("technical:DEMO_Référentiel")).toBe(true);
  expect(node("outgoing-announcement").textContent).toContain("Aucun flux sortant");
  expect(renderer.highlight).toHaveBeenLastCalledWith({ kind: "node", id: "technical:DEMO_Référentiel" }, true, true, [
    syntheticDataset().graph.flows[2]!.id,
  ]);
  node<HTMLInputElement>("graph-focus").checked = false;
  node("graph-focus").dispatchEvent(new Event("change"));
  expect(activate(source)).toBe(false);
  expect(node("outgoing-announcement").textContent).toBe("");
  expect(filters[0]?.value).toBe("v:S");
});
