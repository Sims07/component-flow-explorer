import { createFileImporter } from "./flow-exploration/adapters/file-importer";
import { createCytoscapeRenderer } from "./flow-exploration/adapters/cytoscape-renderer";
import { mountExplorer } from "./flow-exploration/ui/explorer";

const container = document.getElementById("graph");
if (!container) throw new Error("Missing graph container.");
mountExplorer(document, createFileImporter(), createCytoscapeRenderer(container));
