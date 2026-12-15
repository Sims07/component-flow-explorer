// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { importLineageMatrix } from "../../src/flow-exploration/domain/lineage";
import { mountLineageSource } from "../../src/shell/mount-lineage-source";
import { lineageMatrix } from "../fixtures/lineage";

function setup() {
  document.body.innerHTML = new DOMParser().parseFromString(
    readFileSync("index.html", "utf8"),
    "text/html",
  ).body.innerHTML;
  const dataset = importLineageMatrix(lineageMatrix);
  const label = "référentiel-fictif.csv";
  const file = document.querySelector<HTMLInputElement>("#lineage-file")!;
  const notice = document.querySelector("#lineage-source-status")!;
  const clear = document.querySelector<HTMLButtonElement>("#lineage-clear")!;
  const cancel = document.querySelector<HTMLButtonElement>("#lineage-cancel")!;
  const onDataset = vi.fn();
  const onSource = vi.fn();
  const reader = { read: vi.fn(async () => ({ dataset, label, matrix: lineageMatrix })) };
  const store = {
    load: vi.fn(async (): Promise<{ dataset: typeof dataset; label: string } | null> => null),
    clear: vi.fn(async () => undefined),
    save: vi.fn(async () => undefined),
  };
  function choose() {
    const upload = new File(["fictif"], label);
    Object.defineProperty(upload, "arrayBuffer", { value: async () => new ArrayBuffer(6) });
    Object.defineProperty(file, "files", { configurable: true, value: [upload] });
    file.dispatchEvent(new Event("change"));
  }
  return { dataset, label, file, notice, clear, cancel, onDataset, onSource, reader, store, choose };
}

it("restores, cancels, loads, reports write errors and clears only the local copy", async () => {
  const ui = setup();
  ui.store.load.mockResolvedValueOnce({ dataset: ui.dataset, label: ui.label });
  mountLineageSource(document, ui.reader, ui.store, ui.onDataset, ui.onSource);
  await vi.waitFor(() => expect(ui.file.disabled).toBe(false));
  expect(ui.onDataset).toHaveBeenCalledWith(ui.dataset, false);
  ui.choose();
  ui.cancel.click();
  expect(ui.notice.textContent).toContain("annulé");
  expect(ui.reader.read).not.toHaveBeenCalled();
  ui.store.save.mockRejectedValueOnce(new Error("quota"));
  ui.choose();
  await vi.waitFor(() => expect(ui.file.disabled).toBe(false));
  expect(ui.notice.textContent).toContain("n’a pas pu être enregistré");
  expect(ui.onDataset).toHaveBeenCalledWith(ui.dataset, true);
  ui.choose();
  await vi.waitFor(() => expect(ui.file.disabled).toBe(false));
  expect(ui.notice.hasAttribute("hidden")).toBe(true);
  ui.clear.click();
  await vi.waitFor(() => expect(ui.clear.hidden).toBe(true));
  expect(ui.store.clear).toHaveBeenCalledOnce();
  expect(ui.onDataset).toHaveBeenCalledTimes(3);
});

it("keeps the active dataset when restoring or importing fails", async () => {
  const ui = setup();
  ui.store.load.mockRejectedValueOnce(new Error("snapshot"));
  ui.store.clear.mockRejectedValueOnce(new Error("indisponible"));
  ui.reader.read.mockRejectedValueOnce(new Error("En-têtes non reconnus"));
  mountLineageSource(document, ui.reader, ui.store, ui.onDataset, ui.onSource);
  await vi.waitFor(() => expect(ui.notice.textContent).toContain("Impossible de restaurer"));
  ui.clear.click();
  await vi.waitFor(() => expect(ui.notice.textContent).toContain("Impossible d’effacer"));
  ui.choose();
  await vi.waitFor(() => expect(ui.notice.textContent).toContain("Jeu précédent conservé"));
  expect(ui.onDataset).not.toHaveBeenCalled();
});
