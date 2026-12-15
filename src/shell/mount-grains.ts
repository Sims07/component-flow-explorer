import { resolveLineageComponent, resolveLineageSsa, type LineageDataset } from "../flow-exploration/domain/lineage";
import type { SsaSystem } from "../flow-exploration/domain/ssa-import";
import { mountLineageExplorer } from "../flow-exploration/ui/lineage-explorer";
import { action, element } from "../shared/ui/design-system/controls";
import type { SsaDataset } from "../flow-exploration/domain/ssa-import";
import type { GraphRenderer } from "../flow-exploration/ports/graph-renderer";
import { mountSsaExplorer } from "../flow-exploration/ui/ssa-explorer";

type Grain = "technical" | "ssa" | "patrimoine" | "lineage";

export function mountGrains(
  doc: Document,
  technicalRenderer: GraphRenderer,
  createMacroRenderer: () => GraphRenderer,
  refreshTechnicalInspector: () => void = () => {},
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
  const technicalFile = doc.querySelector<HTMLInputElement>("#file");
  let selected: Grain = "technical";
  let dataset: SsaDataset | null = null;
  let lineageDataset: LineageDataset | null = null;
  let explorer: ReturnType<typeof mountSsaExplorer> | undefined;

  function compositionLink(system: SsaSystem): HTMLElement | null {
    if (!lineageDataset) return null;
    const match = resolveLineageSsa(lineageDataset, system);
    if (match.status === "ambiguous")
      return element("p", "Plusieurs correspondances dans le référentiel : aucun lien automatique.");
    if (match.status === "unmatched") return element("p", "Aucune correspondance dans le référentiel.");
    if (match.status === "matched")
      return action("Voir sa composition", () => {
        choose("lineage");
        lineageView.showSsa(match.id);
      });
    return null;
  }

  function choose(grain: Grain) {
    selected = grain;
    panels.technical.hidden = grain !== "technical";
    panels.macro.hidden = grain !== "ssa" && grain !== "patrimoine";
    panels.lineage.hidden = grain !== "lineage";
    panels.technicalOverview.hidden = grain !== "technical";
    panels.macroOverview.hidden = panels.macro.hidden;
    panels.lineageOverview.hidden = panels.lineage.hidden;
    picker.value = grain;
    if (grain === "technical") {
      technicalRenderer.resize();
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
  picker.onchange = () => {
    const grain = picker.value;
    if (grain === "technical" || grain === "ssa" || grain === "patrimoine" || grain === "lineage") choose(grain);
  };
  technicalFile?.addEventListener("change", () => {
    if (technicalFile.files?.length && selected !== "technical") choose("technical");
  });
  doc.getElementById("demo")?.addEventListener("click", () => {
    if (selected !== "technical") choose("technical");
  });
  return {
    componentLineage(name: string): HTMLElement | null {
      if (!lineageDataset) return null;
      const { clId, coKey, ssaIds } = resolveLineageComponent(lineageDataset, name);
      if (!clId && !ssaIds.length) return null;
      const section = element("div");
      section.append(element("h3", "Référentiel"));
      if (clId) {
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
      if (imported) choose("lineage");
    },
    setDataset(next: SsaDataset, imported: boolean) {
      dataset = next;
      explorer?.setDataset(dataset);
      if (imported && selected === "technical") choose("ssa");
    },
  };
}
