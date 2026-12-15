// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { mountArchitectureSettings } from "../../src/flow-exploration/ui/architecture-settings";
import {
  defaultArchitectureGrid,
  type ArchitectureProfile,
} from "../../src/flow-exploration/domain/architecture-rules";

function setup(load: () => ArchitectureProfile = () => ({ ...defaultArchitectureGrid, rules: [] })) {
  document.body.innerHTML = "<button>Paramétrage</button><dialog></dialog>";
  const launch = document.querySelector("button")!;
  const dialog = document.querySelector("dialog")!;
  dialog.showModal = () => {
    dialog.open = true;
  };
  dialog.close = () => {
    dialog.open = false;
  };
  const save = vi.fn<(profile: ArchitectureProfile) => void>();
  const onChange = vi.fn();
  const component = { name: "Régie - BFF", technicalName: "regie-bff", id: "1" };
  const rules = mountArchitectureSettings(launch, dialog, () => [component], onChange, { load, save });
  function click(label: string, root: ParentNode = dialog) {
    [...root.querySelectorAll("button")].find((button) => button.textContent === label)!.click();
  }
  function fill(row: number, value: string) {
    const input = dialog.querySelectorAll<HTMLInputElement>(".architecture-rule-card input")[row]!;
    input.value = value;
    input.dispatchEvent(new Event("input"));
  }
  const group = (index: number) => dialog.querySelectorAll(".architecture-rule-card")[index]!;
  return { launch, dialog, save, onChange, rules, click, fill, group };
}

it("edits and prioritizes rules, previews real matches, but only saves on Apply", () => {
  const { launch, dialog, save, onChange, rules, click, fill, group } = setup();
  launch.click();
  click("Ajouter une règle");
  click("Appliquer");
  expect(dialog.querySelector('[role="alert"]')?.textContent).toContain("règle 1");
  expect(save).not.toHaveBeenCalled();
  fill(0, "REGIE");
  expect(group(0).textContent).toContain("1 composant concerné : Régie - BFF");
  const [line, column] = group(0).querySelectorAll("select");
  line!.value = "2";
  line!.dispatchEvent(new Event("change"));
  column!.value = "boundary";
  column!.dispatchEvent(new Event("change"));
  click("Ajouter une règle");
  fill(1, "bff");
  expect(group(1).textContent).toContain("0 composants concernés");
  click("Monter", group(1));
  expect(group(0).querySelector("input")?.value).toBe("bff");
  click("Descendre", group(0));
  expect(group(0).querySelector("input")?.value).toBe("REGIE");
  click("Supprimer", group(1));
  expect(rules().rules).toEqual([]);
  click("Appliquer");
  expect(dialog.open).toBe(false);
  expect(save).toHaveBeenCalledWith({
    ...defaultArchitectureGrid,
    rules: [{ text: "REGIE", row: 2, column: "boundary" }],
  });
  expect(onChange).toHaveBeenCalledOnce();
  launch.click();
  click("Rétablir la disposition par défaut");
  click("Annuler");
  expect(rules().rules).toHaveLength(1);
});

it("reports storage failure without replacing the active layout, and can recover", () => {
  const { launch, dialog, save, onChange, click, fill, rules } = setup(() => {
    throw new Error("storage");
  });
  launch.click();
  expect(dialog.querySelector('[role="alert"]')?.textContent).toContain("Impossible de relire");
  click("Ajouter une règle");
  fill(0, "BFF");
  save.mockImplementationOnce(() => {
    throw new Error("storage");
  });
  click("Appliquer");
  expect(dialog.open).toBe(true);
  expect(dialog.querySelector('[role="alert"]')?.textContent).toContain("Impossible d’enregistrer");
  expect(rules().rules).toEqual([]);
  expect(onChange).not.toHaveBeenCalled();
  click("Appliquer");
  expect(rules().rules).toHaveLength(1);
  launch.click();
  expect(dialog.querySelector('[role="alert"]')).toBeNull();
});
