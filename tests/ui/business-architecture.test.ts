// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { importLineageMatrix } from "../../src/flow-exploration/domain/lineage";
import type { Component, DependencyGraph, Flow } from "../../src/flow-exploration/domain/model";
import type { GraphScene, Selection } from "../../src/flow-exploration/ports/graph-renderer";
import { mountBusinessArchitecture } from "../../src/flow-exploration/ui/business-architecture";

const component = (id: string, technicalName = ""): Component => ({ id, name: id, technicalName });
const exchange = (name: string, source: string, target: string): Flow => ({
  id: name,
  name,
  source,
  target,
  exchange: "synchronous",
});
const lineage = (rows: readonly string[][]) =>
  importLineageMatrix([["Composant Logiciel", "Nom SSA--", "Nom Patrimoine"], ...rows]);
const fixtures = lineage([
  ["API Atlas", "Atlas", "Dossiers"],
  ["BDD Atlas", "Atlas", "Dossiers"],
  ["API Boréal", "Boréal", "Archives"],
]);
const local = exchange("Consulter le dossier", "API Atlas", "BDD Atlas");
const outgoing = exchange("Archiver", "API Atlas", "API Boréal");
const incoming = exchange("Rappeler", "API Boréal", "API Atlas");
const source: DependencyGraph = {
  components: [component("API Atlas", "legacya"), component("BDD Atlas"), component("API Boréal")],
  flows: [local, outgoing, incoming],
};
const create = (graph: DependencyGraph): GraphScene => ({
  nodes: graph.components.map(({ id, name }) => ({ id, label: name, type: "" })),
  edges: graph.flows.map((flow) => ({ ...flow, label: flow.name, category: "" })),
  layout: "architecture",
  labels: false,
});
const textClick = (root: ParentNode, text: string) => {
  const button = [...root.querySelectorAll("button")].find((item) => item.textContent === text);
  expect(button, text).toBeDefined();
  button?.click();
};

function setup(graph = source) {
  document.body.innerHTML = "<section id='regroupement'></section><aside></aside>";
  const root = document.querySelector<HTMLElement>("section")!;
  const target = document.querySelector<HTMLElement>("aside")!;
  const navigation = vi.fn<(id: string) => void>();
  const openFlow = vi.fn<(flow: Flow) => void>();
  let selected: Selection | null = null;
  const set = (next: Selection | null) => {
    selected = next;
    return ui.inspect(target, selected);
  };
  const ui = mountBusinessArchitecture(
    root,
    () => {
      ui.update(graph, new Map());
      set(null);
    },
    set,
    openFlow,
    navigation,
  );
  ui.update(graph, new Map());
  const fill = (value: string) => {
    const input = root.querySelector("input")!;
    input.value = value;
    input.dispatchEvent(new Event("input"));
  };
  const details = (summary: string) => {
    const row = [...target.querySelectorAll("details")].find(
      (item) => item.querySelector("summary")?.textContent === summary,
    );
    expect(row, summary).toBeDefined();
    if (row) {
      row.open = true;
      row.dispatchEvent(new Event("toggle"));
    }
  };
  return { ui, root, target, set, fill, details, openFlow, navigation };
}

it("only enables a useful summary after the reference arrives and preserves explicit no grouping", () => {
  const { ui, root, target, set } = setup();
  expect(set(null)).toBe(false);
  textClick(root, "Patrimoine");
  expect(target.textContent).toContain("Référentiel non chargé");
  expect(root.querySelector("input")?.closest("label")?.hidden).toBe(true);
  expect(ui.scene(create).nodes).toHaveLength(0);
  textClick(root, "Aucun");
  ui.setLineage(fixtures);
  ui.update(source, new Map());
  expect(ui.active()).toBe(false);
  textClick(root, "SSA");
  expect(ui.active()).toBe(true);
  expect(ui.scene(create).nodes).toHaveLength(2);
  expect(root.querySelector("input")?.closest("label")?.hidden).toBe(false);
});

