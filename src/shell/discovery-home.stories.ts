import { element } from "../shared/ui/design-system/controls";
import { syntheticDataset } from "../flow-exploration/application/example";
import { catalogue } from "./discovery";
import { renderSourceOverview, renderWorkspaces } from "./discovery-home";

export default { title: "Exploration/Accueil" };

export const Demonstration = {
  render: () => {
    const root = element("main");
    root.id = "discovery";
    root.className = "ds-comfort";
    const content = element("div");
    content.id = "discovery-main";
    const title = element("h2", "Explorer votre système d’information · Démonstration");
    title.className = "ds-page-title";
    const input = element("input");
    input.type = "search";
    input.id = "discovery-query";
    const label = element("label", "Recherche dans les sources");
    label.className = "ds-field";
    label.append(input);
    const spaces = element("div");
    spaces.id = "discovery-workspaces";
    const stats = element("div");
    stats.id = "discovery-stats";
    const selected = element("p");
    selected.setAttribute("role", "status");
    renderWorkspaces(spaces, (id) => {
      selected.textContent = id;
    });
    const data = { demo: true, technical: syntheticDataset(), reference: null, macro: null };
    renderSourceOverview(stats, data, catalogue(data).counts);
    content.append(title, label, spaces, stats, selected);
    root.append(content);
    return root;
  },
};
