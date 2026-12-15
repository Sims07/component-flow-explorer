import {
  architectureColumns,
  architectureRows,
  architectureRuleLimit,
  architectureRuleTextLimit,
  assignArchitectureRules,
  decodeArchitectureRules,
  type ArchitectureRule,
} from "../domain/architecture-rules";
import type { Component } from "../domain/model";
import type { ArchitectureProfileStore } from "../ports/architecture-profile";
import { action, element, field, option, status } from "../../shared/ui/design-system/controls";

export function mountArchitectureSettings(
  button: HTMLButtonElement,
  dialog: HTMLDialogElement,
  components: () => readonly Component[],
  onChange: () => void,
  store?: ArchitectureProfileStore,
): () => readonly ArchitectureRule[] {
  let saved: readonly ArchitectureRule[] = [];
  let readFailed = false;
  try {
    saved = store?.load() ?? [];
  } catch {
    readFailed = true;
  }
  let draft: ArchitectureRule[] = [];
  const heading = element("h2", "Paramétrage de l’architecture");
  heading.id = "architecture-settings-title";
  const list = element("div");
  list.className = "ds-action-stack";
  const message = element("p");
  const add = action("Ajouter une règle", () => {
    draft.push({ text: "", row: 4, column: "internal" });
    redraw(draft.length - 1);
  });
  const reset = action("Rétablir la disposition par défaut", () => {
    draft = [];
    redraw();
    add.focus();
  });
  const apply = action("Appliquer", () => {
    try {
      const next = decodeArchitectureRules(draft);
      if (!store) throw new Error("Stockage indisponible.");
      store.save(next);
      saved = next;
      readFailed = false;
    } catch {
      const invalid = draft.findIndex(
        (rule) => !rule.text.trim() || !rule.text.normalize("NFD").replace(/\p{M}/gu, "").trim(),
      );
      status(
        message,
        invalid >= 0
          ? `Indique le texte à rechercher pour la règle ${invalid + 1}.`
          : "Impossible d’enregistrer les règles sur cet appareil. La disposition n’a pas changé.",
        true,
      );
      if (invalid >= 0) list.querySelectorAll("input")[invalid]?.focus();
      return;
    }
    dialog.close();
    onChange();
  });

  function preview(outputs: HTMLElement[]): void {
    const matches = outputs.map((): Component[] => []);
    for (const [component, index] of assignArchitectureRules(components(), draft)) matches[index]?.push(component);
    for (const [index, output] of outputs.entries()) {
      const items = matches[index] ?? [];
      const names = items.slice(0, 3).map((component) => component.name || component.technicalName);
      output.textContent = draft[index]?.text.trim()
        ? `${items.length} composant${items.length === 1 ? "" : "s"} concerné${items.length === 1 ? "" : "s"}${names.length ? " : " + names.join(", ") : ""}`
        : "Saisis un texte pour voir les composants concernés.";
    }
  }

  function redraw(focusIndex?: number, focusAction?: "up" | "down"): void {
    const previews: HTMLElement[] = [];
    const inputs: HTMLInputElement[] = [];
    const controls: { up: HTMLButtonElement; down: HTMLButtonElement }[] = [];
    const rows = draft.map((rule, index) => {
      const row = element("fieldset");
      row.className = "ds-panel";
      const fields = element("div");
      fields.className = "ds-toolbar";
      const input = element("input");
      input.maxLength = architectureRuleTextLimit;
      input.placeholder = "Ex. BFF";
      input.value = rule.text;
      const line = element("select");
      line.append(...architectureRows.map((label, value) => option(String(value), label)));
      line.value = String(rule.row);
      const column = element("select");
      column.append(...Object.entries(architectureColumns).map(([key, label]) => option(key, label)));
      column.value = rule.column;
      const output = element("p");
      output.setAttribute("aria-live", "polite");
      previews.push(output);
      inputs.push(input);
      input.oninput = () => {
        draft[index] = { ...draft[index]!, text: input.value };
        preview(previews);
      };
      line.onchange = () => {
        draft[index] = { ...draft[index]!, row: line.selectedIndex };
      };
      column.onchange = () => {
        const value = column.value;
        if (value === "internal" || value === "batch" || value === "boundary" || value === "external")
          draft[index] = { ...draft[index]!, column: value };
      };
      fields.append(field("Le nom contient", input), field("Ligne", line), field("Colonne", column));
      function move(delta: number) {
        const target = index + delta;
        const neighbor = draft[target];
        if (!neighbor) return;
        const current = draft[index]!;
        draft[index] = neighbor;
        draft[target] = current;
        redraw(target, delta < 0 ? "up" : "down");
      }
      const actions = element("div");
      actions.className = "ds-toolbar";
      const up = action("Monter", () => move(-1));
      const down = action("Descendre", () => move(1));
      up.disabled = index === 0;
      down.disabled = index === draft.length - 1;
      controls.push({ up, down });
      actions.append(
        up,
        down,
        action("Supprimer", () => {
          draft.splice(index, 1);
          redraw(Math.min(index, draft.length - 1));
        }),
      );
      row.append(element("legend", "Règle " + (index + 1)), fields, output, actions);
      return row;
    });
    list.replaceChildren(
      ...(rows.length ? rows : [element("p", "Aucune règle. La disposition par défaut est utilisée.")]),
    );
    add.disabled = draft.length >= architectureRuleLimit;
    reset.disabled = !draft.length;
    preview(previews);
    if (focusIndex !== undefined) {
      const control = focusAction ? controls[focusIndex]?.[focusAction] : undefined;
      (control && !control.disabled ? control : (inputs[focusIndex] ?? add)).focus();
    }
  }

  const footer = element("div");
  footer.className = "ds-toolbar";
  footer.append(
    reset,
    action("Annuler", () => dialog.close()),
    apply,
  );
  dialog.append(
    heading,
    element(
      "p",
      "La première règle qui correspond au nom affiché ou technique l’emporte. Ces règles ne changent ni le type ni les données importées.",
    ),
    list,
    add,
    message,
    footer,
  );
  button.onclick = () => {
    draft = [...saved];
    redraw();
    status(
      message,
      readFailed ? "Impossible de relire les règles enregistrées. La disposition par défaut est affichée." : "",
      readFailed,
    );
    dialog.showModal();
  };
  return () => saved;
}
