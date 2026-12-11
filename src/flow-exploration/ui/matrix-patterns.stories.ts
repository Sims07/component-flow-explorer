import { element } from "../../shared/ui/design-system/controls";
import { syntheticDataset } from "../application/example";
import { analyzeTopology } from "../domain/topology";
import { initialMatrix, renderMatrix } from "./topology";

export default { title: "Exploration/Motifs DSM" };

export const Composants = {
  render: () => {
    const { graph } = syntheticDataset();
    const topology = analyzeTopology(graph);
    const root = element("div");
    const matrix = element("div");
    const status = element("p");
    status.setAttribute("role", "status");
    function render(state: typeof initialMatrix) {
      renderMatrix(matrix, graph, topology, state, render, (label, flows) => {
        status.textContent = label + " : " + flows.length + " flux";
      });
    }
    render({ ...initialMatrix, grouped: false });
    root.append(matrix, status);
    return root;
  },
};
