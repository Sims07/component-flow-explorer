import { action, element, field, status } from "./controls";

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
