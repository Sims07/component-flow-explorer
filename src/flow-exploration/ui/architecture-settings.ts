import { architectureAxisEditor } from "./architecture-axis-editor";
import {
  architectureRuleLimit,
  architectureRuleTextLimit,
  assignArchitectureRules,
  decodeArchitectureProfile,
  defaultArchitectureGrid,
  isArchitectureColumn,
  type ArchitectureColumn,
  type ArchitectureProfile,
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
): () => ArchitectureProfile {
  const defaults: ArchitectureProfile = { ...defaultArchitectureGrid, rules: [] };
  let saved = defaults;
  let readFailed = false;
  try {
    saved = store?.load() ?? defaults;
  } catch {
    readFailed = true;
  }
  let draft: ArchitectureRule[] = [];
  let rows = defaults.rows;
  let columns = defaults.columns;
  const heading = element("h2", "Paramétrage de l’architecture");
  heading.id = "architecture-settings-title";
  const list = element("div");
  list.className = "architecture-rule-list";
  const message = element("p");
  const add = action("Ajouter une règle", () => {
    draft.push({ text: "", row: 4, column: "internal" });
    redraw(draft.length - 1);
  });
  const reset = action("Rétablir la disposition par défaut", () => {
    draft = [];
    rows = defaults.rows;
    columns = defaults.columns;
    rowsEditor.clear();
    columnsEditor.clear();
    drawAxes();
    redraw();
    add.focus();
  });
  const apply = action("Appliquer", () => {
    try {
      const next = decodeArchitectureProfile({ rows, columns, rules: draft });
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

  apply.className = "ds-primary";
  reset.className = "ds-quiet";
  const rulesTitle = element("h3", "Règles de placement");
  const hint = element("p", "La première règle qui correspond au nom affiché ou technique l’emporte.");
  hint.className = "architecture-settings-hint";
  const grid = element("details");
  grid.className = "architecture-grid-editor";
  const gridSummary = element("summary");
  const axisPanels = element("div");
  axisPanels.className = "architecture-axis-panels";
  const rowsEditor = architectureAxisEditor({
    kind: "ligne",
    heading: "Lignes",
    axes: () => rows,
    builtins: defaults.rows,
    createId: (items) => {
      let id = defaults.rows.length;
      while (items.some((item) => item.id === id)) id++;
      return id;
    },
    isUsed: (id) => draft.some((rule) => rule.row === id),
    change: (next) => {
      rows = next;
      drawAxes();
      redraw();
    },
  });
  const columnsEditor = architectureAxisEditor<ArchitectureColumn>({
    kind: "colonne",
    heading: "Colonnes",
    axes: () => columns,
    builtins: defaults.columns,
    createId: (items) => {
      let index = 1;
      while (items.some((item) => item.id === `custom-${index}`)) index++;
      return `custom-${index}`;
    },
    isUsed: (id) => draft.some((rule) => rule.column === id),
    change: (next) => {
      columns = next;
      drawAxes();
      redraw();
    },
  });
  axisPanels.append(rowsEditor.panel, columnsEditor.panel);
  grid.append(gridSummary, axisPanels);
  function drawAxes(): void {
    const custom = rows.length + columns.length - defaults.rows.length - defaults.columns.length;
    gridSummary.textContent =
      "Lignes et colonnes" + (custom ? ` · ${custom} personnalisée${custom === 1 ? "" : "s"}` : "");
    rowsEditor.render();
    columnsEditor.render();
  }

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
    const cards = draft.map((rule, index) => {
      const row = element("fieldset");
      row.className = "ds-panel architecture-rule-card";
      const fields = element("div");
      fields.className = "architecture-rule-fields";
      const input = element("input");
      input.maxLength = architectureRuleTextLimit;
      input.placeholder = "Ex. BFF";
      input.value = rule.text;
      const line = element("select");
      line.append(...rows.map(({ id, label }) => option(String(id), label)));
      line.value = String(rule.row);
      const column = element("select");
      column.append(...columns.map(({ id, label }) => option(id, label)));
      column.value = rule.column;
      const output = element("p");
      output.setAttribute("aria-live", "polite");
      output.className = "architecture-match-preview";
      previews.push(output);
      inputs.push(input);
      input.oninput = () => {
        draft[index] = { ...draft[index]!, text: input.value };
        preview(previews);
      };
      line.onchange = () => {
        draft[index] = { ...draft[index]!, row: Number(line.value) };
      };
      column.onchange = () => {
        const value = column.value;
        if (isArchitectureColumn(value)) draft[index] = { ...draft[index]!, column: value };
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
      actions.className = "ds-toolbar architecture-rule-actions";
      const up = action("Monter", () => move(-1));
      const down = action("Descendre", () => move(1));
      up.disabled = index === 0;
      down.disabled = index === draft.length - 1;
      up.className = "ds-quiet";
      down.className = "ds-quiet";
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
      ...(cards.length ? cards : [element("p", "Aucune règle. La disposition par défaut est utilisée.")]),
    );
    add.disabled = draft.length >= architectureRuleLimit;
    reset.disabled =
      !draft.length && rows.length === defaults.rows.length && columns.length === defaults.columns.length;
    preview(previews);
    if (focusIndex !== undefined) {
      const control = focusAction ? controls[focusIndex]?.[focusAction] : undefined;
      (control && !control.disabled ? control : (inputs[focusIndex] ?? add)).focus();
    }
  }

  const header = element("header");
  header.className = "architecture-settings-header";
  header.append(heading, element("p", "Choisis où placer les composants, sans modifier ton import."));
  const ruleHeader = element("div");
  ruleHeader.className = "architecture-rule-heading";
  ruleHeader.append(rulesTitle, add);
  const body = element("div");
  body.className = "architecture-settings-body";
  body.append(grid, ruleHeader, hint, list);
  const footer = element("footer");
  footer.className = "architecture-settings-footer";
  const footerActions = element("div");
  footerActions.className = "ds-toolbar";
  const finish = element("div");
  finish.className = "ds-toolbar";
  finish.append(
    action("Annuler", () => dialog.close()),
    apply,
  );
  footerActions.append(reset, finish);
  footer.append(message, footerActions);
  dialog.append(header, body, footer);
  button.onclick = () => {
    draft = [...saved.rules];
    rows = saved.rows;
    columns = saved.columns;
    rowsEditor.clear();
    columnsEditor.clear();
    grid.open = false;
    drawAxes();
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
