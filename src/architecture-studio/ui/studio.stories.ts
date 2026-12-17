import { addSsa, createStudioBoard, putStudioEdge, suggestStudioEdges } from "../domain/studio";
import { mountStudio } from "./studio";

export default { title: "Composer/Édition avancée" };

export const Schema = {
  render: () => {
    const systems = [
      { id: "atlas", label: "Atlas", groups: [{ label: "CO--Dossiers", components: ["CL Recherche"] }] },
      { id: "relay", label: "Relais", groups: [] },
      { id: "boreal", label: "Boréal", groups: [] },
      { id: "archives", label: "Archives", groups: [] },
    ];
    const flows = [
      { id: "ar", source: "atlas", target: "relay", label: "Consultation", state: "Existant" },
      { id: "ar2", source: "atlas", target: "relay", label: "Mise à jour", state: "Existant" },
      { id: "rb", source: "relay", target: "boreal", label: "Traitement cible", state: "Futur" },
      { id: "ba", source: "boreal", target: "archives", label: "Historisation", state: "À supprimer" },
    ];
    let board = createStudioBoard("Exemple fictif");
    for (const [i, system] of systems.slice(0, 3).entries())
      board = addSsa(board, {
        id: system.id,
        sourceId: system.id,
        label: system.label,
        groups: system.groups,
        x: 40 + (i % 2) * 360,
        y: 80 + Math.floor(i / 2) * 220,
      });
    for (const edge of suggestStudioEdges(board, flows)) board = putStudioEdge(board, edge);
    const root = document.createElement("main");
    root.id = "studio-app";
    mountStudio(
      root,
      { load: () => ({ activeId: "example", documents: [{ id: "example", board }] }), save: () => {} },
      () => {},
      () => {},
    ).setCatalog({ systems, flows });
    return root;
  },
};
