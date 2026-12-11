import type { MatrixPair, MatrixPattern } from "../domain/matrix-patterns";
import { action, element } from "../../shared/ui/design-system/controls";

function explanation(
  pattern: MatrixPattern,
  aggregate: boolean,
  label: (id: string) => string,
): [title: string, reading: string] {
  switch (pattern.kind) {
    case "cycle":
      return [
        "Cycle structurel",
        `${pattern.size} éléments forment un ensemble où chacun peut rejoindre les autres en suivant les liens. Vérifier si cela oblige à coordonner les mises en production ; le graphe ne prouve pas une panne en cascade.`,
      ];
    case "reciprocal":
      return [
        "Cases en miroir",
        "Deux agrégats échangent dans les deux sens. Descendre au niveau des échanges pour vérifier les extrémités : ce miroir ne prouve pas un cycle entre les mêmes éléments.",
      ];
    case "hub":
      return pattern.axis === "column"
        ? [
            "Colonne chargée · dépendances concentrées",
            `${pattern.neighbors} émetteurs distincts pointent vers ${label(pattern.node)}. Examiner les consommateurs avant de modifier un contrat ; une concentration ne prouve pas un point de panne.`,
          ]
        : [
            "Ligne chargée · dépendances nombreuses",
            `${label(pattern.node)} pointe vers ${pattern.neighbors} destinataires distincts. Vérifier si son rôle explique ces dépendances ou si plusieurs responsabilités se mélangent.`,
          ];
    case "blocks":
      return [
        "Blocs isolés",
        `${pattern.count} ensembles contiennent des échanges internes mais aucun lien visible entre eux, même indirect. En rapprochant leurs éléments sur les axes, on obtient des blocs diagonaux. Vérifier les filtres avant d’y lire des frontières métier.`,
      ];
    case "triangle":
      return [
        "Motif triangulaire",
        `Les ${pattern.pairs} paires hors diagonale sont toutes ${pattern.side === "above" ? "au-dessus" : "en dessous"} de celle-ci dans cet ordre. ${aggregate ? "C’est une propriété de la vue agrégée." : "Les liens visibles suivent un sens sans cycle entre éléments distincts."} Vérifier si ce sens correspond aux couches attendues : le tri ne suffit pas à prouver une architecture en couches.`,
      ];
  }
}

export function renderMatrixPatterns(
  patterns: readonly MatrixPattern[],
  grouped: boolean,
  aggregate: boolean,
  label: (id: string) => string,
  reveal: (pair: MatrixPair) => void,
): HTMLElement {
  const panel = element("details");
  panel.className = "ds-panel dsm-patterns";
  panel.open = true;
  const title = element("summary", "Motifs de la matrice");
  panel.append(
    title,
    element(
      "p",
      grouped
        ? "Sur les groupes visibles, toutes pages confondues. Passez à Composants pour lire les cycles internes."
        : "Calculés sur les échanges filtrés, toutes pages confondues.",
    ),
  );
  if (!patterns.length) {
    panel.append(element("p", "Aucun des motifs recherchés ne ressort dans ce périmètre."));
    return panel;
  }
  const list = element("ul");
  for (const pattern of patterns) {
    const item = element("li");
    const [heading, text] = explanation(pattern, aggregate, label);
    item.append(element("strong", heading), element("p", text));
    const [first, ...others] = pattern.evidence;
    if (first) {
      const firstAction = action("Voir une cellule", () => reveal(first));
      firstAction.setAttribute("aria-label", `Voir une cellule : ${label(first.source)} → ${label(first.target)}`);
      item.append(firstAction);
    }
    if (others.length) {
      const examples = element("details");
      examples.append(element("summary", "Autres cellules"));
      const tools = element("div");
      tools.className = "ds-toolbar";
      for (const edge of others.slice(0, 3))
        tools.append(action(`${label(edge.source)} → ${label(edge.target)}`, () => reveal(edge)));
      examples.append(tools);
      item.append(examples);
    }
    list.append(item);
  }
  panel.append(list);
  return panel;
}
