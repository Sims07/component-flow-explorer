import {
  architectureAxisLabelLimit,
  architectureAxisLimit,
  architectureAxisNameConflict,
  type ArchitectureAxis,
} from "../domain/architecture-rules";
import { action, element, field, option, status } from "../../shared/ui/design-system/controls";

export function architectureAxisEditor<Id extends number | string>({
  kind,
  heading,
  axes,
  builtins,
  createId,
  isUsed,
  change,
}: {
  kind: "ligne" | "colonne";
  heading: string;
  axes: () => readonly ArchitectureAxis<Id>[];
  builtins: readonly ArchitectureAxis<Id>[];
  createId: (list: readonly ArchitectureAxis<Id>[]) => Id;
  isUsed: (id: Id) => boolean;
  change: (list: readonly ArchitectureAxis<Id>[]) => void;
}) {
  const panel = element("section");
  panel.className = "ds-panel architecture-axis-panel";
  const list = element("ol");
  list.className = "architecture-axis-list";
  const name = element("input");
  name.maxLength = architectureAxisLabelLimit;
  name.placeholder = kind === "ligne" ? "Ex. Stockage" : "Ex. Partenaires";
  const position = element("select");
  const hint = element("p");
  let firstRender = true;
  const locate = (select: HTMLSelectElement, items: readonly ArchitectureAxis<Id>[], after: string) => {
    select.replaceChildren(
      option("", "Au début"),
      ...items.map(({ id, label }) => option(String(id), "Après " + label)),
    );
    select.value = after;
  };
  const insert = (items: readonly ArchitectureAxis<Id>[], item: ArchitectureAxis<Id>, after: string) => {
    const index = items.findIndex(({ id }) => String(id) === after) + 1;
    return [...items.slice(0, index), item, ...items.slice(index)];
  };
  const add = action("Ajouter une " + kind, () => {
    const items = axes();
    const label = name.value.trim();
    if (items.length >= builtins.length + architectureAxisLimit) {
      status(hint, `Limite de ${architectureAxisLimit} ajouts atteinte.`, true);
      return;
    }
    if (architectureAxisNameConflict(items, label)) {
      status(hint, "Choisis un nom non vide et différent des noms existants.", true);
      name.focus();
      return;
    }
    const id = createId(items);
    const previous = position.value;
    name.value = "";
    change(insert(items, { id, label }, previous));
    position.value = String(id);
    status(hint, `« ${label} » peut maintenant être choisi dans les règles.`);
    name.focus();
  });
  const form = element("div");
  form.className = "architecture-axis-form";
  form.append(
    field("Nom de la " + kind, name),
    field("Insérer " + (kind === "ligne" ? "la ligne" : "la colonne"), position),
    add,
  );
  name.onkeydown = (event) => {
    if (event.key === "Enter") add.click();
  };
  panel.append(element("h4", heading), form, hint, list);

  function render() {
    const items = axes();
    const previous = position.value;
    locate(position, items, previous);
    if (firstRender || position.selectedIndex < 0) position.value = String(items.at(-1)?.id ?? "");
    firstRender = false;
    add.disabled = items.length >= builtins.length + architectureAxisLimit;
    list.replaceChildren(
      ...items
        .filter((item) => !builtins.some(({ id }) => id === item.id))
        .map((item) => {
          const index = items.findIndex(({ id }) => id === item.id);
          const row = element("li");
          row.append(element("strong", item.label));
          const others = items.filter(({ id }) => id !== item.id);
          const move = element("select");
          move.setAttribute("aria-label", "Position de " + item.label);
          locate(move, others, String(items[index - 1]?.id ?? ""));
          move.onchange = () => {
            change(insert(others, item, move.value));
            status(hint, `Position de « ${item.label} » modifiée.`);
            [...list.querySelectorAll("select")]
              .find((select) => select.getAttribute("aria-label") === "Position de " + item.label)
              ?.focus();
          };
          const remove = action("Retirer", () => {
            if (isUsed(item.id)) {
              status(
                hint,
                `« ${item.label} » est utilisé dans une règle. Change sa destination avant de le retirer.`,
                true,
              );
              return;
            }
            change(others);
            status(hint, `« ${item.label} » retiré.`);
            name.focus();
          });
          remove.setAttribute("aria-label", "Retirer " + item.label);
          row.append(move, remove);
          return row;
        }),
    );
  }

  return {
    panel,
    render,
    clear: () => {
      name.value = "";
      firstRender = true;
      list.replaceChildren();
      status(hint, "");
    },
  };
}
