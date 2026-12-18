import { expect, it } from "vitest";
import { syntheticDataset } from "../../src/flow-exploration/application/example";
import {
  csvExport,
  filterComponentKinds,
  filterComponentName,
  optionsFor,
  project,
  rankVolumes,
  securityCategory,
} from "../../src/flow-exploration/application/query";
import { COLUMN } from "../../src/flow-exploration/domain/flow-import";
import { createScene, resolveLayout } from "../../src/flow-exploration/ui/scene";

const data = syntheticDataset();
const query = { search: "", filters: new Map<number, string>(), focus: "", depth: 1, direction: "both" as const };

it("combines text, exact filters and a bounded graph without losing rows", () => {
  expect(project(data, query).rows).toHaveLength(5);
  expect(project(data, { ...query, search: "portail" }).rows).toHaveLength(2);
  expect(project(data, { ...query, filters: new Map([[COLUMN.exchange, "A"]]) }).rows).toHaveLength(3);
  expect(project(data, { ...query, search: "inexistant" }).graph.components).toHaveLength(0);
  expect(
    project(data, { ...query, focus: "technical:DEMO_Portail", direction: "outgoing" }).graph.components,
  ).toHaveLength(2);
  expect(project(data, { ...query, focus: "invalid" }).rows).toHaveLength(5);
  expect(optionsFor(data, COLUMN.middleware)).toContain("");
});

it("requires every search term on the same exchange, across fields and in any order", () => {
  for (const search of ["rest   PORTAIL  consultation", "Consultation\tDEMO_portail\u00a0REST"]) {
    expect(project(data, { ...query, search }).graph.flows.map(({ name }) => name)).toEqual(["Consultation"]);
  }
  expect(project(data, { ...query, search: "portail référentiel" }).rows).toHaveLength(0);
  expect(project(data, { ...query, search: "soap REFERENTIEL" }).graph.flows[0]?.name).toBe("Référentiel");
  expect(
    project(data, { ...query, search: "portail rest", filters: new Map([[COLUMN.exchange, "A"]]) }).graph.flows.map(
      ({ name }) => name,
    ),
  ).toEqual(["Retour"]);
});

it("ranks numeric values, retains zeros and classifies declared encryption", () => {
  expect(rankVolumes(data.rows, COLUMN.daily)).toHaveLength(5);
  expect(rankVolumes(data.rows, COLUMN.unit)).toEqual([]);
  for (const [value, expected] of [
    ["Oui", "Chiffré déclaré"],
    ["non", "Non chiffré déclaré"],
    ["TLS", "À qualifier"],
    ["", "Non renseigné"],
  ]) {
    const values = Array.from({ length: 25 }, () => "");
    values[COLUMN.encryption] = value ?? "";
    expect(securityCategory({ id: "x", values })).toBe(expected);
  }
});

it("escapes quotes and formula-like fields for CSV export", () => {
  expect(csvExport([["a;b", 'a"b', "=SUM(A1)", " +1", "\tformula"]])).toBe(
    '\ufeff"a;b";"a""b";"\'=SUM(A1)";"\' +1";"\'\tformula"',
  );
});

it("keeps every projected edge, supports color modes and labels", () => {
  const projected = project(data, query);
  const types = new Map([[data.graph.components[0]!.id, "Application" as const]]);
  for (const mode of ["exchange", "middleware", "security", "protocol", "state"] as const) {
    const scene = createScene(projected, types, mode, "cose", true);
    expect(scene.edges).toHaveLength(projected.rows.length);
    expect(scene.nodes[0]?.type).toBe("Application");
    expect(scene.labels).toBe(true);
  }
});

it("chooses a bounded automatic layout and honors explicit choices", () => {
  expect(resolveLayout("auto", 107, 257)).toBe("cose");
  expect(resolveLayout("auto", 121, 100)).toBe("grid");
  expect(resolveLayout("auto", 50, 601)).toBe("grid");
  for (const layout of ["circle", "breadthfirst", "cose", "grid"] as const) {
    expect(resolveLayout(layout, 2000, 10000)).toBe(layout);
  }
});

it("filters architecture kinds with overrides, retaining isolated visible components without inventing flows", () => {
  const projection = project(data, query);
  const portal = "technical:DEMO_Portail";
  const displayed = filterComponentKinds(
    projection,
    new Set(["bff"]),
    new Map([[portal, "Backend for Frontend (BFF)"]]),
  );
  expect(displayed.graph.components.map((component) => component.id)).not.toContain(portal);
  expect(displayed.graph.flows.map((flow) => flow.name)).toEqual(["Notification", "Référentiel", "Archivage"]);
  expect(displayed.rows.map((row) => row.id)).toEqual(displayed.graph.flows.map((flow) => flow.id));
  const isolated = filterComponentKinds(projection, new Set(["generic"]), new Map());
  expect(isolated.graph.components.map((component) => component.id)).toEqual([portal]);
  expect(isolated.graph.flows).toEqual([]);
  expect(projection.rows).toHaveLength(5);
});

it("filters by readable or technical component name without matching exchange labels", () => {
  const projection = project(data, query);
  expect(filterComponentName(projection, " ").graph).toBe(projection.graph);
  expect(filterComponentName(projection, "REfereNTiel").graph.components.map(({ name }) => name)).toEqual([
    "Référentiel - Composant",
  ]);
  const one = filterComponentName(projection, "FRONT     DEMO_port");
  expect(one.graph.components).toHaveLength(1);
  expect(one.graph.flows).toHaveLength(0);
  expect(one.rows).toHaveLength(0);
  expect(filterComponentName(projection, "Consultation").graph.components).toHaveLength(0);
  expect(filterComponentName(projection, "composant").graph.flows.map(({ name }) => name)).toEqual([
    "Notification",
    "Référentiel",
    "Archivage",
  ]);
});

it("can hide names marked Archivé without removing active Archives or changing the input", () => {
  const projection = project(data, query);
  const candidates = [
    { ...projection.graph.components[0]!, name: "Régie — ARCHIVÉ" },
    { ...projection.graph.components[1]!, name: "Archives — BDD" },
    { ...projection.graph.components[2]!, technicalName: "BATCH-archive\u0301" },
  ];
  const sample = { ...projection, graph: { ...projection.graph, components: candidates } };
  expect(filterComponentName(sample, "ARCHIVE").graph.components).toEqual(candidates);
  const visible = filterComponentName(sample, "ARCHIVE", true);
  expect(visible.graph.components).toEqual([candidates[1]]);
  expect(visible.graph.flows).toEqual([]);
  expect(visible.rows).toEqual([]);
  expect(sample.graph.components).toHaveLength(3);
});
