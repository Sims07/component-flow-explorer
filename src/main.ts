import { createLineageFileImporter } from "./flow-exploration/adapters/lineage-file-importer";
import { createIndexedDbLastLineageImport } from "./flow-exploration/adapters/indexed-db-last-lineage-import";
import { mountLineageSource } from "./shell/mount-lineage-source";
import { createLocalArchitectureProfile } from "./flow-exploration/adapters/local-architecture-profile";
import { createFileImporter } from "./flow-exploration/adapters/file-importer";
import { createCytoscapeRenderer } from "./flow-exploration/adapters/cytoscape-renderer";
import { createIndexedDbLastImport } from "./flow-exploration/adapters/indexed-db-last-import";
import { createSsaFileImporter } from "./flow-exploration/adapters/ssa-file-importer";
import { createIndexedDbLastSsaImport } from "./flow-exploration/adapters/indexed-db-last-ssa-import";
import { mountSourceMenu } from "./shell/mount-source-menu";
import { mountGrains } from "./shell/mount-grains";
import { mountSsaSource } from "./shell/mount-ssa-source";
import { mountExplorer } from "./flow-exploration/ui/explorer";
import { registerPwa } from "./shell/register-pwa";
import { mountPwaUpdates } from "./shell/pwa-updates";

const container = document.getElementById("graph");
const overview = document.getElementById("overview");
if (!container || !(overview instanceof HTMLCanvasElement)) throw new Error("Missing graph container or overview.");
const sourceMenu = mountSourceMenu(document);
const technicalRenderer = createCytoscapeRenderer(container, overview);
const grains = mountGrains(
  document,
  technicalRenderer,
  () => {
    const graph = document.getElementById("ssa-graph");
    const map = document.getElementById("ssa-overview");
    if (!graph || !(map instanceof HTMLCanvasElement)) throw new Error("Missing SSA graph or overview.");
    return createCytoscapeRenderer(graph, map, "macro");
  },
  () => technical.refreshInspector(),
);
const technical = mountExplorer(
  document,
  createFileImporter(),
  technicalRenderer,
  createIndexedDbLastImport(() => window.indexedDB),
  (label) => sourceMenu.showSource("technical", label),
  createLocalArchitectureProfile(() => window.localStorage, new URL("./", location.href).pathname),
  grains.componentLineage,
);
mountSsaSource(
  document,
  createSsaFileImporter(),
  createIndexedDbLastSsaImport(() => window.indexedDB),
  grains.setDataset,
  (label) => sourceMenu.showSource("ssa", label),
);

mountLineageSource(
  document,
  createLineageFileImporter(),
  createIndexedDbLastLineageImport(() => window.indexedDB),
  grains.setLineageDataset,
  (label) => sourceMenu.showSource("lineage", label),
);

const version = document.getElementById("app-version");
const updateStatus = document.getElementById("app-update-status");
const updateButton = document.querySelector<HTMLButtonElement>("#app-update");
if (!version || !updateStatus || !updateButton) throw new Error("Missing version controls.");
mountPwaUpdates({
  version,
  status: updateStatus,
  button: updateButton,
  canReload: () =>
    !document.querySelector(
      "#file:disabled, #ssa-file:disabled, #clear-last-import:disabled, #ssa-clear:disabled, #lineage-file:disabled, #lineage-clear:disabled:not([hidden])",
    ),
});

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void registerPwa(new URL(window.location.href), navigator.serviceWorker).catch(() => {
    console.warn("L’installation hors ligne est indisponible ; l’explorateur reste utilisable.");
  });
}