it("navigates from patrimoine to SSA and from directed aggregate to the original exchange", () => {
  const { ui, root, target, set, details, openFlow, navigation } = setup();
  ui.setLineage(fixtures);
  ui.update(source, new Map());
  expect(set(null)).toBe(true);
  details("Échanges entre groupes");
  textClick(target, "Dossiers → Archives · 1 flux");
  expect(target.textContent).toContain("Dossiers → Archives");
  expect(target.textContent).not.toContain("Rappeler");
  textClick(target, "Archiver");
  expect(openFlow).toHaveBeenLastCalledWith(outgoing);
  set(null);
  textClick(target, "Dossiers · 2 composants");
  details("Visualiser les flux internes");
  textClick(target, "Consulter le dossier");
  expect(openFlow).toHaveBeenLastCalledWith(local);
  textClick(target, "Explorer les SSA");
  expect(root.querySelector("h3")?.textContent).toBe("Les SSA de Dossiers");
  textClick(target, "Atlas · 2 composants");
  textClick(target, "Voir la composition du SSA");
  expect(navigation).toHaveBeenCalledWith(JSON.stringify(["atlas", "dossiers"]));
  textClick(target, "Voir les composants");
  expect(root.querySelector("h3")?.textContent).toBe("Atlas");
  const scene = ui.scene(create);
  expect(scene.nodes.filter(({ aggregate }) => !aggregate).map(({ id }) => id)).toEqual(["API Atlas", "BDD Atlas"]);
  expect(scene.edges.map(({ label }) => label)).toEqual(["Consulter le dossier", "1 flux", "1 flux"]);

  const outside = scene.nodes.find(({ aggregate }) => aggregate)?.id ?? "";
  expect(set({ kind: "node", id: outside })).toBe(true);
  textClick(target, "Rappeler");
  expect(openFlow).toHaveBeenLastCalledWith(incoming);
  expect(set({ kind: "flow", id: local.id })).toBe(false);
  expect(set({ kind: "node", id: "API Atlas" })).toBe(false);
  target.replaceChildren();
  ui.componentActions(source.components[0]!, target);
  expect(target.textContent).toContain("Dossiers › Atlas");
  details("Flux vers ou depuis les groupes repliés");
  textClick(target, "→ Archives · 1 flux");
  expect(target.textContent).toContain("Archiver");
  target.replaceChildren();
  ui.componentActions(source.components[0]!, target);
  textClick(target, "Isoler ce composant");
  expect(root.querySelector('[role="status"]')?.textContent).toContain("Focus");
  textClick(root, "Tout ce groupe");
  expect(root.querySelector('[role="status"]')?.textContent).not.toContain("Focus");
  textClick(root, "Patrimoines");
  expect(root.querySelector("h3")?.textContent).toBe("Les patrimoines");
});

it("looks for display and technical names and opens unresolved components without inventing affiliations", () => {
  const graph = { ...source, components: [...source.components, component("Orphelin", "FICHE-01")] };
  const { ui, root, target, set, fill } = setup(graph);
  ui.setLineage(fixtures);
  ui.update(graph, new Map());
  set(null);
  fill("fiche-01");
  textClick(root, "Orphelin · Sans rattachement");
  expect(root.querySelector("h3")?.textContent).toBe("Sans rattachement");
  expect(ui.detailGraph()?.components.map(({ name }) => name)).toEqual(["Orphelin"]);
  fill("inconnu");
  expect(root.textContent).toContain("Aucun composant ne correspond.");
  fill("LEGACYA");
  textClick(root, "API Atlas · Atlas");
  expect(root.querySelector("h3")?.textContent).toBe("Atlas");
  expect(set({ kind: "node", id: "absent" })).toBe(true);
  expect(target.textContent).toContain("API Atlas");
});

it("paginates discovery and uses a bounded detail on a large SSA", () => {
  const components = Array.from({ length: 68 }, (_, index) => component("Service " + (index + 1)));
  const graph = { components, flows: [] };
  const { ui, root, target, set, fill } = setup(graph);
  ui.setLineage(lineage(components.map(({ id }) => [id, "Grand SSA", "Dossiers"])));
  ui.update(graph, new Map());
  set(null);
  fill("service");
  expect(root.textContent).toContain("1–16 sur 68");
  textClick(root.querySelector(".business-matches")!, "Suivants");
  expect(root.textContent).toContain("17–32 sur 68");
  textClick(root.querySelector(".business-matches")!, "Précédents");
  expect(root.textContent).toContain("1–16 sur 68");
  textClick(root, "SSA");
  textClick(target, "Grand SSA · 68 composants");
  textClick(target, "Voir les composants");
  expect(ui.detailGraph()?.components).toHaveLength(1);
  expect(root.textContent).toContain("sur 68 composants");
  expect(root.textContent).not.toContain("Tout ce groupe");
});
