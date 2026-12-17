import { actionCard, metricGroup } from "../shared/ui/design-system/controls";
import type { Sources } from "./discovery";
import type { catalogue } from "./discovery";

const spaces = [
  [
    "Explorer",
    "Cartographier les composants, les applications et leurs échanges.",
    "explore-space",
    "M5 5h5v5H5z M14 14h5v5h-5z M7.5 10v6.5H14 M10 7.5h6.5V14",
  ],
  [
    "Analyser",
    "Identifier les dépendances, les impacts et les risques.",
    "analyse-space",
    "M4 19h16 M6 16v-5 M12 16V5 M18 16V9",
  ],
  [
    "Composer",
    "Créer et personnaliser des schémas d’architecture.",
    "open-studio",
    "M4 5h6v5H4z M14 14h6v5h-6z M10 7.5h7v6.5 M7 10v7h7",
  ],
  [
    "Explorer pas à pas",
    "Suivre un parcours guidé : d’un patrimoine aux flux d’un SSA.",
    "guided",
    "M5 6h3v3H5z M16 15h3v3h-3z M8 7.5h8v9h-5m1-3-3 3 3 3",
  ],
] as const;

export function renderWorkspaces(target: HTMLElement, open: (id: string) => void) {
  target.replaceChildren();
  for (const [title, description, id, d] of spaces) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "25");
    svg.setAttribute("height", "25");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.append(path);
    const button = actionCard(title, description, () => open(id), svg);
    button.dataset.workspaceTarget = id;
    if (id === "guided") {
      button.id = id;
      button.dataset.featured = "";
    }
    target.append(button);
  }
}

export function renderSourceOverview(
  target: HTMLElement,
  data: Sources,
  counts: ReturnType<typeof catalogue>["counts"],
) {
  target.replaceChildren();
  if (data.macro)
    target.append(
      metricGroup("Cartographie applicative", [
        [counts.get("patrimoine") ?? 0, "patrimoines"],
        [data.macro.systems.length, "SSA émetteurs ou récepteurs"],
        [data.macro.graph.flows.length, "échanges SSA"],
      ]),
    );
  if (data.reference)
    target.append(
      metricGroup("Référentiel", [
        [counts.get("ssa") ?? 0, "SSA référencés"],
        [counts.get("co") ?? 0, "CO"],
        [counts.get("cl") ?? 0, "CL"],
      ]),
    );
  if (data.technical)
    target.append(
      metricGroup("Cartographie technique", [
        [data.technical.graph.components.length, "composants"],
        [data.technical.graph.flows.length, "flux techniques"],
      ]),
    );
}
