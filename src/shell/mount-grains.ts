import type { SsaDataset } from "../flow-exploration/domain/ssa-import";
import type { GraphRenderer } from "../flow-exploration/ports/graph-renderer";
import { mountSsaExplorer } from "../flow-exploration/ui/ssa-explorer";

type Grain = "technical" | "ssa" | "patrimoine";

export function mountGrains(doc: Document, technicalRenderer: GraphRenderer, createMacroRenderer: () => GraphRenderer) {
  const technical = doc.getElementById("technical-app");
  const macro = doc.getElementById("ssa-app");
  const scope = doc.querySelector<HTMLSelectElement>("#exploration-scope");
  const technicalOverview = doc.getElementById("technical-overview");
  const macroOverview = doc.getElementById("macro-overview");
  if (!technical || !macro || !scope || !technicalOverview || !macroOverview)
    throw new Error("Missing exploration panels.");
  const panels = { technical, macro, technicalOverview, macroOverview };
  const picker = scope;
  const technicalFile = doc.querySelector<HTMLInputElement>("#file");
  let selected: Grain = "technical";
  let dataset: SsaDataset | null = null;
  let explorer: ReturnType<typeof mountSsaExplorer> | undefined;

  function choose(grain: Grain) {
    selected = grain;
    panels.technical.hidden = grain !== "technical";
    panels.macro.hidden = grain === "technical";
    panels.technicalOverview.hidden = grain !== "technical";
    panels.macroOverview.hidden = grain === "technical";
    picker.value = grain;
    if (grain === "technical") {
      technicalRenderer.resize();
    } else {
      if (!explorer) {
        explorer = mountSsaExplorer(panels.macro, createMacroRenderer(), choose, panels.macroOverview);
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
    if (grain === "technical" || grain === "ssa" || grain === "patrimoine") choose(grain);
  };
  technicalFile?.addEventListener("change", () => {
    if (technicalFile.files?.length && selected !== "technical") choose("technical");
  });
  doc.getElementById("demo")?.addEventListener("click", () => {
    if (selected !== "technical") choose("technical");
  });
  return {
    setDataset(next: SsaDataset, imported: boolean) {
      dataset = next;
      explorer?.setDataset(dataset);
      if (imported && selected === "technical") choose("ssa");
    },
  };
}
