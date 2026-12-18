import { taggedComponentState } from "../../src/architecture-studio/domain/component-state";
import { expect, it } from "vitest";
import { studioCatalog } from "../../src/shell/studio-catalog";
import { importSsaMatrix } from "../../src/flow-exploration/domain/ssa-import";
import { importLineageMatrix } from "../../src/flow-exploration/domain/lineage";
import { lineageMatrix } from "../fixtures/lineage";

it("matches names independent of order and codes, keeping duplicate exchange labels as distinct links", () => {
  const lines = [
    ["Nom", "Émetteur", "Code SSA Émetteur", "Récepteur"],
    ["Consultation", "Atlas", "CODE INCONNU", "Boréal"],
    ["Consultation", "Atlas", "CODE INCONNU", "Boréal"],
    ["Retour", "Boréal", "", "Atlas"],
  ];
  const lineage = importLineageMatrix(lineageMatrix);
  const catalog = studioCatalog(
    importSsaMatrix(lines, () => ""),
    lineage,
  );
  expect(catalog.systems).toHaveLength(2);
  expect(catalog.systems.find((s) => s.label === "Atlas")?.groups).toEqual(
    expect.arrayContaining([expect.objectContaining({ label: "CO--Socle", components: ["CL Partagé"] })]),
  );
  expect(new Set(catalog.flows.map((flow) => flow.id)).size).toBe(3);
  const reordered = studioCatalog(
    importSsaMatrix([lines[0]!, ...lines.slice(1).reverse()], () => ""),
    lineage,
  );
  expect(reordered.flows.map((flow) => flow.id).sort()).toEqual(catalog.flows.map((flow) => flow.id).sort());
  expect(
    studioCatalog(null, lineage)
      .systems.map((s) => s.id)
      .sort(),
  ).toEqual(catalog.systems.map((s) => s.id).sort());
});

it("keeps the CL's source state and recognizes explicit status markers, not generic names", () => {
  const catalog = studioCatalog(null, importLineageMatrix(lineageMatrix));
  const atlas = catalog.systems.find((system) => system.label === "SSA--Atlas");
  expect(atlas?.componentState?.("CO--Socle", "CL Partagé")).toBe("existing");
  expect(atlas?.componentState?.("CO non renseigné", "CL Hérité")).toBe("retiring");
  expect(taggedComponentState("Service Archives")).toBeUndefined();
  expect(taggedComponentState("Service [Archivé]")).toBe("retiring");
  expect(taggedComponentState("Service (Modifié)")).toBe("modified");
});
