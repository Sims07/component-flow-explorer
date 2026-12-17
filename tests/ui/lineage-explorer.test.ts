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
  expect(main.querySelector('.studio-co[aria-label="CO · CO--Socle · 1 CL"]')).not.toBeNull();
  expect(main.textContent).toContain("CO non renseigné");
  const checkbox = main.querySelector<HTMLInputElement>("input[type=checkbox]")!;
  checkbox.checked = true;
  checkbox.dispatchEvent(new Event("change"));
  expect(main.textContent).not.toContain("CL Hérité");
  main.querySelector<HTMLButtonElement>('[aria-label="CL · CL Partagé"]')!.click();
  expect(main.querySelector("aside")?.textContent).toContain("Éditeur fictif");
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

it("keeps diagram selection and zoom on return, offers the tree and hands off by reference id", () => {
  document.body.innerHTML = "<main></main><aside></aside>";
  const main = document.querySelector("main")!;
  const explorer = mountLineageExplorer(main, document.querySelector("aside")!, () => {});
  const openComposer = vi.fn(() => true);
  explorer.onComposer(openComposer);
  const dataset = importLineageMatrix(lineageMatrix);
  explorer.setDataset(dataset);
  const click = (name: string) => {
    [...main.querySelectorAll("button")].find((button) => button.textContent === name)!.click();
  };
  const cl = () => main.querySelector<HTMLButtonElement>('[aria-label="CL · CL Partagé"]')!;
  cl().click();
  expect(cl().getAttribute("aria-pressed")).toBe("true");
  main.querySelector<HTMLButtonElement>('[aria-label="Augmenter le zoom"]')!.click();
  const restore = explorer.capture();
  click("Arborescence");
  expect(main.querySelector("details")).not.toBeNull();
  restore();
  expect(cl().getAttribute("aria-pressed")).toBe("true");
  expect(main.querySelector(".studio-tools")?.textContent).toContain("110 %");
  click("Ajouter au Composer");
  expect(openComposer).toHaveBeenCalledWith(dataset.rows[0]!.ssaId);
});
