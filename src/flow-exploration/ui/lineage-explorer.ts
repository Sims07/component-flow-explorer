import { lineageCoKey, type LineageDataset, type LineageRow } from "../domain/lineage";
import { action, element, field, option, renderStats, status } from "../../shared/ui/design-system/controls";

type LineageView = "composition" | "usages" | "modules";
const labels: Readonly<Record<LineageView, string>> = {
  composition: "Composition SSA",
  usages: "Usages d’un CL",
  modules: "Modules de diffusion",
};
const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
const key = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const ssaLabel = (row: LineageRow) => row.ssaName + (row.patrimoine ? " · " + row.patrimoine : "");
const ordered = <T>(items: readonly T[], name: (item: T) => string) =>
  [...items].sort((a, b) => collator.compare(name(a), name(b)));

function groupBy<T>(items: readonly T[], getKey: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = getKey(item);
    const previous = groups.get(id);
    if (previous) previous.push(item);
    else groups.set(id, [item]);
  }
  return groups;
}
const unique = <T>(items: readonly T[], getKey: (item: T) => string) =>
  [...groupBy(items, getKey).values()].map((group) => group[0]!);

function facts(items: readonly (readonly [string, string])[]) {
  const list = element("dl");
  list.className = "lineage-facts";
  for (const [label, value] of items) {
    if (value) list.append(element("dt", label), element("dd", value));
  }
  return list;
}
function stateLabel(rows: readonly LineageRow[]) {
  return [...new Set(rows.map((row) => row.clState).filter(Boolean))].join(" · ");
}

