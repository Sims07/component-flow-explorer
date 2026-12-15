// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { importLineageMatrix } from "../../src/flow-exploration/domain/lineage";
import { mountLineageExplorer } from "../../src/flow-exploration/ui/lineage-explorer";
import { lineageMatrix } from "../fixtures/lineage";

it("navigates from SSA composition to shared usages and deployment labels with isolated filters", () => {
  document.body.innerHTML = "<main></main><aside></aside>";
  const main = document.querySelector("main")!;
  const overview = document.querySelector("aside")!;
  const openSources = vi.fn();
  const explorer = mountLineageExplorer(main, overview, openSources);
  const click = (name: string) => {
    [...main.querySelectorAll("button")].find((button) => button.textContent === name)!.click();
  };
  click("Ouvrir Sources");
  expect(openSources).toHaveBeenCalledOnce();
  const dataset = importLineageMatrix([...lineageMatrix, ["inexploitable"]]);
  explorer.setDataset(dataset);
  expect(overview.textContent).toContain("2 SSA");
  expect(overview.textContent).toContain("2 CL");
  expect(main.textContent).toContain("1 ligne(s)");
  explorer.showSsa(dataset.rows[0]!.ssaId);
  expect(main.textContent).toContain("CO--Socle · 1 CL");
  expect(main.textContent).toContain("CO non renseigné");
  const checkbox = main.querySelector<HTMLInputElement>("input[type=checkbox]")!;
  checkbox.checked = true;
  checkbox.dispatchEvent(new Event("change"));
  expect(main.textContent).not.toContain("CL Hérité");
  click("Voir les usages");
  expect(main.textContent).toContain("2 rattachements");
  expect(main.textContent).toContain("CO--Réception");
  click("Voir la composition");
  expect(main.textContent).toContain("SSA--Atlas");
  click("Modules de diffusion");
  expect(main.textContent).toContain("2026-02-01");
  const picker = main.querySelector("select")!;
  picker.value = dataset.rows[2]!.moduleId;
  picker.dispatchEvent(new Event("change"));
  expect(main.textContent).toContain("2026-04-01");
  click("Voir les usages");
  const search = main.querySelector<HTMLInputElement>("input[type=search]")!;
  search.value = "n'existe pas";
  search.dispatchEvent(new Event("input"));
  expect(main.textContent).toContain("Aucun résultat");
});
