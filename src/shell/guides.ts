import { COLUMN, getValue, type ImportedRow } from "../flow-exploration/domain/flow-import";
import {
  lineageNameKey as key,
  lineageCoKey,
  resolveLineageSsa,
  ssaNameKey,
  type LineageRow,
} from "../flow-exploration/domain/lineage";
import type { Component } from "../flow-exploration/domain/model";
import type { Hit, Sources } from "./discovery";

export type Analysis =
  "deprecated" | "shared" | "deployment" | "transverse" | "middleware" | "security" | "synchronous" | "quality";
export interface Choice {
  analysis?: Analysis;
  count?: number;
  relation?: readonly [string, string];
  label: string;
  detail: string;
  next?: () => Choice[];
  target?: Pick<Hit, "kind" | "id" | "co">;
}
const leaf = (label: string, detail: string, kind: Hit["kind"], id: string, co = ""): Choice => ({
  label,
  detail,
  target: { kind, id, co },
});
const branch = (label: string, detail: string, next: () => Choice[]): Choice => ({ label, detail, next });
const analysis = (kind: Analysis, label: string, detail: string, next: () => Choice[]): Choice => ({
  ...branch(label, detail, next),
  analysis: kind,
});
function groups<T>(items: readonly T[], identify: (item: T) => string) {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const id = identify(item);
    const list = map.get(id);
    if (list) list.push(item);
    else map.set(id, [item]);
  }
  return map;
}
const values = (labels: string[]) => [...new Set(labels.filter(Boolean))].join(" · ");
const missing = "Non renseigné";
const system = (r: LineageRow) => values([r.ssaName, r.patrimoine]);
const signal = (count: number) => (count === 0 ? "Sans correspondance" : count === 1 ? "Unique" : "Ambigu");
function protections(row: ImportedRow) {
  return (
    [
      ["Niveau", COLUMN.security],
      ["Accès", COLUMN.access],
      ["Chiffrement", COLUMN.encryption],
      ["Signature", COLUMN.signature],
    ] as const
  )
    .map(([label, index]) => label + " : " + (getValue(row, index) || missing))
    .join(" · ");
}
export function buildGuides({ reference, macro, technical }: Sources) {
  const rows = reference?.rows ?? [];
  const cls = groups(
    rows.filter((r) => r.clId),
    (r) => r.clId,
  );
  const cos = groups(
    rows.filter((r) => r.coName),
    (r) => lineageCoKey(r.coName),
  );
  // Only compare homonyms. A full reference scan per SSA is expensive on large maps.
  const byName = groups(rows, (row) => ssaNameKey(row.ssaName));
  const links = (macro?.systems ?? []).map((system) => ({
    system,
    match: resolveLineageSsa({ rows: byName.get(ssaNameKey(system.name)) ?? [], skipped: 0 }, system),
  }));
  const mapped = groups(links, (link) => (link.match.status === "matched" ? link.match.id : ""));
  const components = technical?.graph.components ?? [];
  const names = groups(components, (c) => key(c.name));
  const flows = technical?.graph.flows ?? [];
  const flowById = new Map(flows.map((flow) => [flow.id, flow]));
  const records = new Map(technical?.rows.map((r) => [r.id, r]));
  const endpoints = new Map(components.map((c) => [c.id, c.name || c.technicalName]));
  const endpointLabels = new Map(components.map((c) => [c.id, values([c.name, c.technicalName])]));
  const flowItem = (f: (typeof flows)[number], detail = "") => ({
    ...leaf(
      f.name || f.id,
      values([(endpoints.get(f.source) ?? f.source) + " → " + (endpoints.get(f.target) ?? f.target), detail]),
      "flow",
      f.id,
    ),
    relation: [endpointLabels.get(f.source) ?? f.source, endpointLabels.get(f.target) ?? f.target] as const,
  });
  function incident(c: Component) {
    const related = flows.filter((f) => f.source === c.id || f.target === c.id);
    return [
      leaf("Explorer les dépendances", c.technicalName || c.name, "node", c.id),
      ...related.map((f) => flowItem(f, f.source === f.target ? "Boucle" : f.source === c.id ? "Sortant" : "Entrant")),
    ];
  }
  function software(r: LineageRow) {
    const candidates = names.get(r.clId) ?? [];
    const options = [leaf("Voir les usages du CL", r.clName, "cl", r.clId)];
    if (!technical)
      return [...options, { label: "Flux techniques", detail: "Importez les échanges techniques pour poursuivre." }];
    if (!candidates.length)
      return [...options, { label: "Sans correspondance", detail: "Aucun composant technique de même nom." }];
    if (candidates.length === 1) return [...options, ...incident(candidates[0]!)];
    return [
      ...options,
      ...candidates.map((c) => branch(c.technicalName || c.id, "Ambigu · choisir un composant", () => incident(c))),
    ];
  }
  function softwareList(list: LineageRow[]) {
    return [
      ...groups(
        list.filter((r) => r.clId),
        (r) => r.clId,
      ).values(),
    ].map((records) => {
      const first = records[0]!;
      return branch(
        first.clName,
        values([
          records.some((r) => r.deprecated) ? "Déprécié" : "",
          technical ? signal(names.get(first.clId)?.length ?? 0) + " · rapprochement technique" : "",
          new Set(cls.get(first.clId)?.map((row) => row.ssaId)).size > 1
            ? "CL partagé · flux de tous les rattachements"
            : "",
        ]),
        () => software(first),
      );
    });
  }
  function hierarchy() {
    return [...groups(rows, (r) => key(r.patrimoine)).values()].map((domain) => {
      const systems = groups(domain, (r) => r.ssaId);
      return branch(domain[0]!.patrimoine || "Patrimoine non renseigné", systems.size + " SSA", () =>
        [...systems.values()].map((list) => {
          const first = list[0]!;
          return branch(first.ssaName, "SSA", () => [
            leaf("Voir la composition", system(first), "ssa", first.ssaId),
            ...(mapped.get(first.ssaId) ?? []).map(({ system }) =>
              leaf("Voir les échanges SSA", values([system.name, system.code, system.patrimoine]), "system", system.id),
            ),
            ...[...groups(list, (r) => lineageCoKey(r.coName)).values()].map((group) =>
              branch(group[0]!.coName || "CO non renseigné", "Composants logiciels", () => softwareList(group)),
            ),
          ]);
        }),
      );
    });
  }
  function usage(list: LineageRow[]) {
    return [...groups(list, (r) => r.ssaId).values()].map((records) => {
      const r = records[0]!;
      return leaf(system(r), values(records.map((item) => item.coName || "CO non renseigné")), "ssa", r.ssaId);
    });
  }
  function quality() {
    const checks = new Map<string, Choice[]>();
    function add(status: string, item: Choice) {
      const bucket = checks.get(status) ?? [];
      bucket.push(item);
      checks.set(status, bucket);
    }
    if (reference && macro)
      for (const { system: s, match } of links) {
        const status =
          match.status === "matched" ? "Unique" : match.status === "ambiguous" ? "Ambigu" : "Sans correspondance";
        add(status, leaf(s.name || s.code, values(["SSA vers référentiel", s.patrimoine, s.code]), "system", s.id));
      }
    if (reference && technical) {
      for (const [id, list] of cls)
        add(
          signal(names.get(id)?.length ?? 0),
          branch(list[0]!.clName, "CL vers composant technique", () => software(list[0]!)),
        );
      for (const c of components) {
        const byCl = cls.get(key(c.name)) ?? [];
        const byCo = cos.get(lineageCoKey(c.name)) ?? [];
        const count = Number(byCl.length > 0) + new Set(byCo.map((r) => r.ssaId)).size;
        add(
          signal(count),
          branch(c.name || c.technicalName, values(["Composant vers CL ou CO", c.technicalName]), () => [
            leaf("Voir le composant", c.technicalName, "node", c.id),
            ...byCl.slice(0, 1).map((r) => leaf("Usages de " + r.clName, "CL", "cl", r.clId)),
            ...usage(byCo),
          ]),
        );
      }
    }
    return ["Ambigu", "Sans correspondance", "Unique"].map((label) => {
      const items = checks.get(label) ?? [];
      return branch(label, items.length + " rapprochement(s)", () => items);
    });
  }
  function transverse() {
    const systems = new Map(macro?.systems.map((s) => [s.id, s]));
    return (macro?.graph.flows ?? []).flatMap((f) => {
      const a = systems.get(f.source),
        b = systems.get(f.target);
      if (!a || !b || !a.patrimoine || !b.patrimoine || key(a.patrimoine) === key(b.patrimoine)) return [];
      return [
        {
          ...leaf(a.patrimoine + " → " + b.patrimoine, values([f.name, a.name + " → " + b.name]), "exchange", f.id),
          relation: [a.patrimoine, b.patrimoine] as const,
        },
      ];
    });
  }
  const guides: Choice[] = [];
  if (reference) {
    guides.push(
      branch("Du patrimoine aux flux", "Patrimoine → SSA → CO → CL → flux techniques", hierarchy),
      analysis("deprecated", "CL dépréciés", "Rattachements portant le marqueur de dépréciation", () =>
        [
          ...groups(
            rows.filter((r) => r.deprecated && r.clId),
            (r) => r.clId,
          ).values(),
        ].map((list) => ({
          ...branch(list[0]!.clName, values(list.map(system)), () => usage(list)),
          count: new Set(list.map((r) => r.ssaId)).size,
          target: { kind: "cl" as const, id: list[0]!.clId, co: "" },
        })),
      ),
      analysis("shared", "CL mutualisés", "Logiciels rattachés à plusieurs SSA distincts", () =>
        [...cls.values()]
          .filter((list) => new Set(list.map((r) => r.ssaId)).size > 1)
          .map((list) => ({
            ...branch(list[0]!.clName, values(list.map(system)), () => usage(list)),
            count: new Set(list.map((r) => r.ssaId)).size,
            target: { kind: "cl" as const, id: list[0]!.clId, co: "" },
          })),
      ),
      analysis(
        "deployment",
        "Impact d’une mise en production",
        "Modules par livraison et SSA potentiellement concernés",
        () =>
          [
            ...groups(
              rows.filter((r) => r.moduleId),
              (r) => JSON.stringify([r.moduleId, r.deploymentLabel]),
            ).values(),
          ].map((list) => {
            const r = list[0]!;
            return {
              ...branch(
                r.moduleName + " · " + (r.deploymentLabel || "Livraison non renseignée"),
                values([r.moduleNature, ...list.map((row) => row.moduleState)]),
                () => [...usage(list), ...softwareList(list)],
              ),
              count: new Set(list.map((row) => row.ssaId)).size,
            };
          }),
      ),
    );
  }
  if (macro)
    guides.push(
      analysis("transverse", "Échanges inter-patrimoines", "Deux patrimoines renseignés et distincts", transverse),
    );
  if (technical) {
    guides.push(
      analysis("middleware", "Dépendances aux middlewares", "Ouvrir la carte filtrée sur un middleware", () =>
        [...groups(technical.rows, (r) => getValue(r, COLUMN.middleware))]
          .filter(([name]) => name)
          .map(([name, list]) => ({
            ...leaf(name, list.length + " flux", "middleware", name),
            count: list.length,
            next: () =>
              list.flatMap((row) => {
                const flow = flowById.get(row.id);
                return flow ? [flowItem(flow)] : [];
              }),
          })),
      ),
      analysis(
        "security",
        "Sécurité des flux",
        "Les listes peuvent se recouper. Une valeur absente ne permet pas de conclure sur la protection.",
        () => {
          const fields = [COLUMN.access, COLUMN.encryption, COLUMN.signature];
          const explicit = flows.filter((f) =>
            fields.some((column) => ["non", "n", "false", "0"].includes(key(getValue(records.get(f.id)!, column)))),
          );
          const absent = flows.filter((f) => fields.some((column) => !getValue(records.get(f.id)!, column).trim()));
          function review(label: string, list: typeof flows) {
            return branch(label, list.length + " flux", () =>
              list.map((f) => flowItem(f, protections(records.get(f.id)!))),
            );
          }
          return [
            review("Au moins une protection déclarée absente", explicit),
            review("Au moins une protection non renseignée", absent),
            ...[...groups(flows, (f) => getValue(records.get(f.id)!, COLUMN.security))].map(([level, list]) =>
              review(level || "Niveau non renseigné", list),
            ),
          ];
        },
      ),
      analysis("synchronous", "Couplages synchrones", "Appels synchrones et caractère transactionnel déclaré", () =>
        flows
          .filter((f) => f.exchange === "synchronous")
          .map((f) => flowItem(f, "Transactionnel : " + (getValue(records.get(f.id)!, COLUMN.transaction) || missing))),
      ),
    );
  }
  if (reference && (technical || macro))
    guides.push(
      analysis(
        "quality",
        "Qualité des rapprochements",
        "Comparaison par nom entre sources, dans chaque sens indiqué",
        quality,
      ),
    );
  return { guides, software };
}
