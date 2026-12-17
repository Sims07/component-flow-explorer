import { mountLineageExplorer } from "./lineage-explorer";
import { importLineageMatrix } from "../domain/lineage";

export default { title: "Explorer/Composition SSA" };

export const Composition = {
  render: () => {
    const root = document.createElement("main");
    const overview = document.createElement("div");
    const panel = document.createElement("div");
    root.append(overview, panel);
    const explorer = mountLineageExplorer(panel, overview, () => {});
    explorer.setDataset(
      importLineageMatrix([
        ["Nom SSA--", "Nom court CO-- ou SSA--", "Composant Logiciel", "Nom Patrimoine", "Définition SSA--"],
        ["SSA--Atlas", "CO--Consultation", "CL Recherche", "Dossiers", "Service fictif de consultation."],
        ["SSA--Atlas", "CO--Consultation", "CL Portail", "Dossiers"],
        ["SSA--Atlas", "CO--Archives", "CL Stockage", "Dossiers"],
        ["SSA--Atlas", "CO--Traitement", "CL Contrôle", "Dossiers"],
      ]),
    );
    return root;
  },
};
