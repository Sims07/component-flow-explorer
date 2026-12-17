import { element, renderStats, scoreCell, scoreLegend } from "../shared/ui/design-system/controls";
import type { Choice } from "./guides";

export interface VisualResult {
  choice: Choice;
  categories: string[];
}

const units = {
  deprecated: ["CL dépréciés", "SSA avec rattachement déprécié"],
  shared: ["CL mutualisés", "SSA utilisateurs"],
  deployment: ["livraisons de module", "SSA potentiellement concernés"],
  transverse: ["échanges inter-patrimoines", "échanges"],
  middleware: ["middlewares renseignés", "flux"],
  security: ["flux distincts", "flux"],
  synchronous: ["flux synchrones", "flux"],
  quality: ["rapprochements", "rapprochements"],
} as const;

export function guideIndicators(guide: Choice, rows: VisualResult[]) {
  if (!guide.analysis) return [];
  const [label, unit] = units[guide.analysis];
  const indicators: [number, string][] = [[rows.length, label]];
  if (guide.analysis === "middleware")
    indicators.push([rows.reduce((sum, row) => sum + (row.choice.count ?? 0), 0), "flux avec middleware renseigné"]);
  else if (guide.analysis === "shared" || guide.analysis === "deployment" || guide.analysis === "deprecated")
    indicators.push([rows.reduce((max, row) => Math.max(max, row.choice.count ?? 0), 0), "Maximum · " + unit]);
  else if (guide.analysis === "quality" || guide.analysis === "security") {
    const categories = new Map<string, number>();
    for (const row of rows)
      for (const category of row.categories) categories.set(category, (categories.get(category) ?? 0) + 1);
    for (const [category, count] of categories)
      if (guide.analysis === "quality" || category.startsWith("Au moins une protection"))
        indicators.push([count, category]);
  }
  return indicators;
}

type Measure = { label: string; count: number };
function bars(title: string, values: Measure[], unit: string) {
  const section = element("section");
  section.className = "guide-visual ds-panel";
  section.append(element("h3", title));
  const ranked = [...values].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
  const max = ranked[0]?.count || 1;
  if (ranked.length > 8)
    section.append(element("p", "8 premiers sur " + ranked.length + " · tableau complet ci-dessous."));
  for (const item of ranked.slice(0, 8)) {
    const line = element("div");
    line.className = "guide-bar";
    const meter = element("meter");
    meter.min = 0;
    meter.max = max;
    meter.value = item.count;
    meter.setAttribute("aria-label", item.label + " : " + item.count + " " + unit);
    line.append(element("span", item.label), meter, element("strong", String(item.count)));
    section.append(line);
  }
  return section;
}

interface Pair {
  from: string;
  to: string;
  count: number;
}
export function directedPairs(rows: readonly VisualResult[]): Pair[] {
  const pairs = new Map<string, Pair>();
  for (const { choice } of rows) {
    if (!choice.relation) continue;
    const [from, to] = choice.relation;
    const id = JSON.stringify([from, to]);
    const existing = pairs.get(id);
    if (existing) existing.count++;
    else pairs.set(id, { from, to, count: 1 });
  }
  return [...pairs.values()].sort(
    (a, b) => b.count - a.count || a.from.localeCompare(b.from, "fr") || a.to.localeCompare(b.to, "fr"),
  );
}

function matrix(pairs: Pair[]) {
  const section = element("section");
  section.className = "guide-visual ds-panel";
  section.append(element("h3", "Matrice des échanges entre patrimoines"));
  const ranked = (key: "from" | "to") => {
    const totals = new Map<string, number>();
    for (const pair of pairs) totals.set(pair[key], (totals.get(pair[key]) ?? 0) + pair.count);
    return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")).map(([name]) => name);
  };
  const allFrom = ranked("from"),
    allTo = ranked("to");
  const from = allFrom.slice(0, 6),
    to = allTo.slice(0, 6);
  if (allFrom.length > 6 || allTo.length > 6)
    section.append(
      element(
        "p",
        "6 premiers émetteurs et récepteurs par volume. Tous les échanges restent accessibles dans le tableau.",
      ),
    );
  const table = element("table");
  const head = element("thead");
  const header = element("tr");
  for (const label of ["Émetteur ↓ / Récepteur →", ...to]) {
    const th = element("th", label);
    th.scope = "col";
    header.append(th);
  }
  head.append(header);
  const body = element("tbody");
  const counts = new Map(pairs.map((pair) => [JSON.stringify([pair.from, pair.to]), pair.count]));
  for (const name of from) {
    const row = element("tr");
    const th = element("th", name);
    th.scope = "row";
    row.append(th, ...to.map((target) => scoreCell(counts.get(JSON.stringify([name, target])) ?? 0)));
    body.append(row);
  }
  table.append(head, body);
  const scroll = element("div");
  scroll.className = "guide-table-scroll";
  scroll.append(table);
  section.append(scroll, scoreLegend());
  return section;
}

function connections(pairs: Pair[]) {
  const section = element("section");
  section.className = "guide-visual ds-panel";
  section.append(element("h3", "Appels synchrones · appelant → appelé"));
  if (pairs.length > 8) section.append(element("p", "8 couples les plus fréquents sur " + pairs.length + "."));
  for (const pair of pairs.slice(0, 8)) {
    const line = element("div");
    line.className = "guide-connection";
    line.append(element("span", pair.from), element("strong", "→ " + pair.count + " flux →"), element("span", pair.to));
    section.append(line);
  }
  return section;
}

export function renderGuideVisual(container: HTMLElement, guide: Choice, rows: VisualResult[]) {
  container.replaceChildren();
  if (!guide.analysis || !rows.length) return;
  if (guide.analysis === "transverse") container.append(matrix(directedPairs(rows)));
  else if (guide.analysis === "synchronous") container.append(connections(directedPairs(rows)));
  else if (guide.analysis === "security" || guide.analysis === "quality") {
    const measures = new Map<string, number>();
    for (const row of rows)
      for (const category of row.categories) measures.set(category, (measures.get(category) ?? 0) + 1);
    container.append(
      bars(
        guide.analysis === "security"
          ? "Protections et niveaux déclarés (catégories non exclusives)"
          : "Correspondances par statut",
        [...measures].map(([label, count]) => ({ label, count })),
        units[guide.analysis][1],
      ),
    );
  } else {
    const titles = {
      deprecated: "Rattachements dépréciés par CL",
      shared: "Classement des CL par nombre de SSA",
      deployment: "Portée potentielle des livraisons",
      middleware: "Répartition des flux par middleware",
    };
    container.append(
      bars(
        titles[guide.analysis],
        rows.map(({ choice }) => ({ label: choice.label, count: choice.count ?? 0 })),
        units[guide.analysis][1],
      ),
    );
  }
}

export function renderGuideStats(container: HTMLElement, guide: Choice, rows: VisualResult[]) {
  renderStats(container, guideIndicators(guide, rows));
}
