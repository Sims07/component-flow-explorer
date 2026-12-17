import { syntheticDataset } from "../flow-exploration/application/example";
import { element } from "../shared/ui/design-system/controls";
import { mountGuide } from "./guide-panel";
export default { title: "Exploration/Parcours guidés" };
export const Demonstration = {
  render: () => {
    const root = element("main");
    root.id = "discovery";
    root.className = "ds-comfort";
    const panel = element("section");
    panel.id = "guide-panel";
    const status = element("p");
    status.setAttribute("role", "status");
    root.append(panel, status);
    mountGuide(
      panel,
      () => ({ demo: true, technical: syntheticDataset(), reference: null, macro: null }),
      (target) => {
        status.textContent = "Sélection · " + target.id;
      },
    ).start();
    return root;
  },
};

export const Analyse = {
  render: () => {
    const root = element("main");
    root.id = "discovery";
    root.className = "ds-comfort";
    const panel = element("section");
    panel.id = "guide-panel";
    root.append(panel);
    mountGuide(
      panel,
      () => ({ demo: true, technical: syntheticDataset(), reference: null, macro: null }),
      () => {},
    ).start();
    [...panel.querySelectorAll("button")]
      .find((button) => button.textContent.startsWith("Couplages synchrones"))
      ?.click();
    panel.querySelector<HTMLButtonElement>("tbody button")?.click();
    return root;
  },
};
