import { COLUMN, getValue, type Dataset } from "../flow-exploration/domain/flow-import";
import { lineageCoKey, type LineageDataset } from "../flow-exploration/domain/lineage";
import type { SsaDataset } from "../flow-exploration/domain/ssa-import";
import { aggregateSsaPatrimoines } from "../flow-exploration/domain/ssa-patrimoine";

export interface Sources {
  demo?: boolean;
  technical: Dataset | null;
  macro: SsaDataset | null;
  reference: LineageDataset | null;
}
export type Destination =
  "node" | "flow" | "middleware" | "system" | "exchange" | "patrimoine" | "ssa" | "co" | "cl" | "module";
const labels = {
  node: "Composant",
  flow: "Flux technique",
  middleware: "Middleware",
  system: "SSA · échanges",
  exchange: "Échange SSA",
  patrimoine: "Patrimoine",
  ssa: "SSA · référentiel",
  co: "CO",
  cl: "CL",
  module: "Module",
};
export interface Hit {
  kind: Destination;
  id: string;
  name: string;
  context: string;
  co: string;
}
const normalize = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
export function catalogue({ technical, macro, reference }: Sources) {
  const entries = new Map<string, Hit>();
  function add(kind: Destination, id: string, name: string, context = "", co = "") {
    if (!id || !name) return;
    entries.set(JSON.stringify([kind, id, co]), { kind, id, name, context, co });
  }
  if (macro) {
    for (const group of aggregateSsaPatrimoines(macro).groups) add("patrimoine", group.id, group.name);
    for (const item of macro.systems)
      add("system", item.id, item.name || item.code, [item.code, item.patrimoine].filter(Boolean).join(" · "));
    for (const flow of macro.graph.flows) add("exchange", flow.id, flow.name);
  }
  for (const row of reference?.rows ?? []) {
    add("ssa", row.ssaId, row.ssaName, row.patrimoine);
    if (lineageCoKey(row.coName)) add("co", row.ssaId, row.coName, row.ssaName, lineageCoKey(row.coName));
    add("cl", row.clId, row.clName);
    add("module", row.moduleId, row.moduleName, row.deploymentLabel);
  }
  if (technical) {
    for (const item of technical.graph.components)
      add("node", item.id, item.name || item.technicalName, item.name ? item.technicalName : "");
    for (const row of technical.rows) {
      const value = getValue(row, COLUMN.middleware);
      add("middleware", value, value);
      add(
        "flow",
        row.id,
        getValue(row, COLUMN.name),
        getValue(row, COLUMN.caller) + " → " + getValue(row, COLUMN.callee),
      );
    }
  }
  const list = Array.from(entries.values(), (hit) => ({
    hit,
    label: labels[hit.kind] + " · " + hit.name + (hit.context ? " — " + hit.context : ""),
    key: normalize(hit.name + " " + hit.context),
  }));
  const counts = new Map<Destination, number>();
  for (const { hit } of list) counts.set(hit.kind, (counts.get(hit.kind) ?? 0) + 1);
  return {
    counts,
    search(query: string) {
      const key = normalize(query);
      if (!key) return [];
      return list.filter((item) => item.key.includes(key)).sort((a, b) => a.key.indexOf(key) - b.key.indexOf(key));
    },
  };
}
