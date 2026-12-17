import {
  assignArchitectureRules,
  defaultArchitectureGrid,
  defaultArchitecturePlacement,
} from "./flow-exploration/domain/architecture-rules";
import { classifyComponent } from "./flow-exploration/domain/component-kind";
import { mountJourney } from "./shell/journey";
import { mountStudio } from "./architecture-studio/ui/studio";
import { createLocalStudio } from "./architecture-studio/adapters/local-studio";
import { exportDrawio } from "./architecture-studio/adapters/drawio-export";
import { studioCatalog } from "./shell/studio-catalog";
import type { SsaDataset } from "./flow-exploration/domain/ssa-import";
import type { LineageDataset } from "./flow-exploration/domain/lineage";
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
const studioRoot = document.getElementById("studio-app");
if (!studioRoot) throw new Error("Missing studio panel.");
const placementStore = createLocalArchitectureProfile(() => window.localStorage, new URL("./", location.href).pathname);
const studio = mountStudio(
  studioRoot,
  createLocalStudio(() => window.localStorage, new URL("./", location.href).pathname),
  (title, shapes, edges) => {
    const url = URL.createObjectURL(new Blob([exportDrawio(title, shapes, edges)], { type: "application/xml" }));
    const download = document.createElement("a");
    download.href = url;
    download.download =
      (title
        .replace(/[^\p{L}\p{N} _-]/gu, "")
        .slice(0, 100)
        .trim() || "architecture") + ".drawio";
    download.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  () =>
    setTimeout(() => {
      const sourceMenu = document.querySelector<HTMLDetailsElement>("#sources");
      if (sourceMenu) sourceMenu.open = true;
      document.getElementById("sources-trigger")?.focus();
    }, 0),
  (name) => {
    let profile;
    try {
      profile = placementStore.load();
    } catch {
      profile = { ...defaultArchitectureGrid, rules: [] };
    }
    const endpoint = { name, technicalName: name };
    const index = assignArchitectureRules([endpoint], profile.rules).get(endpoint);
    const position =
      (index === undefined ? undefined : profile.rules[index]) ??
      defaultArchitecturePlacement(classifyComponent(endpoint));
    return {
      row: Math.max(
        0,
        profile.rows.findIndex((r) => r.id === position.row),
      ),
      column: Math.max(
        0,
        profile.columns.findIndex((c) => c.id === position.column),
      ),
    };
  },
);
let ssaCatalog: SsaDataset | null = null;
let lineageCatalog: LineageDataset | null = null;
const updateStudioCatalog = () => studio.setCatalog(studioCatalog(ssaCatalog, lineageCatalog));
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
  studio.resize,
);
grains.onComposer((id) => {
  document.getElementById("open-studio")?.click();
  return studio.addReference(id);
});
let resetJourney: (() => void) | undefined;
let importedTechnical = false;
const technical = mountExplorer(
  document,
  createFileImporter(),
  technicalRenderer,
  createIndexedDbLastImport(() => window.indexedDB),
  (label) => {
    sourceMenu.showSource("technical", label);
    importedTechnical = label !== null;
    resetJourney?.();
  },
  placementStore,
  grains.componentLineage,
  grains.openBusinessComposition,
);
mountSsaSource(
  document,
  createSsaFileImporter(),
  createIndexedDbLastSsaImport(() => window.indexedDB),
  (dataset, imported) => {
    grains.setDataset(dataset, imported);
    ssaCatalog = dataset;
    updateStudioCatalog();
    resetJourney?.();
  },
  (label) => sourceMenu.showSource("ssa", label),
);

mountLineageSource(
  document,
  createLineageFileImporter(),
  createIndexedDbLastLineageImport(() => window.indexedDB),
  (dataset, imported) => {
    technical.setBusinessLineage(dataset);
    grains.setLineageDataset(dataset, imported);
    lineageCatalog = dataset;
    updateStudioCatalog();
    resetJourney?.();
  },
  (label) => sourceMenu.showSource("lineage", label),
);

resetJourney = mountJourney(grains, technical, () => ({
  demo: !importedTechnical && !ssaCatalog && !lineageCatalog,
  technical: importedTechnical || (!ssaCatalog && !lineageCatalog) ? technical.dataset() : null,
  macro: ssaCatalog,
  reference: lineageCatalog,
}));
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
