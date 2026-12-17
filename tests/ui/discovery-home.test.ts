// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { syntheticDataset } from "../../src/flow-exploration/application/example";
import { importSsaMatrix } from "../../src/flow-exploration/domain/ssa-import";
import { importLineageMatrix } from "../../src/flow-exploration/domain/lineage";
import { catalogue } from "../../src/shell/discovery";
import { renderSourceOverview, renderWorkspaces } from "../../src/shell/discovery-home";
import { lineageMatrix } from "../fixtures/lineage";

it("renders native workspace actions with descriptions and exact destinations", () => {
  const panel = document.createElement("div");
  const open = vi.fn();
  renderWorkspaces(panel, open);
  const buttons = [...panel.querySelectorAll("button")];
  expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([
    "Ouvrir Explorer",
    "Ouvrir Analyser",
    "Ouvrir Composer",
    "Ouvrir Explorer pas à pas",
  ]);
  expect(panel.querySelector("#guided")?.hasAttribute("data-featured")).toBe(true);
  for (const button of buttons) {
    expect(button.getAttribute("aria-description")).toBeTruthy();
    expect(button.querySelector("svg")?.parentElement?.getAttribute("aria-hidden")).toBe("true");
    button.click();
  }
  expect(open.mock.calls).toEqual([["explore-space"], ["analyse-space"], ["open-studio"], ["guided"]]);
});

it("groups actual counts by source without inventing statistics for missing sources", () => {
  const target = document.createElement("div");
  const technical = syntheticDataset();
  const macro = importSsaMatrix(
    [
      ["Nom", "Émetteur", "Patrimoine Émetteur", "Récepteur", "Patrimoine Récepteur"],
      ["Flux", "Atlas", "A", "Boréal", "B"],
    ],
    () => "",
  );
  const reference = importLineageMatrix(lineageMatrix);
  const data = { technical, macro, reference };
  const counts = catalogue(data).counts;
  renderSourceOverview(target, data, counts);
  const groups = [...target.querySelectorAll("section")];
  expect(groups.map((g) => g.querySelector("h3")?.textContent)).toEqual([
    "Cartographie applicative",
    "Référentiel",
    "Cartographie technique",
  ]);
  expect(groups[0]?.querySelector(".ds-stats")?.textContent).toBe(
    "2 patrimoines2 SSA émetteurs ou récepteurs1 échanges SSA",
  );
  expect(groups[1]?.querySelector(".ds-stats")?.textContent).toBe(
    [counts.get("ssa") + " SSA référencés", counts.get("co") + " CO", counts.get("cl") + " CL"].join(""),
  );
  expect(groups[2]?.querySelector(".ds-stats")?.textContent).toBe("5 composants5 flux techniques");
  renderSourceOverview(target, { technical, macro: null, reference: null }, counts);
  expect(target.querySelectorAll("section")).toHaveLength(1);
  expect(target.textContent).not.toContain("Référentiel");
  renderSourceOverview(target, { technical: null, macro: null, reference: null }, counts);
  expect(target.childElementCount).toBe(0);
});
