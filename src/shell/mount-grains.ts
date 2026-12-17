import {
  resolveLineageComponent,
  resolveLineageSsa,
  ssaNameKey,
  type LineageDataset,
} from "../flow-exploration/domain/lineage";
import type { SsaSystem } from "../flow-exploration/domain/ssa-import";
import { mountLineageExplorer } from "../flow-exploration/ui/lineage-explorer";
import { action, element } from "../shared/ui/design-system/controls";
import type { SsaDataset } from "../flow-exploration/domain/ssa-import";
import type { GraphRenderer } from "../flow-exploration/ports/graph-renderer";
import { mountSsaExplorer } from "../flow-exploration/ui/ssa-explorer";

type Grain = "technical" | "ssa" | "patrimoine" | "lineage" | "studio";

export function mountGrains(
  doc: Document,
  technicalRenderer: GraphRenderer,
  createMacroRenderer: () => GraphRenderer,
  refreshTechnicalInspector: () => void = () => {},
  resizeStudio: () => void = () => {},
) {
  const technical = doc.getElementById("technical-app");
  const macro = doc.getElementById("ssa-app");
  const scope = doc.querySelector<HTMLSelectElement>("#exploration-scope");
  const technicalOverview = doc.getElementById("technical-overview");
  const macroOverview = doc.getElementById("macro-overview");
  const lineage = doc.getElementById("lineage-app");
  const lineageOverview = doc.getElementById("lineage-overview");
  if (!technical || !macro || !scope || !technicalOverview || !macroOverview || !lineage || !lineageOverview)
    throw new Error("Missing exploration panels.");
  const panels = { technical, macro, technicalOverview, macroOverview, lineage, lineageOverview };
  const lineageView = mountLineageExplorer(lineage, lineageOverview, () => {
    // Wait for the initiating click to leave the menu's outside-click handler.
    setTimeout(() => {
      const sources = doc.querySelector<HTMLDetailsElement>("#sources");
      if (sources) sources.open = true;
      doc.getElementById("sources-trigger")?.focus();
    }, 0);
  });
  const picker = scope;
  const studio = doc.getElementById("studio-app");
  const studioButton = doc.getElementById("open-studio");
  const datasetShell = doc.getElementById("exploration-dataset-shell");
  if (!studio || !studioButton || !datasetShell) throw new Error("Missing studio entry point.");
  let previous: Exclude<Grain, "studio"> = "technical";
  const technicalFile = doc.querySelector<HTMLInputElement>("#file");
  let selected: Grain = "technical";
  let dataset: SsaDataset | null = null;
  let lineageDataset: LineageDataset | null = null;
  let explorer: ReturnType<typeof mountSsaExplorer> | undefined;

  lineageView.onExchanges((id) => {
    const panel = element("section");
    panel.className = "ds-panel";
    panel.append(element("h3", "Échanges SSA importés"));
    if (!dataset || !lineageDataset) {
      panel.append(element("p", "Importe les échanges SSA pour afficher leurs relations."));
      return panel;
    }
    const reference = lineageDataset;
    const name = reference.rows.find((row) => row.ssaId === id)?.ssaName ?? "";
    const matches = dataset.systems.filter((system) => {
      if (!name || ssaNameKey(system.name) !== ssaNameKey(name)) return false;
      const match = resolveLineageSsa(reference, system);
      return match.status === "matched" && match.id === id;
    });
    if (matches.length !== 1) {
      panel.append(element("p", "Aucune correspondance SSA unique : aucun échange attribué automatiquement."));
      return panel;
    }
    const system = matches[0]!;
    const names = new Map(dataset.systems.map((item) => [item.id, item.name]));
    const flows = dataset.graph.flows.filter((flow) => flow.source === system.id || flow.target === system.id);
    const list = element("ul");
    list.className = "lineage-list";
    for (const flow of flows.slice(0, 100)) {
      const row = element("li");
      row.append(
        element("strong", flow.name || "Échange sans nom"),
        element("span", (names.get(flow.source) ?? flow.source) + " → " + (names.get(flow.target) ?? flow.target)),
        action("Explorer", () => {
          choose("ssa");
          explorer?.open(flow.id, true);
        }),
      );
      list.append(row);
    }
    panel.append(
      element("p", flows.length + " échange(s) au niveau SSA" + (flows.length > 100 ? " · 100 premiers affichés" : "")),
      list,
    );
    return panel;
  });

  function compositionLink(system: SsaSystem): HTMLElement | null {
    if (!lineageDataset) return null;
    const match = resolveLineageSsa(lineageDataset, system);
    if (match.status === "ambiguous")
      return element("p", "Plusieurs correspondances dans le référentiel : aucun lien automatique.");
    if (match.status === "unmatched") return element("p", "Aucune correspondance dans le référentiel.");
    if (match.status === "matched") {
      const rows = lineageDataset.rows.filter((row) => row.ssaId === match.id);
      const summary = element("section");
      const components = new Set(rows.map((row) => row.clId).filter(Boolean));
      const groups = new Set(rows.map((row) => row.coName).filter(Boolean));
      summary.append(
        element("p", groups.size + " CO · " + components.size + " CL"),
        action("Voir sa composition", () => {
          choose("lineage");
          lineageView.showSsa(match.id);
        }),
      );
      return summary;
    }
    return null;
  }

  function choose(grain: Grain) {
    selected = grain;
    if (grain !== "studio") previous = grain;
    studio!.hidden = grain !== "studio";
    studioButton!.setAttribute("aria-pressed", String(grain === "studio"));
    datasetShell!.hidden = grain === "studio";
    panels.technical.hidden = grain !== "technical";
    panels.macro.hidden = grain !== "ssa" && grain !== "patrimoine";
    panels.lineage.hidden = grain !== "lineage";
    panels.technicalOverview.hidden = grain !== "technical";
    panels.macroOverview.hidden = panels.macro.hidden;
    panels.lineageOverview.hidden = panels.lineage.hidden;
    if (grain !== "studio") picker.value = grain;
    if (grain === "technical") {
      technicalRenderer.resize();
    } else if (grain === "studio") {
      resizeStudio();
    } else if (grain !== "lineage") {
      if (!explorer) {
        explorer = mountSsaExplorer(panels.macro, createMacroRenderer(), choose, panels.macroOverview, compositionLink);
        explorer.setMode(grain);
        explorer.setDataset(dataset);
      } else {
        explorer.setMode(grain);
      }
      explorer.resize();
    }
  }
  picker.value = selected;
  studioButton.onclick = () => {
    if (selected !== "studio") choose("studio");
  };
  picker.onchange = () => {
    const grain = picker.value;
    if (grain === "technical" || grain === "ssa" || grain === "patrimoine" || grain === "lineage") choose(grain);
  };
  technicalFile?.addEventListener("change", () => {
    if (technicalFile.files?.length && selected !== "technical" && selected !== "studio") choose("technical");
  });
  doc.getElementById("demo")?.addEventListener("click", () => {
    if (selected !== "technical" && selected !== "studio") choose("technical");
  });
  return {
    onSoftware: lineageView.onSoftware,
    onComposer: lineageView.onComposer,
    current: () => selected,
    analyzeSelection: () => (selected === "ssa" || selected === "patrimoine") && explorer?.analyzeSelection(),
    choose,
    leaveStudio: () => {
      if (selected === "studio") choose(previous);
    },
    route: () => (selected === "lineage" ? lineageView.route() : selected === "studio" ? previous : explorer?.route()),
    capture() {
      const grain = selected,
        prior = previous;
      const restore =
        grain === "lineage"
          ? lineageView.capture()
          : grain === "ssa" || grain === "patrimoine"
            ? explorer?.capture()
            : undefined;
      return () => {
        previous = prior;
        choose(grain);
        restore?.();
      };
    },
    openMacro(id: string, flow = false, patrimoine = false) {
      choose(patrimoine ? "patrimoine" : "ssa");
      explorer?.open(id, flow);
    },
    openReference(kind: "cl" | "module" | "ssa", id: string, co = "") {
      choose("lineage");
      if (kind === "cl") lineageView.showCl(id);
      else if (kind === "module") lineageView.showModule(id);
      else lineageView.showSsa(id, co);
    },
    openBusinessComposition(id: string) {
      if (!lineageDataset?.rows.some((row) => row.ssaId === id)) return;
      choose("lineage");
      lineageView.showSsa(id);
    },
    componentLineage(name: string): HTMLElement | null {
      if (!lineageDataset) return null;
      const { clId, coKey, ssaIds } = resolveLineageComponent(lineageDataset, name);
      if (!clId && !ssaIds.length) return null;
      const section = element("div");
      section.append(element("h3", "Référentiel"));
      if (clId) {
        const rows = lineageDataset.rows.filter((row) => row.clId === clId);
        const systems = new Set(rows.map((row) => row.ssaName + (row.patrimoine ? " · " + row.patrimoine : "")));
        const modules = new Set(rows.map((row) => row.moduleId).filter(Boolean));
        section.append(element("p", systems.size + " SSA · " + modules.size + " module(s) de diffusion"));
        for (const label of [...systems].slice(0, 4)) section.append(element("p", label));

        section.append(
          action("Voir les usages du CL", () => {
            choose("lineage");
            lineageView.showCl(clId);
          }),
        );
      }
      const [ssaId] = ssaIds;
      if (ssaId && ssaIds.length === 1) {
        section.append(
          action("Voir la composition du CO", () => {
            choose("lineage");
            lineageView.showSsa(ssaId, coKey);
          }),
        );
      } else if (ssaIds.length > 1) {
        section.append(element("p", "Ce nom de CO figure dans plusieurs SSA : aucun lien automatique."));
      }
      return section;
    },
    setLineageDataset(next: LineageDataset, imported: boolean) {
      lineageDataset = next;
      lineageView.setDataset(next);
      explorer?.refreshInspector();
      refreshTechnicalInspector();
      if (imported && selected !== "studio") choose("lineage");
    },
    setDataset(next: SsaDataset, imported: boolean) {
      dataset = next;
      lineageView.refresh();
      explorer?.setDataset(dataset);
      if (imported && selected === "technical") choose("ssa");
    },
  };
}