export function mountLineageExplorer(container: HTMLElement, overview: HTMLElement, openSources: () => void) {
  const nav = element("nav");
  nav.className = "ds-views";
  nav.setAttribute("aria-label", "Vues du référentiel");
  const views = new Map<LineageView, HTMLButtonElement>();
  for (const view of ["composition", "usages", "modules"] as const) {
    const button = action(labels[view], () => switchView(view));
    views.set(view, button);
    nav.append(button);
  }
  const filters = element("div");
  filters.className = "ds-toolbar";
  const search = element("input");
  search.type = "search";
  const selection = element("select");
  const selectionField = field("Sous-système applicatif", selection);
  const selectionTitle = element("span");
  selectionField.replaceChildren(selectionTitle, selection);
  const hideDeprecated = element("input");
  hideDeprecated.type = "checkbox";
  const filter = element("label");
  filter.className = "ds-check";
  filter.append(hideDeprecated, " Masquer les CL dépréciés");
  filters.append(field("Rechercher dans la liste", search), selectionField, filter);
  const heading = element("h2");
  heading.tabIndex = -1;
  const panel = element("section");
  panel.className = "ds-panel lineage-panel";
  const empty = element("div");
  const diagnostic = element("p");
  const content = element("div");
  content.className = "lineage-stack";
  panel.append(heading, diagnostic, empty, filters, content);
  container.replaceChildren(nav, panel);
  const summary = element("div");
  summary.className = "ds-stats";
  summary.setAttribute("aria-label", "Indicateurs du référentiel");
  overview.replaceChildren(summary);
  let rows: readonly LineageRow[] = [];
  let skipped = 0;
  let mode: LineageView = "composition";
  let selected = "";
  let focusedCo = "";
  let loaded = false;
  let openSoftware: ((row: LineageRow) => void) | undefined;
  let bySsa = new Map<string, LineageRow[]>();
  let byCl = new Map<string, LineageRow[]>();
  let byModule = new Map<string, LineageRow[]>();

  function switchView(view: LineageView, id = "", coKey = "") {
    mode = view;
    focusedCo = coKey;
    search.value = "";
    selected = id;
    render();
  }

  function toggleGroup(title: string, children: HTMLElement, open = false) {
    const detail = element("details");
    detail.className = "lineage-group";
    detail.open = open;
    detail.append(element("summary", title), children);
    return detail;
  }

  function composition(ssa: readonly LineageRow[]) {
    const system = ssa[0]!;
    content.append(
      facts([
        ["Patrimoine", system.patrimoine],
        ["Définition", system.definition],
        ["Filière", system.filiere],
      ]),
    );
    const groups = groupBy(ssa, (row) => lineageCoKey(row.coName));
    const entries = ordered([...groups], ([, records]) => records[0]!.coName || "zz");
    for (const [coKey, records] of entries) {
      const list = element("ul");
      list.className = "lineage-list";
      const cls = ordered(
        [
          ...groupBy(
            records.filter((row) => row.clId),
            (row) => row.clId,
          ).values(),
        ],
        (cl) => cl[0]!.clName,
      );
      for (const cl of cls) {
        const first = cl[0]!;
        const row = element("li");
        const label = element("strong", first.clName || first.clId);
        const description = [stateLabel(cl), cl.some((item) => item.deprecated) ? "Déprécié" : ""]
          .filter(Boolean)
          .join(" · ");
        const meta = element("span", description);
        meta.className = "lineage-meta";
        row.append(
          label,
          meta,
          action("Voir les usages", () => switchView("usages", first.clId)),
        );
        if (openSoftware) row.append(action("Voir les flux", () => openSoftware?.(first)));
        list.append(row);
      }
      const title = records[0]!.coName || "CO non renseigné";
      if (!cls.length) {
        const item = element("li", "Aucun CL renseigné.");
        list.append(item);
      }
      content.append(
        toggleGroup(
          `${title} · ${cls.length} CL`,
          list,
          entries.length === 1 || (Boolean(focusedCo) && focusedCo === coKey),
        ),
      );
    }
  }

  function usages(cl: readonly LineageRow[]) {
    content.append(
      facts([
        ["État du CL", stateLabel(cl)],
        ["Dépréciation", cl.some((row) => row.deprecated) ? "Déprécié" : ""],
        ["Fabricant", [...new Set(cl.map((row) => row.manufacturer).filter(Boolean))].join(" · ")],
      ]),
    );
    if (openSoftware && cl[0]) content.append(action("Voir les flux", () => openSoftware?.(cl[0]!)));
    const usage = unique(cl, (row) => JSON.stringify([row.ssaId, lineageCoKey(row.coName)]));
    const list = element("ul");
    list.className = "lineage-list";
    for (const row of ordered(usage, ssaLabel)) {
      const item = element("li");
      item.append(
        element("strong", ssaLabel(row)),
        element("span", row.coName || "CO non renseigné"),
        action("Voir la composition", () => switchView("composition", row.ssaId)),
      );
      list.append(item);
    }
    content.append(element("h3", `${usage.length} rattachement${usage.length === 1 ? "" : "s"}`), list);
  }

  function modules(records: readonly LineageRow[]) {
    const deployments = groupBy(records, (row) =>
      JSON.stringify([row.deploymentLabel, row.moduleState, row.moduleNature]),
    );
    for (const [, current] of ordered([...deployments], ([, items]) => items[0]!.deploymentLabel)) {
      const first = current[0]!;
      const body = element("div");
      body.append(
        facts([
          ["État du module", first.moduleState],
          ["Nature", first.moduleNature],
        ]),
      );
      const list = element("ul");
      list.className = "lineage-list";
      const cls = ordered(
        unique(
          current.filter((row) => row.clId),
          (row) => row.clId,
        ),
        (row) => row.clName,
      );
      for (const row of cls) {
        const item = element("li");
        item.append(
          element("strong", row.clName || row.clId),
          action("Voir les usages", () => switchView("usages", row.clId)),
        );
        list.append(item);
      }
      if (!cls.length) list.append(element("li", "Aucun CL renseigné dans ce module."));
      body.append(list);
      content.append(
        toggleGroup(
          `${first.deploymentLabel || "Livraison non renseignée"} · ${cls.length} CL`,
          body,
          deployments.size === 1,
        ),
      );
    }
  }

  function render() {
    for (const [view, button] of views) button.setAttribute("aria-pressed", String(mode === view));
    heading.textContent = labels[mode];
    filters.hidden = !loaded;
    empty.hidden = loaded;
    status(
      diagnostic,
      loaded && skipped ? `${skipped} ligne(s) du fichier ignorée(s), faute d’identification exploitable.` : "",
    );
    diagnostic.hidden = !diagnostic.textContent;
    content.replaceChildren();
    if (!loaded) return;
    const source = mode === "composition" ? bySsa : mode === "usages" ? byCl : byModule;
    const getLabel =
      mode === "composition"
        ? ssaLabel
        : mode === "usages"
          ? (row: LineageRow) => row.clName || row.clId
          : (row: LineageRow) => row.moduleName || row.moduleId;
    const query = key(search.value.trim());
    const visible: { id: string; label: string }[] = [];
    for (const [id, records] of source) {
      const name = getLabel(records[0]!);
      if (!key(name).includes(query)) continue;
      if (hideDeprecated.checked && records.every((row) => row.deprecated)) continue;
      visible.push({ id, label: name });
    }
    const choices = ordered(visible, (item) => item.label);
    // Duplicate labels remain separate and gain a visible identity.
    const labelsByName = groupBy(choices, (item) => key(item.label));
    selection.replaceChildren(
      ...choices.map(({ id, label }) =>
        option(id, (labelsByName.get(key(label))?.length ?? 0) > 1 ? `${label} · ${id}` : label),
      ),
    );
    selectionTitle.textContent =
      mode === "composition"
        ? "Sous-système applicatif"
        : mode === "usages"
          ? "Composant logiciel"
          : "Module de diffusion";
    selection.disabled = !choices.length;
    if (!choices.some(({ id }) => id === selected)) selected = choices[0]?.id ?? "";
    selection.value = selected;
    const records = (source.get(selected) ?? []).filter((row) => !hideDeprecated.checked || !row.deprecated);
    if (!records.length) {
      content.append(element("p", "Aucun résultat dans cette vue."));
      return;
    }
    content.append(element("h3", getLabel(records[0]!)));
    if (mode === "composition") composition(records);
    else if (mode === "usages") usages(records);
    else modules(records);
  }

  empty.append(
    element("p", "Importe le référentiel pour explorer la composition des SSA, les usages des CL et les modules."),
    action("Ouvrir Sources", openSources),
  );
  search.oninput = hideDeprecated.onchange = render;
  selection.onchange = () => {
    focusedCo = "";
    selected = selection.value;
    render();
  };
  render();

  return {
    onSoftware(run: (row: LineageRow) => void) {
      openSoftware = run;
    },
    route: () => [mode, selected, focusedCo],
    capture() {
      const saved = { mode, selected, focusedCo, query: search.value, hide: hideDeprecated.checked };
      const expanded = Array.from(content.querySelectorAll("details"), (item) => item.open);
      return () => {
        ({ mode, selected, focusedCo } = saved);
        search.value = saved.query;
        hideDeprecated.checked = saved.hide;
        render();
        content.querySelectorAll("details").forEach((item, i) => {
          item.open = expanded[i] ?? false;
        });
      };
    },
    showModule(id: string) {
      hideDeprecated.checked = false;
      switchView("modules", id);
      heading.focus();
    },
    setDataset(dataset: LineageDataset) {
      rows = dataset.rows;
      skipped = dataset.skipped;
      loaded = true;
      bySsa = groupBy(rows, (row) => row.ssaId);
      byCl = groupBy(
        rows.filter((row) => row.clId),
        (row) => row.clId,
      );
      byModule = groupBy(
        rows.filter((row) => row.moduleId),
        (row) => row.moduleId,
      );
      const coCount = new Set(
        rows.filter((row) => row.coName).map((row) => JSON.stringify([row.ssaId, lineageCoKey(row.coName)])),
      ).size;
      renderStats(summary, [
        [bySsa.size, "SSA"],
        [coCount, "CO"],
        [byCl.size, "CL"],
        [byModule.size, "modules"],
      ]);
      switchView("composition");
    },
    showCl(id: string) {
      hideDeprecated.checked = false;
      switchView("usages", id);
      heading.focus();
    },
    showSsa(id: string, coKey = "") {
      hideDeprecated.checked = false;
      switchView("composition", id, coKey);
      heading.focus();
    },
  };
}
