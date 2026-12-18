import { architectureAxisEditor } from "./architecture-axis-editor";
import {
  architectureRuleLimit,
  architectureRuleTextLimit,
  assignArchitectureRules,
  customArchitectureGrid,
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
  let editing: number | null = null;
  let rows = defaults.rows;
  let columns = defaults.columns;
  const heading = element("h2", "Paramétrage de l’architecture");
  heading.id = "architecture-settings-title";
  const list = element("div");
  list.className = "architecture-rule-list";
  const message = element("p");
  const add = action("Ajouter une règle", () => {
    if (rulesPanel.hidden) showSection("rules");
    draft.push({ text: "", row: 4, column: "internal" });
    editing = draft.length - 1;
    redraw(editing);
  });
  const reset = action("Rétablir la disposition par défaut", () => {
    draft = [];
    editing = null;
    rows = defaults.rows;
    columns = defaults.columns;
    rowsEditor.clear();
    columnsEditor.clear();
    drawAxes();
    redraw();
    showSection("rules");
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
      if (invalid >= 0) {
        showSection("rules");
        editing = invalid;
        redraw(invalid);
      }
      return;
    }
    dialog.close();
    onChange();
  });

  apply.className = "ds-primary";
  reset.className = "ds-quiet";
  const hint = element("p", "La première règle qui correspond au nom affiché ou technique l’emporte.");
  hint.className = "architecture-settings-hint";
  const grid = element("section");
  const rulesPanel = element("section");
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
  rowsEditor.panel.id = "architecture-rows";
  columnsEditor.panel.id = "architecture-columns";
  const axisNav = element("div");
  axisNav.className = "ds-toolbar ds-segment architecture-axis-nav";
  axisNav.setAttribute("role", "group");
  axisNav.setAttribute("aria-label", "Axes de placement");
  const rowsButton = action("Lignes", () => selectAxes("rows"));
  const columnsButton = action("Colonnes", () => selectAxes("columns"));
  rowsButton.setAttribute("aria-controls", rowsEditor.panel.id);
  columnsButton.setAttribute("aria-controls", columnsEditor.panel.id);
  function selectAxes(axis: "rows" | "columns") {
    axisPanels.dataset.axis = axis;
    rowsButton.setAttribute("aria-pressed", String(axis === "rows"));
    columnsButton.setAttribute("aria-pressed", String(axis === "columns"));
  }
  selectAxes("rows");
  axisNav.append(rowsButton, columnsButton);
  axisPanels.append(rowsEditor.panel, columnsEditor.panel);
  grid.append(axisNav, axisPanels);
  function drawAxes(): void {
    rowsEditor.render();
    columnsEditor.render();
  }

  function preview(outputs: HTMLElement[], counts: HTMLElement[]): void {
    const matches = outputs.map((): Component[] => []);
    for (const [component, index] of assignArchitectureRules(components(), draft)) matches[index]?.push(component);
    for (const [index, output] of outputs.entries()) {
      const items = matches[index] ?? [];
      const names = items.slice(0, 3).map((component) => component.name || component.technicalName);
      const count = `${items.length} composant${items.length === 1 ? "" : "s"}`;
      const hasText = !!draft[index]?.text.trim();
      counts[index]!.textContent = hasText ? count : "À compléter";
      output.textContent = hasText
        ? `${count} concerné${items.length === 1 ? "" : "s"}${names.length ? " : " + names.join(", ") : ""}`
        : "Saisis un texte pour voir les composants concernés.";
    }
  }

  function redraw(focusIndex?: number, focusAction?: "up" | "down"): void {
    const previews: HTMLElement[] = [];
    const counts: HTMLElement[] = [];
    const editors: HTMLDetailsElement[] = [];
    const inputs: HTMLInputElement[] = [];
    const controls: { up: HTMLButtonElement; down: HTMLButtonElement }[] = [];
    const cards = draft.map((rule, index) => {
      const row = element("fieldset");
      row.className = "ds-panel architecture-rule-card";
      const details = element("details");
      details.open = editing === index;
      editors.push(details);
      const summary = element("summary");
      const summaryText = element("span");
      summaryText.className = "architecture-rule-summary";
      const pattern = element("strong");
      const target = element("span");
      target.className = "architecture-rule-target";
      const count = element("span");
      count.className = "architecture-rule-count";
      counts.push(count);
      summaryText.append(pattern, target, count);
      summary.append(summaryText);
      const updateSummary = () => {
        const current = draft[index]!;
        pattern.textContent = current.text.trim() || "Nouvelle règle";
        target.textContent = `${rows.find(({ id }) => id === current.row)?.label ?? ""} · ${columns.find(({ id }) => id === current.column)?.label ?? ""}`;
      };
      updateSummary();
      summary.onclick = (event) => {
        event.preventDefault();
        editing = details.open ? null : index;
        editors.forEach((editor, position) => {
          editor.open = editing === position;
        });
      };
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
        updateSummary();
        preview(previews, counts);
      };
      line.onchange = () => {
        draft[index] = { ...draft[index]!, row: Number(line.value) };
        updateSummary();
      };
      column.onchange = () => {
        const value = column.value;
        if (isArchitectureColumn(value)) draft[index] = { ...draft[index]!, column: value };
        updateSummary();
      };
      fields.append(field("Le nom contient", input), field("Ligne", line), field("Colonne", column));
      function move(delta: number) {
        const target = index + delta;
        const neighbor = draft[target];
        if (!neighbor) return;
        const current = draft[index]!;
        draft[index] = neighbor;
        draft[target] = current;
        editing = target;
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
          editing = draft.length ? Math.min(index, draft.length - 1) : null;
          redraw(editing ?? -1);
        }),
      );
      const edit = element("div");
      edit.className = "architecture-rule-edit";
      edit.append(fields, output, actions);
      details.append(summary, edit);
      row.append(element("legend", "Règle " + (index + 1)), details);
      return row;
    });
    list.replaceChildren(...(cards.length ? cards : [element("p", "Aucune règle de placement.")]));
    add.disabled = draft.length >= architectureRuleLimit;
    reset.disabled = !draft.length && !customArchitectureGrid({ rows, columns });
    preview(previews, counts);
    if (focusIndex !== undefined) {
      const control = focusAction ? controls[focusIndex]?.[focusAction] : undefined;
      (control && !control.disabled ? control : (inputs[focusIndex] ?? add)).focus();
    }
  }

  const header = element("header");
  header.className = "architecture-settings-header";
  const nav = element("div");
  nav.className = "ds-toolbar ds-segment architecture-settings-nav";
  nav.setAttribute("role", "group");
  nav.setAttribute("aria-label", "Paramétrage architecture");
  const rulesTab = action("Règles de placement", () => showSection("rules"));
  const gridTab = action("Lignes et colonnes", () => showSection("grid"));
  rulesTab.setAttribute("aria-controls", "architecture-rule-panel");
  gridTab.setAttribute("aria-controls", "architecture-axis-panel");
  rulesPanel.id = "architecture-rule-panel";
  grid.id = "architecture-axis-panel";
  const body = element("div");
  body.className = "architecture-settings-body";
  function showSection(section: "rules" | "grid") {
    const rules = section === "rules";
    rulesTab.setAttribute("aria-pressed", String(rules));
    gridTab.setAttribute("aria-pressed", String(!rules));
    rulesPanel.hidden = !rules;
    grid.hidden = rules;
    body.scrollTop = 0;
  }
  nav.append(rulesTab, gridTab, add);
  header.append(heading, nav);
  rulesPanel.append(hint, list);
  body.append(rulesPanel, grid);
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
    editing = null;
    rows = saved.rows;
    columns = saved.columns;
    rowsEditor.clear();
    columnsEditor.clear();
    showSection("rules");
    selectAxes("rows");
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
