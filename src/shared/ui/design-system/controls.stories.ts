import { action, element, field, sortableTable, status } from "./controls";

export default { title: "Design System/Contrôles" };

export const Default = {
  render: () => action("Importer", () => undefined),
};

export const Disabled = {
  render: () => {
    const button = action("Lecture en cours", () => undefined);
    button.disabled = true;
    return button;
  },
};

export const Field = {
  render: () => field("Rechercher un composant", element("input")),
};

export const Loading = {
  render: () => {
    const container = element("div");
    const message = element("p");
    status(message, "Analyse et validation des flux…");
    const progress = element("progress");
    progress.className = "ds-progress";
    progress.setAttribute("aria-label", "Import en cours");
    container.append(message, progress);
    return container;
  },
};

export const Error = {
  render: () => {
    const target = element("p");
    status(target, "Import impossible : fichier invalide.", true);
    return target;
  },
};

export const Navigation = {
  render: () => {
    const nav = element("nav");
    nav.className = "ds-views";
    for (const label of ["Cartographie", "Dépendances", "Flux détaillés"]) {
      const button = action(label, () => {
        for (const item of nav.children) item.setAttribute("aria-pressed", String(item === button));
      });
      button.setAttribute("aria-pressed", String(label === "Cartographie"));
      nav.append(button);
    }
    return nav;
  },
};

export const SortableTable = {
  render: () => {
    const count = { label: "Flux", value: (item: { count: number }) => item.count, descending: true };
    return sortableTable(
      "Composants fictifs",
      [
        { name: "Service A", count: 2 },
        { name: "Service B", count: 12 },
      ],
      [{ label: "Composant", value: (item) => item.name }, count],
      count,
      (item) => {
        const row = element("tr");
        row.append(element("td", item.name), element("td", String(item.count)));
        return row;
      },
    );
  },
};
