import { taggedComponentState, type ComponentState } from "../architecture-studio/domain/component-state";
import {
  lineageCoKey,
  lineageNameKey,
  resolveLineageSsa,
  type LineageDataset,
  type LineageRow,
} from "../flow-exploration/domain/lineage";
import type { SsaDataset } from "../flow-exploration/domain/ssa-import";
import type { StudioCatalog, StudioSystem } from "../architecture-studio/ui/studio";

const normalize = (name: string) => lineageNameKey(name.replace(/^\s*ssa\s*[-–—]{2}\s*/iu, ""));
const compare = new Intl.Collator("fr", { numeric: true });

export function studioCatalog(ssa: SsaDataset | null, lineage: LineageDataset | null): StudioCatalog {
  const groups = new Map<
    string,
    { name: string; patrimoine: string; byCo: Map<string, { label: string; components: Map<string, string> }> }
  >();
  const byId = new Map<string, LineageRow[]>();
  const byName = new Map<string, LineageRow[]>();
  for (const row of lineage?.rows ?? []) {
    const systemRows = byId.get(row.ssaId) ?? [];
    systemRows.push(row);
    byId.set(row.ssaId, systemRows);
    const name = normalize(row.ssaName);
    const rows = byName.get(name) ?? [];
    rows.push(row);
    byName.set(name, rows);
    const system = groups.get(row.ssaId) ?? { name: row.ssaName, patrimoine: row.patrimoine, byCo: new Map() };
    groups.set(row.ssaId, system);
    const key = lineageCoKey(row.coName);
    const group = system.byCo.get(key) ?? { label: row.coName || "CO non renseigné", components: new Map() };
    system.byCo.set(key, group);
    if (!group.components.has(row.clId)) group.components.set(row.clId, row.clName);
  }
  const names = new Map<string, number>();
  for (const system of groups.values()) {
    const name = normalize(system.name);
    names.set(name, (names.get(name) ?? 0) + 1);
  }
  const imports = new Map<string, number>();
  for (const system of ssa?.systems ?? []) {
    const name = normalize(system.name);
    imports.set(name, (imports.get(name) ?? 0) + 1);
  }
  const records = new Map<string, StudioSystem>();
  const bySource = new Map<string, string>();
  const composition = (lineageId?: string) =>
    [...(groups.get(lineageId ?? "")?.byCo.values() ?? [])]
      .map((group) => ({
        label: group.label,
        components: [...group.components.values()].sort(compare.compare),
      }))
      .sort((a, b) => compare.compare(a.label, b.label));

  const describe = (id: string | undefined, patrimoine: string) => (co?: string, cl?: string) => {
    const rows = byId.get(id ?? "") ?? [];
    if (!co)
      return [
        rows.find((r) => r.definition)?.definition || "Définition SSA indisponible.",
        patrimoine || rows[0]?.patrimoine || "",
      ].filter(Boolean);
    const matches = rows.filter((r) => (r.coName || "CO non renseigné") === co && (!cl || r.clName === cl));
    const details = (title: string, values: string[]) => {
      const list = [...new Set(values.filter(Boolean))];
      return list.length ? title + " · " + list.join(", ") : "";
    };
    return [
      cl
        ? details(
            "État",
            matches.map((r) => r.clState),
          )
        : "",
      details(
        "Modules",
        matches.map((r) => r.moduleName),
      ),
    ].filter(Boolean);
  };
  const componentState =
    (id?: string) =>
    (co: string, cl: string): ComponentState | undefined => {
      const states = new Set<ComponentState>();
      for (const row of byId.get(id ?? "") ?? []) {
        if ((row.coName || "CO non renseigné") !== co || row.clName !== cl) continue;
        const resolved = row.deprecated ? "retiring" : taggedComponentState(row.clState);
        if (resolved) states.add(resolved);
      }
      return states.size === 1 ? [...states][0] : undefined;
    };
  const represented = new Set<string>();
  for (const source of ssa?.systems ?? []) {
    const name = normalize(source.name);
    const match = resolveLineageSsa({ rows: byName.get(name) ?? [], skipped: 0 }, source);
    const lineageId = match?.status === "matched" ? match.id : undefined;
    if (lineageId) represented.add(lineageId);
    const duplicate = (imports.get(name) ?? 0) > 1 || (names.get(name) ?? 0) > 1;
    const id = duplicate ? JSON.stringify([name, lineageNameKey(source.patrimoine), source.id]) : name;
    bySource.set(source.id, id);
    records.set(id, {
      id,
      ...(lineageId ? { lineageId } : {}),
      label: duplicate && source.patrimoine ? `${source.name} · ${source.patrimoine}` : source.name,
      describe: describe(lineageId, source.patrimoine),
      componentState: componentState(lineageId),
      groups: composition(lineageId),
    });
  }
  for (const [lineageId, system] of groups) {
    const name = normalize(system.name);
    const hasHomonyms = (names.get(name) ?? 0) > 1 || (imports.get(name) ?? 0) > 1;
    if (!hasHomonyms && records.has(name)) continue;
    if (represented.has(lineageId)) continue;
    const id = hasHomonyms ? JSON.stringify([name, lineageNameKey(system.patrimoine)]) : name;
    records.set(id, {
      id,
      lineageId,
      label: hasHomonyms && system.patrimoine ? `${system.name} · ${system.patrimoine}` : system.name,
      describe: describe(lineageId, system.patrimoine),
      componentState: componentState(lineageId),
      groups: composition(lineageId),
    });
  }
  const seen = new Map<string, number>();
  const flows = (ssa?.graph.flows ?? []).flatMap((flow) => {
    const source = bySource.get(flow.source);
    const target = bySource.get(flow.target);
    if (!source || !target || source === target) return [];
    const label = flow.name || "Échange sans nom";
    const key = JSON.stringify([source, target, label]);
    const occurrence = (seen.get(key) ?? 0) + 1;
    seen.set(key, occurrence);
    return [
      {
        id: JSON.stringify([source, target, label, occurrence]),
        source,
        target,
        label,
        ...(ssa?.states.get(flow.id) ? { state: ssa.states.get(flow.id)! } : {}),
      },
    ];
  });
  return { systems: [...records.values()].sort((a, b) => compare.compare(a.label, b.label)), flows };
}
