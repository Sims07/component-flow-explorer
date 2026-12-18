// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { mountGrains } from "../../src/shell/mount-grains";
import { mountJourney } from "../../src/shell/journey";
import { catalogue } from "../../src/shell/discovery";
import { mountExplorer } from "../../src/flow-exploration/ui/explorer";
import { syntheticDataset } from "../../src/flow-exploration/application/example";
import { importLineageMatrix } from "../../src/flow-exploration/domain/lineage";
import { importSsaMatrix } from "../../src/flow-exploration/domain/ssa-import";
import { lineageMatrix } from "../fixtures/lineage";
import type { GraphRenderer } from "../../src/flow-exploration/ports/graph-renderer";

const reference = importLineageMatrix(lineageMatrix);
const macro = importSsaMatrix(
  [
    ["Nom", "Émetteur", "Patrimoine Émetteur", "Récepteur", "Patrimoine Récepteur"],
    ["Échange de dossier", "Atlas", "Dossiers", "Boréal", "Archives"],
  ],
  () => "",
);
const technical = syntheticDataset();
const data = { reference, macro, technical };
it("finds independent source records, including accents, shared CLs and technical identifiers", () => {
  const catalog = catalogue(data);
  expect(catalog.search("partage").filter((item) => item.hit.kind === "cl")).toHaveLength(1);
  expect(catalog.search("DEMO_PORTAIL")[0]?.hit.kind).toBe("node");
  expect(catalog.search("archives   BOREAL").map(({ hit }) => hit.kind)).toEqual(["system", "ssa"]);
  expect(catalog.search("dossiers CONSULTATION")[0]?.hit.name).toBe("Consultation");
  expect(catalog.search("archives consultation")).toEqual([]);
  expect(catalog.search("  ")).toEqual([]);
  expect(catalogue({ ...data, technical: null }).search("DEMO_PORTAIL")).toEqual([]);
  expect(catalog.counts.get("patrimoine")).toBe(2);
  expect(catalog.counts.get("middleware")).toBe(2);
});
it("navigates through every search destination, retains recent visits and invalidates history on replacement", async () => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
  document.body.innerHTML = new DOMParser().parseFromString(
    readFileSync("index.html", "utf8"),
    "text/html",
  ).body.innerHTML;
  const renderer: GraphRenderer = {
    kindIcon: () => "",
    setEdgeRouting: vi.fn(),
    update: vi.fn(),
    onSelect: vi.fn(),
    onZoom: vi.fn(),
    highlight: vi.fn(),
    resize: vi.fn(),
    fit: vi.fn(),
    zoom: vi.fn(),
    png: vi.fn(),
  };
  const grains = mountGrains(document, renderer, () => renderer);
  const tech = mountExplorer(
    document,
    { read: vi.fn() },
    renderer,
    undefined,
    undefined,
    undefined,
    grains.componentLineage,
  );
  grains.setDataset(macro, false);
  grains.setLineageDataset(reference, false);
  const reset = mountJourney(grains, tech, () => data);
  const el = (id: string) => document.getElementById(id)!;
  async function click(node: HTMLElement) {
    node.click();
    await Promise.resolve();
  }
  const input = document.querySelector<HTMLInputElement>("#discovery-query")!;
  const visit = async (term: string, prefix: string) => {
    await click(el("journey-home"));
    input.value = term;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const button = Array.from(el("discovery-results").querySelectorAll("button")).find((item) =>
      item.textContent.startsWith(prefix),
    );
    expect(button, term).toBeDefined();
    await click(button!);
    expect(el("discovery").hidden).toBe(true);
  };
  const inputFile = document.querySelector<HTMLInputElement>("#ssa-file")!;
  inputFile.disabled = true;
  await Promise.resolve();
  expect(el("analyse-space").hasAttribute("disabled")).toBe(true);
  inputFile.disabled = false;
  await Promise.resolve();
  expect(el("analyse-space").hasAttribute("disabled")).toBe(false);
  await visit("atlas", "SSA · échanges");
  expect(grains.current()).toBe("ssa");
  expect(el("ssa-app").querySelector("aside")?.textContent).toContain("Atlas");
  const state = history.state;
  await visit("dossiers", "Patrimoine");
  expect(grains.current()).toBe("patrimoine");
  await visit("echange", "Échange SSA");
  expect(grains.current()).toBe("ssa");
  await visit("partage", "CL ·");
  expect(el("lineage-app").textContent).toContain("2 rattachements");
  await visit("socle", "CO ·");
  expect(el("lineage-app").querySelector(".studio-co[aria-pressed=true]")?.textContent).toContain("CO--Socle");
  await visit("atlas", "SSA · référentiel");
  expect(grains.current()).toBe("lineage");
  await visit("module atlas", "Module");
  expect(el("lineage-app").textContent).toContain("Module Atlas");
  const lineage = history.state;
  await visit("broker", "Middleware");
  expect(el("summary").textContent).toContain("2 flux");
  await visit("consultation", "Flux technique");
  expect(el("inspector").textContent).toContain("Consultation");
  const flow = history.state;
  await visit("DEMO_PORTAIL", "Composant");
  expect(el("inspector").textContent).toContain("Portail");
  await click(el("explore-space"));
  expect(el("view-title").textContent).toBe("Cartographie");
  await click(el("analyse-space"));
  expect(el("view-title").textContent).toBe("Dépendances");
  await click(el("journey-home"));
  expect(el("recent").textContent).toContain("Portail");
  for (const [saved, grain] of [
    [flow, "technical"],
    [lineage, "lineage"],
    [state, "ssa"],
  ] as const) {
    window.dispatchEvent(new PopStateEvent("popstate", { state: saved }));
    expect(grains.current()).toBe(grain);
  }
  expect(el("ssa-app").querySelector("aside")?.textContent).toContain("Atlas");
  reset();
  expect(el("journey-back").hasAttribute("disabled")).toBe(true);
  expect(JSON.stringify(history.state)).not.toContain("Atlas");
});
