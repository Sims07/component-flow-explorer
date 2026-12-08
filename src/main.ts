import { createFileImporter } from "./flow-exploration/adapters/file-importer";
import { createCytoscapeRenderer } from "./flow-exploration/adapters/cytoscape-renderer";
import { createIndexedDbLastImport } from "./flow-exploration/adapters/indexed-db-last-import";
import { mountExplorer } from "./flow-exploration/ui/explorer";
import { registerPwa } from "./shell/register-pwa";

const container = document.getElementById("graph");
const overview = document.getElementById("overview");
if (!container || !(overview instanceof HTMLCanvasElement)) throw new Error("Missing graph container or overview.");
mountExplorer(
  document,
  createFileImporter(),
  createCytoscapeRenderer(container, overview),
  createIndexedDbLastImport(() => window.indexedDB),
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void registerPwa(new URL(window.location.href), navigator.serviceWorker).catch(() => {
    console.warn("L’installation hors ligne est indisponible ; l’explorateur reste utilisable.");
  });
}
