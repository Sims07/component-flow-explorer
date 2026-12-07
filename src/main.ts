import { createFileImporter } from "./flow-exploration/adapters/file-importer";
import { createCytoscapeRenderer } from "./flow-exploration/adapters/cytoscape-renderer";
import { mountExplorer } from "./flow-exploration/ui/explorer";

const container = document.getElementById("graph");
const overview = document.getElementById("overview");
if (!container || !(overview instanceof HTMLCanvasElement)) throw new Error("Missing graph container or overview.");
mountExplorer(document, createFileImporter(), createCytoscapeRenderer(container, overview));
